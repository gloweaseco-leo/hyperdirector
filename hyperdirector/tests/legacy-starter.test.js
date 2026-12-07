'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {convert,configs}=require('../scripts/materialize-legacy-starter.js');
for(const family of Object.keys(configs)){
 test('known '+family+' starter retains all scene timings and registers a keyed timeline',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../templates',family,'template.html'),'utf8');
  const values=Object.fromEntries([...source.matchAll(/\{\{([a-z0-9_]+)\}\}/g)].map(m=>[m[1],'Test <evidence>']));
  const result=convert(family,source,values);
  assert.equal(convert(family,source.replace(/\r?\n/g,'\r\n'),values).html,result.html);
  assert.equal(result.sceneCount,configs[family].durations.length);
  assert.equal(result.duration,configs[family].durations.reduce((a,b)=>a+b,0));
  assert.match(result.html,/data-composition-id="composition"/);
  assert.match(result.html,/window\.__timelines\["composition"\]/);
  assert.match(result.html,/src="assets\/gsap.min.js"/);
  assert.match(result.html,/Test &lt;evidence&gt;/);
  assert.doesNotMatch(result.html,/__timelines\.push\(|\{\{[a-z0-9_]+\}\}/);
  assert.throws(()=>convert(family,source,{}),/copy field/);
  assert.throws(()=>convert(family,source.replace('class="scene"','class="changed"'),values),/scene timing|starter structure/);
 });
}
