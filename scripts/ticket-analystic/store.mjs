import {AnalysticError,digest,iso} from './contracts.mjs';
import {emptyDataset} from './read-api.mjs';
import {policy} from './registry.mjs';
import {createSourceControl} from './source-control.mjs';
import {CONTROL_SCOPES,effectiveEnabled} from './collector-config.mjs';
const tables={state:['singleton','schema_version','revision','policy_revision','attendance_revision','tracking_started_at','policy','registry','coverage'],registry_versions:['revision','policy','registry','actor','created_at'],member_observations:['member_id','observed_at','data'],source_events:['event_key','evidence_hash','ticket_id','source_event_id','observed_at','data'],assignment_events:['event_key','evidence_hash','occurred_at','data'],attendance_events:['event_id','evidence_hash','member_id','actual_at','observed_at','data'],coverage:['id','run_id','observed_at','data'],sync_runs:['run_id','started_at','updated_at','state','request_hash','data'],checkpoints:['scope','revision','data'],audit:['id','at','kind','actor','data']};
export function schemaName(s){if(s!=='public'&&!/^ta_test_[a-z0-9_]+$/.test(s))throw new AnalysticError('INVALID_SCHEMA');return '"'+s+'"';}
export function createStore({pool,schema='public',controlOptions={}}={}){
  const ns=schemaName(schema),table=k=>`${ns}.ticket_analystic_${k}`;
  async function verify(client=pool){
    const r=await client.query('SELECT table_name,column_name,data_type FROM information_schema.columns WHERE table_schema=$1 AND table_name=ANY($2)',[schema,Object.keys(tables).map(k=>'ticket_analystic_'+k)]);
    if(!r.rows.length)return false;
    for(const[k,cols]of Object.entries(tables)){const found=r.rows.filter(r=>r.table_name==='ticket_analystic_'+k).map(r=>r.column_name);if(cols.some(c=>!found.includes(c)))throw new AnalysticError('SCHEMA_DRIFT',503);}
    for(const col of r.rows){const expected=['data','policy','registry','coverage','actor'].includes(col.column_name)?'jsonb':col.column_name.endsWith('_at')?'timestamp with time zone':col.column_name==='singleton'?'boolean':col.column_name==='schema_version'?'integer':null;if(expected&&col.data_type!==expected)throw new AnalysticError('SCHEMA_DRIFT',503);}
    const keys=await client.query(`SELECT tc.table_name,kcu.column_name,kcu.ordinal_position FROM information_schema.table_constraints tc JOIN information_schema.key_column_usage kcu ON tc.constraint_catalog=kcu.constraint_catalog AND tc.constraint_schema=kcu.constraint_schema AND tc.constraint_name=kcu.constraint_name WHERE tc.table_schema=$1 AND tc.constraint_type='PRIMARY KEY' AND tc.table_name=ANY($2) ORDER BY kcu.ordinal_position`,[schema,Object.keys(tables).map(k=>'ticket_analystic_'+k)]);
    const expectedKeys={state:['singleton'],registry_versions:['revision'],member_observations:['member_id','observed_at'],source_events:['event_key','evidence_hash'],assignment_events:['event_key','evidence_hash'],attendance_events:['event_id','evidence_hash'],coverage:['id'],sync_runs:['run_id'],checkpoints:['scope'],audit:['id']};
    for(const [name,cols]of Object.entries(expectedKeys))if(JSON.stringify(keys.rows.filter(r=>r.table_name==='ticket_analystic_'+name).map(r=>r.column_name))!==JSON.stringify(cols))throw new AnalysticError('SCHEMA_DRIFT',503);
    const version=await client.query(`SELECT schema_version FROM ${table('state')} WHERE singleton=true`);if(version.rows[0]?.schema_version!==1)throw new AnalysticError('SCHEMA_DRIFT',503);return true;
  }
  async function transaction(work){const c=await pool.connect();try{await c.query('BEGIN');if(!await verify(c))throw new AnalysticError('SCHEMA_UNAVAILABLE',503);const r=await work(c);await c.query('COMMIT');return r;}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}}
  async function load(){
    const c=await pool.connect();try{await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');if(!await verify(c)){await c.query('COMMIT');return emptyDataset();}
      const state=(await c.query(`SELECT * FROM ${table('state')} WHERE singleton=true`)).rows[0];
      const members=(await c.query(`SELECT DISTINCT ON(member_id) data FROM ${table('member_observations')} ORDER BY member_id,observed_at DESC`)).rows.map(r=>r.data);
      const events=(await c.query(`SELECT data FROM ${table('assignment_events')} ORDER BY event_key,evidence_hash`)).rows.map(r=>r.data);
      const attendanceEvents=(await c.query(`SELECT data FROM ${table('attendance_events')} ORDER BY event_id,evidence_hash`)).rows.map(r=>r.data);
      const last=(await c.query(`SELECT data,state,run_id FROM ${table('sync_runs')} ORDER BY updated_at DESC LIMIT 1`)).rows[0];const cfg=(await c.query(`SELECT data FROM ${table('checkpoints')} WHERE scope=$1`,[CONTROL_SCOPES.config])).rows[0]?.data;await c.query('COMMIT');
      return {schemaReady:true,dataMode:'live',scheduleEnabled:cfg?effectiveEnabled(cfg,new Date().toISOString()):false,revision:String(state.revision),policyRevision:String(state.policy_revision),attendanceRevision:String(state.attendance_revision),trackingStartedAt:state.tracking_started_at?.toISOString()||null,policy:policy(state.policy),registry:state.registry,members,membersComplete:state.coverage?.membersComplete===true,events,attendanceEvents,attendanceCoverage:state.coverage?.attendanceWindows||[],coverage:state.coverage,attendanceAccess:'external_latest_fields_only',assignmentAccess:'external_key_open_tickets_only',sync:last?{lastRun:last.run_id,state:last.state,retryAt:last.data.retryAt||null}:null};
    }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
  }
  async function saveRegistry(input,actor){
    const p=policy(input.policy),registry=validateRegistry(input.registry||{memberships:[],coverage:[]});
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)throw new AnalysticError('INVALID_REGISTRY');
    return transaction(async c=>{const state=(await c.query(`SELECT policy_revision FROM ${table('state')} WHERE singleton=true FOR UPDATE`)).rows[0];if(Number(state.policy_revision)!==input.expectedRevision)throw new AnalysticError('REGISTRY_CHANGED',409);const rev=input.expectedRevision+1;
      await c.query(`INSERT INTO ${table('registry_versions')}(revision,policy,registry,actor) VALUES($1,$2,$3,$4)`,[rev,p,registry,actor]);await c.query(`UPDATE ${table('state')} SET policy=$1,registry=$2,policy_revision=$3,revision=revision+1 WHERE singleton=true`,[p,registry,rev]);await c.query(`INSERT INTO ${table('audit')}(kind,actor,data) VALUES('registry_save',$1,$2)`,[actor,{revision:rev}]);return rev;});
  }
  async function checkpoint(){if(!await verify())throw new AnalysticError('SCHEMA_UNAVAILABLE',503);return (await pool.query(`SELECT data FROM ${table('checkpoints')} WHERE scope='external_open'`)).rows[0]?.data||{cursor:null,pending:[],pageNext:null,seenCursors:[]};}
  async function commitBatch({members=[],events=[],attendance=[],coverage,checkpoint:cp,runId,at,actor={id:'ticket-analystic-collector'},runState='running',runData={},lease,guard,afterWrite}){
    return transaction(async c=>{
      await c.query(`SELECT revision FROM ${table('state')} WHERE singleton=true FOR UPDATE`);
      if(lease)await lease.assertIn(c);if(guard)await guard(c);
      for(const m of members)await c.query(`INSERT INTO ${table('member_observations')}(member_id,observed_at,data) VALUES($1,$2,$3) ON CONFLICT DO NOTHING`,[m.memberId,m.observedAt,m]);
      for(const e of events){const hash=e.sourceVersionHashes?.[0]||digest({...e,observedAt:null});await c.query(`INSERT INTO ${table('source_events')}(event_key,evidence_hash,ticket_id,source_event_id,observed_at,data) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,[e.eventKey,hash,e.ticketId,e.sourceEventId,e.observedAt,e]);await c.query(`INSERT INTO ${table('assignment_events')}(event_key,evidence_hash,occurred_at,data) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`,[e.eventKey,hash,e.occurredAt,e]);}
      let attendanceInserted=0;for(const e of attendance){attendanceInserted+=(await c.query(`INSERT INTO ${table('attendance_events')}(event_id,evidence_hash,member_id,actual_at,observed_at,data) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,[e.id,digest({...e,observedAt:null}),e.memberId,e.actualAt,e.observedAt,e])).rowCount;}
      if(cp)await c.query(`INSERT INTO ${table('checkpoints')}(scope,data) VALUES('external_open',$1) ON CONFLICT(scope) DO UPDATE SET data=EXCLUDED.data,revision=${table('checkpoints')}.revision+1`,[cp]);
      if(coverage)await c.query(`INSERT INTO ${table('coverage')}(run_id,observed_at,data) VALUES($1,$2,$3)`,[runId,at,coverage]);
      await c.query(`UPDATE ${table('state')} SET revision=revision+1,attendance_revision=attendance_revision+$1,tracking_started_at=COALESCE(tracking_started_at,$2),coverage=COALESCE($3,coverage) WHERE singleton=true`,[attendanceInserted?1:0,members.length?at:null,coverage||null]);
      await c.query(`INSERT INTO ${table('sync_runs')}(run_id,started_at,updated_at,state,request_hash,data) VALUES($1,$2,$2,$3,$4,$5) ON CONFLICT(run_id) DO UPDATE SET updated_at=EXCLUDED.updated_at,state=EXCLUDED.state,data=EXCLUDED.data`,[runId,at,runState,digest(runData.input||{}),runData]);
      await c.query(`INSERT INTO ${table('audit')}(kind,actor,data) VALUES('sync_batch',$1,$2)`,[actor,{runId,members:members.length,events:events.length,attendance:attendance.length,state:runState}]);
      if(afterWrite)await afterWrite(c);
    });
  }
  async function runRecord(runId){if(!await verify())throw new AnalysticError('SCHEMA_UNAVAILABLE',503);return (await pool.query(`SELECT state,data,request_hash FROM ${table('sync_runs')} WHERE run_id=$1`,[runId])).rows[0]||null;}
  const control=createSourceControl({pool,table,lockScope:schema,verify,transaction,...controlOptions});
  const latestHeads=async()=>(await pool.query(`SELECT DISTINCT ON(member_id) data FROM ${table('member_observations')} ORDER BY member_id,observed_at DESC`)).rows.map(r=>r.data);
  return {load,verify,saveRegistry,checkpoint,commitBatch,runRecord,latestHeads,...control,withSyncLock:control.withWriterLease};
}
export function validateRegistry(input){
  if(!input||!Array.isArray(input.memberships)||!Array.isArray(input.coverage)||input.memberships.length>5000)throw new AnalysticError('INVALID_REGISTRY');
  const memberships=input.memberships.map(m=>{
    if(!/^[\w:.-]{1,160}$/.test(m.memberId||'')||!iso(m.effectiveFrom)||m.effectiveTo&&!iso(m.effectiveTo)||m.effectiveTo&&Date.parse(m.effectiveTo)<=Date.parse(m.effectiveFrom)||!['human','service','unknown'].includes(m.accountKind)||typeof m.role!=='string'||typeof m.group!=='string'||typeof m.evidenceRef!=='string'||!m.evidenceRef)throw new AnalysticError('INVALID_MEMBERSHIP');
    return {memberId:m.memberId,role:m.role.slice(0,20),group:m.group.slice(0,40),accountKind:m.accountKind,effectiveFrom:iso(m.effectiveFrom),effectiveTo:iso(m.effectiveTo),verified:m.verified===true,evidenceRef:m.evidenceRef.slice(0,200)};
  });
  const coverage=input.coverage.map(w=>{if(!iso(w.from)||!iso(w.toExclusive)||Date.parse(w.toExclusive)<=Date.parse(w.from)||!w.evidenceRef)throw new AnalysticError('INVALID_ROSTER_COVERAGE');return {from:iso(w.from),toExclusive:iso(w.toExclusive),complete:w.complete===true,evidenceRef:String(w.evidenceRef).slice(0,200)};});
  return {memberships,coverage};
}
