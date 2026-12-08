'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {materialize,configs}=require('../scripts/materialize-legacy-starter.js');
const runner=path.resolve(__dirname,'../scripts/run-hyperframes.js');
const root=path.resolve(process.argv[2]||'');
if(!process.argv[2]||fs.existsSync(root))throw Error('fresh evidence directory required');
fs.mkdirSync(root,{recursive:true});
const results=[];
for(const family of Object.keys(configs)){
 const source=fs.readFileSync(path.join(__dirname,'../templates',family,'template.html'),'utf8');
 const keys=[...new Set([...source.matchAll(/\{\{([a-z0-9_]+)\}\}/g)].map(m=>m[1]))];
 const copy=Object.fromEntries(keys.map(k=>[k,/value/.test(k)?'3':/button/.test(k)?'Review':/caption/.test(k)?'Review the process.':/headline|title/.test(k)?'Check the process':/label/.test(k)?'Example':'Use a verified input.']));
 const f=path.join(root,family+'.json');fs.writeFileSync(f,JSON.stringify(copy));
 const out=path.join(root,family),row={family,fixture:'generic copy only'};
 try{
  const m=materialize(family,f,out);row.materialized=m;
  for(const step of ['lint','check']){
   const res=spawnSync(process.execPath,[runner,step],{cwd:out,encoding:'utf8',timeout:180000,maxBuffer:32*1024*1024});
   fs.writeFileSync(path.join(root,family+'-'+step+'.stdout.log'),res.stdout||'');
   fs.writeFileSync(path.join(root,family+'-'+step+'.stderr.log'),res.stderr||'');
   row[step+'Exit']=res.status;
   if(res.error)row[step+'Error']=res.error.message;
   if(step==='check'){
    try{const p=JSON.parse(res.stdout);row.browserSkipped=p.browserSkipped;row.checkOK=p.ok;row.sections=Object.fromEntries(['lint','runtime','layout','motion','contrast'].map(k=>[k,p[k]&&{errors:p[k].errors,warnings:p[k].warnings}]));}catch{}
   }
  }
 }catch(e){row.error=e.message;}
 if(row.lintExit!==0||row.checkExit!==0)process.exitCode=1;
 results.push(row);
 console.log('LEGACY_MIGRATION_RESULT '+JSON.stringify(row));
}
fs.writeFileSync(path.join(root,'migration-evidence.json'),JSON.stringify(results,null,2));
