'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const {installTarget,stage,install}=require('./install-pack.js');
const root=path.resolve(__dirname,'..');
const sha=spawnSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).stdout.trim();
test('profile overrides and native target',()=>{
 const home=os.tmpdir();
 assert.equal(installTarget({HERMES_HOME:home},process.platform,home),path.join(home,'skills','hyperdirector'));
 assert.equal(installTarget({LOCALAPPDATA:home},'win32',home),path.join(home,'hermes','skills','hyperdirector'));
 assert.throws(()=>installTarget({HERMES_HOME:'relative'}),/absolute/);
});
test('tracked stage and expected commit, old backup outside skill discovery',t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hd-install-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const target=path.join(tmp,'profile','skills','hyperdirector');
 assert.throws(()=>stage(root,path.join(tmp,'bad'),'0'.repeat(40)),/differs/);
 const a=install(root,target,sha);
 assert.equal(a.source_commit,sha);assert.equal(a.backup,null);assert.ok(fs.existsSync(path.join(target,'SKILL.md')));assert.equal(fs.existsSync(path.join(target,'tests')),false);
 fs.writeFileSync(path.join(target,'previous.txt'),'old');
 const b=install(root,target,sha);
 assert.equal(path.dirname(b.backup),path.join(tmp,'profile','hyperdirector-backups'));
 assert.equal(fs.readFileSync(path.join(b.backup,'previous.txt'),'utf8'),'old');assert.equal(fs.existsSync(path.join(target,'previous.txt')),false);
 const skills=fs.readdirSync(path.dirname(target));assert.deepEqual(skills,['hyperdirector']);
});
