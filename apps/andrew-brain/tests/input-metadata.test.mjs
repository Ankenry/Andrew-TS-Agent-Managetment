import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import path from 'node:path';import {execFileSync} from 'node:child_process';import {randomUUID} from 'node:crypto';
import {createInputStatusContextReader} from '../server/codex-input-metadata.mjs';import {projectNativeInput} from '../server/native-input-proof.mjs';
const profile=['model-with-reasoning','current-dir','thread-name','context-remaining','context-used','context-window-size','used-tokens'];
const binding={agentId:'term_fixture',incarnationId:'inc',worktreeId:'scope'};
const ticks=n=>`99 (codex fixture) S ${Array.from({length:30},(_,i)=>i===18?n:'1').join(' ')}`;
function sql(home,query,params=[]){execFileSync('/usr/bin/python3',['-c',"import json,sqlite3,sys\na=json.load(sys.stdin)\nc=sqlite3.connect(a['db'])\nc.execute(a['sql'],a['params'])\nc.commit()\nc.close()"],{input:JSON.stringify({db:path.join(home,'state_5.sqlite'),sql:query,params}),encoding:'utf8'});}
async function fixture({items=profile,name='Synthetic private name',includeName=true,version='0.169.1',configExtra='',args=[]}={}){
 await fs.mkdir('tests/.runs',{recursive:true});const base=await fs.mkdtemp(path.resolve('tests/.runs/input-metadata-')),userHome=path.join(base,'user'),root=path.join(userHome,'project'),home=path.join(userHome,'.codex'),procRoot=path.join(base,'proc'),proc=path.join(procRoot,'99'),systemConfigDir=path.join(base,'system'),sessionId=randomUUID(),filename=path.join(root,'public.jsonl');
 for(const p of [path.join(root,'.git'),home,path.join(proc,'fd'),systemConfigDir])await fs.mkdir(p,{recursive:true});
 await fs.writeFile(filename,'Synthetic binding fixture, not a native transcript\n');await fs.writeFile(path.join(proc,'stat'),ticks('42'));await fs.writeFile(path.join(proc,'cmdline'),['codex','resume',sessionId,...args,''].join('\0'));await fs.symlink(root,path.join(proc,'cwd'));await fs.symlink(filename,path.join(proc,'fd/7'));await fs.writeFile(path.join(proc,'exe'),"#!/bin/sh\nprintf 'codex-cli "+version+"\\n'\n",{mode:0o700});
 await fs.writeFile(path.join(home,'config.toml'),`[tui]\nstatus_line = ${JSON.stringify(items)}\n${configExtra}`);await fs.writeFile(path.join(home,'models_cache.json'),JSON.stringify({models:[{slug:'gpt-6-astra',display_name:'GPT-6-Astra'}]}));
 sql(home,`CREATE TABLE threads (id TEXT,cwd TEXT,rollout_path TEXT,${includeName?'name TEXT,':''}model TEXT,reasoning_effort TEXT,title TEXT,preview TEXT,first_user_message TEXT)`);
 const columns=['id','cwd','rollout_path',...(includeName?['name']:[]),'model','reasoning_effort','title','preview','first_user_message'],values=[sessionId,root,filename,...(includeName?[name]:[]),'gpt-6-astra','high','EXCLUDED_TITLE','EXCLUDED_PREVIEW','EXCLUDED_FIRST_USER'];sql(home,`INSERT INTO threads (${columns.join(',')}) VALUES (${columns.map(()=>'?').join(',')})`,values);
 const st=await fs.stat(filename),source={root,codexHome:home,sessionId,filename,pid:99,procRoot,startTicks:'42',fd:'7',ino:st.ino,dev:st.dev};
 const read=createInputStatusContextReader({root,userHome,systemConfigDir});return{base,root,home,source,read,proc,sessionId,userHome,systemConfigDir};
}
function frame({name=true,used='1.23M',rows=null}={}){
 const line=['GPT-6-Astra high Fast','~/project',...(name?['Synthetic private name']:[]),'Context 61% left','Context 39% used','872K window',used+' used'].join(' · ');
 const status=rows||[line.slice(0,line.indexOf('private ')),line.slice(line.indexOf('private '),line.indexOf(' · 872K')),line.slice(line.indexOf(' · 872K'))];
 const tail=['› Ask Codex to do anything',...status,'← for agents · ⚠ 2 · f2'];return{handle:binding.agentId,source:'screen',status:'running',tail,tailRows:tail.map(()=>({wrapped:false,trailingSpaces:0}))};
}
const project=(t,statusContext,version='0.169.1')=>projectNativeInput(t,{binding,codexVersion:version,orcaVersion:'1.4.262',observedAt:new Date().toISOString(),statusContext});
test('real private SQLite/TOML reader qualifies ordered7-item surface; projected proof contains no opaque values',async()=>{
 const f=await fixture(),context=await f.read({binding,source:f.source});assert.equal(context.supported,true,context.reason);assert.deepEqual(context.profileItems,profile);assert.equal(context.threadLabel,'Synthetic private name');assert.equal(await context.validate(),true);assert(!JSON.stringify(context).includes('EXCLUDED_'));
 const p=project(frame(),context);assert.equal(p.supported,true,p.reason);assert.equal(p.shape,'codex-0.169.1-profiled-native-status');assert(!JSON.stringify(p).includes('private name'));assert(!JSON.stringify(p).includes(f.root));assert.equal(p.noDialog,undefined);
 for(const used of ['1K','1.23M','12.3M','123M','1B','1T','999'])assert.equal(project(frame({used}),context).supported,true,used);
 for(const used of ['0','1000','1.234M','12.34M','123.4K','1.20M','872Z'])assert.equal(project(frame({used}),context).supported,false,used);
 assert.equal((await f.read({binding,source:f.source})).privateFence,context.privateFence);
});
test('unconfigured thread-name needs no column; configured null name omits without title or preview fallback',async()=>{
 const noName=await fixture({items:profile.filter(x=>x!=='thread-name'),includeName:false}),a=await noName.read({binding,source:noName.source});assert.equal(a.supported,true,a.reason);assert.equal(a.threadLabel,null);
 const values='GPT-6-Astra high Fast · ~/project · Context 61% left · Context 39% used · 872K window · 1.23M used';assert.equal(project(frame({rows:[values]}),a).supported,true);
 const unset=await fixture({name:null}),b=await unset.read({binding,source:unset.source});assert.equal(b.supported,true);assert.equal(b.threadLabel,null);assert.equal(project(frame({rows:[values]}),b).supported,true);assert.equal(project(frame(),b).supported,false);
});
test('ordered subsets and native omission rules do not invent mandatory cwd/model/thread items',async()=>{
 const f=await fixture({items:['context-used','used-tokens'],includeName:false}),c=await f.read({binding,source:f.source});assert.equal(c.supported,true,c.reason);
 assert.equal(project(frame({rows:['Context 39% used · 1.23M used']}),c).supported,true);assert.equal(project(frame({rows:['1.23M used · Context 39% used']}),c).supported,false);assert.equal(project(frame({rows:['Context 39% used']}),c).supported,true);assert.equal(project(frame({rows:['Context 39% used · unconfigured']}),c).supported,false);
});
test('name/profile/config/catalog changes invalidate private fence without reading conversation text',async()=>{
 const f=await fixture(),c=await f.read({binding,source:f.source});assert.equal(c.supported,true);sql(f.home,'UPDATE threads SET name=? WHERE id=?',['Renamed privately',f.sessionId]);assert.equal(await c.validate(),false);
 const next=await f.read({binding,source:f.source});assert.equal(next.threadLabel,'Renamed privately');assert.equal(project(frame(),next).supported,false);await fs.appendFile(path.join(f.home,'config.toml'),'\n# config revision\n');assert.equal(await next.validate(),false);
 const latest=await f.read({binding,source:f.source});await fs.writeFile(path.join(f.home,'models_cache.json'),JSON.stringify({models:[{slug:'gpt-6-astra',display_name:'Different catalog name'}]}));assert.equal(await latest.validate(),false);
});
test('wrong selected row/root/rollout/process/source identity refuses with precise metadata reasons',async()=>{
 for(const mutate of [async f=>sql(f.home,'UPDATE threads SET cwd=? WHERE id=?',[f.base,f.sessionId]),async f=>sql(f.home,'UPDATE threads SET rollout_path=? WHERE id=?',[path.join(f.base,'other.jsonl'),f.sessionId]),async f=>fs.writeFile(path.join(f.proc,'stat'),ticks('43')),async f=>{await fs.rename(f.source.filename,f.source.filename+'.preserved');await fs.writeFile(f.source.filename,'replacement kept separate');}]){
  const f=await fixture();await mutate(f);const c=await f.read({binding,source:f.source});assert.equal(c.supported,false);assert.match(c.reason,/input_metadata/);
 }
 const f=await fixture();assert.equal((await f.read({binding,source:{...f.source,sessionId:randomUUID()}})).reason,'input_metadata_session_mismatch');assert.equal((await f.read({binding:null,source:f.source})).reason,'input_metadata_binding_unknown');
});
test('unsupported config/profile/managed/keymap/model stays unknown; caller asserted values cannot replace reader',async()=>{
 for(const [options,reason] of [[{items:['unknown-extension']},'input_status_profile_unqualified'],[{args:['--profile','named']},'input_named_profile_unqualified'],[{configExtra:'\n[tui.keymap.chat]\nshow_warnings="f3"'},'input_keymap_unqualified']]){const f=await fixture(options),c=await f.read({binding,source:f.source});assert.equal(c.reason,reason);}
 const f=await fixture();await fs.writeFile(path.join(f.systemConfigDir,'managed_config.toml'),'[tui]\nstatus_line=["used-tokens"]\n');assert.equal((await f.read({binding,source:f.source})).reason,'input_managed_profile_unqualified');
 const g=await fixture();sql(g.home,'UPDATE threads SET model=? WHERE id=?',['not-in-catalog',g.sessionId]);assert.equal((await g.read({binding,source:g.source})).reason,'input_model_catalog_unavailable');
 const ok=await fixture();const c=await ok.read({binding:{...binding,statusContext:{threadLabel:'HTTP spoof'},profileItems:['unknown']},source:ok.source});assert.equal(c.threadLabel,'Synthetic private name');assert.deepEqual(c.profileItems,profile);
});
test('running image rather than installed package qualifies0.169.0/0.169.1; future image remains unqualified',async()=>{
 for(const version of ['0.169.0','0.169.1']){const f=await fixture({version});await fs.writeFile(path.join(f.home,'package.json'),'{"version":"0.169.1"}');const c=await f.read({binding,source:f.source});assert.equal(c.supported,true,c.reason);assert.equal(project(frame(),c,version).supported,true);}
 const f=await fixture({version:'0.169.2'});assert.equal((await f.read({binding,source:f.source})).reason,'input_metadata_version_unqualified');
});

