#!/usr/bin/env node
'use strict';
// B2: assemble independently authored HyperFrames shots; no video generation API.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const {pathToFileURL}=require('node:url');
const {createRequire}=require('node:module');
const {parsePlan,validate}=require('./director-plan.js');
const {resolveEntry}=require('./run-hyperframes.js');
const versions={core:'0.10.18',gsap:'3.12.5',linkedom:'0.18.12'};
const must=(v,m)=>{if(!v)throw Error(m);};
const sha=v=>crypto.createHash('sha256').update(v).digest('hex');
function inside(root,target){const rel=path.relative(root,target);return rel!==''&&!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep);}
function localFile(root,ref){
  must(typeof ref==='string'&&ref.split('/').every(s=>s&&s!=='.'&&s!=='..')&&!/[\\:#?]/.test(ref),'unsafe path: '+ref);
  const file=fs.realpathSync(path.join(root,ref));
  must(inside(root,file)&&fs.statSync(file).isFile()&&fs.statSync(file).size>0,'not a contained nonempty file: '+ref);
  return fs.readFileSync(file);
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sec=ms=>String(ms/1000);
async function loadTools(root){
  resolveEntry({cwd:root});
  const prefix=fs.realpathSync(process.env.HYPERDIRECTOR_RUNTIME_DIR||path.join(os.homedir(),'.hyperdirector','runtime'));
  const pkg=(name,version)=>{
    const dir=fs.realpathSync(path.join(prefix,'node_modules',name));
    must(!inside(root,dir)&&dir!==root,'tool must be outside project');
    const m=JSON.parse(fs.readFileSync(path.join(dir,'package.json'),'utf8'));
    must(m.name===name&&m.version===version,'trusted package mismatch: '+name+' '+version);
    return dir;
  };
  const core=pkg('@hyperframes/core',versions.core),gsap=pkg('gsap',versions.gsap),dom=pkg('linkedom',versions.linkedom);
  const parser=await import(pathToFileURL(path.join(core,'dist/storyboard/index.js')).href);
  const req=createRequire(path.join(prefix,'package.json'));
  const domEntry=fs.realpathSync(req.resolve('linkedom'));
  must(inside(dom,domEntry),'linkedom entry not in trusted package');
  return {parseStoryboard:parser.parseStoryboard,parseHTML:req(domEntry).parseHTML,gsap:fs.readFileSync(path.join(gsap,'dist','gsap.min.js'))};
}
function reconcile(plan,official){
  must(official&&Array.isArray(official.warnings)&&official.warnings.length===0,'upstream storyboard parser warnings');
  must(official.globals.format===plan.globals.format&&official.frames.length===plan.frames.length,'upstream plan shape mismatch');
  plan.frames.forEach((f,i)=>{
    const o=official.frames[i];
    must(o.extra.scene_id===f.scene_id&&o.extra.shot_id===f.shot_id&&o.src===f.src&&o.status===f.status&&Math.round(o.durationSeconds*1000)===f.duration_ms,'upstream shot mismatch '+f.shot_id);
    must(!o.transitionIn||o.transitionIn==='cut','B2 compiler supports hard cuts only: '+f.shot_id);
  });
}
function inspectShot(html,frame,assets,dimensions,parseHTML){
  const doc=parseHTML(html).document;
  const templates=doc.querySelectorAll('template');
  must(templates.length===1,'one template required: '+frame.shot_id);
  const content=templates[0].content;
  const roots=content.querySelectorAll('[data-composition-id]');
  must(roots.length===1,'one shot root, no nested compositions: '+frame.shot_id);
  const el=roots[0];
  must(el.id===frame.shot_id&&el.getAttribute('data-composition-id')===frame.shot_id,'shot root ID mismatch: '+frame.shot_id);
  must(el.getAttribute('data-width')===String(dimensions[0])&&el.getAttribute('data-height')===String(dimensions[1]),'shot canvas mismatch: '+frame.shot_id);
  must(!el.hasAttribute('data-start')&&!el.hasAttribute('data-duration'),'shot root timing is set by host: '+frame.shot_id);
  const ids=new Set();
  for(const node of content.querySelectorAll('[id]')){
    const id=node.id;must(id===frame.shot_id||id.startsWith(frame.shot_id+'-'),'shot child ID must be namespaced: '+id);
    must(!ids.has(id),'duplicate ID: '+id);ids.add(id);
  }
  must(!content.querySelector('script[src],iframe,object,embed,source,audio,link,base,[data-composition-src]'),'unsupported external or nested content: '+frame.shot_id);
  const allowed=new Map(frame.asset_ids.map(k=>[assets.get(k).path,assets.get(k)]));
  const used=new Set();
  for(const node of content.querySelectorAll('img,video')){
    const src=node.getAttribute('src');
    must(typeof src==='string'&&src&&!/[\\:#?]/.test(src)&&!src.startsWith('/'),'media must have a local relative src');
    const ref=path.posix.normalize(path.posix.join(path.posix.dirname(frame.src),src));
    const a=allowed.get(ref);
    must(a&&a.kind===(node.tagName.toLowerCase()==='img'?'image':'video'),'undeclared or mismatched shot media: '+ref);
    if(a.kind==='video')must(node.hasAttribute('muted'),'B2 video must be muted; audio is C scope');
    used.add(ref);
  }
  if(frame.route!=='motion_graphics')must(used.size>0,'non-graphics shot must mount declared image/video: '+frame.shot_id);
  // Local font faces are explicit licensed dependencies; historical local() faces remain supported.
  const fontUsed=new Set();
  for(const style of content.querySelectorAll('style')){
    for(const face of style.textContent.matchAll(/@font-face\s*\{([^{}]*)\}/gi)){
      for(const m of face[1].matchAll(/url\(\s*(['"]?)([^)'"\s]+)\1\s*\)/gi)){
        const src=m[2];must(!/[\\:#?%]/.test(src)&&!src.startsWith('/'),'font must be a relative local source');
        const ref=path.posix.normalize(path.posix.join(path.posix.dirname(frame.src),src));
        must(allowed.get(ref)?.kind==='font','undeclared font source: '+ref);fontUsed.add(ref);
      }
    }
  }
  for(const a of allowed.values())if(a.kind==='font')must(fontUsed.has(a.path),'declared font not referenced in shot '+frame.shot_id);
  // B2 only checks explicit image/video src attributes, not arbitrary inline JS/CSS or authenticity.
  return [...used];
}
function rootHTML(plan,dimensions){
  const [w,h]=dimensions;
  const hosts=plan.frames.map(f=>'  <div id="'+esc(f.shot_id)+'" data-composition-id="'+esc(f.shot_id)+'" data-composition-src="'+esc(f.src)+'" data-start="'+sec(f.start_ms)+'" data-duration="'+sec(f.duration_ms)+'" data-track-index="1" data-width="'+w+'" data-height="'+h+'"></div>').join('\n');
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><style>html,body{margin:0;overflow:hidden;width:'+w+'px;height:'+h+'px}#hd-main{position:relative;width:'+w+'px;height:'+h+'px;overflow:hidden;background:#101820}#hd-main>[data-composition-src]{position:absolute;inset:0}</style><script src="assets/gsap.min.js"></script></head><body>\n<div id="hd-main" data-composition-id="hd-main" data-start="0" data-duration="'+sec(plan.total_duration_ms)+'" data-width="'+w+'" data-height="'+h+'" data-fps="30">\n'+hosts+'\n</div>\n<script>window.__timelines=window.__timelines||{};window.__timelines["hd-main"]=gsap.timeline({paused:true}).set({}, {}, '+sec(plan.total_duration_ms)+');</script></body></html>\n';
}
async function compile(source,dest,injected){
  const root=fs.realpathSync(source);
  const out=path.join(fs.realpathSync(path.dirname(path.resolve(dest))),path.basename(path.resolve(dest)));
  must(root!==out&&!inside(root,out)&&!fs.lstatSync(out,{throwIfNoEntry:false}),'fresh destination outside source required');
  const text=localFile(root,'STORYBOARD.md').toString('utf8'),json=localFile(root,'director-project.json');
  const project=JSON.parse(json.toString('utf8')),plan=parsePlan(text),ready=validate(root,text,project,{ready:true});
  must(ready.ready_for_engine_check,'director plan blocked: '+ready.blockers.join('; '));
  const tools=injected||await loadTools(root);
  reconcile(plan,tools.parseStoryboard(text));
  const dimensions=plan.globals.format.split('x').map(Number);
  must(dimensions.every(n=>n>=320&&n<=3840&&n%2===0),'B2 requires even canvas dimensions 320–3840');
  must(plan.frames.every(f=>f.shot_id!=='hd-main'),'reserved root ID');
  const assets=new Map(project.assets.map(a=>[a.id,a]));
  const refs=new Map(),seen=new Set();
  const entries=new Map([['STORYBOARD.md',Buffer.from(text)],['director-project.json',json],['assets/gsap.min.js',tools.gsap]]);
  function add(ref,data){if(entries.has(ref))must(entries.get(ref).equals(data),'conflicting output path: '+ref);else entries.set(ref,data);}
  add(project.brand.snapshot,localFile(root,project.brand.snapshot));
  for(const frame of plan.frames){
    must(!seen.has(frame.src),'B2 requires distinct shot source: '+frame.src);seen.add(frame.src);
    const html=localFile(root,frame.src);add(frame.src,html);
    const used=inspectShot(html.toString('utf8'),frame,assets,dimensions,tools.parseHTML);
    for(const key of frame.asset_ids){const a=assets.get(key);must(a.path.startsWith('assets/'),'B2 assets must be in assets/');must(a.path!=='assets/gsap.min.js','reserved runtime asset');must(['image','video','font'].includes(a.kind),'B2 supports image/video/licensed WOFF2 only');const bytes=localFile(root,a.path);if(a.kind==='font'){must(bytes.subarray(0,4).toString('ascii')==='wOF2','invalid WOFF2 header');add(a.license_path,localFile(root,a.license_path));}add(a.path,bytes);}
    refs.set(frame.shot_id,used);
  }
  must(!entries.has('index.html')&&!entries.has('compile-receipt.json'),'reserved generated output paths');
  entries.set('index.html',Buffer.from(rootHTML(plan,dimensions)));
  const receipt={status:'compiled_not_rendered',engine:'0.10.18',fps:30,canvas:dimensions,planned_duration_ms:plan.total_duration_ms,shots:plan.frames.map(f=>({...f,used_media:refs.get(f.shot_id)})),files:Object.fromEntries([...entries].map(([p,b])=>[p,sha(b)])),limitations:['Declared approvals only','Trusted authored HTML only; not a security sandbox','No audio generation, transitions beyond hard cuts, or creative acceptance']};
  entries.set('compile-receipt.json',Buffer.from(JSON.stringify(receipt,null,2)+'\n'));
  fs.mkdirSync(out);
  try{for(const [ref,data] of entries){const target=path.join(out,ref);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,data,{flag:'wx'});}}catch(e){throw Error('Partial isolated build; inspect and discard before retry: '+e.message);}
  return receipt;
}
if(require.main===module){
  const args=process.argv.slice(2);
  if(args.length!==2){console.error('Usage: compile-director.js SOURCE NEW_OUTPUT');process.exitCode=1;}
  else compile(...args).then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error('BLOCKED: '+e.message);process.exitCode=1;});
}
module.exports={compile,reconcile,rootHTML,inspectShot,loadTools};
