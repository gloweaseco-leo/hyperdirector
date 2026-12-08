'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {validatePlan,decorate,stamp,noOverlap}=require('../scripts/audio-director.js');
const plan={total_duration_ms:8000,frames:[{scene_id:'scene-a',shot_id:'shot-a',duration_ms:4000,start_ms:0,end_ms:4000},{scene_id:'scene-b',shot_id:'shot-b',duration_ms:4000,start_ms:4000,end_ms:8000}]},project={project_id:'demo'};
function valid(){return {schema_version:1,project_id:'demo',voice_profiles:[{id:'standard',provider:'espeak-ng',language:'en-US',voice_name:'en-us',rate:155,consent_status:'tts_only',rights:'approved',rights_evidence:'standard synthetic voice fixture'}],segments:[{segment_id:'s-a',scene_id:'scene-a',shot_id:'shot-a',voice_profile_id:'standard',offset_ms:250,text:'Check the input.',gain_db:-3}],sound:[]};}
test('standard voice with shot-relative offset is valid',()=>assert.equal(validatePlan(plan,project,valid()).segments.length,1));
test('pending/unknown consent, missing written consent and invalid rate fail closed',()=>{
 for(const patch of [{consent_status:'unknown'},{consent_status:'consent_obtained'},{rate:999},{rights:'pending'}]){const a=valid();Object.assign(a.voice_profiles[0],patch);assert.throws(()=>validatePlan(plan,project,a));}
});
test('invalid bindings and long narration reject before provider call',()=>{
 for(const patch of [{shot_id:'missing'},{scene_id:'scene-b'},{offset_ms:4000},{text:'字'.repeat(37)},{gain_db:3}]){const a=valid();Object.assign(a.segments[0],patch);assert.throws(()=>validatePlan(plan,project,a));}
});
test('local import requires transcript and provenance; credentials rejected',()=>{
 const a=valid();a.voice_profiles[0].provider='local_file';assert.throws(()=>validatePlan(plan,project,a),/transcript/);
 Object.assign(a.segments[0],{transcript:'Check the input.',source_path:'assets/audio/test.wav',source:'fixture'});assert.doesNotThrow(()=>validatePlan(plan,project,a));
 a.voice_profiles[0].api_key='test';assert.throws(()=>validatePlan(plan,project,a),/credential/);
});
test('sound needs authorization, explicit trim and valid timeline',()=>{
 const a=valid();a.sound=[{id:'music',role:'music',source:'fixture',source_path:'assets/audio/music.wav',rights:'approved',rights_evidence:'original fixture',offset_ms:0,duration_ms:8000,gain_db:-24,fade_out_ms:400}];
 assert.doesNotThrow(()=>validatePlan(plan,project,a));a.sound[0].duration_ms=8001;assert.throws(()=>validatePlan(plan,project,a),/beyond/);
});
test('subtitle/voice timing and overlapping narration gate',()=>{
 assert.equal(stamp(61234),'00:01:01,234');
 assert.throws(()=>noOverlap([{start_ms:0,end_ms:1000},{start_ms:999,end_ms:1200}],'voice'),/overlaps/);
 assert.doesNotThrow(()=>noOverlap([{start_ms:0,end_ms:1000},{start_ms:1000,end_ms:1200}],'voice'));
 const root='<html><head></head><body><div>\n</div>\n<script>window.__timelines={}</script></body></html>';
 const h=decorate(root,[{id:'s-a',local_path:'assets/audio/hd-s-a.wav',start_ms:250,end_ms:1250,track:2,gain_db:-6}],[{caption_id:'cap-s-a',start_ms:250,end_ms:1250,text:'Test < &'}],[640,360]);
 assert.match(h,/data-start="0.25" data-duration="1"/);assert.match(h,/Test &lt; &amp;/);assert.match(h,/data-track-kind="captions"/);
});

test('portable caption font is a declared approved dependency; caption has no nested timeline element',()=>{
 const a=valid();a.caption_font_asset_id='font-a';
 assert.throws(()=>validatePlan(plan,project,a),/licensed approved/);
 const p={...project,assets:[{id:'font-a',kind:'font',origin:'licensed',rights:'approved',license:'OFL',license_path:'assets/fonts/license.txt',path:'assets/fonts/caption.woff2'}]};
 const managed={...plan,frames:plan.frames.map(f=>({...f,asset_ids:['font-a']}))};
 assert.doesNotThrow(()=>validatePlan(managed,p,a));
 const root='<html><head></head><body><div>\n</div>\n<script>window.__timelines={}</script></body></html>';
 const h=decorate(root,[],[{caption_id:'cap-a',start_ms:100,end_ms:1100,text:'Verify'}],[640,360],'assets/fonts/caption.woff2');
 assert.match(h,/url\("assets\/fonts\/caption\.woff2"\)/);assert.doesNotMatch(h,/local\("Noto/);assert.doesNotMatch(h,/<p class="hd-cap-text"/);
});
