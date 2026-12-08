#!/usr/bin/env node
'use strict';
// Public-source educational candidates. No customer content, logo, voice or private records.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const {compile}=require('../hyperdirector/scripts/compile-director.js');
const D=require('../hyperdirector/scripts/review-delivery.js');
const runner=path.resolve(__dirname,'../hyperdirector/scripts/run-hyperframes.js');
const root=path.resolve(process.argv[2]||'');
if(!process.argv[2]||fs.existsSync(root))throw Error('fresh output required');
fs.mkdirSync(root,{recursive:true});
const pub=path.join(root,'evidence');fs.mkdirSync(pub);
const NIST='https://airc.nist.gov/airmf-resources/airmf/5-sec-core/';
const PSU='https://extension.psu.edu/introduction-to-aquaculture';
const UF='https://thefishsite.com/articles/fish-health-management-considerations-in-recirculating-aquaculture-systems-part-3-general-recommendations-and-problemsolving-approaches';
const esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
function write(base,ref,data){const f=path.join(base,ref);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,data);return f;}
function cmd(exe,args,cwd,label){const r=spawnSync(exe,args,{cwd,encoding:'utf8',timeout:240000,maxBuffer:32*1024*1024});
 write(pub,label+'.stdout.log',r.stdout||'');write(pub,label+'.stderr.log',r.stderr||'');
 if(r.error||r.status!==0){if(label.includes('check')){try{let j=JSON.parse(r.stdout);console.log('E_CHECK_FINDINGS '+JSON.stringify(Object.entries(j).flatMap(([k,v])=>Array.isArray(v?.findings)?v.findings.filter(f=>f.severity==='error').map(f=>({section:k,code:f.code,message:f.message,selector:f.selector})):[])));}catch{}}
 throw Error(label+' failed: '+(r.stderr||r.stdout||r.error?.message||'').slice(-1800));}return r.stdout;}
