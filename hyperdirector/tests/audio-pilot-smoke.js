#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {prepare,verifyPrepared}=require('../scripts/audio-director.js');
const {cliEnv}=require('../scripts/run-hyperframes.js');
const runner=path.resolve(__dirname,'../scripts/run-hyperframes.js');
const root=path.resolve(process.argv[2]||'');
if(!process.argv[2]||fs.existsSync(root))throw Error('fresh evidence directory required');
fs.mkdirSync(root,{recursive:true});
const source=path.join(root,'source'),first=path.join(root,'first-build'),second=path.join(root,'revision-build'),cache=path.join(root,'private-test-cache');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const hash=f=>sha(fs.readFileSync(f));
const json=f=>JSON.parse(fs.readFileSync(f,'utf8'));
function write(dir,ref,data){const p=path.join(dir,ref);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,data);}
function run(exe,args,cwd,label,input){
 const res=spawnSync(exe,args,{cwd,input,env:cliEnv(),encoding:'utf8',timeout:240000,maxBuffer:32*1024*1024});
 write(root,label+'.stdout.log',res.stdout||'');write(root,label+'.stderr.log',res.stderr||'');
 console.log(JSON.stringify({step:label,exit:res.status,error:res.error?.message||null}));
 if(res.error||res.status!==0){
  if(label.endsWith('-check')){try{const p=JSON.parse(res.stdout);console.log('C_CHECK_FINDINGS '+JSON.stringify(Object.entries(p).flatMap(([k,v])=>Array.isArray(v?.findings)?v.findings.filter(f=>f.severity==='error').map(f=>({section:k,code:f.code,message:f.message,selector:f.selector})):[])));}catch{}}
  throw Error(label+' failed: '+(res.stderr||res.error?.message||res.stdout||'').slice(-1600));
 }
 return res;
}
function shot(id,title,sub,index){
 const fg=['#64d8bd','#8dc9f4','#f1c478'][index];
 const cjk=index===1?'@font-face{font-family:PilotCJK;src:local("Noto Sans CJK SC")}':'';
 const font=index===1?'PilotCJK':'Inter';
 return '<template><style>'+cjk+'#'+id+'{position:absolute;inset:0;background:#10233b;color:#fff;font-family:'+font+',sans-serif}#'+id+'-title{position:absolute;left:48px;right:48px;top:50px;margin:0;font-size:36px;line-height:1.25}#'+id+'-sub{position:absolute;left:48px;right:48px;top:135px;margin:0;color:#c8e0ed;font-size:22px;line-height:1.4}#'+id+'-rail{position:absolute;left:48px;top:224px;width:544px;height:12px;background:#354c64}#'+id+'-bar{width:544px;height:12px;background:'+fg+';transform-origin:left center}</style><div id="'+id+'" data-composition-id="'+id+'" data-width="640" data-height="360"><h1 id="'+id+'-title">'+title+'</h1><p id="'+id+'-sub">'+sub+'</p><div id="'+id+'-rail"><div id="'+id+'-bar"></div></div></div><script>(()=>{const tl=gsap.timeline({paused:true});tl.fromTo("#'+id+'-bar",{scaleX:0.08},{scaleX:1,duration:5,ease:"none"},0);window.__timelines=window.__timelines||{};window.__timelines["'+id+'"]=tl;})();</script></template>';
}
function setup(){
 fs.mkdirSync(source);fs.mkdirSync(path.join(source,'assets','audio'),{recursive:true});
 const shots=[['shot-open','scene-open','Start with evidence','Review operating conditions.'],['shot-explain','scene-explain','先核对运行条件','明确流量、温度和使用环境。'],['shot-close','scene-close','Verify the input','Agree on the next technical step.']];
 const lines=['---','format: 640x360','message: Verify before recommending','audience: Technical buyers','duration: 15s','---',''];
 shots.forEach(([id,scene,title,sub],i)=>{
  write(source,'compositions/'+id+'.html',shot(id,title,sub,i));
  lines.push('## Frame '+(i+1)+' — '+title,'- scene_id: '+scene,'- shot_id: '+id,'- duration: 5s','- status: animated','- src: compositions/'+id+'.html','- route: motion_graphics','- transition_in: cut','- asset_ids: none','- claim_ids: none','','Test fixture only.','');
 });
 write(source,'STORYBOARD.md',lines.join('\n')+'\n');
 write(source,'brand.json',JSON.stringify({id:'fixture-brand',version:'1',primary:'#10233b'}));
 write(source,'director-project.json',JSON.stringify({schema_version:1,project_id:'audio-pilot',goal:'Verify local bilingual voice and sound assembly',brand:{id:'fixture-brand',version:'1',status:'approved',evidence:'Synthetic test only',snapshot:'brand.json'},assets:[],claims:[]},null,2));
 // Imported standard synthesized voice is deliberately not a real-person recording.
 run('espeak-ng',['-v','en-us','-s','155','-w',path.join(source,'assets/audio/import.wav'),'--stdin'],source,'imported-voice-fixture','Confirm the input.');
 // Original synthetic bed/effect. No copyrighted recordings.
 run('ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=196:sample_rate=48000:duration=15','-f','lavfi','-i','sine=frequency=294:sample_rate=48000:duration=15','-filter_complex','[0:a][1:a]amix=inputs=2:normalize=1,volume=0.5[a]','-map','[a]','-c:a','pcm_s16le',path.join(source,'assets/audio/bed.wav')],source,'music-fixture');
 run('ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=660:sample_rate=48000:duration=0.35','-af','afade=t=out:st=0.08:d=0.27','-c:a','pcm_s16le',path.join(source,'assets/audio/cue.wav')],source,'effect-fixture');
 const rights={rights:'approved',rights_evidence:'Standard offline synthetic voice or original synthetic audio fixture; test use only',consent_status:'tts_only'};
 const a={schema_version:1,project_id:'audio-pilot',voice_profiles:[
  {id:'en-standard',provider:'espeak-ng',voice_name:'en-us',language:'en-US',rate:155,...rights},
  {id:'zh-standard',provider:'espeak-ng',voice_name:'cmn',language:'zh-CN',rate:145,...rights},
  {id:'import-standard',provider:'local_file',voice_name:'espeak-ng en-us fixture',language:'en-US',...rights}
 ],segments:[
  {segment_id:'opening',scene_id:'scene-open',shot_id:'shot-open',voice_profile_id:'en-standard',offset_ms:350,text:'Review the operating conditions.',gain_db:-3},
  {segment_id:'explain',scene_id:'scene-explain',shot_id:'shot-explain',voice_profile_id:'zh-standard',offset_ms:350,text:'先核对运行条件。',gain_db:-3},
  {segment_id:'close',scene_id:'scene-close',shot_id:'shot-close',voice_profile_id:'import-standard',offset_ms:350,text:'Confirm the input.',transcript:'Confirm the input.',source:'Locally synthesized standard eSpeak fixture',source_path:'assets/audio/import.wav',gain_db:-3}
 ],sound:[
  {id:'bed',role:'music',source:'Original synthetic sine-bed fixture',source_path:'assets/audio/bed.wav',rights:'approved',rights_evidence:'Original synthetic fixture',offset_ms:0,duration_ms:15000,gain_db:-24,fade_in_ms:200,fade_out_ms:500},
  {id:'cue',role:'sfx',source:'Original synthetic cue fixture',source_path:'assets/audio/cue.wav',rights:'approved',rights_evidence:'Original synthetic fixture',shot_id:'shot-close',offset_ms:0,duration_ms:300,gain_db:-16,fade_out_ms:100}
 ]};
 write(source,'audio-plan.json',JSON.stringify(a,null,2));
 return a;
}
function validateOutputs(build){
 const m=json(path.join(build,'audio-manifest.json')),c=json(path.join(build,'caption-timeline.json')),s=json(path.join(build,'sound-manifest.json'));
 assert.equal(m.segments.length,3);assert.equal(c.captions.length,3);assert.equal(s.tracks.length,2);
 for(const v of m.segments){
  const caption=c.captions.find(a=>a.segment_id===v.segment_id);
  assert.equal(v.end_ms-v.start_ms,v.duration_ms);
  assert.equal(caption.start_ms,v.start_ms);assert.equal(caption.end_ms,v.end_ms);assert.equal(caption.text,v.transcript);
  assert.ok(v.render_safe);assert.ok(v.duration_ms>0);
 }
 assert.equal(verifyPrepared(build).status,'prepared_not_rendered');
 return m.segments.map(s=>({id:s.segment_id,lang:s.language,measured_ms:s.duration_ms,start_ms:s.start_ms,end_ms:s.end_ms}));
}
function render(build,label){
 const runHF=(cmd,...args)=>run(process.execPath,[runner,cmd,...args],build,label+'-'+cmd);
 runHF('check');runHF('snapshot');runHF('render','draft');
 const mp4=path.join(build,'draft.mp4');
 const p=JSON.parse(run('ffprobe',['-v','error','-show_streams','-show_format','-of','json',mp4],build,label+'-probe').stdout);
 assert.equal(p.streams.filter(s=>s.codec_type==='audio').length,1);const v=p.streams.find(s=>s.codec_type==='video');assert.equal(v.width,640);assert.equal(v.height,360);assert.ok(Math.abs(Number(p.format.duration)-15)<=0.1);
 run('ffmpeg',['-v','error','-xerror','-i',mp4,'-f','null','-'],build,label+'-decode');
 const levels=run('ffmpeg',['-hide_banner','-i',mp4,'-vn','-af','volumedetect','-f','null','-'],build,label+'-levels').stderr;
 const peak=Number(/max_volume:\s*(-?[\d.]+)\s*dB/.exec(levels)?.[1]),mean=Number(/mean_volume:\s*(-?[\d.]+)\s*dB/.exec(levels)?.[1]);
 assert.ok(Number.isFinite(peak)&&Number.isFinite(mean)&&peak<0&&mean>-50,'decoded mix must not be silent or reach 0 dBFS');
 const frames=[];
 for(const t of [1,6,11]){
  const f=path.join(root,label+'-frame-'+t+'.png');
  run('ffmpeg',['-v','error','-ss',String(t),'-i',mp4,'-frames:v','1',f],build,label+'-frame-'+t);frames.push(hash(f));
 }
 assert.equal(new Set(frames).size,3);
 return {duration:Number(p.format.duration),resolution:[v.width,v.height],audio:true,peak_dbfs:peak,mean_dbfs:mean,sha256:hash(mp4),visual_sample_count:3};
}
async function main(){
 const evidence={status:'failed'};
 try{
  const a=setup(),firstReceipt=await prepare(source,first,cache);
  assert.equal(firstReceipt.jobs.length,5);assert.equal(firstReceipt.jobs.filter(j=>j.cache_hit).length,0);
  evidence.original_segments=validateOutputs(first);
  console.log('C_AUDIO_PREPARED '+JSON.stringify({segments:evidence.original_segments,jobs:firstReceipt.jobs.length}));
  // Change one sentence only; no other inputs or source visual files change.
  a.segments[0].text='Check the operating conditions.';
  write(source,'audio-plan.json',JSON.stringify(a,null,2));
  const secondReceipt=await prepare(source,second,cache);
  evidence.revised_segments=validateOutputs(second);
  assert.equal(secondReceipt.jobs.filter(j=>j.cache_hit).length,4);
  assert.equal(secondReceipt.jobs.find(j=>j.id==='opening').cache_hit,false);
  assert.notEqual(firstReceipt.jobs.find(j=>j.id==='opening').sha256,secondReceipt.jobs.find(j=>j.id==='opening').sha256);
  for(const j of firstReceipt.jobs.filter(j=>j.id!=='opening'))assert.equal(j.sha256,secondReceipt.jobs.find(k=>k.id===j.id).sha256);
  for(const ref of Object.keys(firstReceipt.files).filter(p=>p.startsWith('compositions/')))assert.equal(firstReceipt.files[ref],secondReceipt.files[ref]);
  evidence.reuse={reused:4,regenerated:1,visuals_identical:true,original_untouched:verifyPrepared(first).status==='prepared_not_rendered'};
  console.log('C_REUSE_VERIFIED '+JSON.stringify(evidence.reuse));
  // Local file tampering must fail hash verification; restore the same bytes for later test.
  const target=path.join(second,'captions.srt'),old=fs.readFileSync(target);fs.appendFileSync(target,'\nchanged');
  assert.throws(()=>verifyPrepared(second),/changed/);fs.writeFileSync(target,old);verifyPrepared(second);
  // Actual too-short shot window rejects, rather than cutting or stretching audio.
  const saved=a.segments[0].offset_ms;a.segments[0].offset_ms=4900;write(source,'audio-plan.json',JSON.stringify(a,null,2));
  await assert.rejects(prepare(source,path.join(root,'blocked-overrun'),cache),/narration exceeds shot/);assert.equal(fs.existsSync(path.join(root,'blocked-overrun')),false);
  a.segments[0].offset_ms=saved;write(source,'audio-plan.json',JSON.stringify(a,null,2));
  const resumed=await prepare(source,path.join(root,'retry-build'),cache);
  assert.equal(resumed.jobs.filter(j=>j.cache_hit).length,5);
  evidence.retry={overrun_blocked:true,verified_local_jobs_reused:5,tamper_blocked:true};
  console.log('C_RETRY_VERIFIED '+JSON.stringify(evidence.retry));
  evidence.first_render=render(first,'first');
  evidence.revision_render=render(second,'revision');
  assert.notEqual(evidence.first_render.sha256,evidence.revision_render.sha256);
  evidence.status='render_verified';
  console.log('C_RENDER_VERIFIED '+JSON.stringify(evidence));
 }catch(e){evidence.blocker=e.message;console.error(e.message);process.exitCode=1;}
 finally{
  write(root,'audio-pilot-evidence.json',JSON.stringify(evidence,null,2)+'\n');
  // Test cache and all input audio are synthetic, but still omit private cache from CI artifact.
  fs.rmSync(cache,{recursive:true,force:true});
  console.log('C_EVIDENCE '+JSON.stringify(evidence));
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
