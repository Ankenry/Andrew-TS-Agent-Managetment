import test from 'node:test';import assert from 'node:assert/strict';import {EventEmitter} from 'node:events';
import {normalizeAction,normalizeMember} from './assignment.mjs';import {attendanceIntervals,onlineAt} from './attendance.mjs';
import {createSource,retryAfterMs,validateSourcePath} from './source.mjs';import {buildProjection} from './metrics.mjs';import {filters,DEFAULT_POLICY,iso,AnalysticError} from './contracts.mjs';
import {fixtureDataset,F,time,AT} from './fixtures.mjs';import {rosterAt,policy} from './registry.mjs';import {createSync} from './sync.mjs';import {createApi} from './api.mjs';
const raw={id:'action1',ticketId:'ticket1',type:'updateTicket',createdAt:time(17),author:{memberId:'cs1',displayName:'CS',authUid:'cs1',token:'secret'},metadata:{field:'members',description:'Added member Andrew',isManual:true,source:'manual-ui',content:'secret'}};
const t={id:'ticket1',ticketId:'FIXTURE-1',appName:'fixture',type:'ticket'};
test('human actor + flags/name does not establish historical target or manual source; no credential copies',()=>{
  const e=normalizeAction(raw,t,AT);assert.equal(e.provenance,'unknown');assert.equal(e.additions[0].memberId,null);assert.equal(e.additions[0].identity,'name_only');assert.ok(!JSON.stringify(e).includes('secret'));
  const m=normalizeMember({id:'cs1',role:'CS',group:'CS1',crmToken:'secret',fcmToken:'secret',email:'private',active:true},AT);assert.equal(m.accountKind,'unknown');assert.ok(!JSON.stringify(m).includes('secret'));assert.ok(!JSON.stringify(m).includes('private'));
});
test('snapshot is not a grant; before/after exact delta and evidence hash stay stable across fetch times',()=>{
  const r={...raw,metadata:{field:'members',newValue:[{memberId:'a'}]}};assert.equal(normalizeAction(r,t,AT).additions.length,0);
  r.metadata.oldValue=[{memberId:'b'}];const e=normalizeAction(r,t,AT);assert.equal(e.operation,'transfer');assert.deepEqual(e.additions.map(x=>x.memberId),['a']);assert.deepEqual(e.sourceVersionHashes,normalizeAction(r,t,'2026-11-14T00:00:00Z').sourceVersionHashes);
  const v=normalizeAction(r,t,AT,{attest:proof=>({...proof,mode:'manual_confirmed',reference:'verified-adapter',accountKind:'human'})});assert.equal(v.provenance,'manual_confirmed');assert.equal(v.manualEvidenceRef,'verified-adapter');
});
test('missing source IDs remain separate quarantined observations, never merged into invented event counts',()=>{
  const source={...raw,id:undefined};const a=normalizeAction(source,t,AT,{observationIndex:0}),b=normalizeAction(source,t,AT,{observationIndex:1});assert.notEqual(a.eventKey,b.eventKey);
  const d=fixtureDataset();d.events=[a,b];const p=buildProjection(d,filters({from:'2026-11-12',to:'2026-11-13'},d.policy),AT);assert.equal(p.coverage.excluded.conflicts,2);assert.equal(p.summary.counts.additions.total,null);assert.equal(p.summary.ranking.topCsId,null);assert.equal(p.rows.length,0);
});
test('recipient filter cannot turn name-only observations into a complete zero for Andrew',()=>{
  const d=fixtureDataset();d.events=[normalizeAction(raw,t,AT)];const p=buildProjection(d,filters({from:'2026-11-12',to:'2026-11-13',tsIds:F.A},d.policy),AT);assert.equal(p.summary.counts.additions.observed,0);assert.equal(p.summary.counts.additions.total,null);assert.equal(p.summary.counts.additions.status,'partial');
});
test('attendance is half-open, crossmidnight, duplicate-safe; current head creates no historical interval',()=>{
  const d=fixtureDataset(),intervals=attendanceIntervals([...d.attendanceEvents,d.attendanceEvents[0]],AT);assert.equal(intervals.length,3);assert.equal(onlineAt(F.C,time(16),intervals,d.attendanceCoverage),true);assert.equal(onlineAt(F.C,time(20),intervals,d.attendanceCoverage),false);assert.equal(onlineAt(F.A,time(23),intervals,d.attendanceCoverage),null);
  assert.equal(attendanceIntervals([{id:'head',memberId:F.A,type:'state_observation',actualAt:time(15),timestampBasis:'server_latest_field'}],AT).length,0);
  assert.equal(iso('2026-11-12T15:00:00'),null);
});
test('missing/repeated/same-time conflicting check events cannot invent checkout or offline',()=>{
  const d=fixtureDataset(),original=d.attendanceEvents.filter(e=>e.memberId===F.A&&e.type==='checkin')[0];const intervals=attendanceIntervals([original,{...original,id:'another',actualAt:time(16)}],AT);assert.equal(intervals[0].state,'ambiguous');assert.equal(intervals[0].checkOutAt,null);assert.equal(onlineAt(F.A,time(17),intervals,d.attendanceCoverage),null);
  const same=attendanceIntervals([{...original,sourceOrder:null},{...original,id:'out',type:'checkout',sourceOrder:null}],AT);assert.equal(same[0].state,'ambiguous');
  const orphan=attendanceIntervals([{...original,id:'out',type:'checkout'}],AT);assert.equal(orphan[0].state,'incomplete');assert.equal(orphan[0].checkInAt,null);
});
test('late history sorts by source time; overlap membership makes pool unknown; TSL is explicit opt-in',()=>{
  const d=fixtureDataset();assert.deepEqual(attendanceIntervals([...d.attendanceEvents].reverse(),AT),attendanceIntervals(d.attendanceEvents,AT));
  d.registry.memberships.push({...d.registry.memberships[0],role:'TSL'});assert.equal(rosterAt(d.registry,time(17),policy(d.policy)),null);
  assert.deepEqual(policy({...DEFAULT_POLICY,technicalRoles:['TS','TSL']}).technicalRoles,['TS','TSL']);
});
test('offline grant stays observed and is excluded from expected; conflicts quarantine, no count guessing',()=>{
  const d=fixtureDataset();d.events.push({...d.events[0],eventKey:'offline',sourceEventId:'offline',occurredAt:time(21),additions:[{memberId:F.C,identity:'verified',label:F.C}]});let p=buildProjection(d,filters({from:'2026-11-12',to:'2026-11-13'},d.policy),AT);assert.equal(p.summary.counts.additions.observed,5);assert.equal(p.summary.counts.offlineRecipientAdditions.observed,1);assert.equal(p.summary.benchmark.comparableEvents,4);
  d.events.push({...d.events[0],additions:[{memberId:F.A,identity:'verified'}]});p=buildProjection(d,filters({from:'2026-11-12',to:'2026-11-13'},d.policy),AT);assert.equal(p.coverage.excluded.conflicts,1);assert.equal(p.summary.ranking.topCsId,null);assert.equal(p.rows.some(r=>r.eventKey===d.events[0].eventKey),false);
});
test('TSL exclusion by default policy is outside roster, not fabricated offline status; raw volume remains separate',()=>{
  const d=fixtureDataset();const member={memberId:'fixture:lead',label:'Fixture lead',role:'TSL',group:'TS2',accountKind:'human',observedAt:AT};d.members.push(member);d.registry.memberships.push({...member,verified:true,effectiveFrom:'2026-11-01T00:00:00Z',effectiveTo:null});d.events=[{...d.events[0],additions:[{memberId:member.memberId,identity:'verified',label:member.label}]}];const p=buildProjection(d,filters({from:'2026-11-12',to:'2026-11-13'},d.policy),AT);assert.equal(p.summary.counts.additions.observed,1);assert.equal(p.summary.counts.offlineRecipientAdditions.observed,0);assert.equal(p.rows[0].exclusionReason,'RECIPIENT_OUTSIDE_ELIGIBLE_ROSTER');assert.equal(p.summary.benchmark.comparableEvents,0);
});
function fakeRequest({status=200,data={success:true,data:{}},headers={}}={}){return (url,opts,callback)=>{const q=new EventEmitter();q.setTimeout=()=>{};q.destroy=()=>{};q.end=()=>{const r=new EventEmitter();r.statusCode=status;r.headers=headers;r.resume=()=>{};callback(r);queueMicrotask(()=>{r.emit('data',Buffer.from(JSON.stringify(data)));r.emit('end');});};return q;};}
test('source only GET allowlist, no arbitrary destinations or headers/retries; sanitized errors and Retry-After',async()=>{
  assert.throws(()=>validateSourcePath('//evil.test/tickets'));assert.throws(()=>validateSourcePath('/tickets/admin?includeDeleted=true'));assert.throws(()=>validateSourcePath('/members?limit=10001'));
  const src=createSource({key:'secret',request:fakeRequest()});await assert.rejects(src.get('/members',{method:'POST'}),e=>e.code==='HELPDESK_WRITE_FORBIDDEN');await assert.rejects(src.get('/members',{body:'x'}));
  await assert.rejects(createSource({key:'secret',request:fakeRequest({status:429,headers:{'retry-after':'90'}})}).get('/members'),e=>e.code==='SOURCE_RATE_LIMITED'&&e.retryAfterMs===90000);
  await assert.rejects(createSource({key:'secret',request:()=>{throw Error('secret raw text');}}).get('/members'),e=>e.message==='SOURCE_TRANSPORT_ERROR');
  assert.equal(retryAfterMs('Fri, 13 Nov 2026 00:00:10 GMT',Date.parse(AT)),10000);
});
function fakeStore(){let cp={cursor:null,pending:[],pageNext:null,seenCursors:[]};const batches=[],runs=new Map();return {batches,load:async()=>fixtureDataset(),verify:async()=>true,withSyncLock:fn=>fn(),checkpoint:async()=>structuredClone(cp),runRecord:async id=>runs.get(id)||null,commitBatch:async b=>{batches.push(structuredClone(b));if(b.checkpoint)cp=structuredClone(b.checkpoint);runs.set(b.runId,{state:b.runState,data:b.runData,request_hash:(await import('./contracts.mjs')).digest(b.runData.input)});}};}
test('finite sync excludes comments, keeps head timestamps distinct, persists partial coverage and dedups request',async()=>{
  const store=fakeStore();let calls=0;const source={get:async path=>{calls++;assert.equal((await store.runRecord('run1')).state,'running');return path.startsWith('/members')?{members:[{id:'a',active:true,lastCheckinAt:time(15)}],total:1}:path.startsWith('/tickets/admin')?{tickets:[t],nextCursor:null}:{actions:[raw,{...raw,id:'comment',type:'commentTicket',metadata:{content:'secret'}}],total:2};}};
  const sync=createSync({store,source,enabled:true,wait:async()=>{},now:()=>AT});const input={requestId:'run1',from:'2026-11-12',to:'2026-11-13',requestBudget:5};const r=await sync.run(input,{id:'operator'});assert.equal(r.requests,3);assert.equal(r.events,1);assert.equal(store.batches.flatMap(b=>b.attendance||[])[0].actualAt,null);assert.equal(store.batches.at(-1).coverage.axes.actions,'unproven_end');assert.equal((await sync.run(input,{})).replayed,true);assert.equal(calls,3);
});
test('429 preserves pending ticket and retryAt; no false cursor advancement',async()=>{
  const store=fakeStore();const source={get:async path=>{if(path.startsWith('/members'))return {members:[],total:0};if(path.startsWith('/tickets/admin'))return {tickets:[t],nextCursor:'next'};const e=new AnalysticError('SOURCE_RATE_LIMITED',429);e.retryAfterMs=60000;throw e;}};
  const r=await createSync({store,source,enabled:true,wait:async()=>{},now:()=>AT}).run({requestId:'r',from:'2026-11-12',to:'2026-11-13',requestBudget:5},{});assert.equal(r.state,'rate_limited');assert.equal(r.retryAt,'2026-11-13T00:01:00.000Z');assert.equal((await store.checkpoint()).pending[0].id,t.id);assert.equal((await store.checkpoint()).cursor,null);
});
test('write activation is off; GET has no source writes; spoof actor cannot be sent in body',async()=>{
  const store=fakeStore();let calls=0;const source={get:async()=>{calls++;throw Error();}};
  const api=createApi({store,source,writesEnabled:false,authorize:async()=>({canWrite:true,actor:{channel:'web'}}),readBody:async()=>({})});assert.equal((await api.handle({method:'POST'},new URL('http://local/api/ticket-analystic/sync'))).body.error.code,'WRITES_DISABLED');assert.equal((await api.handle({method:'GET'},new URL('http://local/api/ticket-analystic/capabilities'))).status,200);assert.equal(calls,0);
  const write=createApi({store,source,writesEnabled:true,authorize:async()=>({canWrite:true,actor:{channel:'web'}}),readBody:async()=>({actor:{id:'spoof'}})});const r=await write.handle({method:'POST',headers:{'content-type':'application/json'}},new URL('http://local/api/ticket-analystic/sync'));assert.equal(r.body.error.code,'INVALID_BODY');assert.equal(calls,0);
});
