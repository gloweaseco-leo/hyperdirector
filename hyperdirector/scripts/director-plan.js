#!/usr/bin/env node
'use strict';
// B1: small, strict authoring subset of upstream STORYBOARD.md; no new rendering engine.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const ID=/^[a-z][a-z0-9_-]{0,79}$/;
const ROUTES=['motion_graphics','source_media','generated_media','engineering_media'];
const KINDS=['image','video','audio','lottie','font'];
const ORIGINS=['client_supplied','licensed','generated','synthetic','engineering','legacy_unknown'];
const STATUS=['outline','built','animated'];
const must=(condition,message)=>{if(!condition) throw new Error(message);};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const string=v=>typeof v==='string'&&v.trim().length>0;
function id(v,label){must(typeof v==='string'&&ID.test(v),label+' invalid stable ID');return v;}
function safeRelative(v,label){
  must(string(v)&&!v.includes('\\')&&!v.includes('\0')&&!/[?#:]/.test(v)&&!v.startsWith('/')&&
    v.split('/').every(p=>p&&p!=='.'&&p!=='..'&&!/[. ]$/.test(p)),label+' must be a portable project-relative path');
  return v;
}
function inside(root,target){const p=path.relative(root,target);return p!==''&&!path.isAbsolute(p)&&p!=='..'&&!p.startsWith('..'+path.sep);}
function present(root,ref){
  try { const r=fs.realpathSync(root),f=fs.realpathSync(path.join(r,ref));return inside(r,f)&&fs.statSync(f).isFile()&&fs.statSync(f).size>0; }catch{return false;}
}
function duration(v,label){
  must(typeof v==='string'&&/^(?:0|[1-9]\d*)(?:\.\d{1,3})?s$/.test(v),label+' must use positive seconds, up to millisecond precision');
  const ms=Math.round(Number(v.slice(0,-1))*1000);
  must(Number.isSafeInteger(ms)&&ms>0&&ms<=300000,label+' out of range (0–300s)');
  return ms;
}
function list(v,label){
  must(string(v),label+' missing (use none for empty)');
  if(v==='none')return [];
  const a=v.split(',').map(s=>id(s.trim(),label));
  must(new Set(a).size===a.length,label+' duplicates');return a;
}
function parsePlan(text){
  must(typeof text==='string','storyboard text required');
  const lines=text.replace(/\r\n/g,'\n').split('\n');
  must(lines[0]==='---','frontmatter must start with ---');
  const end=lines.indexOf('---',1);must(end>1,'frontmatter closing --- missing');
  const globals=Object.create(null),frames=[];
  function assign(target,key,value,label){
    must(!Object.hasOwn(target,key),label+' duplicate '+key);
    must(string(value),label+' empty '+key);target[key]=value;
  }
  for(const line of lines.slice(1,end)){
    if(!line.trim())continue;
    const m=/^([a-z][a-z0-9_]*):[ \t]+(.+)$/.exec(line);must(m,'invalid frontmatter line');
    assign(globals,m[1],m[2].trim(),'frontmatter');
  }
  must(/^[1-9]\d{1,4}x[1-9]\d{1,4}$/.test(globals.format||''),'format required, e.g. 1920x1080');
  must(string(globals.message)&&string(globals.audience),'message and audience required');
  if(globals.duration!==undefined)duration(globals.duration,'advisory duration');
  let frame=null;
  for(const line of lines.slice(end+1)){
    const h=/^## Frame ([1-9]\d*) — (.+)$/.exec(line);
    if(h){
      must(Number(h[1])===frames.length+1,'Frame numbers must be sequential display positions');
      frame={title:h[2],meta:Object.create(null),narrative:[]};frames.push(frame);continue;
    }
    must(!/^#{1,6}\s/.test(line),'only ## Frame N — title headings are supported in managed plans');
    if(!frame){must(!line.trim(),'unexpected text before first frame');continue;}
    const m=/^[ \t]*[-*][ \t]+([A-Za-z_][\w-]*):[ \t]*(.+?)\s*$/.exec(line);
    if(m){must(m[1]===m[1].toLowerCase()&&!frame.narrative.some(s=>s.trim()),'metadata must be lower-case and precede narrative');assign(frame.meta,m[1],m[2].trim(),'frame');}
    else {must(!/^[ \t]*[-*][ \t]+[\w-]+:/.test(line),'malformed metadata');frame.narrative.push(line);}
  }
  must(frames.length>0&&frames.length<=200,'expected 1–200 frames');
  const seenShots=new Set(),closedScenes=new Set();let previous=null,offset=0;
  const parsed=frames.map(f=>{
    const m=f.meta,sceneId=id(m.scene_id,'scene_id'),shotId=id(m.shot_id,'shot_id');
    must(!seenShots.has(shotId),'duplicate shot_id: '+shotId);seenShots.add(shotId);
    if(sceneId!==previous){if(previous!==null)closedScenes.add(previous);must(!closedScenes.has(sceneId),'scene shots must be contiguous: '+sceneId);previous=sceneId;}
    must(STATUS.includes(m.status),'invalid status for '+shotId);
    must(ROUTES.includes(m.route),'invalid route for '+shotId);
    const ms=duration(m.duration,shotId);
    if(m.src!==undefined){safeRelative(m.src,'src');must(m.src.startsWith('compositions/')&&m.src.endsWith('.html'),'src must point to a compositions/*.html file');}
    must(m.status==='outline'||string(m.src),'built/animated shot needs src: '+shotId);
    const start=offset;offset+=ms;
    must(offset<=300000,'planned film exceeds 300s in B1');
    return {title:f.title,scene_id:sceneId,shot_id:shotId,start_ms:start,duration_ms:ms,end_ms:offset,route:m.route,status:m.status,src:m.src,asset_ids:list(m.asset_ids,'asset_ids'),claim_ids:list(m.claim_ids,'claim_ids')};
  });
  return {globals,frames:parsed,total_duration_ms:offset};
}
function indexed(items,label,validate){
  must(Array.isArray(items),label+' must be an array');const map=new Map();
  for(const item of items){must(object(item),label+' entry must be an object');const key=id(item.id,label+' id');must(!map.has(key),label+' duplicate '+key);validate(item);map.set(key,item);}
  return map;
}
function validate(root,text,project,{ready=false}={}){
  const plan=parsePlan(text);
  must(object(project)&&project.schema_version===1,'director-project schema_version 1 required');
  id(project.project_id,'project_id');must(string(project.goal),'goal required');
  must(object(project.brand)&&['pending','approved'].includes(project.brand.status),'brand status required');
  const brand=project.brand;
  if(brand.snapshot!==undefined)safeRelative(brand.snapshot,'brand snapshot');
  if(brand.status==='approved')must(string(brand.id)&&string(brand.version)&&string(brand.evidence)&&string(brand.snapshot),'approved brand requires id/version/evidence/snapshot');
  const assets=indexed(project.assets,'assets',a=>{
    must(KINDS.includes(a.kind)&&ORIGINS.includes(a.origin),'invalid asset kind/origin: '+a.id);
    must(['pending','approved','restricted'].includes(a.rights),'invalid asset rights: '+a.id);
    if(a.path!==undefined)safeRelative(a.path,'asset path');
    if(a.kind==='font'&&a.rights==='approved'){
      must(a.origin==='licensed'&&string(a.license)&&string(a.license_path),'approved font requires license and local license evidence: '+a.id);
      safeRelative(a.license_path,'font license path');
      must(a.path?.startsWith('assets/fonts/')&&/\.woff2$/i.test(a.path)&&a.license_path.startsWith('assets/fonts/'),'font must be local WOFF2 with license in assets/fonts/');
    }
    if(a.rights==='approved')must(a.origin!=='legacy_unknown'&&string(a.source)&&string(a.evidence)&&string(a.path),'approved asset requires known origin/source/evidence/path: '+a.id);
  });
  const claims=indexed(project.claims,'claims',c=>{
    must(string(c.text)&&['pending','approved'].includes(c.status),'invalid claim: '+c.id);
    if(c.status==='approved')must(string(c.source)&&string(c.evidence),'approved claim needs source and evidence: '+c.id);
  });
  const blockers=[];
  if(brand.status!=='approved'||!present(root,brand.snapshot))blockers.push('brand snapshot not approved or missing');
  for(const f of plan.frames){
    for(const key of f.asset_ids){
      const a=assets.get(key);must(a,'dangling asset_id '+key+' in '+f.shot_id);
      if(a.rights!=='approved'||!present(root,a.path))blockers.push(f.shot_id+': asset not approved or missing: '+key);
      if(a.kind==='font'&&a.rights==='approved'&&!present(root,a.license_path))blockers.push(f.shot_id+': font license file missing: '+key);
    }
    for(const key of f.claim_ids){
      const c=claims.get(key);must(c,'dangling claim_id '+key+' in '+f.shot_id);
      if(c.status!=='approved')blockers.push(f.shot_id+': claim awaiting review: '+key);
    }
    if(f.route!=='motion_graphics'&&!f.asset_ids.some(key=>['image','video'].includes(assets.get(key).kind)))blockers.push(f.shot_id+': selected route has no visual asset');
    if(f.status!=='animated'||!f.src||!present(root,f.src))blockers.push(f.shot_id+': animated composition source not ready');
  }
  return {valid:true,ready_for_engine_check:blockers.length===0,requested_ready:ready,blockers,planned_duration_ms:plan.total_duration_ms,frames:plan.frames};
}
const hash=s=>crypto.createHash('sha256').update(s).digest('hex').slice(0,20);
function oneLine(v,fallback=''){return string(v)?v.replace(/\s+/g,' ').trim():fallback;}
function exportLegacy(brief,sb){
  must(object(brief)&&object(sb)&&Array.isArray(sb.scenes)&&sb.scenes.length>=2,'legacy brief and storyboard required');
  must(string(brief.title)&&string(brief.goal)&&brief.title===sb.title,'legacy title/goal inconsistent');
  must(brief.aspect_ratio===sb.aspect_ratio&&brief.template===sb.template,'legacy brief/storyboard mismatch');
  const formats={'9:16':'1080x1920','16:9':'1920x1080','1:1':'1080x1080'};
  must(formats[sb.aspect_ratio],'unsupported legacy aspect ratio');
  must(Number.isFinite(brief.duration_seconds)&&Number.isFinite(sb.total_duration),'legacy duration missing');
  const assets=new Map(),seen=new Set(),parts=[];
  let total=0;
  sb.scenes.forEach((s,i)=>{
    must(object(s),'legacy scene object required');id(s.id,'legacy scene');must(!seen.has(s.id),'duplicate legacy scene ID');seen.add(s.id);
    must(Number.isFinite(s.duration)&&s.duration>0&&Math.abs(s.duration*1000-Math.round(s.duration*1000))<1e-6,'legacy scene duration invalid');
    const ms=Math.round(s.duration*1000);duration(String(ms/1000)+'s','legacy duration');total+=ms;
    const refs=[];
    must(s.assets===undefined||Array.isArray(s.assets),'legacy assets must be an array');
    for(const a of s.assets||[]){
      must(object(a)&&['image','video','audio','lottie'].includes(a.type),'unsupported legacy asset kind');safeRelative(a.path,'legacy asset');
      const key='asset-'+hash(a.type+'\0'+a.path);
      if(!assets.has(key))assets.set(key,{id:key,kind:a.type,origin:'legacy_unknown',rights:'pending',legacy_ref:a.path});
      if(!refs.includes(key))refs.push(key);
    }
    const shot=s.id+'-shot-01';id(shot,'generated legacy shot ID');
    const route=refs.some(k=>['image','video'].includes(assets.get(k).kind))?'source_media':'motion_graphics';
    parts.push(['## Frame '+(i+1)+' — '+oneLine(s.headline,s.id),'- scene_id: '+s.id,'- shot_id: '+shot,'- duration: '+(ms/1000)+'s','- status: outline','- route: '+route,'- asset_ids: '+(refs.join(', ')||'none'),'- claim_ids: none','- legacy_transition: '+oneLine(s.transition,'none'),'','Visual: '+oneLine(s.visual,'not specified'),'Caption: '+oneLine(s.caption,'not specified'),'Purpose: '+oneLine(s.purpose,'not specified'),''].join('\n'));
  });
  must(total<=300000&&Math.abs(total/1000-sb.total_duration)<=0.5&&Math.abs(total/1000-brief.duration_seconds)<=0.5,'legacy duration mismatch');
  const text=['---','format: '+formats[sb.aspect_ratio],'message: '+oneLine(brief.title),'audience: '+oneLine(brief.audience,'Not specified; confirm before production'),'duration: '+(total/1000)+'s','---','',...parts].join('\n')+'\n';
  const project={schema_version:1,project_id:'legacy-'+hash(brief.title),goal:oneLine(brief.goal),brand:{status:'pending'},assets:[...assets.values()],claims:[],migration:{mode:'outline_only',legacy_template:sb.template,notes:'One legacy scene becomes one provisional shot. Source media, voice/captions, brand, edits and actual HTML are not migrated or approved. Captions are not assumed to be narration; transitions are not converted. Original files remain authoritative for legacy projects.'}};
  parsePlan(text);return {text,project};
}
function readJson(file){return JSON.parse(fs.readFileSync(file,'utf8'));}
function importLegacy(source,dest){
  const src=fs.realpathSync(source),out=path.resolve(dest),parent=fs.realpathSync(path.dirname(out));
  const target=path.join(parent,path.basename(out));
  must(!fs.existsSync(target)&&!fs.lstatSync(target,{throwIfNoEntry:false}),'destination already exists');
  must(target!==src&&!inside(src,target),'destination must be outside original project');
  const {text,project}=exportLegacy(readJson(path.join(src,'brief.json')),readJson(path.join(src,'storyboard.json')));
  validate(parent,text,project);
  fs.mkdirSync(target);
  try{
    fs.writeFileSync(path.join(target,'STORYBOARD.md'),text,{flag:'wx'});
    fs.writeFileSync(path.join(target,'director-project.json'),JSON.stringify(project,null,2)+'\n',{flag:'wx'});
  }catch(e){throw new Error('Partial new outline; inspect destination without overwriting original: '+e.message);}
  return target;
}
function main(args){
  const [command,root,option]=args;
  if(command==='import-legacy'&&args.length===3){console.log('DRAFT_OUTLINE '+importLegacy(root,option));return;}
  if(command==='validate'&&(args.length===2||(args.length===3&&option==='--ready'))){
    const r=validate(root,fs.readFileSync(path.join(root,'STORYBOARD.md'),'utf8'),readJson(path.join(root,'director-project.json')),{ready:option==='--ready'});
    console.log(JSON.stringify(r,null,2));if(r.requested_ready&&!r.ready_for_engine_check)process.exitCode=1;return;
  }
  throw new Error('Usage: director-plan.js validate PROJECT [--ready] | import-legacy SOURCE NEW_DIRECTORY');
}
if(require.main===module){try{main(process.argv.slice(2));}catch(e){console.error('BLOCKED: '+e.message);process.exitCode=1;}}
module.exports={parsePlan,validate,exportLegacy,importLegacy};
