#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const D=require('../scripts/review-delivery.js');
const M=require('../scripts/managed-build.js');
const {cliEnv}=require('../scripts/run-hyperframes.js');
const runner=path.resolve(__dirname,'../scripts/run-hyperframes.js');
const cRoot=path.resolve(process.argv[2]||''),root=path.resolve(process.argv[3]||'');
if(!process.argv[2]||!process.argv[3]||fs.existsSync(root))throw Error('C evidence and fresh D evidence directory required');
fs.mkdirSync(root,{recursive:true});
const first=path.join(cRoot,'first-build'),revision=path.join(cRoot,'revision-build');
const evidence={status:'failed',fixture_only:true};
const save=(name,data)=>{const f=path.join(root,name);fs.writeFileSync(f,JSON.stringify(data,null,2)+'\n');return f;};
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const hash=M.hashFile;
function syntheticDecisions(dir){
 const template=read(path.join(dir,'review-template.json')),packet=read(path.join(dir,'review-packet.json'));
 // Explicitly synthetic declarations to exercise the state machine only.
 // This is NOT a real creative, listening, rights or owner assessment.
 template.reviewer='CI TEST FIXTURE — simulated decision, not actual review';
 template.reviewed_at='2026-12-07T00:00:00Z';
 template.reviewer_kind='fixture';template.watched_full_video=true;template.checked_declared_evidence=true;
 const firstFrame=packet.shots[0].frames[0].path;
 for(const d of D.dimensions){
  const ref=d==='audio_listening'?'audio-mix.wav':d==='captions_language'?'captions.srt':(d==='narrative_business'||d==='facts_rights')?'director-context.json':firstFrame;
  if(!Object.hasOwn(packet.files,ref))template.dimensions[d]={status:'not_applicable',observation:'CI simulation only',evidence:[]};
  else template.dimensions[d]={status:'pass',observation:'CI SIMULATED TEST ONLY; no actual creative/listening approval',evidence:[ref],...(d==='audio_listening'?{listened_to_full_mix:true}:{})};
 }
 for(const row of template.shots){row.status='pass';row.observation='CI simulated shot decision only';row.evidence=[packet.shots.find(s=>s.shot_id===row.shot_id).frames[0].path];}
 for(const row of template.warning_dispositions){row.decision='accept';row.rationale='CI simulation only; not a production warning waiver';}
 return template;
}
function fixtureApproval(packetDir,decisions){
 const packet=read(path.join(packetDir,'review-packet.json'));
 return {schema_version:1,decision:'approve',scope:'fixture',packet_sha256:hash(path.join(packetDir,'review-packet.json')),review_sha256:hash(decisions),video_sha256:packet.video.sha256,approved_by:'CI TEST HARNESS ONLY',approved_at:'2026-12-07T00:00:00Z',authorization_ref:'Synthetic fixture packaging test; not an owner/customer approval'};
}
function renderFinal(){
 const r=spawnSync(process.execPath,[runner,'render','final'],{cwd:revision,env:cliEnv(),encoding:'utf8',timeout:240000,maxBuffer:32*1024*1024});
 fs.writeFileSync(path.join(root,'fixture-final-render.stdout.log'),r.stdout||'');fs.writeFileSync(path.join(root,'fixture-final-render.stderr.log'),r.stderr||'');
 if(r.error||r.status!==0)throw Error('fixture final render failed: '+(r.stderr||r.error?.message||'').slice(-1400));
}
try{
 const oldReview=path.join(root,'first-draft-review'),newReview=path.join(root,'revision-draft-review');
 const a=D.collect(first,'draft',oldReview),b=D.collect(revision,'draft',newReview);
 evidence.draft_packets={first:{sha256:a.packet_sha256,frames:a.packet.shots.reduce((n,s)=>n+s.frames.length,0),warnings:a.packet.warnings.length,media:a.packet.media},revision:{sha256:b.packet_sha256,frames:b.packet.shots.reduce((n,s)=>n+s.frames.length,0),warnings:b.packet.warnings.length,media:b.packet.media}};
 const delta=D.impact(first,revision);save('declared-impact.json',delta);
 assert.deepEqual(delta.changed,['shot-open']);assert.deepEqual(delta.unchanged_declared,['shot-explain','shot-close']);evidence.impact=delta;
 const old=syntheticDecisions(oldReview),oldFile=save('fixture-old-decisions.json',old);
 assert.equal(D.assess(first,oldReview,oldFile).status,'fixture_draft_review_passed');
 assert.throws(()=>D.assess(revision,newReview,oldFile),/stale/);
 assert.throws(()=>D.assess(revision,oldReview,oldFile),/no longer matches/);
 const beforeApproval=save('fixture-draft-approval.json',fixtureApproval(oldReview,oldFile));
 assert.throws(()=>D.pack(first,oldReview,oldFile,beforeApproval,path.join(root,'must-not-package-draft'),true),/final render/);
 const p0=syntheticDecisions(newReview);p0.issues=[{id:'fixture-defect',shot_id:'shot-open',time_ms:1500,priority:'P0',status:'open',problem:'Simulated inaccurate opening label',change:'Correct only opening label',preserve:'Unrelated shots and audio',evidence:[b.packet.shots[0].frames[0].path]}];
 const defects=save('fixture-open-defect.json',p0);
 const blocked=D.assess(revision,newReview,defects);assert.equal(blocked.status,'review_blocked');assert.equal(blocked.repair_tasks[0].shot_id,'shot-open');save('repair-tasks.json',blocked);
 p0.issues[0].status='accepted';p0.issues[0].rationale='not permitted';assert.throws(()=>D.evaluate(b.packet,b.packet_sha256,p0),/P0 cannot/);
 // Actual source, movie and review evidence changes must fail verification.
 const changes=[
  [path.join(revision,'captions.srt'),()=>M.verifyRender(revision,'draft')],
  [path.join(revision,'draft.mp4'),()=>M.verifyRender(revision,'draft')],
  [path.join(newReview,b.packet.shots[0].frames[0].path),()=>D.assess(revision,newReview,save('fixture-current-decisions.json',syntheticDecisions(newReview)))]
 ];
 for(const [f,verify] of changes){
  const bytes=fs.readFileSync(f);fs.appendFileSync(f,'changed');
  try{assert.throws(verify,/changed/);}finally{fs.writeFileSync(f,bytes);}
 }
 evidence.gates={stale_review_blocked:true,draft_package_blocked:true,p0_waiver_blocked:true,repair_localized:true,source_video_evidence_tamper_blocked:true};
 console.log('D_GATES_VERIFIED '+JSON.stringify(evidence.gates));
 renderFinal();
 const finalDir=path.join(root,'final-review'),final=D.collect(revision,'final',finalDir);
 const dFile=save('fixture-final-decisions.json',syntheticDecisions(finalDir));
 const auth=fixtureApproval(finalDir,dFile),authFile=save('fixture-final-approval.json',auth);
 assert.throws(()=>D.pack(revision,finalDir,dFile,authFile,path.join(root,'must-not-real-deliver'),false),/scope|fixture|requested scope/);
 const wrong=save('fixture-stale-approval.json',{...auth,review_sha256:'wrong'});
 assert.throws(()=>D.pack(revision,finalDir,dFile,wrong,path.join(root,'must-not-stale-deliver'),true),/stale/);
 const bundle=path.join(root,'fixture-delivery');
 const receipt=D.pack(revision,finalDir,dFile,authFile,bundle,true);
 assert.equal(receipt.status,'fixture_package_only');
 assert.equal(D.verifyPackage(bundle).video_sha256,final.packet.video.sha256);
 assert.ok(Object.hasOwn(receipt.files,'project/compositions/shot-open.html'));
 const movie=path.join(bundle,'final.mp4'),bytes=fs.readFileSync(movie);fs.appendFileSync(movie,'changed');
 try{assert.throws(()=>D.verifyPackage(bundle),/changed/);}finally{fs.writeFileSync(movie,bytes);}
 D.verifyPackage(bundle);
 evidence.final={status:'fixture_package_only',sha256:receipt.video_sha256,media:final.packet.media,files:Object.keys(receipt.files).length,review_frames:final.packet.shots.reduce((n,s)=>n+s.frames.length,0),warnings:final.packet.warnings.length,stale_approval_blocked:true,fixture_not_real_delivery:true,package_tamper_blocked:true};
 evidence.status='technical_and_fixture_gate_verified';
 console.log('D_DELIVERY_VERIFIED '+JSON.stringify(evidence));
}catch(e){evidence.blocker=e.message;console.error(e.stack);process.exitCode=1;}
finally{save('d-review-evidence.json',evidence);console.log('D_EVIDENCE '+JSON.stringify(evidence));}