test('production adapter default wiring uses concrete reader, not an injected context or ownership provider',async()=>{
 const {createOrcaAdapter}=await import('../server/orca-adapter.mjs'),f=await fixture();
 const resources=path.join(f.base,'resources'),cliDir=path.join(resources,'app.asar.unpacked/out/cli'),launcher=path.join(resources,'bin/orca-ide'),shim=path.join(f.base,'orca');
 await fs.mkdir(path.join(cliDir,'runtime'),{recursive:true});await fs.mkdir(path.dirname(launcher),{recursive:true});await fs.writeFile(path.join(f.base,'package.json'),'{"type":"commonjs"}');await fs.writeFile(launcher,'synthetic launcher metadata only');
 const metadata=path.join(f.base,'inventory.json'),terminal={handle:binding.agentId,incarnationId:binding.incarnationId,worktreeId:binding.worktreeId,worktreePath:f.root,agentIdentity:'codex',connected:true,writable:true,orphaned:false};await fs.writeFile(metadata,JSON.stringify({ok:true,result:{terminals:[terminal]}}));
 await fs.writeFile(shim,"#!/bin/sh\nruntime_root='"+resources+"'\nlauncher='"+launcher+"'\ncat '"+metadata+"'\n",{mode:0o700});
 const state=path.join(f.base,'runtime-state.json'),surface=frame({rows:['GPT-6-Astra high Fast · '+f.root,'· Synthetic private name · Context 61% left · Context 39% used','· 872K window · 1.23M used']});await fs.writeFile(state,JSON.stringify({surface,mutate:false}));
 await fs.writeFile(path.join(cliDir,'runtime/metadata.js'),"exports.getDefaultUserDataPath=()=>"+JSON.stringify(f.base)+";");await fs.writeFile(path.join(cliDir,'cli-version.js'),"exports.readOrcaCliVersion=()=> '1.4.262';");
 await fs.writeFile(path.join(cliDir,'runtime/client.js'),`const fs=require('node:fs');class RuntimeClient{async getCliStatus(){return{ok:true,result:{runtime:{}}};}async call(method){const d=JSON.parse(fs.readFileSync(${JSON.stringify(state)},'utf8'));if(method==='terminal.inspectProcess')return{ok:true,result:{process:{foregroundProcessEvidence:{fence:{process:{pid:99}}}}}};if(method==='terminal.agentStatus')return{ok:true,result:{agentStatus:{handle:${JSON.stringify(binding.agentId)},isRunningAgent:true,status:null}}};if(method==='terminal.read'){if(d.mutate)fs.appendFileSync(${JSON.stringify(path.join(f.home,'config.toml'))},String.fromCharCode(10)+'# changed during native read'+String.fromCharCode(10));return{ok:true,result:{terminal:d.surface}};}throw Error('UNEXPECTED_SYNTHETIC_METHOD');}}exports.RuntimeClient=RuntimeClient;`);
 const adapter=createOrcaAdapter(f.root,{worktreeId:binding.worktreeId,cli:shim});try{
  const result=await adapter.inspectReadiness({...binding,requestId:'synthetic-default'},f.source);assert.equal(result.schemaValid,true,result.reason);assert.equal(result.input.supported,true,result.input.reason);assert.equal(result.input.shape,'codex-0.169.1-profiled-native-status');assert.equal(result.inputOwner.supported,false);assert.equal(result.inputOwner.reason,'input_owner_or_dialog_unverified');assert(!JSON.stringify(result).includes('Synthetic private name'));assert(!JSON.stringify(result).includes('EXCLUDED_'));
  await fs.writeFile(state,JSON.stringify({surface,mutate:true}));assert.equal((await adapter.inspectReadiness({...binding,requestId:'synthetic-change'},f.source)).reason,'input_metadata_changed');
 }finally{adapter.closeActivity();}
});

