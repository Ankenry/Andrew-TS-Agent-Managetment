import {randomUUID,createHash} from 'node:crypto';import {readFile} from 'node:fs/promises';import {hostname} from 'node:os';
import {AnalysticError,digest} from './contracts.mjs';
import {CONTROL_SCOPES as S,COLLECTOR_SETTINGS as K,emptyConfig,effectiveEnabled,nextConfig,limiterDecision,emptyCollectorStatus} from './collector-config.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function identity(){
  const host=createHash('sha256').update(hostname()+'\0'+await readFile('/etc/machine-id','utf8')).digest('hex');
  const start=(await readFile('/proc/self/stat','utf8')).split(') ').at(-1).split(' ')[19];
  return {host,pid:process.pid,start,boot:(await readFile('/proc/sys/kernel/random/boot_id','utf8')).trim()};
}
async function confirmedGone(owner,self){
  if(!owner||owner.host!==self.host)return false;if(owner.boot!==self.boot)return true;
  try{return (await readFile('/proc/'+owner.pid+'/stat','utf8')).split(') ').at(-1).split(' ')[19]!==owner.start;}catch(e){return e.code==='ENOENT';}
}

// Uses only new feature checkpoint scopes and append-only audit. No DDL or GET-side initialization.
export function createSourceControl({pool,table,lockScope,verify,transaction,now=()=>new Date().toISOString(),wait=sleep,processIdentity=identity,isGone=confirmedGone}={}){
  const read=async(c,scope)=>(await c.query(`SELECT data FROM ${table('checkpoints')} WHERE scope=$1`,[scope])).rows[0]?.data||null;
  const put=async(c,scope,data)=>c.query(`INSERT INTO ${table('checkpoints')}(scope,data) VALUES($1,$2) ON CONFLICT(scope) DO UPDATE SET data=EXCLUDED.data,revision=${table('checkpoints')}.revision+1`,[scope,data]);
  const audit=async(c,kind,data,actor={id:'ticket-analystic-source-control'})=>c.query(`INSERT INTO ${table('audit')}(kind,actor,data) VALUES($1,$2,$3)`,[kind,actor,data]);
  async function lockState(c){await c.query(`SELECT singleton FROM ${table('state')} WHERE singleton=true FOR UPDATE`);}
  async function state(){
    if(!await verify())return {ready:false,config:emptyConfig(),lanes:{},queue:{tickets:{}},control:{},legacy:null,hold:null};
    const c=await pool.connect();try{await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const result={ready:true,config:await read(c,S.config)||emptyConfig(),lanes:await read(c,S.lanes)||{},queue:await read(c,S.queue)||{tickets:{}},control:await read(c,S.source)||{},legacy:await read(c,'external_open'),hold:await read(c,S.hold)};await c.query('COMMIT');return result;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
  }
  async function configure(input,actor){return transaction(async c=>{await lockState(c);const prior=await read(c,S.config)||emptyConfig(),next=nextConfig(input,prior,now());const legacy=await read(c,'external_open'),hold=await read(c,S.hold);
    if(next.enabled&&legacy?.pending?.length&&hold?.checkpointHash!==digest(legacy))throw new AnalysticError('LEGACY_TRANSITION_REQUIRED',409);
    if(input.clearSourceBlock){const ctrl=await read(c,S.source)||{};if(ctrl.inFlight)throw new AnalysticError('SOURCE_INFLIGHT_UNCERTAIN',409);await put(c,S.source,{...ctrl,blockedReason:null});await audit(c,'source_block_cleared',{reason:'owner_verified_contract_recovery'},actor);}
    await put(c,S.config,next);await audit(c,'collector_config',{previous:prior,next},actor);return next;});}
  async function transition({expectedCheckpointHash,requestId},actor){
    if(!/^[\w:.-]{1,120}$/.test(requestId||'')||typeof expectedCheckpointHash!=='string')throw new AnalysticError('INVALID_TRANSITION');
    return transaction(async c=>{await lockState(c);const receiptScope='collector_transition_receipt:v1:'+requestId,prior=await read(c,receiptScope);if(prior){if(prior.checkpointHash!==expectedCheckpointHash)throw new AnalysticError('REQUEST_ID_CONFLICT',409);return prior;}
      const legacy=await read(c,'external_open'),hash=legacy?digest(legacy):null;if(hash!==expectedCheckpointHash)throw new AnalysticError('LEGACY_CHECKPOINT_CHANGED',409);
      const result={checkpointHash:hash,pendingTickets:legacy?.pending?.length||0,heldAt:now(),status:'copied_held'};
      await put(c,'legacy_hold:v1:'+hash,{...result,checkpoint:legacy});await put(c,S.hold,result);await put(c,receiptScope,result);await audit(c,'collector_legacy_hold',{...result,requestId,originalUntouched:true,automaticBackfill:false},actor);return result;
    });
  }
  async function withWriterLease(work){
    const c=await pool.connect(),owner=randomUUID(),controller=new AbortController();let acquired=false;
    const lost=()=>controller.abort();c.on('error',lost);
    try{const r=await c.query('SELECT pg_try_advisory_lock(hashtext($1)) AS locked',['ticket-analystic-sync:'+lockScope]);if(!r.rows[0].locked)throw new AnalysticError('SYNC_BUSY',409);acquired=true;
      let epoch;await transaction(async t=>{await lockState(t);epoch=Number((await read(t,S.fence))?.epoch||0)+1;await put(t,S.fence,{owner,epoch,at:now()});});
      const lease={owner,epoch,signal:controller.signal,assertIn:async t=>{if(controller.signal.aborted)throw new AnalysticError('LEADER_FENCED',409);const active=await read(t,S.fence);if(active?.owner!==owner||active.epoch!==epoch)throw new AnalysticError('LEADER_FENCED',409);},assertCurrent:async()=>{if(controller.signal.aborted)throw new AnalysticError('LEADER_FENCED',409);await lease.assertIn(pool);}};
      return await work(lease);
    }finally{if(acquired&&!controller.signal.aborted)await c.query('SELECT pg_advisory_unlock(hashtext($1))',['ticket-analystic-sync:'+lockScope]).catch(()=>{});c.off('error',lost);c.release(controller.signal.aborted);}
  }
  async function assertConfig(c,revision){const cfg=await read(c,S.config)||emptyConfig();if(cfg.revision!==revision||!effectiveEnabled(cfg,now()))throw new AnalysticError('COLLECTOR_FENCED',409);}
  async function sourceRequest({path,lease,configRevision,signal}={},fetch){
    if(!lease)throw new AnalysticError('SOURCE_LEADER_REQUIRED',409);
    const c=await pool.connect(),token=randomUUID(),self=await processIdentity(),controller=new AbortController();let acquired=false,admitted=false,dispatched=false,resultError=null;
    const lost=()=>controller.abort();c.on('error',lost);
    try{
      const locked=await c.query('SELECT pg_try_advisory_lock(hashtext($1)) AS locked',['ticket-analystic-source:'+table('state')]);if(!locked.rows[0].locked)throw new AnalysticError('SOURCE_BUSY',409);acquired=true;
      const lane=/^\/members(?:\?|$)/.test(path)?'roster':'assignment';
      async function reserve(){return transaction(async t=>{await lockState(t);await lease.assertIn(t);if(configRevision!==undefined)await assertConfig(t,configRevision);
        let ctrl=await read(t,S.source);
        if(!ctrl){const recent=(await t.query(`SELECT run_id,updated_at,data FROM ${table('sync_runs')} WHERE updated_at>$1`,[new Date(Date.parse(now())-K.windowMs).toISOString()])).rows;
          ctrl={version:1,attempts:recent.flatMap(r=>Array.from({length:Math.min(20,Math.max(0,Number(r.data.requests)||0))},()=>({at:new Date(r.updated_at).getTime(),lane:'legacy',token:'legacy:'+r.run_id}))).sort((a,b)=>a.at-b.at).slice(-20),nextAllowedAt:null,cooldownUntil:null,blockedReason:null,inFlight:null};
          await put(t,S.source,ctrl);await audit(t,'source_control_initialized',{conservativeLegacyAttempts:ctrl.attempts.length});
        }
        if(ctrl.inFlight&&await isGone(ctrl.inFlight.process,self)){await audit(t,'source_orphan_reconciled',{token:ctrl.inFlight.token,reason:'exact_process_exit_or_boot_change'});ctrl={...ctrl,inFlight:null,nextAllowedAt:new Date(Date.parse(now())+K.minGapMs).toISOString()};await put(t,S.source,ctrl);}
        const decision=limiterDecision(ctrl,Date.parse(now()),lane);if(!decision.allowed)return decision;
        ctrl={...ctrl,attempts:[...decision.attempts,{at:Date.parse(now()),lane,token}],inFlight:{token,process:self,owner:lease.owner,epoch:lease.epoch,startedAt:now()},nextAllowedAt:new Date(Date.parse(now())+K.minGapMs).toISOString()};
        await put(t,S.source,ctrl);await audit(t,'source_get_admitted',{token,lane,writerEpoch:lease.epoch,at:now()});return {allowed:true};});}
      let decision=await reserve();if(!decision.allowed&&decision.code==='SOURCE_GAP'){const ms=Date.parse(decision.retryAt)-Date.parse(now());if(ms>0&&ms<=K.minGapMs){await wait(ms);decision=await reserve();}}
      if(!decision.allowed){const e=new AnalysticError(decision.code,decision.code==='SOURCE_AUTH_REQUIRED'?403:decision.code==='SOURCE_INFLIGHT_UNCERTAIN'?409:429);e.retryAt=decision.retryAt;e.sourceDispatched=false;throw e;}
      admitted=true;await lease.assertCurrent();
      const combined=AbortSignal.any([controller.signal,lease.signal,...(signal?[signal]:[])]);
      dispatched=true;
      return await fetch(combined);
    }catch(e){if(e&&typeof e==='object')e.sourceDispatched=dispatched;resultError=e;throw e;}
    finally{
      if(admitted){try{await transaction(async t=>{await lockState(t);const ctrl=await read(t,S.source);if(ctrl?.inFlight?.token!==token)return;
        const next={...ctrl,inFlight:null,nextAllowedAt:new Date(Date.parse(now())+K.minGapMs).toISOString()};
        if(resultError?.code==='SOURCE_RATE_LIMITED')next.cooldownUntil=new Date(Date.parse(now())+Math.max(2000,resultError.retryAfterMs||0)).toISOString();
        if(resultError?.code==='SOURCE_AUTH_REQUIRED')next.blockedReason='SOURCE_AUTH_REQUIRED';
        await put(t,S.source,next);await audit(t,'source_get_settled',{token,error:resultError instanceof AnalysticError?resultError.code:resultError?'SOURCE_TRANSPORT_ERROR':null,at:now()});
      });}catch{/* Leave durable inFlight intact; recovery requires exact process-exit evidence, never TTL. */}}
      if(acquired&&!controller.signal.aborted)await c.query('SELECT pg_advisory_unlock(hashtext($1))',['ticket-analystic-source:'+table('state')]).catch(()=>{});c.off('error',lost);c.release(controller.signal.aborted);
    }
  }
  async function status(){const s=await state(),out=emptyCollectorStatus(),cfg=s.config,nowMs=Date.parse(now());const attempts=(s.control.attempts||[]).filter(a=>a.at>nowMs-K.windowMs);const tickets=Object.values(s.queue.tickets||{});return {...out,stateInitialized:!!cfg.updatedAt,configRevision:cfg.revision,enabled:cfg.enabled,effectiveEnabled:effectiveEnabled(cfg,now()),observationStart:cfg.observationStart,observeUntil:cfg.observeUntil,runtime:{...out.runtime,state:!s.ready?'unavailable':!cfg.enabled?'disabled':!effectiveEnabled(cfg,now())?'expired':'unknown'},limiter:{used:attempts.length,remaining:Math.max(0,20-attempts.length),nextAllowedAt:s.control.nextAllowedAt||null,cooldownUntil:s.control.cooldownUntil||null,blockedReason:s.control.blockedReason||null,uncertainInFlight:!!s.control.inFlight},lanes:Object.entries(s.lanes).filter(([k])=>['roster','head','sweep','actions'].includes(k)).map(([name,l])=>({name,nextDueAt:l.nextDueAt||null,lastObservedAt:l.lastObservedAt||null,state:l.state||'pending'})),queue:{known:tickets.length,pendingFresh:tickets.filter(t=>t.fresh).length,heldLegacy:s.hold?.pendingTickets||0,oldestReadAt:tickets.map(t=>t.lastReadAt).filter(Boolean).sort()[0]||null},legacy:{status:!s.legacy?'absent':s.hold?.checkpointHash===digest(s.legacy)?'copied_held':'pending_transition',checkpointHash:s.legacy?digest(s.legacy):null,pendingTickets:s.legacy?.pending?.length||0}};}
  return {readControlState:state,collectorStatus:status,configureCollector:configure,transitionCollectorLegacy:transition,withWriterLease,sourceRequest,assertCollectorConfig:assertConfig,putControl:put,readControl:read,controlAudit:audit};
}
