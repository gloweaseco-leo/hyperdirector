'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {evaluate,approvalOK,samplePlan,locate,dimensions}=require('../scripts/review-delivery.js');
const packet={kind:'final',video:{sha256:'video'},media:{duration_seconds:4,audio:{channels:2}},shots:[{shot_id:'shot-a',start_ms:0,end_ms:4000,src:'compositions/shot-a.html',frames:[{path:'frames/shot-a-01.png'}]}],warnings:[{id:'lint-1',code:'font_face_local_only',shot_id:null}],files:{'frames/shot-a-01.png':'hash','audio-mix.wav':'hash','captions.srt':'hash','director-context.json':'hash'}};
function review(){return {schema_version:1,packet_sha256:'packet',video_sha256:'video',reviewer:'TEST fixture',reviewer_kind:'human',watched_full_video:true,checked_declared_evidence:true,reviewed_at:'2026-12-07T00:00:00Z',dimensions:Object.fromEntries(dimensions.map(d=>[d,{status:'pass',observation:'Fixture observation only',evidence:[d==='audio_listening'?'audio-mix.wav':d==='captions_language'?'captions.srt':(d==='narrative_business'||d==='facts_rights')?'director-context.json':'frames/shot-a-01.png'],...(d==='audio_listening'?{listened_to_full_mix:true}:{})}])),shots:[{shot_id:'shot-a',status:'pass',observation:'Fixture observation',evidence:['frames/shot-a-01.png']}],warning_dispositions:[{id:'lint-1',decision:'accept',rationale:'Fixture only'}],issues:[]};}
test('all dimensions, shot and warning dispositions required; review is not owner approval',()=>{
 assert.equal(evaluate(packet,'packet',review()).status,'ready_for_owner_approval');
 const r=review();r.dimensions.audio_listening.listened_to_full_mix=false;assert.throws(()=>evaluate(packet,'packet',r),/listening/);
 const x=review();x.shots=[];assert.throws(()=>evaluate(packet,'packet',x),/cover every/);
 const y=review();y.warning_dispositions=[];assert.throws(()=>evaluate(packet,'packet',y),/cover every/);
});
test('stale video/packet review and draft delivery distinguish versions',()=>{
 assert.throws(()=>evaluate(packet,'another',review()),/stale/);
 assert.equal(evaluate({...packet,kind:'draft'},'packet',review()).status,'draft_review_passed');
 const r=review();r.dimensions.visual_motion_brand.status='pending';assert.equal(evaluate(packet,'packet',r).status,'review_blocked');
});
test('P0 cannot be waived; P1 creates scoped repair task; wrong shot time fails',()=>{
 const r=review(),i={id:'issue-1',shot_id:'shot-a',time_ms:1500,priority:'P0',status:'open',problem:'Wrong label',change:'Correct label',preserve:'All other content',evidence:['frames/shot-a-01.png']};
 r.issues=[i];assert.equal(evaluate(packet,'packet',r).repair_tasks[0].shot_id,'shot-a');
 i.status='accepted';i.rationale='fixture';assert.throws(()=>evaluate(packet,'packet',r),/P0 cannot/);
 i.priority='P1';i.status='open';assert.equal(evaluate(packet,'packet',r).status,'review_blocked');
 i.time_ms=4500;assert.throws(()=>evaluate(packet,'packet',r),/timestamp/);
});
test('final approval binds exact packet, video, review and fixture scope',()=>{
 const a={schema_version:1,decision:'approve',scope:'fixture',packet_sha256:'packet',video_sha256:'video',review_sha256:'review',approved_by:'TEST fixture',approved_at:'2026-12-07T00:00:00Z',authorization_ref:'synthetic test only'};
 assert.doesNotThrow(()=>approvalOK(a,packet,'packet','review',true));
 assert.throws(()=>approvalOK(a,packet,'packet','review',false),/scope/);
 assert.throws(()=>approvalOK(a,packet,'packet','other',true),/stale/);
});
test('frame evidence covers actual shot and caption time; locator favors source file',()=>{
 const s={fps:30,shots:[{shot_id:'shot-a',start_ms:0,end_ms:2000,duration_ms:2000,src:'compositions/shot-a.html'},{shot_id:'shot-b',start_ms:2000,end_ms:4000,duration_ms:2000,src:'compositions/shot-b.html'}]};
 const f=samplePlan(s,[{shot_id:'shot-b',start_ms:2100,end_ms:2500}]);assert.ok(f.some(x=>x.shot_id==='shot-b'&&x.time_ms===2300));
 assert.equal(locate({sourceFile:'/work/compositions/shot-b.html',time:0},'lint',s.shots),'shot-b');
 assert.equal(locate({time:2.1},'layout',s.shots),'shot-b');assert.equal(locate({time:0},'lint',s.shots),null);
});

test('fixture assessment is never ready for real owner approval; actual context and viewing required',()=>{
 const r=review();r.reviewer_kind='fixture';assert.equal(evaluate(packet,'packet',r).status,'fixture_ready_for_test_package');
 r.reviewer_kind='human';r.watched_full_video=false;assert.throws(()=>evaluate(packet,'packet',r),/viewing/);
 r.watched_full_video=true;r.checked_declared_evidence=false;assert.throws(()=>evaluate(packet,'packet',r),/fact\/rights/);
 r.checked_declared_evidence=true;r.dimensions.facts_rights.evidence=['frames/shot-a-01.png'];assert.throws(()=>evaluate(packet,'packet',r),/context evidence/);
});
