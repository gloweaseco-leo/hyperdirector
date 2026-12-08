'use strict';
// Integrity of managed B2/C builds; not authentication of an untrusted workspace.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {parsePlan}=require('./director-plan.js');
const must=(v,m)=>{if(!v)throw Error(m);};
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
function safeRef(ref){
 must(typeof ref==='string'&&ref.length>0&&!/[\\:#?%\x00-\x1f]/.test(ref)&&ref.split('/').every(p=>p&&p!=='.'&&p!=='..'&&!/[. ]$/.test(p)),'unsafe project-relative file: '+ref);
 return ref;
}
function inside(root,target){
 const rel=path.relative(root,target);return rel!==''&&!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep);
}
function local(root,ref){
 safeRef(ref);
 const target=path.join(root,ref),real=fs.realpathSync(target);
 must(inside(root,real)&&fs.statSync(real).isFile()&&fs.statSync(real).size>0,'not a contained nonempty file: '+ref);
 // Reject symlink aliases in managed output, even if they point within it.
 must(real===target,'managed file must not be a symlink: '+ref);
 return real;
}
function hashFile(file){
 const hash=crypto.createHash('sha256'),fd=fs.openSync(file,'r'),b=Buffer.alloc(1024*1024);
 try{for(let n;(n=fs.readSync(fd,b,0,b.length,null))>0;)hash.update(b.subarray(0,n));}finally{fs.closeSync(fd);}
 return hash.digest('hex');
}
function readJSON(root,ref){return JSON.parse(fs.readFileSync(local(root,ref),'utf8'));}
function verifiedFiles(root,files){
 must(obj(files),'file hash map required');
 const out=Object.create(null);
 for(const ref of Object.keys(files).sort()){
  must(hex(files[ref])&&hashFile(local(root,ref))===files[ref],'managed file changed: '+ref);
  out[ref]=files[ref];
 }
 return out;
}
function isManaged(root){return ['compile-receipt.json','audio-plan.json','audio-receipt.json'].some(ref=>fs.lstatSync(path.join(root,ref),{throwIfNoEntry:false}));}
function snapshotBuild(dir){
 const root=fs.realpathSync(dir),base=readJSON(root,'compile-receipt.json');
 must(base.status==='compiled_not_rendered'&&base.engine==='0.10.18'&&base.fps===30,'unsupported B2 compile receipt');
 const audio=['audio-plan.json','audio-receipt.json'].some(ref=>fs.lstatSync(path.join(root,ref),{throwIfNoEntry:false}));
 const current=audio?require('./audio-director.js').verifyPrepared(root):base;
 const files=verifiedFiles(root,current.files);
 const need=ref=>must(Object.hasOwn(files,ref),'missing managed file entry: '+ref);
 for(const ref of ['index.html','STORYBOARD.md','director-project.json','assets/gsap.min.js'])need(ref);
 const project=readJSON(root,'director-project.json'),plan=parsePlan(fs.readFileSync(local(root,'STORYBOARD.md'),'utf8'));
 const canvas=plan.globals.format.split('x').map(Number);
 must(JSON.stringify(base.canvas)===JSON.stringify(canvas)&&base.planned_duration_ms===plan.total_duration_ms,'receipt/plan timing or canvas mismatch');
 must(Array.isArray(base.shots)&&base.shots.length===plan.frames.length,'receipt/plan shot mismatch');
 need(project.brand.snapshot);
 for(let i=0;i<plan.frames.length;i++){
  const f=plan.frames[i],b=base.shots[i];
  must(f.shot_id===b.shot_id&&f.scene_id===b.scene_id&&f.src===b.src&&f.start_ms===b.start_ms&&f.end_ms===b.end_ms,'receipt/plan shot mismatch: '+f.shot_id);
  need(f.src);
  for(const id of f.asset_ids){
   const a=project.assets.find(a=>a.id===id);must(a,'missing declared asset '+id);need(a.path);if(a.kind==='font')need(a.license_path);
  }
 }
 if(audio){
  must(current.planned_duration_ms===plan.total_duration_ms&&current.project_id===project.project_id,'audio receipt/plan mismatch');
  for(const ref of ['audio-plan.json','audio-manifest.json','caption-timeline.json','sound-manifest.json','captions.srt','compile-receipt.json'])need(ref);
  for(const s of readJSON(root,'audio-manifest.json').segments)need(s.local_path);
  for(const s of readJSON(root,'sound-manifest.json').tracks)need(s.local_path);
  files['audio-receipt.json']=hashFile(local(root,'audio-receipt.json'));
 }
 files['compile-receipt.json']=hashFile(local(root,'compile-receipt.json'));
 const ordered=Object.fromEntries(Object.keys(files).sort().map(k=>[k,files[k]]));
 return {build_sha256:sha(JSON.stringify(ordered)),files:ordered,project_id:project.project_id,canvas,fps:30,duration_ms:plan.total_duration_ms,has_audio:audio,shots:plan.frames,globals:plan.globals};
}
function proofName(kind){must(kind==='draft'||kind==='final','render kind must be draft or final');return kind+'.render-proof.json';}
function recordRender(root,kind,snapshot,check){
 must(check?.ok===true&&check.browserSkipped===false&&check._meta?.version==='0.10.18','actual pinned browser check required');
 const current=snapshotBuild(root);
 must(current.build_sha256===snapshot.build_sha256,'build changed during render');
 const ref=kind+'.mp4',file=local(root,ref);
 const proof={schema_version:1,status:'rendered_not_reviewed',kind,engine:'0.10.18',build_sha256:current.build_sha256,video:{path:ref,sha256:hashFile(file),size_bytes:fs.statSync(file).size},check};
 fs.writeFileSync(path.join(root,proofName(kind)),JSON.stringify(proof,null,2)+'\n',{flag:'wx'});
 return proof;
}
function verifyRender(dir,kind){
 const root=fs.realpathSync(dir),snapshot=snapshotBuild(root),ref=proofName(kind),proof=readJSON(root,ref);
 must(proof.schema_version===1&&proof.status==='rendered_not_reviewed'&&proof.kind===kind&&proof.engine==='0.10.18'&&proof.build_sha256===snapshot.build_sha256,'stale or invalid render proof');
 must(proof.check?.ok===true&&proof.check.browserSkipped===false&&proof.check._meta?.version==='0.10.18','pinned full browser check not proven');
 const file=local(root,kind+'.mp4');
 must(proof.video?.path===kind+'.mp4'&&proof.video.sha256===hashFile(file)&&proof.video.size_bytes===fs.statSync(file).size,'rendered video changed');
 return {root,snapshot,proof,proof_sha256:hashFile(local(root,ref)),file};
}
module.exports={safeRef,inside,local,hashFile,readJSON,verifiedFiles,isManaged,snapshotBuild,proofName,recordRender,verifyRender,sha,must,hex};
