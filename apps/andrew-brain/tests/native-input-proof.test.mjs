import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import path from 'node:path';import {randomUUID} from 'node:crypto';
import {projectNativeInput,projectInputOwner} from '../server/native-input-proof.mjs';import {createOrcaAdapter} from '../server/orca-adapter.mjs';import {fixtureInputOwner} from './fixtures/native-readiness.mjs';
const binding={agentId:'term_test',incarnationId:'inc',worktreeId:'scope',requestId:'request-only'};
const context={modelLabels:['GPT-6-Astra'],cwdLabels:['~/synthetic'],threadLabel:'Synthetic Agent'};
const status=['GPT-6-Astra high Fast · ~/synthetic','· Synthetic Agent · 872K window · Context 91% left','· Context 9% used'];
const screen=(footer=[...status,'← for agents              ⚠ 2 · f2'])=>{const rows=['Synthetic public history','› Ask Codex to do anything',...footer];return{handle:binding.agentId,status:'running',source:'screen',tail:rows,tailRows:rows.map(()=>({wrapped:false,trailingSpaces:0})),limited:true};};
const project=(t=screen(),options={})=>projectNativeInput(t,{binding,codexVersion:'0.169.0',orcaVersion:'1.4.262',observedAt:new Date().toISOString(),statusContext:context,...options});
test('F4 decodes complete typed native surface across three renderer rows, not row-specific Context prefixes',()=>{
 for(const s of [status,['GPT-6-Astra high Fast ·','~/synthetic · Synthetic Agent · 872K window','· Context 91% left · Context 9% used'],['GPT-6-Astra high Fast · ~/synthetic · Synthetic','Agent · 872K window · Context 91%','left · Context 9% used']]){
  const result=project(screen([...s,'← for agents              ⚠ 2 · f2']));assert.equal(result.supported,true);assert.equal(result.shape,'codex-0.169.0-F4-native-status');assert.equal(result.noKnownDialogInRegion,true);assert.equal(result.observationRegion.footerRows,4);assert(!('noDialog' in result));assert(!('empty' in result));assert(!JSON.stringify(result).includes('Synthetic Agent'));assert(!JSON.stringify(result).includes('~/synthetic'));
 }
});
test('source-derived passive hint supports bound full/compact/count variants, help-only and navigation collapse',()=>{
 for(const hint of ['← for agents','? for shortcuts','← for agents · ? for shortcuts','← for agents              ⚠ 1 warning · f2 to view','← for agents              ⚠ 2 warnings · f2 to view','← for agents              ⚠ 2 · f2','← for agents              ⚠ 2','? for shortcuts · ⚠ 2'])assert.equal(project(screen([...status,hint])).supported,true,hint);
 for(const hint of ['⚠ 2','← for agents · ⚠ 2 · f7','← for agents · unknown','? for shortcuts · to queue','← for agents · ⚠ 2 · f2 to approve','← for agents · ⚠ 1 warnings · f2 to view','← for agents · ⚠ 2 warning · f2 to view'])assert.equal(project(screen([...status,hint])).supported,false,hint);
});
test('F4 requires trusted exact opaque values/catalog and consumes the entire closed typed language',()=>{
 for(const opts of [{statusContext:null},{statusContext:{...context,modelLabels:[]}},{statusContext:{...context,cwdLabels:['~/other']}},{statusContext:{...context,threadLabel:'Other'}}])assert.equal(project(screen(),opts).supported,false);
 for(const s of [status.map(x=>x.replace('91%','101%')),status.map(x=>x.replace('9%','999%')),status.map(x=>x.replace('high','invented')),status.map(x=>x.replace(' · 872K window',' · arbitrary extension')),status.map(x=>x.replace('Synthetic Agent','untrusted label')),status.map(x=>x.replace('872K','872K…')),['GPT-6-Astra high Fast · ~/synthetic','· Synthetic Agent · Context 91% left','· Context 91% left'],['GPT-6-Astra high Fast · ~/syn','thetic · Synthetic Agent · 872K window','· Context 91% left · Context 9% used']])assert.equal(project(screen([...s,'← for agents'])).supported,false);
 // A trusted opaque label that also parses as a typed context item is ambiguous.
 const t=screen(status.map(x=>x.replace('Synthetic Agent','Context 91% left')).concat('← for agents'));assert.equal(project(t,{statusContext:{...context,threadLabel:'Context 91% left'}}).supported,false);
});
test('known draft/dialog/queue/search/interrupt surfaces veto before a matched footer',()=>{
 for(const marker of ['Would you like to allow this?','queued 1 message','tab to queue message','Esc to interrupt','Search history','Press again to quit','esc to close']){const t=screen();t.tail[0]=marker;assert.equal(project(t).supported,false,marker);}
 for(const draft of ['typed draft','Ask Codex to do anything',null,{}])assert.equal(project({...screen(),draft}).reason,'native_input_draft');
 assert.equal(project(screen()).supported,true); // absence never supplies global ownership
});
test('terminal wrap, misalignment, crop, history spoof and extra bottom rows remain unknown',()=>{
 const wrapped=screen();wrapped.tailRows[2].wrapped=true;
 const misaligned=screen();misaligned.tailRows.pop();
 const missingHint=screen(status),extra=screen([...status,'← for agents','additional output']);
 const bottomDraft=screen();bottomDraft.tail.push('› typed draft');bottomDraft.tailRows.push({wrapped:false,trailingSpaces:0});
 for(const t of [wrapped,misaligned,missingHint,extra,bottomDraft,{...screen(),source:'stream'},{...screen(),tail:[]},screen([...status,'← for agents…'])])assert.equal(project(t).supported,false);
});
test('explicit0.169.1/1.4.262 is qualified; package does not qualify a future image or another Orca pair',()=>{
 assert.equal(project(screen(),{orcaVersion:'1.4.261'}).supported,true);assert.equal(project(screen(),{codexVersion:'0.169.1',orcaVersion:'1.4.262'}).supported,true);
 for(const opts of [{codexVersion:'0.169.2'},{orcaVersion:'1.4.263'},{codexVersion:'0.170.0'},{codexVersion:'0.169.1',orcaVersion:'1.4.261'}])assert.equal(project(screen(),opts).reason,'input_version_unverified');
});
test('owner confirmation is separate, exact request/source/binding, scoped and expiring; no footer grants it',()=>{
 const source={sessionId:'session',sourceIdentity:'1:2'},e=fixtureInputOwner(binding,source.sourceIdentity,source.sessionId),opts={binding,source,requestId:binding.requestId,observedAt:new Date().toISOString()};
 assert.equal(projectInputOwner(e,opts).supported,true);assert.equal(projectInputOwner(null,opts).reason,'input_owner_or_dialog_unverified');
 for(const patch of [{requestId:'other'},{sessionId:'other'},{sourceIdentity:'old'},{incarnationId:'old'},{scope:'always'},{source:'footer'},{composerOwnsInput:false},{noDialog:false},{noConcurrentNativeInput:false},{confirmationId:'bad'},{confirmationId:'------------------------------------'},{confirmedAt:new Date(Date.now()+1000).toISOString()},{expiresAt:new Date(Date.now()-1).toISOString()},{expiresAt:new Date(Date.now()+120000).toISOString()}])assert.equal(projectInputOwner({...e,...patch},opts).supported,false,JSON.stringify(patch));
});
test('private adapter consumes exact one-shot before local synthetic transport; missing/failed/replayed consume sends zero',async()=>{
 await fs.mkdir('tests/.runs',{recursive:true});const root=await fs.mkdtemp(path.resolve('tests/.runs/owner-transport-')),bin=path.join(root,'resources/bin'),entry=path.join(root,'resources/app.asar.unpacked/out/cli'),cli=path.join(root,'orca');await fs.mkdir(bin,{recursive:true});await fs.mkdir(entry,{recursive:true});
 const terminal={handle:binding.agentId,agentIdentity:'codex',connected:true,writable:true,incarnationId:binding.incarnationId,worktreeId:binding.worktreeId,worktreePath:root};
 await fs.writeFile(path.join(root,'metadata.json'),JSON.stringify({ok:true,result:{terminals:[terminal]}}));
 await fs.writeFile(cli,"#!/bin/sh\nlauncher='"+path.join(bin,'orca-ide')+"'\ncat '"+path.join(root,'metadata.json')+"'\n",{mode:0o755});await fs.writeFile(path.join(entry,'package.json'),'{"type":"commonjs"}');
 const calls=path.join(root,'synthetic-transports');await fs.writeFile(path.join(entry,'index.js'),"exports.main=async()=>{require('fs').appendFileSync("+JSON.stringify(calls)+",'called\\n');process.stdout.write(JSON.stringify({ok:true,result:{send:{handle:'term_test',accepted:true,prompt:{requestId:'synthetic-receipt',processIncarnation:'inc',provider:'codex'}}}}));};");
 const source={root,sessionId:randomUUID(),dev:1,ino:2,validate:async()=>true};const owner=fixtureInputOwner(binding,'1:2',source.sessionId),beforeDispatch=async()=>({...binding,sessionId:source.sessionId,ready:true,inputOwner:owner,observedAt:new Date().toISOString(),input:{observedAt:new Date().toISOString()}});
 const data={...binding,message:'Synthetic local input only',conversationSource:source,beforeDispatch};
 const absent=createOrcaAdapter(root,{cli,worktreeId:binding.worktreeId});await assert.rejects(absent.send(data),e=>e.notDispatched===true&&e.reason==='input_owner_consume_unavailable');
 for(const consume of [async()=>{throw Error('provider unavailable');},async()=>({consumed:false}),async()=>({consumed:true,confirmationId:owner.confirmationId,requestId:'other'})]){
  const adapter=createOrcaAdapter(root,{cli,worktreeId:binding.worktreeId,inputOwnerProvider:{consume}});await assert.rejects(adapter.send(data),e=>e.notDispatched===true);
 }
 await assert.rejects(fs.stat(calls),{code:'ENOENT'});
 const stale=createOrcaAdapter(root,{cli,worktreeId:binding.worktreeId,inputOwnerProvider:{consume:async p=>({consumed:true,confirmationId:p.confirmationId,requestId:p.requestId})}});
 await assert.rejects(stale.send({...data,beforeDispatch:async()=>({...await beforeDispatch(),observedAt:'2020-01-01T00:00:00Z'})}),e=>e.notDispatched===true&&e.reason==='readiness_changed_after_owner_consume');await assert.rejects(fs.stat(calls),{code:'ENOENT'});
 let consumed=false;const adapter=createOrcaAdapter(root,{cli,worktreeId:binding.worktreeId,inputOwnerProvider:{consume:async p=>{assert.equal(p.requestId,data.requestId);if(consumed)return{consumed:false};consumed=true;return{consumed:true,confirmationId:p.confirmationId,requestId:p.requestId};}}});assert.equal((await adapter.send(data)).accepted,true);await assert.rejects(adapter.send(data),e=>e.notDispatched===true);assert.equal((await fs.readFile(calls,'utf8')).trim(),'called');
});