test('qualified CLI status override and trusted project layer resolve exact ordered profile; untrusted project cannot assert it',async()=>{
 const f=await fixture({args:['-c','tui.status_line=["context-used", "used-tokens"]']}),c=await f.read({binding,source:f.source});assert.equal(c.supported,true,c.reason);assert.deepEqual(c.profileItems,['context-used','used-tokens']);assert.equal(c.threadLabel,null);
 const g=await fixture(),before=await g.read({binding,source:g.source});await fs.mkdir(path.join(g.root,'.codex'));await fs.writeFile(path.join(g.root,'.codex/config.toml'),'[tui]\nstatus_line=["context-used", "used-tokens"]\n');assert.equal(await before.validate(),false);assert.equal((await g.read({binding,source:g.source})).reason,'input_project_profile_trust_unqualified');
 await fs.appendFile(path.join(g.home,'config.toml'),'\n[projects.'+JSON.stringify(g.root)+']\ntrust_level="trusted"\n');const next=await g.read({binding,source:g.source});assert.equal(next.supported,true,next.reason);assert.deepEqual(next.profileItems,['context-used','used-tokens']);
});
test('symlinked metadata config refuses; explicit empty-name normalization matches native omission',async()=>{
 const f=await fixture();await fs.rename(path.join(f.home,'config.toml'),path.join(f.home,'config.preserved'));await fs.symlink(path.join(f.home,'config.preserved'),path.join(f.home,'config.toml'));assert.equal((await f.read({binding,source:f.source})).reason,'input_metadata_file_unqualified');
 const g=await fixture({name:'  '}),c=await g.read({binding,source:g.source});assert.equal(c.supported,true);assert.equal(c.threadLabel,'');assert.equal(project(frame({rows:['GPT-6-Astra high Fast · ~/project · Context 61% left · Context 39% used · 872K window · 1.23M used']}),c).supported,true);
});
