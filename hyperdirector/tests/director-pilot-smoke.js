#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {compile}=require('../scripts/compile-director.js');
const {cliEnv}=require('../scripts/run-hyperframes.js');
const runner=path.resolve(__dirname,'../scripts/run-hyperframes.js');
const root=path.resolve(process.argv[2]||'');
if(!process.argv[2]||fs.existsSync(root))throw Error('fresh evidence path required');
fs.mkdirSync(root,{recursive:true});
const results=[];
const digest=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function command(exe,args,cwd,log){
 const r=spawnSync(exe,args,{cwd,env:cliEnv(),encoding:'utf8',timeout:240000,maxBuffer:32*1024*1024});
 fs.writeFileSync(path.join(root,log+'.stdout.log'),r.stdout||'');
 fs.writeFileSync(path.join(root,log+'.stderr.log'),r.stderr||'');
 console.log(JSON.stringify({step:log,exit:r.status,error:r.error?.message||null}));
 if(r.status!==0||r.error){
  if(log.endsWith('-check')){try{const p=JSON.parse(r.stdout);console.log('PILOT_CHECK_FINDINGS '+JSON.stringify({log,findings:Object.entries(p).flatMap(([k,v])=>Array.isArray(v?.findings)?v.findings.filter(f=>f.severity==='error').map(f=>({section:k,code:f.code,message:f.message,selector:f.selector})):[])}));}catch{}}
  throw Error(log+' failed: '+(r.stderr||r.stdout||r.error?.message||'').slice(-2200));
 }
 return r.stdout;
}
const run=(cwd,log,...args)=>command(process.execPath,[runner,...args],cwd,log);
function write(root,rel,data){const f=path.join(root,rel);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,data);}
function graphic(id,title,sub,accent,cn,variant){
 const font=cn?'PilotChinese':'Inter';
 const fontDef=cn?'@font-face{font-family:PilotChinese;src:local("Noto Sans CJK SC")}':'';
 const bar=id+'-bar';
 return '<template><style>'+fontDef+'#'+id+'{position:absolute;inset:0;background:#10233b;color:#fff;font-family:'+font+',sans-serif}#'+id+'-title{position:absolute;left:48px;top:56px;right:44px;font-size:38px;font-weight:700;line-height:1.35;margin:0}#'+id+'-sub{position:absolute;left:48px;top:160px;right:44px;font-size:23px;line-height:1.45;margin:0;color:#d7e7f1}#'+bar+'{position:absolute;left:48px;bottom:42px;width:544px;height:12px;background:'+accent+';transform-origin:left center}</style><div id="'+id+'" data-composition-id="'+id+'" data-width="640" data-height="360"><h1 id="'+id+'-title">'+title+'</h1><p id="'+id+'-sub">'+sub+'</p><div id="'+bar+'"></div></div><script>(()=>{const tl=gsap.timeline({paused:true});tl.fromTo("#'+bar+'",{scaleX:0.08},{scaleX:1,duration:4,ease:"none"},0);window.__timelines=window.__timelines||{};window.__timelines["'+id+'"]=tl;})();</script></template>';
}
function mediaShot(id,asset,kind,title){
 const tag=kind==='image'?'<img':'<video muted playsinline';
 const close=kind==='image'?'>':'></video>';
 return '<template><style>#'+id+'{position:absolute;inset:0;background:#10233b;color:white}#'+id+'-media{position:absolute;left:48px;top:20px;width:544px;height:260px;object-fit:contain}#'+id+'-label{position:absolute;left:48px;right:48px;bottom:24px;margin:0;font:700 22px Inter,sans-serif;text-align:center}</style><div id="'+id+'" data-composition-id="'+id+'" data-width="640" data-height="360" data-no-timeline="true">'+tag+' id="'+id+'-media" class="clip" src="../assets/'+asset+'" data-start="0" data-duration="4" data-track-index="1"'+close+'<p id="'+id+'-label">'+title+'</p></div></template>';
}
function buildPlan(dir,{projectId,message,audience,goal,shots,assets,claims}){
 fs.mkdirSync(dir);
 const lines=['---','format: 640x360','message: '+message,'audience: '+audience,'duration: '+shots.length*4+'s','---',''];
 shots.forEach((s,i)=>{
  const src='compositions/'+s.id+'.html';
  write(dir,src,s.html);
  lines.push('## Frame '+(i+1)+' — '+s.title,'- scene_id: '+s.scene,'- shot_id: '+s.id,'- duration: 4s','- status: animated','- src: '+src,'- route: '+s.route,'- transition_in: cut','- asset_ids: '+(s.assets||[]).join(', ').replace(/^$/,'none'),'- claim_ids: '+(s.claims||[]).join(', ').replace(/^$/,'none'),'','Director intention: '+s.title,'');
 });
 write(dir,'STORYBOARD.md',lines.join('\n')+'\n');
 write(dir,'brand.json',JSON.stringify({id:'pilot-brand',version:'1',primary:'#10233b',accent:'#64d8bd',note:'Synthetic design, not client branding'}));
 write(dir,'director-project.json',JSON.stringify({schema_version:1,project_id:projectId,goal,brand:{status:'approved',id:'pilot-brand',version:'1',evidence:'Internal synthetic fixture only',snapshot:'brand.json'},assets,claims},null,2));
}
async function pilot(name,setup,expectMedia){
 const source=path.join(root,name+'-source'),output=path.join(root,name+'-build');
 const result={name,status:'failed'};
 try{
  setup(source);
  const original=digest(path.join(source,'STORYBOARD.md'));
  const receipt=await compile(source,output);
  assert.equal(receipt.status,'compiled_not_rendered');
  assert.equal(receipt.shots.length,3);
  assert.equal(receipt.planned_duration_ms,12000);
  assert.equal(receipt.shots.filter(s=>s.used_media.length).length,expectMedia);
  assert.equal(digest(path.join(source,'STORYBOARD.md')),original);
  console.log('PILOT_COMPILE '+JSON.stringify({name,shots:receipt.shots.map(s=>({id:s.shot_id,route:s.route,start:s.start_ms,assets:s.used_media}))}));
  await assert.rejects(compile(source,output),/fresh destination/);
  run(output,name+'-check','check');
  run(output,name+'-snapshot','snapshot');
  run(output,name+'-timeline','timeline');
  run(output,name+'-render','render','draft');
  const movie=path.join(output,'draft.mp4');
  const p=JSON.parse(command('ffprobe',['-v','error','-show_streams','-show_format','-of','json',movie],output,name+'-probe'));
  const v=p.streams.find(s=>s.codec_type==='video');
  assert.ok(v);assert.equal(v.width,640);assert.equal(v.height,360);
  assert.ok(Math.abs(Number(p.format.duration)-12)<=0.1);
  command('ffmpeg',['-v','error','-xerror','-i',movie,'-f','null','-'],output,name+'-decode');
  const frames=[];
  for(const second of [2,6,10]){
   const f=path.join(root,name+'-frame-'+second+'.png');
   command('ffmpeg',['-v','error','-ss',String(second),'-i',movie,'-frames:v','1',f],output,name+'-frame-'+second);
   frames.push(digest(f));
  }
  assert.equal(new Set(frames).size,3,'three shots must decode to distinct sampled frames');
  Object.assign(result,{status:'render_verified',duration:Number(p.format.duration),width:v.width,height:v.height,distinctSampledFrames:3,sha256:digest(movie),creativeAcceptance:'not evaluated'});
  console.log('PILOT_RENDER_VERIFIED '+JSON.stringify(result));
 }catch(e){result.blocker=e.message;console.error(name+': '+e.message);process.exitCode=1;}
 results.push(result);
}
async function main(){
 await pilot('knowledge-zh',dir=>{
  const items=[
   ['knowledge-question','先理解流程','工具不是目的，先明确任务。'],
   ['knowledge-logic','输入 · 判断 · 执行','把复杂工作拆成可验证的步骤。'],
   ['knowledge-action','先验证，再扩展','用一个真实任务检验流程。']
  ];
  buildPlan(dir,{projectId:'knowledge-pilot',message:'流程先于工具',audience:'中文知识学习者',goal:'解释可验证流程',assets:[],claims:[],shots:items.map(([id,title,sub])=>({id,scene:'scene-'+id,title,route:'motion_graphics',html:graphic(id,title,sub,'#64d8bd',true)}))});
 },0);
 await pilot('industrial-en',dir=>{
  const specs=[
   {id:'industrial-question',scene:'scene-open',title:'Check operating conditions',route:'motion_graphics',html:graphic('industrial-question','Before sizing a system','Ask about flow, temperature and the operating environment.','#64d8bd',false)},
   {id:'industrial-diagram',scene:'scene-explain',title:'Process illustration',route:'engineering_media',assets:['diagram'],html:mediaShot('industrial-diagram','diagram.svg','image','Schematic only — not a customer installation')},
   {id:'industrial-motion',scene:'scene-explain',title:'Simulated flow demonstration',route:'source_media',assets:['flow'],html:mediaShot('industrial-motion','flow.mp4','video','Synthetic flow illustration — not actual footage')}
  ];
  buildPlan(dir,{projectId:'industrial-pilot',message:'Industrial buyer discussion',audience:'Industrial technical buyers',goal:'Explain the questions before selecting a system; no performance claims',shots:specs,assets:[{id:'diagram',kind:'image',origin:'engineering',rights:'approved',source:'Original synthetic SVG fixture',evidence:'Internal test fixture only',path:'assets/diagram.svg'},{id:'flow',kind:'video',origin:'synthetic',rights:'approved',source:'FFmpeg-generated synthetic flow',evidence:'Internal test fixture only',path:'assets/flow.mp4'}],claims:[]});
  write(dir,'assets/diagram.svg','<svg xmlns="http://www.w3.org/2000/svg" width="544" height="260" viewBox="0 0 544 260"><rect width="544" height="260" fill="#10233b"/><g stroke="#d7e7f1" stroke-width="5" fill="#25415c"><rect x="32" y="55" width="135" height="150" rx="18"/><rect x="376" y="55" width="135" height="150" rx="18"/></g><path d="M167 128H376" fill="none" stroke="#64d8bd" stroke-width="18"/><path d="M280 105L320 128 280 151Z" fill="#fff"/><circle cx="100" cy="130" r="26" fill="#64d8bd"/><circle cx="443" cy="130" r="26" fill="#64d8bd"/></svg>');
  command('ffmpeg',['-v','error','-f','lavfi','-i','color=c=0x10233b:s=544x260:d=4:r=30','-f','lavfi','-i','color=c=0x64d8bd:s=72x18:d=4:r=30','-filter_complex',"[0:v]drawbox=x=32:y=55:w=135:h=150:color=0x25415c:t=fill,drawbox=x=376:y=55:w=135:h=150:color=0x25415c:t=fill,drawbox=x=167:y=119:w=209:h=18:color=0x527b8b:t=fill[bg];[bg][1:v]overlay=x='167+34*t':y=119:shortest=1[v]",'-map','[v]','-t','4','-an','-c:v','libx264','-pix_fmt','yuv420p',path.join(dir,'assets/flow.mp4')],dir,'industrial-fixture-video');
 },2);
 fs.writeFileSync(path.join(root,'pilot-evidence.json'),JSON.stringify(results,null,2)+'\n');
 console.log('PILOT_EVIDENCE '+JSON.stringify(results));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