function face(id,w,h,bg,fg,inner,styles,anim){
 return '<template><style>@font-face{font-family:EditorialSans;src:url("../assets/fonts/editorial.woff2") format("woff2");font-weight:400}#'+id+'{position:absolute;inset:0;background:'+bg+';color:'+fg+';font-family:EditorialSans,sans-serif;overflow:hidden}#'+id+' *{box-sizing:border-box}#'+id+' p,#'+id+' h1,#'+id+' h2{margin:0}'+styles+'</style><div id="'+id+'" data-composition-id="'+id+'" data-width="'+w+'" data-height="'+h+'">'+inner+'</div><script>(()=>{const tl=gsap.timeline({paused:true});'+anim+';tl.set({}, {}, 6);window.__timelines=window.__timelines||{};window.__timelines["'+id+'"]=tl;})();</script></template>';
}
function knowledge(){
 const w=720,h=1280,fg='#172f3c',bg='#f6f2e8',teal='#196a61',dark='#102e3a';
 const shots=[];
 function shot(id,title,claim,body,css,anim,inv=false){
  const col=inv?'#edf4ee':fg,back=inv?dark:bg;
  const head='<div class="kicker">AI 经营方法　/　'+String(shots.length+1).padStart(2,'0')+'</div><h1 class="headline">'+title+'</h1>';
  const footer='<p class="source">参考 NIST AI RMF 1.0 · 2023</p>';
  const base='#'+id+' .kicker{position:absolute;left:64px;top:78px;font-size:29px;letter-spacing:1px;color:'+(inv?'#98d8bc':teal)+'}#'+id+' .headline{position:absolute;left:64px;right:55px;top:150px;font-size:62px;font-weight:700;line-height:1.24}#'+id+' .source{position:absolute;left:64px;right:64px;bottom:95px;font-size:24px;color:'+(inv?'#c2d9d4':'#425b62')+'}';
  shots.push({id,title:title.replace(/<br>/g,' '),claim,html:face(id,w,h,back,col,head+body+footer,base+css,anim)});
 }
 shot('knowledge-open','上线了，<br>就算验收吗？','test-before-after',
 '<div class="contrast"><div class="panel"><span>部署完成</span><b>✓</b></div><div class="panel pending"><span>效果有证据</span><b>?</b></div></div><p class="take">能运行，<br>不代表适合真实业务。</p><div id="knowledge-open-rule" class="rule"></div>',
 '.contrast{position:absolute;left:64px;right:64px;top:395px;display:grid;gap:22px}.panel{height:132px;border:2px solid #bdd8cf;border-radius:18px;display:flex;align-items:center;justify-content:space-between;padding:0 30px;font-size:39px;color:#e7f4ee;background:#1a4652}.panel b{font-size:56px;color:#9de1bc}.pending{background:#183943;border-color:#e2b876}.pending b{color:#f4c879}.take{position:absolute;left:64px;right:64px;top:790px;font-size:43px;line-height:1.45;color:#edf4ee}.rule{position:absolute;left:64px;top:1020px;width:410px;height:8px;background:#9de1bc;transform-origin:left}',
 'tl.fromTo("#knowledge-open-rule",{scaleX:0.03},{scaleX:1,duration:2,ease:"power2.out"},0.4)',true);
 shot('knowledge-map','先定任务，<br>再定验收标准','context-risk',
 '<div class="rows"><div class="item"><b>01</b><div><h2>任务</h2><p>谁在什么场景使用？</p></div></div><div class="item"><b>02</b><div><h2>风险</h2><p>失败会造成什么影响？</p></div></div><div class="item"><b>03</b><div><h2>标准</h2><p>什么结果才算通过？</p></div></div></div><div id="knowledge-map-marker" class="marker"></div>',
 '.rows{position:absolute;left:76px;right:64px;top:372px;display:grid;gap:28px}.item{height:195px;display:grid;grid-template-columns:95px 1fr;align-items:center;padding:24px;background:#e3ebe2;border-radius:16px}.item b{font-size:45px;color:#196a61}.item h2{font-size:40px;line-height:1.35}.item p{font-size:29px;line-height:1.45;color:#38535b}.marker{position:absolute;left:64px;top:372px;width:6px;height:641px;background:#196a61;transform-origin:top}',
 'tl.fromTo("#knowledge-map-marker",{scaleY:0.05},{scaleY:1,duration:2.5,ease:"power2.out"},0.2)');
 shot('knowledge-measure','用真实样本<br>检验效果','test-before-after',
 '<div class="flow"><div class="node top">同一项业务任务</div><div class="fork"><div>基准做法</div><div>AI 做法</div></div><div class="node bottom">记录结果、错误与限制</div></div><div id="knowledge-measure-line" class="line"></div><p class="take">比较的不是演示，<br>而是可重复的实际结果。</p>',
 '.flow{position:absolute;left:64px;right:64px;top:405px;display:grid;gap:46px}.node{padding:28px 18px;text-align:center;font-size:34px;background:#d7e9dc;border:2px solid #196a61;border-radius:14px}.fork{display:grid;grid-template-columns:1fr 1fr;gap:20px}.fork div{padding:30px 10px;font-size:33px;text-align:center;background:#fff;border:2px solid #b0c7bd;border-radius:14px}.bottom{background:#196a61;color:#fff}.take{position:absolute;left:64px;right:64px;top:890px;font-size:37px;line-height:1.42}.line{position:absolute;left:64px;top:1060px;width:420px;height:6px;background:#196a61;transform-origin:left}',
 'tl.fromTo("#knowledge-measure-line",{scaleX:0.02},{scaleX:1,duration:2,ease:"power2.out"},0.3)');
 shot('knowledge-manage','上线后，<br>继续测量','monitor-after',
 '<div class="steps"><div>发现异常</div><div>人工复核</div><div>修正流程</div><div>重新测量</div></div><div id="knowledge-manage-rule" class="rule"></div><p class="cta">从一个业务任务开始，<br>留下可追溯的验收记录。</p>',
 '.steps{position:absolute;left:64px;right:64px;top:365px;display:grid;grid-template-columns:1fr 1fr;gap:20px}.steps div{height:130px;display:flex;align-items:center;justify-content:center;border:2px solid #75b9a7;border-radius:12px;font-size:39px;color:#e6f3ee;background:#1a4652}.rule{position:absolute;left:64px;top:706px;width:586px;height:8px;background:#9de1bc;transform-origin:left}.cta{position:absolute;left:64px;right:64px;top:805px;font-size:41px;line-height:1.5;color:#edf4ee}',
 'tl.fromTo("#knowledge-manage-rule",{scaleX:0.03},{scaleX:1,duration:2.5,ease:"none"},0.2)',true);
 return {name:'ai-acceptance-zh',w,h,goal:'Help managers distinguish deployment from evidence-based acceptance and choose a first real task',message:'上线不等于验收',audience:'企业经营管理者',shots,claims:[{id:'test-before-after',text:'AI systems should be tested before deployment and regularly during operation; results should be documented.',source:NIST,evidence:'NIST AI RMF 1.0 section 5.3 Measure; public source checked 2026-12-07',status:'approved'},{id:'context-risk',text:'Measurement methods should account for risks identified in context and use appropriate metrics.',source:NIST,evidence:'AI RMF Core Map and Measure, educational interpretation not a mandated checklist',status:'approved'},{id:'monitor-after',text:'AI risk management includes ongoing monitoring, documentation and improvement.',source:NIST,evidence:'AI RMF Core Measure and Manage',status:'approved'}]};
}
function industry(){
 const w=1280,h=720,bg='#102a39',fg='#edf5f3',mint='#89dac0';
 const shots=[];
 function shot(id,title,claim,body,css,anim){
  const head='<div class="kicker">RAS BUYER BRIEF　/　'+String(shots.length+1).padStart(2,'0')+'</div><h1 class="headline">'+title+'</h1>';
  const base='#'+id+' .kicker{position:absolute;left:64px;top:36px;font-size:23px;color:'+mint+';letter-spacing:2px}#'+id+' .headline{position:absolute;left:64px;right:64px;top:82px;font-size:52px;line-height:1.18;font-weight:700}#'+id+' .foot{position:absolute;left:64px;right:64px;bottom:35px;font-size:23px;color:#c2d9de}';
  shots.push({id,title:title.replace(/<br>/g,' '),claim,html:face(id,w,h,bg,fg,head+body+'<p class="foot">Educational schematic · Penn State Extension / UF-IFAS guidance</p>',base+css,anim)});
 }
 shot('ras-open','Before you size a RAS','ras-system',
 '<p class="lead">Start with the fish<br>and water conditions.</p><p class="sub">Not a tank catalogue.</p><div class="tank"><div class="water"></div><div class="fish f1"></div><div class="fish f2"></div><div class="fish f3"></div><div id="ras-open-flow" class="flow"></div></div><p class="label">Conceptual culture tank</p>',
 '.lead{position:absolute;left:64px;top:236px;width:600px;font-size:45px;font-weight:700;line-height:1.3}.sub{position:absolute;left:64px;top:420px;width:570px;font-size:30px;color:#a9d4d0}.tank{position:absolute;left:722px;top:215px;width:462px;height:300px;border:5px solid #a1d8ca;border-radius:32px;overflow:hidden;background:#24495d}.water{position:absolute;left:0;right:0;top:84px;bottom:0;background:#367c87}.fish{position:absolute;width:62px;height:30px;background:#b3e6d0;border-radius:50%}.fish:after{content:"";position:absolute;left:54px;top:2px;border-top:13px solid transparent;border-bottom:13px solid transparent;border-left:20px solid #b3e6d0}.f1{left:64px;top:140px}.f2{left:202px;top:195px}.f3{left:314px;top:112px}.flow{position:absolute;left:24px;top:78px;width:406px;height:7px;background:#c9f1df;transform-origin:left}.label{position:absolute;left:722px;top:540px;font-size:24px;color:#c2d9de}',
 'tl.fromTo("#ras-open-flow",{scaleX:0.03},{scaleX:1,duration:2,ease:"none"},0.2)');
 shot('ras-inputs','Three inputs before sizing','ras-inputs',
 '<div class="cards"><div><span>01 / FISH</span><h2>Species &amp;<br>life stage</h2><p>Define the production target.</p></div><div><span>02 / LOAD</span><h2>Biomass &amp;<br>peak feed</h2><p>Describe expected operating load.</p></div><div><span>03 / WATER</span><h2>Source &amp;<br>temperature</h2><p>Provide water quality information.</p></div></div><div id="ras-inputs-rule" class="rule"></div>',
 '.cards{position:absolute;left:64px;right:64px;top:218px;display:grid;grid-template-columns:repeat(3,1fr);gap:22px}.cards div{height:328px;border:2px solid #497a83;border-radius:17px;padding:28px 24px;background:#1a3c4b}.cards span{font-size:25px;color:#91d8c1}.cards h2{font-size:37px;line-height:1.25;margin-top:30px!important}.cards p{font-size:26px;line-height:1.38;margin-top:28px!important;color:#d6e7e8}.rule{position:absolute;left:64px;top:585px;width:1152px;height:7px;background:#89dac0;transform-origin:left}',
 'tl.fromTo("#ras-inputs-rule",{scaleX:0.03},{scaleX:1,duration:2.5,ease:"none"},0.4)');
 shot('ras-flow','Follow the water path','ras-system',
 '<div class="flowrow"><div>Culture<br>tank</div><div class="arrow">→</div><div>Solids<br>removal</div><div class="arrow">→</div><div>Biofilter</div><div class="arrow">→</div><div>Oxygen<br>supply</div></div><div class="return"><div id="ras-flow-return" class="waterline"></div></div><p class="return-label">Treated water returns to the tank</p><p class="note">Simplified functional diagram — not an engineering P&amp;ID.</p>',
 '.flowrow{position:absolute;left:64px;right:64px;top:232px;display:grid;grid-template-columns:1fr 55px 1fr 55px 1fr 55px 1fr;align-items:center}.flowrow div:not(.arrow){height:136px;border:2px solid #84ceba;border-radius:13px;background:#1b4554;display:flex;align-items:center;justify-content:center;text-align:center;font-size:31px;line-height:1.28}.arrow{font-size:42px;text-align:center;color:#89dac0}.return{position:absolute;left:88px;right:88px;top:390px;height:50px;border-left:3px solid #507b84;border-right:3px solid #507b84;border-bottom:3px solid #507b84}.waterline{position:absolute;left:0;right:0;bottom:0;height:6px;background:#89dac0;transform-origin:right}.return-label{position:absolute;left:64px;right:64px;top:464px;text-align:center;font-size:30px;color:#b9e1d8}.note{position:absolute;left:64px;right:64px;top:560px;font-size:26px;color:#c2d9de}',
 'tl.fromTo("#ras-flow-return",{scaleX:0.02},{scaleX:1,duration:3,ease:"none"},0.4)');
 shot('ras-action','Bring a project brief to the discussion','ras-inputs',
 '<div class="checklist"><div><b>01</b> Species, life stage and target output</div><div><b>02</b> Biomass, feed and water test results</div><div><b>03</b> Site, power and backup arrangements</div></div><div id="ras-action-rule" class="rule"></div><p class="cta">Confirm these inputs before equipment selection.</p>',
 '.checklist{position:absolute;left:64px;right:64px;top:208px;display:grid;gap:16px}.checklist div{height:96px;border-bottom:2px solid #497a83;display:flex;align-items:center;gap:34px;font-size:34px}.checklist b{font-size:39px;color:#89dac0}.rule{position:absolute;left:64px;top:542px;width:1152px;height:6px;background:#89dac0;transform-origin:left}.cta{position:absolute;left:64px;right:64px;top:568px;font-size:31px;color:#edf5f3}',
 'tl.fromTo("#ras-action-rule",{scaleX:0.04},{scaleX:1,duration:2.5,ease:"power2.out"},0.2)');
 return {name:'ras-buyer-en',w,h,goal:'Give industrial buyers a usable project-input checklist before choosing recirculating aquaculture equipment, not a quotation or vendor claim',message:'Bring operating inputs before equipment selection',audience:'Aquaculture project buyers and technical teams',shots,claims:[{id:'ras-system',text:'RAS recirculates and treats water with particulate filtration, biological filtration and sufficient oxygen supply.',source:PSU,evidence:'Penn State Extension, Introduction to Aquaculture, Recirculation and Reuse Systems; original conceptual diagram, not a P&ID',status:'approved'},{id:'ras-inputs',text:'Species, life stage, density, feeding, water quality and emergency arrangements should be considered during design.',source:UF,evidence:'UF-IFAS general RAS design recommendations republished by The Fish Site, Phase 1: Design',status:'approved'}]};
}
async function produce(spec){
 const src=path.join(root,spec.name+'-source'),build=path.join(root,spec.name+'-build'),review=path.join(root,spec.name+'-review');
 fs.mkdirSync(src);fs.mkdirSync(path.join(src,'assets/fonts'),{recursive:true});
 const lines=['---','format: '+spec.w+'x'+spec.h,'message: '+spec.message,'audience: '+spec.audience,'duration: 24s','---',''];
 for(const [i,s] of spec.shots.entries()){write(src,'compositions/'+s.id+'.html',s.html);lines.push('## Frame '+(i+1)+' — '+s.title,'- scene_id: scene-'+s.id,'- shot_id: '+s.id,'- duration: 6s','- status: animated','- src: compositions/'+s.id+'.html','- route: motion_graphics','- transition_in: cut','- asset_ids: editorial-font','- claim_ids: '+s.claim,'','Public educational candidate; visual-first, intentionally silent.','');}
 write(src,'STORYBOARD.md',lines.join('\n')+'\n');
 write(src,'brand.json',JSON.stringify({id:'editorial-demo',version:'1',note:'Original neutral style, no customer affiliation'}));
 const texts=write(src,'font-text.txt',spec.shots.map(s=>s.html).join('\n')+'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz');
 // Extract SC face from Ubuntu's installed OFL TTC; only subset the text needed.
 cmd('/usr/bin/python3',[path.resolve(__dirname,'subset-editorial-font.py'),texts,path.join(src,'assets/fonts/editorial.woff2'),path.join(src,'assets/fonts/OFL.txt')],src,spec.name+'-font');
 write(src,'director-project.json',JSON.stringify({schema_version:1,project_id:spec.name,goal:spec.goal,brand:{id:'editorial-demo',version:'1',status:'approved',evidence:'Original neutral pilot design, not client branding',snapshot:'brand.json'},assets:[{id:'editorial-font',kind:'font',origin:'licensed',rights:'approved',source:'Noto Sans CJK SC, installed Ubuntu package fonts-noto-cjk; subset for pilot',evidence:'OFL license included in managed build',license:'SIL Open Font License 1.1',license_path:'assets/fonts/OFL.txt',path:'assets/fonts/editorial.woff2'}],claims:spec.claims},null,2));
 const receipt=await compile(src,build);
 if(!Object.hasOwn(receipt.files,'assets/fonts/editorial.woff2')||!Object.hasOwn(receipt.files,'assets/fonts/OFL.txt'))throw Error('font evidence not copied');
 cmd(process.execPath,[runner,'check'],build,spec.name+'-check');
 cmd(process.execPath,[runner,'render','draft'],build,spec.name+'-render');
 const collected=D.collect(build,'draft',review),packet=collected.packet;
 // Public CI artifact retains videos, actual frame evidence, declarations and reports — no font binary.
 fs.copyFileSync(path.join(build,'draft.mp4'),path.join(pub,spec.name+'.mp4'));
 for(const ref of ['review-packet.json','director-context.json','REVIEW.md','pre-render-check.json','media-probe.json','review-template.json'])fs.copyFileSync(path.join(review,ref),path.join(pub,spec.name+'-'+ref));
 fs.cpSync(path.join(review,'frames'),path.join(pub,spec.name+'-frames'),{recursive:true});
 write(pub,spec.name+'-source-plan.md',fs.readFileSync(path.join(src,'STORYBOARD.md')));
 return {name:spec.name,status:'technical_pass_review_pending',duration:packet.media.duration_seconds,width:packet.media.width,height:packet.media.height,sha256:packet.video.sha256,frames:packet.shots.reduce((n,s)=>n+s.frames.length,0),warnings:packet.warnings.length,font_asset_hash:receipt.files['assets/fonts/editorial.woff2'],font_license_hash:receipt.files['assets/fonts/OFL.txt'],voice:'intentionally silent visual draft',commercial_acceptance:'not evaluated'};
}
(async()=>{const results=[];for(const spec of [knowledge(),industry()]){try{const v=await produce(spec);results.push(v);console.log('EDITORIAL_RENDER '+JSON.stringify(v));}catch(e){results.push({name:spec.name,status:'blocked',reason:e.message});console.error(e.message);process.exitCode=1;}}write(pub,'editorial-results.json',JSON.stringify(results,null,2));console.log('EDITORIAL_RESULTS '+JSON.stringify(results));})().catch(e=>{console.error(e);process.exitCode=1;});
