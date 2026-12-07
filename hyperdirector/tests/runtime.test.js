'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const runner = require('../scripts/run-hyperframes.js');

test('exact minimum Node runtime, not major only', () => {
  for (const v of ['22.0.0', '22.18.9', '21.99.99', '22.19.0-rc.1', 'not a version']) assert.equal(runner.versionAtLeast(v, '22.19.0'), false);
  for (const v of ['22.19.0', '22.20.0', '24.0.0']) assert.equal(runner.versionAtLeast(v, '22.19.0'), true);
});
test('doctor must pass payload and all required tool entries', () => {
  const checks = ['FFmpeg','FFprobe','Chrome'].map(name => ({ name, ok: true }));
  assert.equal(runner.doctorOK({ok:true,checks}),true);
  for (const report of [{ok:false,checks},{ok:true,checks:[]},{ok:true,checks:checks.slice(0,2)},{ok:true,checks:[...checks,{name:'Chrome',ok:false}]}]) assert.equal(runner.doctorOK(report),false);
  assert.equal(runner.doctorOK({ok:true,checks:[...checks,{name:'Docker',ok:false}]}),true);
});
test('browserSkipped and malformed JSON cannot pass', () => {
  assert.equal(runner.checkOK({ok:true,browserSkipped:false}),true);
  for (const report of [{ok:true},{ok:true,browserSkipped:true},{ok:false,browserSkipped:false}]) assert.equal(runner.checkOK(report),false);
  assert.throws(() => runner.parseReport('not json',runner.checkOK,'check'),/invalid JSON/);
  assert.throws(() => runner.parseReport('{"ok":true,"browserSkipped":true}',runner.checkOK,'check'),/did not pass/);
});
test('only fixed local command set and render targets allowed', () => {
  assert.deepEqual(runner.commandArgs('render',['final']),['render','--quality','delivery','-o','final.mp4']);
  assert.deepEqual(runner.commandArgs('snapshot',[]),['snapshot','--review']);
  for (const [c,a] of [['render',['../../x']],['share',[]],['auto',[]],['check',['--no-contrast']],['upgrade',[]]]) assert.throws(()=>runner.commandArgs(c,a),/Usage/);
});
test('runtime package is trusted-prefix pinned; project package is rejected', t => {
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'hd-runtime-')); t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
  const project=path.join(temp,'project'),prefix=path.join(temp,'trusted');fs.mkdirSync(project);
  function seed(p,v) {
    const d=path.join(p,'node_modules','@hyperframes','cli');fs.mkdirSync(path.join(d,'bin'),{recursive:true});
    fs.writeFileSync(path.join(d,'package.json'),JSON.stringify({name:'@hyperframes/cli',version:v}));
    fs.writeFileSync(path.join(d,'bin','hyperframes.mjs'),'// fake only');
  }
  seed(prefix,'0.10.18'); seed(project,'0.10.18');
  assert.match(runner.resolveEntry({cwd:project,env:{HYPERDIRECTOR_RUNTIME_DIR:prefix}}),/hyperframes\.mjs$/);
  assert.throws(()=>runner.resolveEntry({cwd:project,env:{HYPERDIRECTOR_RUNTIME_DIR:project}}),/outside/);
  seed(prefix,'0.10.19');assert.throws(()=>runner.resolveEntry({cwd:project,env:{HYPERDIRECTOR_RUNTIME_DIR:prefix}}),/mismatch/);
  assert.throws(()=>runner.resolveEntry({cwd:project,env:{HYPERDIRECTOR_RUNTIME_DIR:'relative'}}),/absolute/);
});
test('child env excludes npm config and stale project cwd', () => {
  const out=runner.cliEnv({npm_config_registry:'fake',NODE_OPTIONS:'--require fake',HYPERFRAMES_PLUGIN_CWD:'other',PATH:'ok'});
  assert.equal(out.npm_config_registry,undefined);assert.equal(out.NODE_OPTIONS,undefined);assert.equal(out.HYPERFRAMES_PLUGIN_CWD,undefined);assert.equal(out.PATH,'ok');
});
test('source package distinguishes required report and declared assets', t => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hd-contract-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const write=(n,s)=>fs.writeFileSync(path.join(dir,n),s);
  const scenes=[{id:'scene_01',duration:10,assets:[]}];
  const sb=()=>write('storyboard.json',JSON.stringify({title:'fixture',aspect_ratio:'9:16',template:'tiktok-vertical-kit',total_duration:10,scenes}));
  write('brief.json',JSON.stringify({title:'fixture',aspect_ratio:'9:16',template:'tiktok-vertical-kit',duration_seconds:10}));sb();
  write('index.html','<div id="scene_01" data-duration="10">'+ 'test '.repeat(30)+'</div>');
  write('DESIGN.md','fixture design');
  const run=()=>spawnSync(process.execPath,[path.join(__dirname,'../scripts/check-output-contract.js'),dir],{encoding:'utf8'});
  assert.equal(run().status,1,'missing report blocks');
  write('render-report.md','NOT EXECUTED: source only');assert.equal(run().status,0,'script optional');
  scenes[0].assets=[{type:'image',path:'assets/example.png'}];sb();assert.equal(run().status,1,'missing assets directory blocks');
  fs.mkdirSync(path.join(dir,'assets'));write('assets/example.png','fixture bytes');assert.equal(run().status,0);
  scenes[0].assets=[{type:'image',path:'../outside.png'}];sb();assert.equal(run().status,1,'traversal blocks');
  scenes[0].assets=[{type:'image',path:'https://example.com/a.png'}];sb();assert.equal(run().status,1,'remote URL blocks');
});
