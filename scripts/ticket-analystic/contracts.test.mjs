import test from 'node:test';import assert from 'node:assert/strict';
import {createReadApi} from './read-api.mjs';
import {fixtureDataset,AT,F} from './fixtures.mjs';
import {validateResponse,filters,DEFAULT_POLICY,API_SCHEMA} from './contracts.mjs';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
const apiFor=dataset=>createReadApi({load:async()=>dataset,now:()=>AT,id:()=> 'fixture:snapshot'});
const summaryPath='/api/ticket-analystic/summary?from=2026-11-12&to=2026-11-13';
test('defaults all additions, primary Andrew normalized shortfall; configurable TS-only roster',()=>{
  const f=filters({from:'2026-11-12',to:'2026-11-13'});assert.equal(f.assignmentKind,'all');assert.equal(f.metric,'andrew_under_allocation');assert.deepEqual(DEFAULT_POLICY.technicalRoles,['TS']);assert.equal(DEFAULT_POLICY.minimumSample,20);
});
test('dynamic online cohort computes exact independent expectations and primary ranking',async()=>{
  const r=await apiFor(fixtureDataset()).read(summaryPath);validateResponse(r.body);assert.equal(r.status,200);
  const d=r.body.data;close(d.focus.expected,5/3);close(d.focus.underAllocation,1/6);close(d.focus.deltaSharePp,-100/6);assert.equal(d.focus.actual,1);
  assert.equal(d.ranking.metric,'andrew_under_allocation');assert.equal(d.ranking.topCsId,F.X);const x=d.ranking.rows.find(x=>x.memberId===F.X);close(x.focus.underAllocation,5/12);close(x.tvd,7/12);assert.equal(d.counts.additions.observed,4);
});
test('complete route envelopes on five scenarios, nohistory retains actual observed data',async()=>{
  for(const kind of ['complete','partial','nohistory','zero','multi-recipient']){
    const api=apiFor(fixtureDataset(kind)),first=await api.read(summaryPath);assert.equal(first.status,200,JSON.stringify(first));validateResponse(first.body);const token=first.body.snapshotId;
    for(const route of ['capabilities','members','shifts','summary','events','tickets','cs-ranking','registry','coverage','sync']){
      const r=await api.read('/api/ticket-analystic/'+route+'?snapshotId='+token);assert.equal(r.status,200,JSON.stringify(r));validateResponse(r.body);assert.equal(r.body.snapshotId,token);assert.deepEqual(r.body.filterEcho,first.body.filterEcho);
    }
    if(kind!=='zero'){const r=await api.read('/api/ticket-analystic/events/fixture%3Aevent-1?snapshotId='+token);assert.equal(r.status,200);validateResponse(r.body);}
    const d=first.body.data;assert.equal(d.bars.basis,d.countUnit);assert.equal(d.pie.denominator,d.counts.additions.observed);assert.equal(d.pie.rows.reduce((n,r)=>n+r.count,0),d.pie.denominator);
    if(kind==='nohistory'){assert.equal(d.counts.additions.observed,4);assert.equal(d.focus.actual,null);assert.equal(d.focus.expected,null);assert.equal(d.ranking.topCsId,null);}
    if(kind==='zero'){assert.equal(d.counts.additions.total,0);assert.equal(d.focus.actualShare,null);assert.equal(d.focus.underAllocation,null);assert.equal(d.ranking.topCsId,null);}
    if(kind==='partial'){assert.equal(d.counts.additions.total,null);assert.equal(d.ranking.topCsId,null);assert.equal(d.pie.includesUnresolvedRecipients,true);}
    if(kind==='multi-recipient'){assert.equal(d.counts.additions.observed,7);assert.equal(d.counts.actions.observed,6);assert.equal(d.counts.uniqueTickets.observed,5);assert.equal(d.counts.transfers.observed,1);assert.equal(d.benchmark.comparableEvents,5);}
  }
});
test('paging shares frozen snapshot, tampering/expiry/filter mismatch return CURSOR_STALE',async()=>{
  let clock=AT;let dataset=fixtureDataset();const api=createReadApi({load:async()=>dataset,now:()=>clock});const first=await api.read(summaryPath),token=first.body.snapshotId;
  const p=await api.read('/api/ticket-analystic/events?snapshotId='+token+'&limit=1');assert.equal(p.body.data.total,4);
  dataset=fixtureDataset('zero');const p2=await api.read('/api/ticket-analystic/events?snapshotId='+token+'&cursor='+encodeURIComponent(p.body.data.nextCursor));assert.equal(p2.body.data.items.length,3);assert.equal(p2.body.data.total,4);
  const invalid=await api.read('/api/ticket-analystic/events?snapshotId='+token+'&cursor=forged');assert.equal(invalid.status,409);validateResponse(invalid.body);
  assert.equal((await api.read('/api/ticket-analystic/events?snapshotId='+token+'&assignmentKind=initial')).body.error.code,'CURSOR_STALE');
  clock='2026-11-13T00:11:00.000Z';assert.equal((await api.read('/api/ticket-analystic/events?snapshotId='+token)).status,409);
});
test('TS display selection does not shrink comparison cohort and TVD sort is explicit',async()=>{
  const r=await apiFor(fixtureDataset()).read(summaryPath+'&tsIds='+F.A+'&metric=team_tvd');assert.equal(r.body.data.counts.additions.observed,1);close(r.body.data.focus.expected,5/3);assert.equal(r.body.data.ranking.metric,'team_tvd');
});
test('schema rejects handwritten drift and null/NaN misuse',async()=>{
  const r=(await apiFor(fixtureDataset()).read(summaryPath)).body;r.data.focus.underAllocation=NaN;assert.throws(()=>validateResponse(r));assert.equal(API_SCHEMA.title,'ticket-analystic.v2');
});
