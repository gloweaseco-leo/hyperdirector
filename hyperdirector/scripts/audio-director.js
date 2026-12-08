#!/usr/bin/env node
'use strict';
// P0-C pilot: provider-neutral local audio preparation; no outbound service calls.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const {parsePlan}=require('./director-plan.js');
const must=(v,m)=>{if(!v)throw Error(m);};
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const ID=/^[a-z][a-z0-9_-]{0,47}$/;
const str=v=>typeof v==='string'&&v.trim().length>0;
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const int=v=>Number.isSafeInteger(v)&&v>=0;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const contained=(root,f)=>{const rel=path.relative(root,f);return rel!==''&&!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep);};
function safeRef(ref){
 must(str(ref)&&!/[\\:#?%\x00-\x1f]/.test(ref)&&ref.split('/').every(s=>s&&s!=='.'&&s!=='..'&&!/[. ]$/.test(s)),'unsafe relative file path');
 return ref;
}
function local(root,ref){
 safeRef(ref);const target=fs.realpathSync(path.join(root,ref));
 must(contained(root,target)&&fs.statSync(target).isFile()&&fs.statSync(target).size>0,'missing/unsafe local file: '+ref);
 return target;
}
function audioSource(root,ref){
 must(str(ref)&&ref.startsWith('assets/audio/')&&/\.(wav|mp3|m4a|aac|ogg|opus|flac)$/i.test(ref),'audio source must be a supported local assets/audio file');
 const f=local(root,ref);must(fs.statSync(f).size<=100*1024*1024,'audio source exceeds 100 MiB');return f;
}
function unique(items,key,label){
 must(Array.isArray(items),label+' array required');const map=new Map();
 for(const item of items){must(obj(item)&&typeof item[key]==='string'&&ID.test(item[key]),label+' invalid ID');must(!map.has(item[key]),label+' duplicate ID');map.set(item[key],item);}
 return map;
}
function noSecrets(x){
 if(typeof x==='string'){must(!/(?:\bsk-[A-Za-z0-9_-]{16,}|\bBearer\s+[A-Za-z0-9._-]{12,}|https?:\/\/[^/\s]+:[^/\s]+@)/i.test(x),'credential-like content prohibited');}
 else if(Array.isArray(x))x.forEach(noSecrets);
 else if(obj(x))for(const [k,v] of Object.entries(x)){must(!/^(?:api[_-]?key|password|secret|token|authorization|credential[s]?)$/i.test(k),'credential field prohibited');noSecrets(v);}
}
function validatePlan(plan,project,audio){
 must(obj(audio)&&audio.schema_version===1&&audio.project_id===project.project_id,'audio-plan project/schema mismatch');noSecrets(audio);
 const shots=new Map(plan.frames.map(f=>[f.shot_id,f]));
 if(audio.caption_font_asset_id!==undefined){
  const font=project.assets?.find(f=>f.id===audio.caption_font_asset_id);
  must(font?.kind==='font'&&font.rights==='approved'&&font.origin==='licensed'&&str(font.license)&&str(font.license_path),'caption font must be a licensed approved managed font asset');
  safeRef(font.path);must(font.path.startsWith('assets/fonts/')&&/\.woff2$/i.test(font.path),'caption font must be local WOFF2');
  must(plan.frames.every(f=>f.asset_ids.includes(font.id)),'caption font must be included in every shot dependency');
 }
 for(const f of plan.frames)must(f.shot_id.length<=64&&/^scene[_-][a-z0-9_-]+$/.test(f.scene_id)&&!/^hd-(?:audio|cap)-/.test(f.shot_id),'shot/scene not compatible with audio manifest: '+f.shot_id);
 const profiles=unique(audio.voice_profiles,'id','voice profiles'),segments=unique(audio.segments,'segment_id','segments'),sound=unique(audio.sound,'id','sound');
 must(segments.size>0&&segments.size<=200&&sound.size<=100&&profiles.size<=30,'audio plan size unsupported');
 const all=new Set();
 for(const v of profiles.values()){
  must(['local_file','espeak-ng'].includes(v.provider),'unsupported voice provider');
  must(str(v.language)&&/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(v.language)&&str(v.voice_name)&&v.voice_name.length<=120,'voice language/name required');
  must(['tts_only','consent_obtained','not_applicable'].includes(v.consent_status)&&v.rights==='approved'&&str(v.rights_evidence),'voice approval/consent missing');
  if(v.consent_status==='consent_obtained')must(str(v.consent_notes)&&v.consent_notes.length<=400,'written voice consent reference required');
  if(v.provider==='espeak-ng'){
   must(v.consent_status==='tts_only'&&/^[a-z0-9][a-z0-9+-]{0,35}$/i.test(v.voice_name),'offline standard voice only');
   must(Number.isInteger(v.rate)&&v.rate>=100&&v.rate<=220,'voice rate must be 100–220');
  }
 }
 for(const s of segments.values()){
  const shot=shots.get(s.shot_id),v=profiles.get(s.voice_profile_id);
  must(shot&&shot.scene_id===s.scene_id&&v,'narration shot/scene/voice reference mismatch');
  must(int(s.offset_ms)&&s.offset_ms<shot.duration_ms,'invalid narration offset');
  must(str(s.text)&&s.text.length<=2000,'narration script required');
  const transcript=v.provider==='espeak-ng'?s.text:s.transcript;
  must(str(transcript)&&transcript.length<=500,'transcript required for imported audio');
  // Segment-level subtitles only. Long lines need editorial splitting before synthesis.
  const cjk=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(transcript);
  must(Array.from(transcript.replace(/\n/g,'')).length<=(cjk?36:80)&&transcript.split('\n').length<=2,'split long narration into readable segments');
  must(!/[\r\t]/.test(transcript),'invalid subtitle whitespace');
  if(v.provider==='local_file')must(str(s.source_path)&&str(s.source),'imported narration needs file and provenance');
  else must(s.source_path===undefined&&s.transcript===undefined,'offline synthesis derives transcript; no imported file/transcript');
  must(Number.isFinite(s.gain_db)&&s.gain_db>=-24&&s.gain_db<=0,'narration gain must be -24..0 dB');
  must(!all.has(s.segment_id),'duplicate audio ID');all.add(s.segment_id);
 }
 for(const s of sound.values()){
  must(['music','sfx'].includes(s.role)&&str(s.source)&&s.rights==='approved'&&str(s.rights_evidence)&&str(s.source_path),'sound requires source and authorized local media');
  const shot=s.shot_id===undefined?null:shots.get(s.shot_id);
  must(s.shot_id===undefined||shot,'unknown sound shot');
  must(int(s.offset_ms)&&Number.isSafeInteger(s.duration_ms)&&s.duration_ms>0,'sound timing required');
  must(s.offset_ms+s.duration_ms<=(shot?shot.duration_ms:plan.total_duration_ms),'sound extends beyond slot');
  must(Number.isFinite(s.gain_db)&&s.gain_db>=-60&&s.gain_db<=-6,'music/effect gain must be -60..-6 dB');
  if(s.fade_in_ms!==undefined)must(int(s.fade_in_ms)&&s.fade_in_ms<=s.duration_ms,'invalid fade in');
  if(s.fade_out_ms!==undefined)must(int(s.fade_out_ms)&&s.fade_out_ms<=s.duration_ms,'invalid fade out');
  must((s.fade_in_ms||0)+(s.fade_out_ms||0)<=s.duration_ms,'fades exceed sound duration');
  must(!all.has(s.id),'duplicate audio ID');all.add(s.id);
 }
 return {shots,profiles,segments:[...segments.values()],sound:[...sound.values()]};
}
function command(exe,args,cwd,input){
 const r=spawnSync(exe,args,{cwd,input,encoding:'utf8',shell:false,windowsHide:true,timeout:120000,maxBuffer:8*1024*1024});
 if(r.error||r.status!==0)throw Error(exe+' failed: '+(r.error?.message||r.stderr||'').slice(-600));
 return r.stdout;
}
function duration(file,cwd){
 const p=JSON.parse(command('ffprobe',['-v','error','-show_streams','-show_format','-of','json',file],cwd));
 const a=p.streams.filter(s=>s.codec_type==='audio');must(a.length===1&&p.streams.length===1,'expected one audio-only stream');
 must(a[0].codec_name==='pcm_s16le'&&Number(a[0].sample_rate)===48000&&a[0].channels===2,'normalized stereo PCM 48k required');
 const ms=Math.ceil(Number(p.format.duration)*1000-0.0001);
 must(Number.isSafeInteger(ms)&&ms>0&&ms<=300000,'audio duration out of range');return ms;
}
function atomicJSON(file,v){
 const tmp=file+'.'+crypto.randomUUID()+'.tmp';fs.writeFileSync(tmp,JSON.stringify(v,null,2)+'\n',{flag:'wx'});fs.renameSync(tmp,file);
}
function cacheEntry(cache,key,descriptor,make){
 const dir=path.join(cache,key);
 function read(){
  must(fs.lstatSync(dir).isDirectory()&&!fs.lstatSync(dir).isSymbolicLink(),'invalid cache directory');
  const meta=JSON.parse(fs.readFileSync(local(dir,'record.json'),'utf8')),f=local(dir,'audio.wav');
  must(meta.key===key&&meta.descriptor_sha256===sha(JSON.stringify(descriptor))&&meta.sha256===sha(fs.readFileSync(f)),'cache integrity failure: '+key+' (quarantine entry before retry)');
  const ms=duration(f,dir);must(ms===meta.duration_ms,'cache timing mismatch');
  return {...meta,file:f,cache_hit:true};
 }
 if(fs.lstatSync(dir,{throwIfNoEntry:false}))return read();
 const tmp=fs.mkdtempSync(path.join(cache,'.prepare-'));
 try{
  const target=path.join(tmp,'audio.wav');make(target,tmp);
  const ms=duration(target,tmp);
  const meta={key,descriptor_sha256:sha(JSON.stringify(descriptor)),sha256:sha(fs.readFileSync(target)),duration_ms:ms};
  fs.writeFileSync(path.join(tmp,'record.json'),JSON.stringify(meta,null,2)+'\n',{flag:'wx'});
  try{fs.renameSync(tmp,dir);}catch(e){if(fs.lstatSync(dir,{throwIfNoEntry:false}))return read();throw e;}
  return {...meta,file:path.join(dir,'audio.wav'),cache_hit:false};
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
function noOverlap(rows,label){
 const ordered=[...rows].sort((a,b)=>a.start_ms-b.start_ms);
 for(let i=1;i<ordered.length;i++)must(ordered[i-1].end_ms<=ordered[i].start_ms,label+' overlaps');
}
const sec=ms=>String(ms/1000);
const linear=db=>String(Number((10**(db/20)).toFixed(6)));
function stamp(ms){
 return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(v=>String(v).padStart(2,'0')).join(':')+','+String(ms%1000).padStart(3,'0');
}
function decorate(html,clips,captions,canvas,captionFont){
 const anchor='\n</div>\n<script>window.__timelines=';
 must(html.split(anchor).length===2,'unexpected B2 root anchor');
 const [w,h]=canvas,font=Math.max(16,Math.round(Math.min(w,h)*0.048));
 const audio=clips.map(c=>'<audio id="hd-audio-'+esc(c.id)+'" class="clip" src="'+esc(c.local_path)+'" data-start="'+sec(c.start_ms)+'" data-duration="'+sec(c.end_ms-c.start_ms)+'" data-track-index="'+c.track+'" data-volume="'+linear(c.gain_db)+'"'+(c.fade_in_ms?' data-fade-in="'+sec(c.fade_in_ms)+'"':'')+(c.fade_out_ms?' data-fade-out="'+sec(c.fade_out_ms)+'"':'')+'></audio>').join('\n');
 const source=captionFont?'url("'+esc(captionFont)+'") format("woff2")':'local("Noto Sans CJK SC")';
 const style='<style>@font-face{font-family:HD-Caption-CJK;src:'+source+'} .hd-cap-text{position:absolute;left:5%;right:5%;bottom:6%;z-index:30;pointer-events:none;margin:0;padding:6px 12px;text-align:center;color:#fff;background:#101820;border-radius:6px;font:600 '+font+'px/1.3 HD-Caption-CJK,Inter,sans-serif;white-space:pre-line;overflow-wrap:anywhere}</style>\n';
 const caption=captions.map(c=>'<div id="hd-cap-'+esc(c.caption_id)+'" class="clip hd-cap-text" data-start="'+sec(c.start_ms)+'" data-duration="'+sec(c.end_ms-c.start_ms)+'" data-track-index="1000" data-track-kind="captions">'+esc(c.text)+'</div>').join('\n');
 return html.replace('</head>',style+'</head>').replace(anchor,'\n'+audio+'\n'+caption+anchor);
}
function verifyPrepared(root){
 root=fs.realpathSync(root);
 const receipt=JSON.parse(fs.readFileSync(local(root,'audio-receipt.json'),'utf8'));
 must(receipt.schema_version===1&&receipt.status==='prepared_not_rendered'&&obj(receipt.files),'invalid audio build receipt');
 for(const req of ['index.html','STORYBOARD.md','director-project.json','audio-plan.json','audio-manifest.json','caption-timeline.json','sound-manifest.json','captions.srt','compile-receipt.json'])must(Object.hasOwn(receipt.files,req),'missing receipt entry: '+req);
 for(const [ref,hash] of Object.entries(receipt.files))must(/^[a-f0-9]{64}$/.test(hash)&&sha(fs.readFileSync(local(root,ref)))===hash,'audio build changed: '+ref+'; recompile from source');
 return receipt;
}
async function prepare(source,dest,cacheDir){
 const root=fs.realpathSync(source),out=path.join(fs.realpathSync(path.dirname(path.resolve(dest))),path.basename(path.resolve(dest)));
 must(root!==out&&!contained(root,out)&&!fs.lstatSync(out,{throwIfNoEntry:false}),'fresh output outside source required');
 const cachePath=path.resolve(cacheDir);
 must(cachePath!==root&&!contained(root,cachePath)&&cachePath!==out&&!contained(out,cachePath),'cache must be independent of source/output');
 fs.mkdirSync(cachePath,{recursive:true});const cache=fs.realpathSync(cachePath);
 must(!contained(root,cache)&&cache!==root&&!contained(out,cache)&&cache!==out&&!contained(cache,out)&&!contained(cache,root),'cache must be separate from source/output');
 const text=fs.readFileSync(local(root,'STORYBOARD.md'),'utf8'),project=JSON.parse(fs.readFileSync(local(root,'director-project.json'),'utf8'));
 const audioBytes=fs.readFileSync(local(root,'audio-plan.json')),audio=JSON.parse(audioBytes),plan=parsePlan(text),v=validatePlan(plan,project,audio);
 const scope=sha(root+'\0'+project.project_id);
 const scopeDir=path.join(cache,scope);fs.mkdirSync(scopeDir,{recursive:true});
 must(fs.realpathSync(scopeDir)===scopeDir,'invalid cache scope');
 const journalDir=path.join(scopeDir,'runs');fs.mkdirSync(journalDir,{recursive:true});
 must(fs.realpathSync(journalDir)===journalDir,'invalid journal path');
 const runId=crypto.randomUUID(),journal=path.join(journalDir,runId+'.json');
 const state={schema_version:1,run_id:runId,project_id:project.project_id,status:'preparing',audio_plan_sha256:sha(audioBytes),jobs:[]};
 const save=()=>atomicJSON(journal,state);save();
 const tmp=fs.mkdtempSync(path.join(path.dirname(out),'.hd-audio-build-')),build=path.join(tmp,'build');
 const clips=[],narration=[],captions=[],sounds=[];
 try{
  const ffmpeg=command('ffmpeg',['-version'],root).split('\n')[0];
  const espeak=v.segments.some(s=>v.profiles.get(s.voice_profile_id).provider==='espeak-ng')?command('espeak-ng',['--version'],root).trim().split('\n')[0]:null;
  function acquire(id,desc,sourceFile,synth){
   const key=sha(JSON.stringify(desc));
   const a=cacheEntry(scopeDir,key,desc,(target,work)=>{
    let input=sourceFile;
    if(synth){input=path.join(work,'voice.wav');command('espeak-ng',['-v',synth.voice,'-s',String(synth.rate),'-w',input,'--stdin'],work,synth.text);}
    command('ffmpeg',['-nostdin','-v','error','-i',input,'-map','0:a:0','-vn','-ac','2','-ar','48000','-c:a','pcm_s16le',target],work);
    if(sourceFile)must(sha(fs.readFileSync(sourceFile))===desc.source_sha256,'source changed during preparation');
    if(synth)fs.rmSync(input,{force:true});
   });
   state.jobs.push({id,key,sha256:a.sha256,duration_ms:a.duration_ms,cache_hit:a.cache_hit});save();return a;
  }
  for(const s of v.segments){
   const profile=v.profiles.get(s.voice_profile_id),shot=v.shots.get(s.shot_id);
   const sourceFile=profile.provider==='local_file'?audioSource(root,s.source_path):null;
   const transcript=profile.provider==='local_file'?s.transcript:s.text;
   const synth=sourceFile?null:{voice:profile.voice_name,rate:profile.rate,text:s.text};
   const desc={revision:1,scope,ffmpeg,provider:profile.provider,profile:profile.id,voice:profile.voice_name,language:profile.language,rate:profile.rate||null,text:s.text,transcript,source_sha256:sourceFile?sha(fs.readFileSync(sourceFile)):null,espeak:sourceFile?null:espeak};
   const a=acquire(s.segment_id,desc,sourceFile,synth);
   const start=shot.start_ms+s.offset_ms,end=start+a.duration_ms;
   must(end<=shot.end_ms,'narration exceeds shot: '+s.segment_id+'; retime storyboard or revise narration');
   const local_path='assets/audio/hd-'+s.segment_id+'.wav',caption_id='cap-'+s.segment_id;
   clips.push({id:s.segment_id,role:'narration',local_path,file:a.file,start_ms:start,end_ms:end,track:2,gain_db:s.gain_db,sha256:a.sha256});
   narration.push({segment_id:s.segment_id,scene_id:s.scene_id,shot_id:s.shot_id,voice_profile_id:profile.id,text:s.text,transcript,language:profile.language,provider:profile.provider,voice_name:profile.voice_name,local_path,format:'wav',duration_ms:a.duration_ms,start_ms:start,end_ms:end,caption_ref:caption_id,render_safe:true,consent_status:profile.consent_status,...(profile.consent_notes?{consent_notes:profile.consent_notes}:{}),notes:'Segment timing measured from local PCM. Transcript supplied by author or synthesis input; pronunciation not independently verified.'});
   captions.push({caption_id,segment_id:s.segment_id,scene_id:s.scene_id,shot_id:s.shot_id,start_ms:start,end_ms:end,text:transcript,language:profile.language});
  }
  noOverlap(clips,'narration');
  for(const s of v.sound){
   const f=audioSource(root,s.source_path),desc={revision:1,scope,ffmpeg,provider:'local_sound',source_sha256:sha(fs.readFileSync(f))};
   const a=acquire(s.id,desc,f,null);
   must(a.duration_ms>=s.duration_ms,'sound source shorter than requested clip: '+s.id);
   const start=(s.shot_id?v.shots.get(s.shot_id).start_ms:0)+s.offset_ms,local_path='assets/audio/hd-'+s.id+'.wav';
   const clip={id:s.id,role:s.role,local_path,file:a.file,start_ms:start,end_ms:start+s.duration_ms,track:s.role==='music'?3:4+sounds.length,gain_db:s.gain_db,fade_in_ms:s.fade_in_ms||0,fade_out_ms:s.fade_out_ms||0,sha256:a.sha256};
   clips.push(clip);sounds.push({...clip,file:undefined,source:s.source,rights:s.rights,rights_evidence:s.rights_evidence});
  }
  noOverlap(clips.filter(c=>c.role==='music'),'music');
  // A new B2 build, not a destructive modification of a previous video.
  state.status='assembling';save();
  const {compile}=require('./compile-director.js');const base=await compile(root,build);
  const entries={...base.files,'compile-receipt.json':sha(fs.readFileSync(path.join(build,'compile-receipt.json')))};
  function write(ref,bytes,replace=false){
   safeRef(ref);const target=path.join(build,ref);fs.mkdirSync(path.dirname(target),{recursive:true});
   must(replace||!fs.lstatSync(target,{throwIfNoEntry:false}),'audio output collision: '+ref);
   fs.writeFileSync(target,bytes,{flag:replace?'w':'wx'});entries[ref]=sha(bytes);
  }
  function json(ref,x){write(ref,Buffer.from(JSON.stringify(x,null,2)+'\n'));}
  for(const c of clips){const bytes=fs.readFileSync(c.file);must(sha(bytes)===c.sha256,'audio cache changed before assembly');write(c.local_path,bytes);}
  narration.sort((a,b)=>a.start_ms-b.start_ms);captions.sort((a,b)=>a.start_ms-b.start_ms);
  json('audio-plan.json',audio);
  json('audio-manifest.json',{project_id:project.project_id,manifest_version:'0.2.0',audio_root:'assets/audio',caption_timeline_path:'caption-timeline.json',segments:narration});
  json('caption-timeline.json',{project_id:project.project_id,version:'0.2.0',total_duration_ms:plan.total_duration_ms,captions});
  json('sound-manifest.json',{project_id:project.project_id,tracks:sounds,mix_policy:'fixed editorial gain; no automatic ducking/mastering'});
  write('captions.srt',Buffer.from(captions.map((c,i)=>(i+1)+'\n'+stamp(c.start_ms)+' --> '+stamp(c.end_ms)+'\n'+c.text+'\n').join('\n')));
  const captionFont=audio.caption_font_asset_id?project.assets.find(f=>f.id===audio.caption_font_asset_id).path:undefined;
  if(captionFont)must(Object.hasOwn(base.files,captionFont),'caption font missing from compiled asset inventory');
  write('index.html',Buffer.from(decorate(fs.readFileSync(path.join(build,'index.html'),'utf8'),clips,captions,base.canvas,captionFont)),true);
  const receipt={schema_version:1,status:'prepared_not_rendered',project_id:project.project_id,run_id:runId,planned_duration_ms:plan.total_duration_ms,files:entries,jobs:state.jobs,limitations:['Segment-level caption timing, not word alignment or pronunciation review','Fixed gain; no mastering, automatic ducking or clipping guarantee','Declared rights and consent, not legal/authenticity verification','Retry reuses verified local artifacts, not a resumable renderer or paid-provider scheduler']};
  json('audio-receipt.json',receipt);
  verifyPrepared(build);
  must(!fs.lstatSync(out,{throwIfNoEntry:false}),'output appeared during preparation');fs.renameSync(build,out);
  state.status='prepared_not_rendered';save();
  return receipt;
 }catch(e){state.status='failed';state.error=e.message;save();throw e;}
 finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
if(require.main===module){
 const args=process.argv.slice(2);
 if(args[0]==='verify'&&args.length===2){try{const r=verifyPrepared(args[1]);console.log(JSON.stringify({status:r.status,files:Object.keys(r.files).length}));}catch(e){console.error('BLOCKED: '+e.message);process.exitCode=1;}}
 else if(args[0]==='prepare'&&args.length===4)prepare(...args.slice(1)).then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error('BLOCKED: '+e.message);process.exitCode=1;});
 else{console.error('Usage: audio-director.js prepare SOURCE NEW_OUTPUT TRUSTED_CACHE | verify OUTPUT');process.exitCode=1;}
}
module.exports={validatePlan,decorate,stamp,noOverlap,prepare,verifyPrepared};
