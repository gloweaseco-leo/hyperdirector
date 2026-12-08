#!/usr/bin/env node
'use strict';
// D: review evidence from actual rendered media; no automatic creative/owner approval.
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const M=require('./managed-build.js');
const {safeRef,inside,local,hashFile,readJSON,verifiedFiles,verifyRender,sha,must}=M;
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const str=v=>typeof v==='string'&&v.trim().length>0;
const dimensions=['narrative_business','visual_motion_brand','facts_rights','audio_listening','captions_language'];
function fresh(dir,other){
 const dest=path.join(fs.realpathSync(path.dirname(path.resolve(dir))),path.basename(path.resolve(dir)));
 must(!fs.lstatSync(dest,{throwIfNoEntry:false})&&other.every(r=>dest!==r&&!inside(r,dest)&&!inside(dest,r)),'fresh independent destination required');
 return dest;
}
function command(exe,args,cwd){
 const r=spawnSync(exe,args,{cwd,encoding:'utf8',windowsHide:true,shell:false,timeout:300000,maxBuffer:16*1024*1024});
 if(r.error||r.status!==0)throw Error(exe+' failed: '+(r.error?.message||r.stderr||'').slice(-1200));
 return r;
}
function mediaProbe(file,s,cwd){
 const p=JSON.parse(command('ffprobe',['-v','error','-show_streams','-show_format','-of','json',file],cwd).stdout);
 const vs=p.streams.filter(v=>v.codec_type==='video'),as=p.streams.filter(v=>v.codec_type==='audio');
 must(vs.length===1&&as.length<=1,'unexpected video/audio stream count');
 const v=vs[0],a=as[0],duration=Number(p.format.duration);
 const [fn,fd]=String(v.avg_frame_rate).split('/').map(Number);
 must(v.width===s.canvas[0]&&v.height===s.canvas[1]&&v.codec_name==='h264'&&v.pix_fmt==='yuv420p','MP4 video format/canvas mismatch');
 must(Number.isFinite(duration)&&Math.abs(duration-s.duration_ms/1000)<=0.1&&Math.abs(fn/fd-s.fps)<0.001,'decoded duration/fps mismatch');
 if(s.has_audio)must(a&&a.codec_name==='aac'&&Number(a.sample_rate)===48000&&a.channels===2,'expected AAC stereo 48kHz audio');
 command('ffmpeg',['-v','error','-xerror','-i',file,'-map','0:v:0','-map','0:a?','-f','null','-'],cwd);
 let audio=null;
 if(a){
  const stderr=command('ffmpeg',['-hide_banner','-i',file,'-vn','-af','volumedetect','-f','null','-'],cwd).stderr;
  const metric=k=>Number(new RegExp(k+':\\s*(-?[\\d.]+)\\s*dB').exec(stderr)?.[1]);
  audio={codec:a.codec_name,channels:a.channels,sample_rate:Number(a.sample_rate),peak_dbfs:metric('max_volume'),mean_dbfs:metric('mean_volume')};
  if(s.has_audio)must(Number.isFinite(audio.peak_dbfs)&&audio.peak_dbfs<0&&Number.isFinite(audio.mean_dbfs)&&audio.mean_dbfs>-60,'expected mix is silent or reaches 0 dBFS');
 }
 return {width:v.width,height:v.height,fps:fn/fd,codec:v.codec_name,pixel_format:v.pix_fmt,duration_seconds:duration,audio,full_decode:true};
}
function locate(f,section,shots){
 const source=String(f.sourceFile||'').replace(/\\/g,'/');
 const selector=String(f.selector||'');
 const matches=shots.filter(s=>source===s.src||source.endsWith('/'+s.src)||selector===('#'+s.shot_id)||selector.startsWith('#'+s.shot_id+'-')||selector.startsWith('#'+s.shot_id+' '));
 if(matches.length===1)return matches[0].shot_id;
 if(section!=='lint'&&Number.isFinite(f.time)){
  const t=Math.round(f.time*1000);return shots.find(s=>s.start_ms<=t&&t<s.end_ms)?.shot_id||null;
 }
 return null;
}
function warnings(report,shots){
 const rows=[];
 for(const section of ['lint','runtime','layout','motion','contrast','craft','audio']){
  const block=report[section];
  must(block&&Array.isArray(block.findings)&&block.ok===true&&block.errorCount===0,'missing or failing browser section: '+section);
  must(block.truncated!==true,'truncated '+section+' report');
  for(const [i,f] of block.findings.entries()){
   must(f.severity!=='error','blocking check finding: '+f.code);
   if(f.severity==='warning')rows.push({id:section+'-'+(i+1),section,code:String(f.code),message:String(f.message),shot_id:locate(f,section,shots),time_ms:section==='lint'||!Number.isFinite(f.time)?null:Math.round(f.time*1000),fix_hint:f.fixHint||null});
  }
 }
 must(report.contrast.enabled===true&&report.layout.samples?.length>0&&report.craft.enabled===true,'full visual browser checks required');
 return rows;
}
function samplePlan(s,captions){
 must(s.shots.length<=60,'D pilot review limit: 60 shots');
 const step=1000/s.fps;
 const out=[];
 for(const f of s.shots){
  const end=f.end_ms-step;
  const times=[0.15,0.5,0.85].map(n=>Math.max(f.start_ms,Math.min(end,f.start_ms+n*f.duration_ms)));
  for(const c of captions.filter(c=>c.shot_id===f.shot_id))times.push(Math.max(f.start_ms,Math.min(end,(c.start_ms+c.end_ms)/2)));
  const uniq=[...new Set(times.map(t=>Math.max(0,Math.round(t))))].sort((a,b)=>a-b);
  for(const [i,time_ms] of uniq.entries())out.push({shot_id:f.shot_id,time_ms,path:'frames/'+f.shot_id+'-'+String(i+1).padStart(2,'0')+'.png'});
 }
 return out;
}
function write(dir,ref,data){safeRef(ref);const target=path.join(dir,ref);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,data,{flag:'wx'});return target;}
function jwrite(dir,ref,obj){return write(dir,ref,JSON.stringify(obj,null,2)+'\n');}
function template(packet,hash){
 return {schema_version:1,packet_sha256:hash,video_sha256:packet.video.sha256,reviewer:'',reviewer_kind:'pending',reviewed_at:'',watched_full_video:false,checked_declared_evidence:false,dimensions:Object.fromEntries(dimensions.map(d=>[d,{status:'pending',observation:'',evidence:[]}])) ,shots:packet.shots.map(s=>({shot_id:s.shot_id,status:'pending',observation:'',evidence:[]})),warning_dispositions:packet.warnings.map(w=>({id:w.id,decision:'pending',rationale:''})),issues:[]};
}
function collect(build,kind,reviewDir){
 const r=verifyRender(build,kind),{root,snapshot:s,proof}=r;
 const dest=fresh(reviewDir,[root]),w=warnings(proof.check,s.shots);
 const captions=s.has_audio?readJSON(root,'caption-timeline.json').captions:[];
 const samples=samplePlan(s,captions);
 const media=mediaProbe(r.file,s,root);
 fs.mkdirSync(dest);
 try{
  const files=Object.create(null);
  const add=(ref,actual)=>{files[ref]=hashFile(actual);};
  add('pre-render-check.json',jwrite(dest,'pre-render-check.json',proof.check));
  add('media-probe.json',jwrite(dest,'media-probe.json',media));
  const project=readJSON(root,'director-project.json');
  add('director-context.json',jwrite(dest,'director-context.json',{project_id:project.project_id,goal:project.goal,storyboard:fs.readFileSync(local(root,'STORYBOARD.md'),'utf8'),brand:project.brand,assets:project.assets,claims:project.claims,voice_profiles:s.has_audio?readJSON(root,'audio-plan.json').voice_profiles:[],limitations:'Declared project context; reviewer must inspect underlying real evidence, licenses and consent separately.'}));
  for(const f of samples){
   const target=path.join(dest,f.path);fs.mkdirSync(path.dirname(target),{recursive:true});
   command('ffmpeg',['-v','error','-ss',String(f.time_ms/1000),'-i',r.file,'-map','0:v:0','-frames:v','1',target],root);
   must(fs.statSync(target).size>0,'missing decoded review frame');add(f.path,target);
  }
  if(media.audio){
   const target=path.join(dest,'audio-mix.wav');
   command('ffmpeg',['-v','error','-i',r.file,'-map','0:a:0','-c:a','pcm_s16le',target],root);add('audio-mix.wav',target);
  }
  if(s.has_audio){add('captions.srt',write(dest,'captions.srt',fs.readFileSync(local(root,'captions.srt'))));}
  // Actual source and media must be unchanged after the evidence capture.
  const again=verifyRender(root,kind);
  must(again.proof_sha256===r.proof_sha256&&again.proof.video.sha256===proof.video.sha256,'source/render changed during evidence collection');
  const packet={schema_version:1,status:'technical_pass_review_pending',kind,project_id:s.project_id,build_sha256:s.build_sha256,render_proof_sha256:r.proof_sha256,video:proof.video,media,shots:s.shots.map(f=>({shot_id:f.shot_id,scene_id:f.scene_id,start_ms:f.start_ms,end_ms:f.end_ms,route:f.route,source:f.src,frames:samples.filter(v=>v.shot_id===f.shot_id).map(v=>({time_ms:v.time_ms,path:v.path}))})),warnings:w,files,limitations:['Decoded sample frames are not continuous-motion review','Audio metrics are not listening, pronunciation or true-peak mastering','Declared provenance is not verified truth or legal clearance','No model or human review has been fabricated']};
  const pf=jwrite(dest,'review-packet.json',packet);
  jwrite(dest,'review-template.json',template(packet,hashFile(pf)));
  const lines=['# Actual rendered-media review','', 'Status: technical checks passed; creative review and authorization pending.', '', 'Video: '+proof.video.path+' | SHA256 '+proof.video.sha256, 'Review the exact MP4 in its build directory from start to end; listen to audio-mix.wav if present.', '', '## Shots'];
  for(const shot of packet.shots){lines.push('### '+shot.shot_id+' ('+shot.start_ms+'–'+shot.end_ms+' ms)',...shot.frames.map(f=>'- ['+f.time_ms+' ms]('+f.path+')'));}
  lines.push('','## Browser warnings',...w.map(v=>'- '+v.id+' · '+v.code+' · '+(v.shot_id||'global')+' · '+v.message),'','## Required review','Narrative/business purpose; visual/motion/brand; factual/rights evidence; listening; captions/language. Record observation and evidence per dimension and shot. For a defect record priority, exact location, change and what must remain. P0 cannot be waived; open P1 blocks. Each technical warning needs an explicit disposition. Do not approve from metadata alone.');
  write(dest,'REVIEW.md',lines.join('\n')+'\n');
  return {packet_sha256:hashFile(pf),packet};
 }catch(e){try{jwrite(dest,'BLOCKED.json',{status:'blocked',reason:e.message});}catch{}throw e;}
}
function loadPacket(build,review){
 const dir=fs.realpathSync(review),packet=readJSON(dir,'review-packet.json'),r=verifyRender(build,packet.kind);
 must(packet.schema_version===1&&packet.status==='technical_pass_review_pending'&&packet.build_sha256===r.snapshot.build_sha256&&packet.render_proof_sha256===r.proof_sha256&&packet.video?.sha256===r.proof.video.sha256,'review packet no longer matches rendered build');
 verifiedFiles(dir,packet.files);
 return {dir,packet,r,packet_sha256:hashFile(local(dir,'review-packet.json'))};
}
function indexed(list,key,expected,label){
 must(Array.isArray(list)&&list.length===expected.length,label+' must cover every item once');
 const m=new Map();
 for(const x of list){must(obj(x)&&expected.includes(x[key])&&!m.has(x[key]),label+' unknown or duplicate item');m.set(x[key],x);}
 return m;
}
function evaluate(packet,packetHash,review){
 must(obj(review)&&review.schema_version===1&&review.packet_sha256===packetHash&&review.video_sha256===packet.video.sha256,'review is stale or for another video');
 must(str(review.reviewer)&&['human','agent','fixture'].includes(review.reviewer_kind)&&str(review.reviewed_at)&&Number.isFinite(Date.parse(review.reviewed_at)),'reviewer kind and date required');
 const evidence=new Set(Object.keys(packet.files)),blockers=[],repairs=[];
 const refs=(list,label,allowed=evidence)=>{
  must(Array.isArray(list)&&list.length>0&&list.every(ref=>allowed.has(ref)),label+' requires valid evidence reference');
 };
 must(obj(review.dimensions)&&Object.keys(review.dimensions).length===dimensions.length&&dimensions.every(k=>Object.hasOwn(review.dimensions,k)),'every review dimension required');
 for(const d of dimensions){
  const x=review.dimensions[d];must(obj(x)&&['pass','revise','pending','not_applicable'].includes(x.status),'invalid dimension '+d);
  if(x.status==='not_applicable')must((d==='audio_listening'&&!packet.media.audio)||(d==='captions_language'&&!Object.hasOwn(packet.files,'captions.srt')),'not applicable disallowed: '+d);
  if(['pass','not_applicable'].includes(x.status)){
   must(str(x.observation),'review observation required: '+d);
   if(x.status==='pass'){
    refs(x.evidence,d);
    if(d==='narrative_business'||d==='visual_motion_brand')must(review.watched_full_video===true,'full video viewing attestation required');
    if(d==='narrative_business'||d==='facts_rights')must(x.evidence.includes('director-context.json'),'director context evidence required: '+d);
    if(d==='facts_rights')must(review.checked_declared_evidence===true,'actual fact/rights evidence review attestation required');
    if(d==='audio_listening'&&packet.media.audio)must(x.evidence.includes('audio-mix.wav')&&x.listened_to_full_mix===true,'actual listening attestation required');
    if(d==='captions_language'&&Object.hasOwn(packet.files,'captions.srt'))must(x.evidence.includes('captions.srt'),'subtitle file must be reviewed');
   }
  }else blockers.push('dimension '+d+' '+x.status);
 }
 const shots=indexed(review.shots,'shot_id',packet.shots.map(s=>s.shot_id),'shot reviews');
 for(const s of packet.shots){
  const x=shots.get(s.shot_id);must(['pass','revise','pending'].includes(x.status),'invalid shot review');
  if(x.status==='pass'){must(str(x.observation),'shot observation required');refs(x.evidence,s.shot_id,new Set(s.frames.map(f=>f.path)));}
  else blockers.push('shot '+s.shot_id+' '+x.status);
 }
 const dispositions=indexed(review.warning_dispositions,'id',packet.warnings.map(w=>w.id),'warning dispositions');
 for(const w of packet.warnings){
  const x=dispositions.get(w.id);must(['accept','fix','pending'].includes(x.decision),'invalid warning decision');
  if(x.decision==='accept')must(str(x.rationale),'warning rationale required: '+w.id);
  else {blockers.push('warning '+w.id+' '+x.decision);if(x.decision==='fix')repairs.push({source:'browser',id:w.id,shot_id:w.shot_id,time_ms:w.time_ms,priority:'P1',problem:w.message,change:x.rationale||w.fix_hint||'Investigate warning',preserve:'Unrelated shots and approved facts/brand'});}
 }
 must(Array.isArray(review.issues),'issue list required');
 const issueIds=new Set();
 for(const i of review.issues){
  must(obj(i)&&str(i.id)&&!issueIds.has(i.id)&&['P0','P1','P2'].includes(i.priority)&&['open','accepted'].includes(i.status),'invalid or duplicate issue');
  issueIds.add(i.id);
  const s=i.shot_id===null?null:packet.shots.find(s=>s.shot_id===i.shot_id);
  must(i.shot_id===null||s,'unknown issue shot');
  must(Number.isInteger(i.time_ms)&&i.time_ms>=0&&i.time_ms<packet.media.duration_seconds*1000+0.1&&(!s||(i.time_ms>=s.start_ms&&i.time_ms<s.end_ms)),'issue timestamp outside shot/video');
  must(str(i.problem)&&str(i.change)&&str(i.preserve),'issue requires problem, exact change and preserve');
  refs(i.evidence,'issue '+i.id);
  if(s)must(i.evidence.some(ref=>s.frames.some(f=>f.path===ref)),'shot issue must reference that shot frame');
  must(i.priority!=='P0'||i.status==='open','P0 cannot be waived');
  if(i.status==='accepted')must(str(i.rationale),'accepted issue needs rationale');
  else {repairs.push({source:'review',...i});if(i.priority!=='P2')blockers.push(i.priority+' '+i.id);}
 }
 return {status:blockers.length?'review_blocked':review.reviewer_kind==='fixture'?(packet.kind==='final'?'fixture_ready_for_test_package':'fixture_draft_review_passed'):(packet.kind==='final'?'ready_for_owner_approval':'draft_review_passed'),blockers,repair_tasks:repairs,limitations:['Review and approval declarations are not identity authentication','No semantic or listening review is inferred from automated checks','Repairs require a new build/render and fresh review']};
}
function assess(build,reviewDir,decisions){
 const x=loadPacket(build,reviewDir);
 const review=JSON.parse(fs.readFileSync(decisions,'utf8'));
 return evaluate(x.packet,x.packet_sha256,review);
}
function approvalOK(approval,packet,packetHash,reviewHash,fixture){
 must(obj(approval)&&approval.schema_version===1&&approval.decision==='approve'&&approval.scope===(fixture?'fixture':'delivery'),'explicit approval scope required');
 must(approval.packet_sha256===packetHash&&approval.review_sha256===reviewHash&&approval.video_sha256===packet.video.sha256,'approval is stale or for another version');
 must(str(approval.approved_by)&&str(approval.approved_at)&&Number.isFinite(Date.parse(approval.approved_at))&&str(approval.authorization_ref),'owner authorization reference required');
}
function pack(build,reviewDir,decisions,authorization,dest,fixture=false){
 const x=loadPacket(build,reviewDir),reviewBytes=fs.readFileSync(decisions),approvalBytes=fs.readFileSync(authorization);
 const evaluation=evaluate(x.packet,x.packet_sha256,JSON.parse(reviewBytes.toString('utf8')));
 must(x.packet.kind==='final'&&evaluation.status===(fixture?'fixture_ready_for_test_package':'ready_for_owner_approval'),'final render and complete review in the requested scope required');
 approvalOK(JSON.parse(approvalBytes.toString('utf8')),x.packet,x.packet_sha256,sha(reviewBytes),fixture);
 const out=fresh(dest,[x.r.root,x.dir]);fs.mkdirSync(out);
 const files=Object.create(null);
 function copy(root,ref,to){
  const target=write(out,to,fs.readFileSync(local(root,ref)));files[to]=hashFile(target);
 }
 function put(ref,data){const f=write(out,ref,data);files[ref]=hashFile(f);}
 try{
  for(const ref of Object.keys(x.r.snapshot.files))copy(x.r.root,ref,'project/'+ref);
  copy(x.r.root,'final.mp4','final.mp4');
  copy(x.r.root,'final.render-proof.json','review/final.render-proof.json');
  copy(x.dir,'review-packet.json','review/review-packet.json');
  for(const ref of Object.keys(x.packet.files))copy(x.dir,ref,'review/'+ref);
  put('review/decisions.json',reviewBytes);put('review/owner-approval.json',approvalBytes);
  put('render-report.md',Buffer.from('# HyperDirector local delivery\n\n'+(fixture?'TEST FIXTURE ONLY — not a customer delivery.':'Approved local delivery package; not a publication.')+'\n\nVideo SHA256: '+x.packet.video.sha256+'\nBuild SHA256: '+x.packet.build_sha256+'\nActual duration: '+x.packet.media.duration_seconds+' s\nActual canvas: '+x.packet.media.width+'×'+x.packet.media.height+'\nFull decode: passed\nReview: '+evaluation.status+'\n\nSource: project/; evidence and declared approval: review/. This contains media and business context; review confidentiality before sharing. Local fonts/runtime may be needed to reproduce.\n'));
  // Detect source/evidence changes during copying, then bind the actual copied bytes.
  const again=loadPacket(build,reviewDir);
  must(again.packet_sha256===x.packet_sha256&&again.r.proof_sha256===x.r.proof_sha256,'review/build changed during packaging');
  must(files['final.mp4']===x.packet.video.sha256&&files['review/review-packet.json']===x.packet_sha256&&files['review/final.render-proof.json']===x.r.proof_sha256,'copied video/review proof hash mismatch');
  for(const [ref,h] of Object.entries(x.r.snapshot.files))must(files['project/'+ref]===h,'copied project changed');
  for(const [ref,h] of Object.entries(x.packet.files))must(files['review/'+ref]===h,'copied evidence changed');
  const receipt={schema_version:1,status:fixture?'fixture_package_only':'approved_local_package',video_sha256:x.packet.video.sha256,build_sha256:x.packet.build_sha256,packet_sha256:x.packet_sha256,files};
  jwrite(out,'delivery-receipt.json',receipt);return receipt;
 }catch(e){try{jwrite(out,'BLOCKED.json',{status:'blocked',reason:e.message});}catch{}throw e;}
}
function verifyPackage(dir){
 const root=fs.realpathSync(dir),r=readJSON(root,'delivery-receipt.json');
 must(r.schema_version===1&&['fixture_package_only','approved_local_package'].includes(r.status)&&r.files?.['final.mp4']===r.video_sha256,'invalid delivery receipt');
 for(const ref of ['project/index.html','project/STORYBOARD.md','project/director-project.json','project/compile-receipt.json','review/final.render-proof.json','review/review-packet.json','review/decisions.json','review/owner-approval.json','render-report.md'])must(Object.hasOwn(r.files,ref),'missing package file: '+ref);
 verifiedFiles(root,r.files);return r;
}
function impact(before,after){
 // Compare declared shot dependencies, not rendered-pixel equivalence.
 const a=fs.realpathSync(before),b=fs.realpathSync(after);
 function read(root){
  const s=M.snapshotBuild(root),p=readJSON(root,'director-project.json');
  const n=s.has_audio?readJSON(root,'audio-manifest.json').segments:[],c=s.has_audio?readJSON(root,'caption-timeline.json').captions:[],u=s.has_audio?readJSON(root,'sound-manifest.json').tracks:[];
  const globals=sha(JSON.stringify({canvas:s.canvas,globals:s.globals,goal:p.goal,brand:p.brand,brand_hash:s.files[p.brand.snapshot],gsap:s.files['assets/gsap.min.js']}));
  const sections=fs.readFileSync(local(root,'STORYBOARD.md'),'utf8').replace(/\r\n/g,'\n').split(/^## Frame [1-9]\d* — /m).slice(1);
  const audioPlan=s.has_audio?readJSON(root,'audio-plan.json'):null;
  const map=new Map();
  for(const [i,f] of s.shots.entries()){
   const assets=f.asset_ids.map(id=>{const a=p.assets.find(x=>x.id===id);return {...a,hash:s.files[a.path]};});
   const claims=f.claim_ids.map(id=>p.claims.find(x=>x.id===id));
   const audio=n.filter(x=>x.shot_id===f.shot_id).map(x=>({...x,hash:s.files[x.local_path]}));
   const captions=c.filter(x=>x.shot_id===f.shot_id);
   const sound=u.filter(x=>x.start_ms<f.end_ms&&x.end_ms>f.start_ms).map(x=>({...x,hash:s.files[x.local_path]}));
   const intents=audioPlan?audioPlan.segments.filter(x=>x.shot_id===f.shot_id).map(x=>({segment:x,profile:audioPlan.voice_profiles.find(v=>v.id===x.voice_profile_id)})):[];
   map.set(f.shot_id,sha(JSON.stringify({globals,frame:f,section:sections[i],source_hash:s.files[f.src],assets,claims,audio,captions,sound,intents})));
  }
  return {s,map};
 }
 const x=read(a),y=read(b),ids=[...new Set([...x.map.keys(),...y.map.keys()])];
 return {before:x.s.build_sha256,after:y.s.build_sha256,changed:ids.filter(k=>x.map.get(k)!==y.map.get(k)),unchanged_declared:ids.filter(k=>x.map.get(k)===y.map.get(k)),limitation:'Declared dependency impact only; final video must be rerendered and reviewed. Not proof of pixel equivalence or selective final rendering.'};
}
function main(args){
 const [cmd,...a]=args;let result;
 if(cmd==='collect'&&a.length===3)result=collect(...a);
 else if(cmd==='assess'&&a.length===3)result=assess(...a);
 else if(cmd==='impact'&&a.length===2)result=impact(...a);
 else if((cmd==='package'||cmd==='package-fixture')&&a.length===5)result=pack(...a,cmd==='package-fixture');
 else if(cmd==='verify-package'&&a.length===1)result=verifyPackage(a[0]);
 else throw Error('Usage: review-delivery.js collect BUILD draft|final REVIEW | assess BUILD REVIEW DECISIONS | impact BEFORE AFTER | package BUILD REVIEW DECISIONS APPROVAL NEW_OUTPUT | verify-package OUTPUT');
 console.log(JSON.stringify(result,null,2));if(result.status==='review_blocked')process.exitCode=1;
}
if(require.main===module){try{main(process.argv.slice(2));}catch(e){console.error('BLOCKED: '+e.message);process.exitCode=1;}}
module.exports={collect,assess,evaluate,approvalOK,pack,verifyPackage,impact,samplePlan,locate,warnings,mediaProbe,dimensions};
