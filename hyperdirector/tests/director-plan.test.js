'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const d=require('../scripts/director-plan.js');
const header='---\nformat: 1920x1080\nmessage: Product evidence\naudience: Engineers\n---\n\n';
function frame(n,shot,scene='scene_a',extra={}){
  const v={scene_id:scene,shot_id:shot,duration:'4s',status:'outline',route:'motion_graphics',asset_ids:'none',claim_ids:'none',...extra};
  return '## Frame '+n+' — '+shot+'\n'+Object.entries(v).map(([k,val])=>'- '+k+': '+val).join('\n')+'\n\nNarrative text.\n\n';
}
function meta(){return {schema_version:1,project_id:'demo',goal:'Explain',brand:{status:'pending'},assets:[],claims:[]};}
function temp(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hd-plan-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir;}
test('stable shot IDs survive reorder; offsets follow canonical markdown',()=>{
  const a=d.parsePlan(header+frame(1,'shot_a')+frame(2,'shot_b','scene_a',{duration:'1.25s'}));
  const b=d.parsePlan(header+frame(1,'shot_b','scene_a',{duration:'1.25s'})+frame(2,'shot_a'));
  assert.equal(a.frames[0].shot_id,b.frames[1].shot_id);assert.equal(b.frames[1].start_ms,1250);assert.equal(a.total_duration_ms,b.total_duration_ms);
});
test('reject duplicate identities, ambiguous timing and inconsistent frame numbering',()=>{
  assert.throws(()=>d.parsePlan(header+frame(1,'shot_a')+frame(2,'shot_a')),/duplicate shot/);
  assert.throws(()=>d.parsePlan(header+frame(1,'shot_a','scene_a',{duration:'4 frames'})),/positive seconds/);
  assert.throws(()=>d.parsePlan(header+frame(2,'shot_a')),/sequential/);
  assert.throws(()=>d.parsePlan(header+frame(1,'a','scene_a')+frame(2,'b','scene_b')+frame(3,'c','scene_a')),/contiguous/);
});
test('draft plan validates but pending brand and assets block readiness',t=>{
  const dir=temp(t),p=meta();
  p.assets.push({id:'asset_a',kind:'video',origin:'client_supplied',rights:'pending'});
  const plan=header+frame(1,'shot_a','scene_a',{asset_ids:'asset_a',route:'source_media'});
  const result=d.validate(dir,plan,p,{ready:true});
  assert.equal(result.valid,true);assert.equal(result.ready_for_engine_check,false);assert.match(result.blockers.join(' '),/asset not approved/);
});
test('dangling asset and claim references fail plan validation',t=>{
  const dir=temp(t);
  assert.throws(()=>d.validate(dir,header+frame(1,'shot_a','scene_a',{asset_ids:'asset_unknown'}),meta()),/dangling asset/);
  assert.throws(()=>d.validate(dir,header+frame(1,'shot_a','scene_a',{claim_ids:'claim_unknown'}),meta()),/dangling claim/);
});
test('asset path traversal and false approval rejected',t=>{
  const dir=temp(t),p=meta();
  p.assets.push({id:'a',kind:'image',origin:'client_supplied',rights:'approved',path:'../bad.png'});
  assert.throws(()=>d.validate(dir,header+frame(1,'shot_a'),p),/relative path/);
  p.assets[0].path='assets/a.png';assert.throws(()=>d.validate(dir,header+frame(1,'shot_a'),p),/source\/evidence/);
});
test('only complete declared approvals and actual local files permit engine-check readiness',t=>{
  const dir=temp(t),p=meta();
  fs.mkdirSync(path.join(dir,'assets'));fs.mkdirSync(path.join(dir,'compositions'));
  fs.writeFileSync(path.join(dir,'assets','a.png'),'fixture only');fs.writeFileSync(path.join(dir,'compositions','a.html'),'fixture only');fs.writeFileSync(path.join(dir,'brand.json'),'{}');
  p.brand={status:'approved',id:'brand',version:'1',evidence:'fixture-review',snapshot:'brand.json'};
  p.assets=[{id:'a',kind:'image',origin:'synthetic',rights:'approved',source:'test',evidence:'fixture-review',path:'assets/a.png'}];
  p.claims=[{id:'claim_a',text:'Test claim',status:'approved',source:'test',evidence:'fixture-review'}];
  const plan=header+frame(1,'shot_a','scene_a',{route:'source_media',asset_ids:'a',claim_ids:'claim_a',status:'animated',src:'compositions/a.html'});
  assert.equal(d.validate(dir,plan,p,{ready:true}).ready_for_engine_check,true);
  fs.rmSync(path.join(dir,'assets','a.png'));assert.equal(d.validate(dir,plan,p,{ready:true}).ready_for_engine_check,false);
});
test('legacy outline import is non-destructive and does not grant rights or manufacture narration',t=>{
  const dir=temp(t),src=path.join(dir,'old'),dest=path.join(dir,'new');fs.mkdirSync(src);
  const brief={title:'Demo',goal:'Explain',aspect_ratio:'9:16',duration_seconds:12,template:'tiktok-vertical-kit'};
  const sb={title:'Demo',aspect_ratio:'9:16',total_duration:12,template:brief.template,scenes:[{id:'scene_01',duration:6,headline:'First',caption:'A',assets:[{type:'image',path:'assets/logo.png'}]},{id:'scene_02',duration:6,headline:'Next',caption:'B',assets:[{type:'image',path:'assets/logo.png'}]}]};
  const original=JSON.stringify(sb);fs.writeFileSync(path.join(src,'brief.json'),JSON.stringify(brief));fs.writeFileSync(path.join(src,'storyboard.json'),original);
  assert.throws(()=>d.importLegacy(src,path.join(src,'child')),/outside/);
  d.importLegacy(src,dest);assert.equal(fs.readFileSync(path.join(src,'storyboard.json'),'utf8'),original);
  const p=JSON.parse(fs.readFileSync(path.join(dest,'director-project.json'),'utf8')),text=fs.readFileSync(path.join(dest,'STORYBOARD.md'),'utf8');
  assert.equal(p.assets.length,1);assert.equal(p.assets[0].rights,'pending');assert.equal(p.brand.status,'pending');assert.equal(d.parsePlan(text).frames[0].shot_id,'scene_01-shot-01');assert.equal(text.includes('voiceover:'),false);
  assert.throws(()=>d.importLegacy(src,dest),/already exists/);
});
