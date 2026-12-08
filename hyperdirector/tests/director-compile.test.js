'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parsePlan}=require('../scripts/director-plan.js');
const {reconcile,rootHTML}=require('../scripts/compile-director.js');
const text='---\nformat: 640x360\nmessage: Test\naudience: Buyer\n---\n\n## Frame 1 — Test\n- scene_id: scene_a\n- shot_id: shot_a\n- duration: 4s\n- status: animated\n- src: compositions/shot_a.html\n- route: motion_graphics\n- asset_ids: none\n- claim_ids: none\n\nNarrative.\n';
const plan=parsePlan(text);
function official(){return {globals:{format:'640x360'},warnings:[],frames:[{extra:{scene_id:'scene_a',shot_id:'shot_a'},src:'compositions/shot_a.html',status:'animated',durationSeconds:4}]};}
test('compiler root mounts stable shot and canonical duration',()=>{
 const h=rootHTML(plan,[640,360]);assert.match(h,/data-composition-id="shot_a" data-composition-src="compositions\/shot_a.html" data-start="0" data-duration="4"/);assert.match(h,/data-fps="30"/);assert.match(h,/window\.__timelines\["hd-main"\]/);
});
test('strict upstream reconciliation rejects mismatched identity, timing, warnings and non-cut transitions',()=>{
 assert.doesNotThrow(()=>reconcile(plan,official()));
 for(const patch of [{durationSeconds:5},{extra:{scene_id:'scene_a',shot_id:'wrong'}},{transitionIn:'crossfade'}]){const o=official();Object.assign(o.frames[0],patch);assert.throws(()=>reconcile(plan,o));}
 const o=official();o.warnings.push({message:'warning'});assert.throws(()=>reconcile(plan,o),/warnings/);
});
