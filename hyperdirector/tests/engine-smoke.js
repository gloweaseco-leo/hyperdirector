#!/usr/bin/env node
'use strict';
// Real-engine test using exclusively synthetic fixtures and a separately provisioned CLI.
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const assert = require('node:assert/strict');
const pack = path.resolve(__dirname,'..');
const runner = path.join(pack,'scripts/run-hyperframes.js');
const {resolveEntry,cliEnv} = require(runner);
const root = path.resolve(process.argv[2] || '');
const prefix = process.env.HYPERDIRECTOR_RUNTIME_DIR;
if (!process.argv[2] || !prefix || fs.existsSync(root)) throw new Error('Need a fresh evidence directory and trusted runtime prefix');
fs.mkdirSync(root,{recursive:true});
const report = {fixture:'synthetic only',engine:'0.10.18',steps:[],legacy:[]};
function exec(cmd,args,cwd,label,{optional=false,timeout=180000}={}) {
  const res=spawnSync(cmd,args,{cwd,env:cliEnv(),encoding:'utf8',shell:false,timeout,maxBuffer:32*1024*1024});
  fs.writeFileSync(path.join(root,label+'.stdout.log'),res.stdout||'');
  fs.writeFileSync(path.join(root,label+'.stderr.log'),res.stderr||'');
  const row={label,exit:res.status,error:res.error?.message||null};
  report.steps.push(row);
  console.log(JSON.stringify(row));
  if (!optional && (res.error||res.status!==0)) throw new Error(label+' failed; see evidence logs');
  return res;
}
function run(project,label,...args) {return exec(process.execPath,[runner,...args],project,label);}
function raw(project,label,...args) {return exec(process.execPath,[resolveEntry({cwd:project}),...args],project,label,{optional:true});}
try {
  const project=path.join(root,'smoke');
  fs.cpSync(path.join(__dirname,'fixtures','engine-smoke'),project,{recursive:true});
  fs.mkdirSync(path.join(project,'assets'));
  fs.copyFileSync(path.join(prefix,'node_modules','gsap','dist','gsap.min.js'),path.join(project,'assets','gsap.min.js'));
  exec('ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=4','-c:a','pcm_s16le',path.join(project,'assets','tone.wav')],project,'fixture-audio');
  // Explicit browser provisioning is permitted only in this isolated CI job.
  exec(process.execPath,[resolveEntry({cwd:project}),'browser','ensure'],project,'browser-provision',{timeout:240000});
  run(project,'doctor','doctor');
  run(project,'lint','lint');
  run(project,'check','check');
  run(project,'timeline','timeline');
  run(project,'snapshot','snapshot');
  run(project,'render','render','draft');
  const video=path.join(project,'draft.mp4');
  const probe=JSON.parse(exec('ffprobe',['-v','error','-show_streams','-show_format','-of','json',video],project,'ffprobe').stdout);
  const visual=probe.streams.find(s=>s.codec_type==='video');
  const audio=probe.streams.find(s=>s.codec_type==='audio');
  assert.ok(visual&&audio,'video and audio streams required');
  assert.equal(visual.width,640);assert.equal(visual.height,360);
  assert.ok(Math.abs(Number(probe.format.duration)-4)<=0.1,'duration must match fixture');
  exec('ffmpeg',['-v','error','-xerror','-i',video,'-f','null','-'],project,'decode');
  // Verify actual decoded motion: sample early and late frames, compare their hashes.
  const hashes=[];
  for(const t of ['0.5','3.5']){
    const file=path.join(root,'frame-'+t+'.png');
    exec('ffmpeg',['-v','error','-ss',t,'-i',video,'-frames:v','1',file],project,'frame-'+t);
    hashes.push(require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex'));
  }
  assert.notEqual(hashes[0],hashes[1],'decoded frames must change');
  report.decoded={width:visual.width,height:visual.height,duration:Number(probe.format.duration),audio:true,framesDiffer:true};
  console.log('REAL_RENDER_VERIFIED '+JSON.stringify(report.decoded));
} catch(e) {report.blocker=e.message;process.exitCode=1;}
finally {
  // Original templates are unmodified diagnostic inputs. No placeholder or lint override.
  for(const name of ['tiktok-vertical-kit','saas-demo-kit','ai-knowledge-explainer-kit']){
    try {
      const dir=path.join(root,'legacy-'+name);fs.mkdirSync(dir);
      const src=fs.readFileSync(path.join(pack,'templates',name,'template.html'),'utf8');
      fs.writeFileSync(path.join(dir,'index.html'),src);
      const result=raw(dir,'legacy-'+name,'lint','--json');
      report.legacy.push({template:name,lintExit:result.status,structuralRoot:/data-composition-id\s*=/.test(src),arrayTimeline:/__timelines\.push\(/.test(src)});
    }catch(e){report.legacy.push({template:name,error:e.message});}
  }
  fs.writeFileSync(path.join(root,'evidence.json'),JSON.stringify(report,null,2)+'\n');
  console.log('ENGINE_EVIDENCE '+JSON.stringify(report));
}
