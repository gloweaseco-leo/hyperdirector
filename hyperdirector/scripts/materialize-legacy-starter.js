#!/usr/bin/env node
'use strict';
// Explicit conversion of the three checked-in v0.1 starter sources only.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const {resolveEntry}=require('./run-hyperframes.js');
const configs={
 'tiktok-vertical-kit':{width:1080,height:1920,durations:[4,8,8,8,4]},
 'saas-demo-kit':{width:1920,height:1080,durations:[6,8,8,8,8,6]},
 'ai-knowledge-explainer-kit':{width:1080,height:1920,durations:[5,7,8,8,5]}
};
const must=(v,m)=>{if(!v)throw Error(m);};
function once(s,needle,replacement){
 must(s.split(needle).length===2,'expected exactly one starter anchor: '+needle);
 return s.replace(needle,replacement);
}
const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function convert(name,source,values){
 source=source.replace(/\r\n/g,'\n');
 must(Object.hasOwn(configs,name),'unknown starter family');
 const cfg=configs[name],total=cfg.durations.reduce((a,b)=>a+b,0),aspect=cfg.width>cfg.height?'16:9':'9:16';
 must(values&&typeof values==='object'&&!Array.isArray(values),'copy values object required');
 const required=[...new Set([...source.matchAll(/\{\{([a-z0-9_]+)\}\}/g)].map(m=>m[1]))];
 must(required.length>5&&Object.keys(values).length===required.length&&required.every(k=>typeof values[k]==='string'&&values[k].trim()&&values[k].length<=300),'supply every starter copy field exactly once, nonempty and max 300 chars');
 let html=once(source,'<div id="composition" data-aspect-ratio="'+aspect+'">','<div id="composition" data-composition-id="composition" data-start="0" data-duration="'+total+'" data-width="'+cfg.width+'" data-height="'+cfg.height+'" data-fps="30" data-aspect-ratio="'+aspect+'">');
 let start=0,index=0;
 html=html.replace(/<section id="(scene_\d\d)" class="scene" data-duration="(\d+)" data-transition="([^"]+)">/g,(all,id,d,transition)=>{
   must(id==='scene_'+String(index+1).padStart(2,'0')&&Number(d)===cfg.durations[index],'starter scene timing changed');
   const slot='<section id="'+id+'" class="scene clip" data-start="'+start+'" data-duration="'+d+'" data-track-index="1" data-transition="'+transition+'">';
   start+=Number(d);index++;return slot;
 });
 must(index===cfg.durations.length&&start===total,'unexpected starter structure');
 html=once(html,'<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js"></script>','<script src="assets/gsap.min.js"></script>');
 html=once(html,'window.__timelines = window.__timelines || [];','window.__timelines = window.__timelines || {};');
 html=once(html,'window.__timelines.push(tl);','tl.set({}, {}, '+total+');\n  window.__timelines["composition"] = tl;');
 // Preview play control is a historical direct-file-only path, not a renderer concern.
 const preview=/  if \(window\.location\.protocol === 'file:'\) \{[\s\S]*?\n  \}\n(?=<\/script>)/g;
 must([...html.matchAll(preview)].length===1,'preview anchor changed');
 html=html.replace(preview,'');
 // Portable local GSAP plus explicit local CJK font fallback (operator must provision font).
 html=html.replace(/--font-headline:\s*[^;]+;/,"--font-headline: 'Inter', 'HD Noto CJK', sans-serif;")
          .replace(/--font-body:\s*[^;]+;/,"--font-body: 'HD Noto CJK', 'Inter', sans-serif;");
 html=once(html,'  </style>',"    @font-face { font-family: 'HD Noto CJK'; src: local('Noto Sans CJK SC'); }\n  </style>");
 html=html.replace(/\{\{([a-z0-9_]+)\}\}/g,(_,key)=>esc(values[key]));
 must(!/\{\{[^{}]+\}\}/.test(html),'unresolved placeholder');
 return {html,duration:total,width:cfg.width,height:cfg.height,sceneCount:index,copyKeys:required};
}
function materialize(name,valuesFile,dest){
 must(Object.hasOwn(configs,name),'unknown starter family');
 const source=fs.readFileSync(path.join(__dirname,'../templates',name,'template.html'),'utf8');
 const values=JSON.parse(fs.readFileSync(valuesFile,'utf8')),result=convert(name,source,values);
 const out=path.resolve(dest);
 must(!fs.lstatSync(out,{throwIfNoEntry:false}),'destination exists');
 resolveEntry({cwd:fs.realpathSync(path.dirname(out))});
 const prefix=process.env.HYPERDIRECTOR_RUNTIME_DIR||path.join(os.homedir(),'.hyperdirector','runtime');
 const gsapDir=fs.realpathSync(path.join(prefix,'node_modules','gsap'));
 const manifest=JSON.parse(fs.readFileSync(path.join(gsapDir,'package.json'),'utf8'));
 must(manifest.name==='gsap'&&manifest.version==='3.12.5','GSAP 3.12.5 required in trusted runtime');
 const bytes=fs.readFileSync(path.join(gsapDir,'dist','gsap.min.js'));
 fs.mkdirSync(out);fs.mkdirSync(path.join(out,'assets'));
 fs.writeFileSync(path.join(out,'assets','gsap.min.js'),bytes,{flag:'wx'});
 fs.writeFileSync(path.join(out,'index.html'),result.html,{flag:'wx'});
 const record={status:'materialized_not_checked',family:name,duration:result.duration,width:result.width,height:result.height,sceneCount:result.sceneCount,sourceSha256:crypto.createHash('sha256').update(source).digest('hex'),notes:'Explicit known-starter migration, not arbitrary legacy project or creative acceptance.'};
 fs.writeFileSync(path.join(out,'legacy-migration.json'),JSON.stringify(record,null,2)+'\n',{flag:'wx'});
 return record;
}
if(require.main===module){
 try{const args=process.argv.slice(2);must(args.length===3,'Usage: materialize-legacy-starter.js FAMILY COPY_JSON NEW_DIRECTORY');console.log(JSON.stringify(materialize(...args),null,2));}catch(e){console.error('BLOCKED: '+e.message);process.exitCode=1;}
}
module.exports={convert,materialize,configs};
