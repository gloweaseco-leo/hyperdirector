#!/usr/bin/env node
'use strict';
// Owner-operated install of a reviewed Git checkout; no downloads or agent configuration.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const must=(v,m)=>{if(!v)throw Error(m);};
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function git(dir,args){
 const r=spawnSync('git',['-C',dir,...args],{encoding:'utf8',shell:false,windowsHide:true,maxBuffer:8*1024*1024});
 must(!r.error&&r.status===0,'git verification failed: '+args[0]);return r.stdout;
}
function exists(f){return fs.lstatSync(f,{throwIfNoEntry:false});}
function inside(root,target){const r=path.relative(root,target);return r===''||(!path.isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+path.sep));}
function installTarget(env=process.env,platform=process.platform,home=os.homedir()){
 if(env.HERMES_SKILLS_DIR){must(path.isAbsolute(env.HERMES_SKILLS_DIR),'HERMES_SKILLS_DIR must be an absolute full target directory');return path.normalize(env.HERMES_SKILLS_DIR);}
 const suffix=env.HERMES_DATA_DIR_SUFFIX||'';
 must(!/[\\/:]/.test(suffix),'invalid Hermes data suffix');
 const base=platform==='win32'?path.join(env.LOCALAPPDATA||path.join(home,'AppData','Local'),'hermes'+suffix):path.join(home,'.hermes'+suffix);
 const h=env.HERMES_HOME||base;
 must(path.isAbsolute(h),'HERMES_HOME must be absolute; expand profile path explicitly');
 return path.join(h,'skills','hyperdirector');
}
function inventory(source,expected){
 const root=fs.realpathSync(source);
 const sha=git(root,['rev-parse','HEAD']).trim();
 must(/^[a-f0-9]{40}$/.test(sha),'invalid source commit');
 if(expected)must(/^[a-f0-9]{40}$/.test(expected)&&sha===expected,'source commit differs from expected pin');
 git(root,['diff','--quiet','HEAD','--','hyperdirector','LICENSE','NOTICE']);
 const paths=git(root,['ls-files','-z','--','hyperdirector','LICENSE','NOTICE']).split('\0').filter(Boolean);
 const list=[];
 for(const p of paths){
  // Tests are repository development assets, not part of the installable Skill.
  if(p.startsWith('hyperdirector/tests/'))continue;
  if(!p.startsWith('hyperdirector/')&&p!=='LICENSE'&&p!=='NOTICE')continue;
  const ref=p.startsWith('hyperdirector/')?p.slice(14):p;
  must(ref&&ref.split('/').every(x=>x&&x!=='.'&&x!=='..')&&!/[\\:#?%\x00-\x1f]/.test(ref),'unsafe tracked path');
  const f=path.join(root,p);
  must(fs.lstatSync(f).isFile()&&fs.realpathSync(f)===f,'nonregular or symlink source file: '+p);
  list.push({ref,source:f,sha256:hash(f)});
 }
 must(list.some(x=>x.ref==='SKILL.md')&&list.some(x=>x.ref==='scripts/run-hyperframes.js')&&list.some(x=>x.ref==='runtime-baseline.json'),'incomplete tracked pack');
 return {root,sha,list};
}
function stage(source,dest,expected){
 const inv=inventory(source,expected),target=path.resolve(dest);
 must(!inside(inv.root,target)&&!exists(target),'fresh stage outside checkout required');
 fs.mkdirSync(target);
 try{
  for(const item of inv.list){const p=path.join(target,item.ref);fs.mkdirSync(path.dirname(p),{recursive:true});fs.copyFileSync(item.source,p,fs.constants.COPYFILE_EXCL);must(hash(p)===item.sha256,'copy hash mismatch');}
  const receipt={schema_version:1,source_commit:inv.sha,files:Object.fromEntries(inv.list.map(x=>[x.ref,x.sha256]))};
  fs.writeFileSync(path.join(target,'INSTALL-RECEIPT.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
  return receipt;
 }catch(e){throw Error('partial stage (inspect before retry): '+e.message);}
}
function install(source,target,expected){
 const wanted=path.resolve(target),inv=inventory(source,expected);
 must(path.basename(wanted)==='hyperdirector'&&!inside(inv.root,wanted),'target must be hyperdirector outside checkout');
 fs.mkdirSync(path.dirname(wanted),{recursive:true});
 const parent=fs.realpathSync(path.dirname(wanted));
 const dest=path.join(parent,'hyperdirector'),profile=path.dirname(parent);
 must(!inside(inv.root,dest)&&dest!==profile,'unsafe install target');
 const backupRoot=path.join(profile,'hyperdirector-backups');
 fs.mkdirSync(backupRoot,{recursive:true});must(fs.realpathSync(backupRoot)===backupRoot,'unsafe backup directory');
 const scratch=path.join(backupRoot,'.stage-'+crypto.randomUUID());
 let backup=null;
 const receipt=stage(source,scratch,inv.sha);
 // Validate entire replacement before moving the old version.
 if(exists(dest)){
  must(fs.lstatSync(dest).isDirectory()&&!fs.lstatSync(dest).isSymbolicLink(),'existing target must be a real directory');
  backup=path.join(backupRoot,'version-'+crypto.randomUUID());
  fs.renameSync(dest,backup);
 }
 try{fs.renameSync(scratch,dest);}catch(e){
  if(backup&&!exists(dest))fs.renameSync(backup,dest);
  throw Error('install switch failed; old version restored if possible: '+e.message);
 }
 // Report old in-scan backup directories; never delete or move user files implicitly.
 const possibleDuplicates=fs.readdirSync(parent).filter(n=>n.startsWith('hyperdirector.backup.')&&exists(path.join(parent,n,'SKILL.md')));
 return {target:dest,backup,source_commit:receipt.source_commit,files:Object.keys(receipt.files).length,possible_duplicate_backups:possibleDuplicates,notice:'Skill files only; no Hermes, Node, browser or API setup changed.'};
}
if(require.main===module){
 try{
  const [op,source,target,expected]=process.argv.slice(2);
  must(source&&['stage','install'].includes(op),'Usage: install-pack.js stage SOURCE NEW_STAGE [EXPECTED_SHA] | install SOURCE [TARGET] [EXPECTED_SHA]');
  const result=op==='stage'?stage(source,target,expected):install(source,target||installTarget(),expected);
  console.log(JSON.stringify(result,null,2));
 }catch(e){console.error('BLOCKED: '+e.message);process.exitCode=1;}
}
module.exports={installTarget,inventory,stage,install};
