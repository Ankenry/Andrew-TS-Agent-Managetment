import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import pg from 'pg';import {randomBytes} from 'node:crypto';
import {databaseUrl} from '../hachimi-db.mjs';import {createStore,schemaName} from './store.mjs';import {fixtureDataset,AT} from './fixtures.mjs';

test('isolated PostgreSQL: dedicated migration, schema drift, immutable dedup, CAS, atomic checkpoint, leader lock', {skip:process.env.TICKET_ANALYSTIC_DB_TEST!=='1'},async()=>{
  const u=new URL(databaseUrl());u.pathname='/ticket_analystic_phasea_20261113';assert.equal(u.pathname,'/ticket_analystic_phasea_20261113');
  const pool=new pg.Pool({connectionString:u.href,max:4,connectionTimeoutMillis:5000}),schema='ta_test_'+randomBytes(6).toString('hex'),ns=schemaName(schema),store=createStore({pool,schema});
  try{
    assert.equal(await store.verify(),false);assert.equal((await store.load()).schemaReady,false);
    await pool.query('CREATE SCHEMA '+ns);
    const c=await pool.connect();try{await c.query('BEGIN');await c.query('SET LOCAL search_path TO '+ns);const sql=await readFile(new URL('../../db/migrations/20261113_ticket_analystic.sql',import.meta.url),'utf8');await c.query(sql);await c.query(sql);await c.query('COMMIT');}finally{c.release();}
    assert.equal(await store.verify(),true);
    const d=fixtureDataset(),cp={cursor:'page2',pending:[],seenCursors:[],pageNext:null};
    await store.commitBatch({runId:'test',at:AT,members:d.members,events:d.events,attendance:d.attendanceEvents,coverage:{...d.coverage,attendanceWindows:d.attendanceCoverage},checkpoint:cp,runData:{input:{kind:'fixture'}}});
    await store.commitBatch({runId:'test2',at:AT,events:d.events,coverage:d.coverage,runData:{input:{kind:'fixture'}}});
    const loaded=await store.load();assert.equal(loaded.events.length,4);assert.equal(loaded.members.length,5);assert.equal(loaded.attendanceEvents.length,6);assert.equal(loaded.trackingStartedAt,AT);
    const before=await store.checkpoint();await assert.rejects(store.commitBatch({runId:'fail',at:AT,events:[{...d.events[0],eventKey:'bad',ticketId:null}],checkpoint:{cursor:'must-not-advance'},runData:{input:{}}}));assert.deepEqual(await store.checkpoint(),before);assert.equal((await store.load()).events.length,4);
    const registry={...d.registry,memberships:d.registry.memberships.map(m=>({...m,evidenceRef:'fixture:verified'})),coverage:d.registry.coverage.map(w=>({...w,evidenceRef:'fixture:verified'}))};
    const outcomes=await Promise.allSettled([store.saveRegistry({expectedRevision:0,policy:d.policy,registry},{id:'test'}),store.saveRegistry({expectedRevision:0,policy:d.policy,registry},{id:'test'})]);assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);assert.equal(outcomes.find(x=>x.status==='rejected').reason.code,'REGISTRY_CHANGED');
    let release;const hold=new Promise(r=>release=r);let acquired;const entered=new Promise(r=>acquired=r);const first=store.withSyncLock(async()=>{acquired();await hold;});await entered;await assert.rejects(store.withSyncLock(async()=>{}),e=>e.code==='SYNC_BUSY');release();await first;
    const bad='ta_test_'+randomBytes(6).toString('hex');await pool.query('CREATE SCHEMA '+schemaName(bad));await pool.query('CREATE TABLE '+schemaName(bad)+'.ticket_analystic_state(singleton boolean)');await assert.rejects(createStore({pool,schema:bad}).verify(),e=>e.code==='SCHEMA_DRIFT');
    console.log('Isolated test schemas retained:',schema,bad);
  }finally{await pool.end();}
});
