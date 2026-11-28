import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';import {createServer} from 'node:http';
import {assessmentActor} from '../han-auto-assessment-auth.mjs';import {createApi} from './api.mjs';import {emptyDataset} from './read-api.mjs';import {fixtureDataset,AT} from './fixtures.mjs';import {validateResponse} from './contracts.mjs';
test('actual 5088 authorization adapter rejects cross-origin, extension, proxied unauthenticated writes and accepts local intent',async()=>{
  const source=await readFile(new URL('../ts-management-web.mjs',import.meta.url),'utf8');const start=source.indexOf('function ticketAnalysticAuthorization(req) {'),end=source.indexOf('\nasync function evaluationAuthorization',start);assert.ok(start>0&&end>start);
  const context=vm.createContext({process:{env:{TICKET_ANALYSTIC_WRITES:'on'}},defaultPort:()=>5088,lanAddresses:()=>[],MDNS_NAME:'',PUBLIC_URL:'',tailscale:{url:''},ACCESS_PIN:'',whoisCache:new Map(),tailnetAddress:()=>'',TAILNET_USERS_SETTING:'',ROOT:'/fixture',assessmentActor});vm.runInContext(source.slice(start,end),context);
  const request={method:'POST',socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:5088',origin:'http://127.0.0.1:5088','content-type':'application/json','x-ticket-analystic-request':'1'}};
  assert.equal(context.ticketAnalysticAuthorization(request).canWrite,true);
  for(const h of [{origin:'https://evil.invalid'},{origin:'chrome-extension://not-allowed'},{'x-forwarded-for':'10.0.0.1'},{'x-ticket-analystic-request':'0'}])assert.equal(context.ticketAnalysticAuthorization({...request,headers:{...request.headers,...h}}).canWrite,false);
  assert.equal(context.ticketAnalysticAuthorization({...request,socket:{remoteAddress:'10.0.0.1'}}).canWrite,false);
});
test('HTTP candidate in isolated ephemeral test server: all GET schema envelopes; no source acquisition or writes on reads',async()=>{
  let sourceCalls=0,writeCalls=0;const data=fixtureDataset('nohistory');const store={load:async()=>data,saveRegistry:async()=>writeCalls++};
  const api=createApi({store,source:{get:async()=>sourceCalls++},writesEnabled:false,readBody:async()=>({}),authorize:async()=>({canWrite:false}),now:()=>AT});
  const server=createServer(async(req,res)=>{const result=await api.handle(req,new URL(req.url,'http://localhost'));res.writeHead(result?.status||404,{'content-type':'application/json'});res.end(JSON.stringify(result?.body||{}));});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  try{const response=await fetch(base+'/api/ticket-analystic/summary?from=2026-11-12&to=2026-11-13');const body=await response.json();validateResponse(body);assert.equal(body.data.counts.additions.observed,4);assert.equal(body.data.focus.expected,null);
    const events=await(await fetch(base+'/api/ticket-analystic/events?snapshotId='+body.snapshotId)).json();validateResponse(events);assert.equal(events.data.total,body.data.bars.denominator);assert.equal(events.data.total,4);
    const mutation=await fetch(base+'/api/ticket-analystic/sync',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});assert.equal(mutation.status,403);validateResponse(await mutation.json());assert.equal(sourceCalls,0);assert.equal(writeCalls,0);
  }finally{await new Promise(r=>server.close(r));}
});
test('missing schema is explicit successful readiness and partial observed summary, not fabricated zero population',async()=>{
  const api=createApi({store:{load:async()=>emptyDataset()},now:()=>AT});const r=await api.handle({method:'GET'},new URL('http://local/api/ticket-analystic/summary?from=2026-11-12&to=2026-11-13'));assert.equal(r.status,200);assert.equal(r.body.coverage.status,'unavailable');assert.equal(r.body.data.counts.additions.total,null);assert.equal(r.body.data.focus.actual,null);assert.equal(r.body.data.ranking.topCsId,null);
});
test('aggregates and authenticated pages agree beyond1200 observations; display filter does not truncate source total',async()=>{
  const d=fixtureDataset('nohistory');d.events=Array.from({length:1205},(_,i)=>({...d.events[0],eventKey:'e'+i,sourceEventId:'e'+i,ticketId:'t'+i}));const api=createApi({store:{load:async()=>d},now:()=>AT});const base='http://local/api/ticket-analystic/';const s=(await api.handle({method:'GET'},new URL(base+'summary?from=2026-11-12&to=2026-11-13'))).body;assert.equal(s.data.counts.additions.observed,1205);let cursor='',seen=new Set();do{const p=(await api.handle({method:'GET'},new URL(base+'events?snapshotId='+s.snapshotId+'&limit=200'+(cursor?'&cursor='+encodeURIComponent(cursor):'')))).body;assert.equal(p.data.total,1205);p.data.items.forEach(r=>seen.add(r.rowId));cursor=p.data.nextCursor;}while(cursor);assert.equal(seen.size,1205);
});
