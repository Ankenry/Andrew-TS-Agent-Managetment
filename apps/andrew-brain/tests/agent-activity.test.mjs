import {test} from 'node:test';import assert from 'node:assert/strict';import fs from'node:fs/promises';import path from'node:path';import {execFileSync} from'node:child_process';
import {createAgentActivity,normalizedActivity} from '../server/agent-activity.mjs';
import {createApp} from '../server/index.mjs';
const a=(id='a',extra={})=>({id,incarnationId:'inc-'+id,worktreeId:'workspace-full',workspacePath:'/project',connected:true,...extra});
const reply=(agent,status='working')=>({handle:agent.id,isRunningAgent:true,status});
const gate=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};};
test('only explicit normalized Orca status spins; no title/pending/request/text inference',()=>{
 for(const [status,expected] of [['working','working'],['idle','idle'],['permission','permission'],['waiting','waiting'],['failed','failed'],['completed','idle'],['thinking','unknown'],[null,'unknown']])assert.equal(normalizedActivity(reply(a(),status),a()),expected);
 assert.equal(normalizedActivity({handle:'a',isRunningAgent:true,title:'working',pending:true,stages:['input_accepted']},a()),'unknown');
 assert.equal(normalizedActivity(reply(a('wrong')),a()),'unknown');assert.equal(normalizedActivity({...reply(a()),isRunningAgent:false},a()),'offline');
});
test('multiple agents share one bounded cycle/cache; fetchedAt is query time, no secret fields',async()=>{
 let t=100000,lists=0,calls=0,running=0,peak=0;const agents=Array.from({length:8},(_,i)=>a('t'+i));
 const feed=createAgentActivity({root:'/project',worktreeId:'workspace-full',now:()=>t,readTerminals:async()=>{lists++;return agents;},readStatus:async agent=>{calls++;peak=Math.max(peak,++running);await new Promise(r=>setTimeout(r,2));running--;return{...reply(agent),prompt:'DO_NOT_PROJECT',evidenceObservedAt:1};}});
 const [x,y]=await Promise.all([feed.read(),feed.read()]);assert.equal(x,y);assert.equal(calls,8);assert.equal(lists,2);assert.equal(peak,3);assert.equal(x.items.length,8);assert(x.items.every(r=>r.status==='working'&&r.fetchedAt===new Date(t).toISOString()));assert(!JSON.stringify(x).includes('DO_NOT_PROJECT'));assert(!JSON.stringify(x).includes('evidenceObservedAt'));assert.equal(await feed.read(),x);assert.equal(calls,8);
 t+=5001;await feed.read();assert.equal(calls,16);feed.close();assert.equal((await feed.read()).available,false);
});
test('post-query identity fence rejects incarnation/workspace/disconnect changes and off-scope queries',async()=>{
 const before=[a(),a('b'),a('c'),a('other',{workspacePath:'/other'}),a('wrong',{worktreeId:'other'})];let calls=0,n=0;
 const feed=createAgentActivity({root:'/project',worktreeId:'workspace-full',readTerminals:async()=>++n===1?before:[a('a',{incarnationId:'new-inc'}),a('b',{worktreeId:'elsewhere'}),a('c',{connected:false})],readStatus:async agent=>{calls++;return reply(agent);}});
 const x=await feed.read();assert.equal(calls,3);assert.deepEqual(x.items.map(r=>r.status),['unknown','offline']);assert.equal(x.items[0].fetchedAt,null);
});
test('round-robin bounded budget, timeout/unknown and stale never imply completion',async()=>{
 let t=100000,offline=false;const agents=[a(),a('b'),a('c')],seen=[];
 const feed=createAgentActivity({root:'/project',worktreeId:'workspace-full',now:()=>t,policy:{intervalMs:5,staleAfterMs:10,concurrency:1,maxPerCycle:1},readTerminals:async()=>{if(offline)throw Error('down');return agents;},readStatus:async agent=>{seen.push(agent.id);if(agent.id==='b')throw Error('RPC_TIMEOUT');return reply(agent);}});
 let x=await feed.read();assert.deepEqual(x.items.map(r=>r.status),['working','unknown','unknown']);t+=6;x=await feed.read();assert.deepEqual(x.items.map(r=>r.status),['working','unknown','unknown']);t+=6;x=await feed.read();assert.deepEqual(x.items.map(r=>r.status),['stale','unknown','working']);assert.deepEqual(seen,['a','b','c']);t+=6;offline=true;x=await feed.read();assert.equal(x.available,false);assert.deepEqual(x.items,[]);
});
test('closed generation drops in-flight result and schedules no additional reads',async()=>{
 const g=gate();let calls=0;const feed=createAgentActivity({root:'/project',worktreeId:'workspace-full',readTerminals:async()=>[a()],readStatus:async agent=>{calls++;await g.promise;return reply(agent);}});const pending=feed.read();await new Promise(r=>setImmediate(r));feed.close();g.resolve();assert.equal((await pending).available,false);assert.equal(calls,1);
});
test('workspace endpoint READ requires own intent/origin, cannot mutate state or open chat',async()=>{
 await fs.mkdir('tests/.runs',{recursive:true});const root=await fs.mkdtemp(path.resolve('tests/.runs/activity-api-'));execFileSync('git',['init','--quiet',root]);await fs.writeFile(path.join(root,'README.md'),'# Synthetic');const state=path.join(root,'.state.json');const original=JSON.stringify({tasks:[],chatRequests:{unknown:{state:'accepted',nativeReceiptId:'receipt-kept'}}});await fs.writeFile(state,original);let reads=0,sends=0,opens=0;
 const registry={schemaVersion:1,root,repoId:'repo',defaultWorktreeId:'workspace-full'};
 const server=createApp({root:path.resolve('tests/fixtures/vault'),workspaceRoot:root,workspaceStateFile:state,fixture:true,workspaceRegistry:registry,workspaceCatalog:{list:async()=>[{id:'workspace-full',name:'Fixture',path:root}]},orca:{list:async()=>({available:true,items:[]}),activity:async()=>{reads++;return{source:'orcaReported',workspaceId:'workspace-full',generation:1,available:true,items:[]};},send:async()=>{sends++;throw Error();},prepareConversation:async()=>{opens++;throw Error();}}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 try{const ws=await(await fetch(base+'/api/workspace')).json(),url=base+'/api/workspace/agents/activity';assert.equal((await fetch(url)).status,403);assert.equal((await fetch(url,{headers:{'X-Andrew-Intent':ws.intent,Origin:'https://evil.test'}})).status,403);const r=await fetch(url,{headers:{'X-Andrew-Intent':ws.intent}});assert.equal(r.status,200);assert.equal((await r.json()).workspaceId,'workspace-full');assert.equal(reads,1);assert.equal(sends,0);assert.equal(opens,0);assert.equal(await fs.readFile(state,'utf8'),original);}finally{await new Promise(r=>server.close(r));}
});
