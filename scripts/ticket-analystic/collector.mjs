import {AnalysticError,digest,iso} from './contracts.mjs';
import {normalizeAction,normalizeMember} from './assignment.mjs';
import {CONTROL_SCOPES as S,COLLECTOR_SETTINGS as K,effectiveEnabled,headFingerprint} from './collector-config.mjs';

const validTicket=t=>t&&typeof t.id==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/.test(t.id)&&!['constructor','prototype','__proto__'].includes(t.id);
const compactTicket=t=>({id:t.id,ticketId:typeof t.ticketId==='string'?t.ticketId.slice(0,100):null,appName:typeof t.appName==='string'?t.appName.slice(0,160):null,type:typeof t.type==='string'?t.type.slice(0,60):null,updatedAt:iso(t.updatedAt)});
export function selectAction(queue,now){
  const ready=Object.values(queue.tickets||{}).filter(t=>!t.retryAt||Date.parse(t.retryAt)<=Date.parse(now));
  const oldest=[...ready].sort((a,b)=>(a.lastReadAt||'').localeCompare(b.lastReadAt||'')||a.ticket.id.localeCompare(b.ticket.id));
  const fresh=ready.filter(t=>t.fresh).sort((a,b)=>(a.enqueuedAt||'').localeCompare(b.enqueuedAt||'')||a.ticket.id.localeCompare(b.ticket.id));
  // Three of each ten opportunities prefer the oldest ready entry, even under continuous intake.
  return (Number(queue.actionSequence||0)%10<3?oldest[0]:fresh[0]||oldest[0])||null;
}
function makeLanes(existing,cfg){
  const mismatch=existing.observationStart!==cfg.observationStart;
  if(mismatch)return {version:1,observationStart:cfg.observationStart,roster:{nextDueAt:cfg.observationStart},head:{nextDueAt:cfg.observationStart},sweep:{nextDueAt:new Date(Date.parse(cfg.observationStart)+K.sweepMs).toISOString(),cursor:null,seenCursors:[],round:0},actions:{nextDueAt:cfg.observationStart}};
  return structuredClone(existing);
}
export function selectLane(lanes,queue,now){
  const due=name=>!lanes[name]?.nextDueAt||Date.parse(lanes[name].nextDueAt)<=Date.parse(now);
  if(due('roster'))return 'roster';if(due('head'))return 'head';if(due('sweep'))return 'sweep';
  return due('actions')&&selectAction(queue,now)?'actions':null;
}
function coverage(cfg,lanes,at,extra=[]){
  const last=lanes.roster?.lastObservedAt,gaps=[];
  if(last&&Date.parse(at)-Date.parse(last)>2*K.rosterMs)gaps.push({from:last,toExclusive:at,reason:'MISSED_ROSTER_OBSERVATIONS'});
  return {status:'partial',membersComplete:false,axes:{ticketUniverse:'open_only',actions:'unproven_end',manualProvenance:'partial',recipientIdentity:'partial',roster:'unavailable',attendance:'observations_only'},reasons:[...new Set(['CONTINUOUS_OBSERVATIONS_ONLY','OPEN_TICKETS_ONLY','ACTION_PAGINATION_UNPROVEN','MANUAL_SOURCE_UNKNOWN','ROSTER_HISTORY_UNVERIFIED','ATTENDANCE_LATEST_ONLY','CURRENT_TICKET_ATTRIBUTES',...extra])],gaps,attendanceWindows:[],observationStart:cfg.observationStart,rosterObservedThrough:lanes.roster?.lastObservedAt||null};
}

export function createCollector({store,source,now=()=>new Date().toISOString(),timers={set:setTimeout,clear:clearTimeout}}={}){
  let live=false,timer=null,work=null,abort=null,lastTickAt=null,reason=null,generation=0;
  async function status(){const s=await store.collectorStatus();const blocked=reason||s.limiter.blockedReason||(s.limiter.uncertainInFlight?'SOURCE_INFLIGHT_UNCERTAIN':null)||(s.limiter.cooldownUntil&&Date.parse(s.limiter.cooldownUntil)>Date.parse(now())?'SOURCE_COOLDOWN':null);return {...s,runtime:{state:!s.effectiveEnabled?s.runtime.state:blocked?'blocked':work?'running':live?'scheduled':'unknown',lastTickAt,inFlight:!!work,reason:blocked}};}
  async function runTick(){
    const first=await store.readControlState();if(!first.ready||!effectiveEnabled(first.config,now()))return {skipped:'disabled_or_expired'};
    if(first.control.blockedReason)return {skipped:first.control.blockedReason};
    if(first.control.cooldownUntil&&Date.parse(first.control.cooldownUntil)>Date.parse(now()))return {skipped:'SOURCE_COOLDOWN'};
    const firstLanes=makeLanes(first.lanes,first.config);if(!selectLane(firstLanes,first.queue,now()))return {skipped:'not_due'};
    return store.withSyncLock(async lease=>{
      const state=await store.readControlState(),cfg=state.config;if(!effectiveEnabled(cfg,now()))return {skipped:'disabled_or_expired'};
      const lanes=makeLanes(state.lanes,cfg),queue=structuredClone(state.queue||{tickets:{}});queue.tickets||={};
      const lane=selectLane(lanes,queue,now());if(!lane)return {skipped:'not_due'};
      const selected=lane==='actions'?selectAction(queue,now()):null;
      const started=now(),runId='collector:'+digest([cfg.revision,lane,lanes[lane]?.nextDueAt||cfg.observationStart,selected?.ticket.id||null,lane==='sweep'?lanes.sweep?.cursor||null:null]).slice(0,48),cutoff=started;
      let writeRunId=runId;
      let requests=0,events=[],members=[],attendance=[],failure=null,retryAt=null,phase='register';
      const actor={id:'ticket-analystic-collector',channel:'service',humanVerified:false};
      const guard=c=>store.assertCollectorConfig(c,cfg.revision);
      const commit=(runState,batch={},writeLane=false)=>store.commitBatch({runId:writeRunId,at:now(),actor,lease,guard,runState,runData:{input:{kind:'collector',lane,configRevision:cfg.revision,observationStart:cfg.observationStart,throughAt:cutoff,...writeRunId!==runId?{reconciles:runId}:{}},requests,events:events.length,retryAt,error:failure},coverage:coverage(cfg,lanes,now(),failure?[failure]:[]),...batch,afterWrite:writeLane?async c=>{await store.putControl(c,S.lanes,lanes);await store.putControl(c,S.queue,queue);}:undefined});
      const prior=await store.runRecord(runId);
      if(prior){
        const interval=lane==='roster'?K.rosterMs:lane==='head'?K.headMs:lane==='sweep'?K.sweepMs:K.actionsMs;
        lanes[lane]={...lanes[lane],nextDueAt:new Date(Date.parse(now())+interval).toISOString(),state:'interrupted_observation_gap'};
        writeRunId=runId+':gap';failure='INTERRUPTED_SLOT_NOT_REPLAYED';await commit('interrupted_unconfirmed',{},true);return {lane,skipped:'previous_slot_not_replayed'};
      }
      await commit('running');phase='read';
      try{
        let path;
        if(lane==='roster')path='/members?includeDeleted=true&limit=1000';
        else if(lane==='head')path='/tickets/admin?limit=50';
        else if(lane==='sweep')path='/tickets/admin?limit=50'+(lanes.sweep.cursor?'&cursor='+encodeURIComponent(lanes.sweep.cursor):'');
        else path='/tickets/'+encodeURIComponent(selected.ticket.id)+'/actions?limit=100';
        let data;try{data=await source.get(path,{lease,configRevision:cfg.revision,signal:abort?.signal});requests=1;}catch(e){requests=e.sourceDispatched===false?0:1;throw e;}
        const observedAt=now();
        if(lane==='roster'){
          if(!Array.isArray(data.members))throw new AnalysticError('MEMBERS_SCHEMA_CHANGED',502);
          const previous=new Map((await store.latestHeads()).map(m=>[m.memberId,headFingerprint(m)])),seen=new Set();
          const normalized=data.members.map(m=>normalizeMember(m,observedAt)).filter(Boolean);
          for(const m of normalized){if(seen.has(m.memberId))throw new AnalysticError('MEMBER_ID_CONFLICT',502);seen.add(m.memberId);if(previous.get(m.memberId)!==headFingerprint(m))members.push(m);}
          attendance=members.map(m=>({id:'head:'+digest([m.memberId,m.active,m.lastCheckinAt,m.lastCheckoutAt,m.activeUpdatedAt]),memberId:m.memberId,type:'state_observation',actualAt:null,reportedTransitionAt:m.activeUpdatedAt,observedAt,timestampBasis:'server_latest_field',state:m.active===true?'online':m.active===false?'offline':'unknown',lastCheckinAt:m.lastCheckinAt,lastCheckoutAt:m.lastCheckoutAt,sourceEventId:null,completeness:'head_only'}));
          lanes.roster={nextDueAt:new Date(Date.parse(observedAt)+K.rosterMs).toISOString(),lastObservedAt:observedAt,state:'observed',changedHeads:members.length,observedRows:normalized.length};
        }else if(lane==='head'||lane==='sweep'){
          if(!Array.isArray(data.tickets)||data.tickets.some(t=>!validTicket(t)))throw new AnalysticError('TICKETS_SCHEMA_CHANGED',502);
          const next=typeof data.nextCursor==='string'&&data.nextCursor?data.nextCursor:null;
          if(lane==='sweep'&&next&&(next===lanes.sweep.cursor||(lanes.sweep.seenCursors||[]).includes(next)))throw new AnalysticError('SOURCE_CURSOR_LOOP',502);
          const incoming=data.tickets.map(compactTicket),newIds=incoming.filter(t=>!Object.hasOwn(queue.tickets,t.id));if(Object.keys(queue.tickets).length+newIds.length>K.maxQueue)throw new AnalysticError('COLLECTOR_QUEUE_LIMIT',409);
          for(const t of incoming){const old=Object.hasOwn(queue.tickets,t.id)?queue.tickets[t.id]:null;const fresh=!old||!!t.updatedAt&&old.ticket.updatedAt!==t.updatedAt;queue.tickets[t.id]={...old,ticket:t,firstSeenAt:old?.firstSeenAt||observedAt,lastSeenAt:observedAt,enqueuedAt:fresh?observedAt:old?.enqueuedAt||observedAt,fresh:!!old?.fresh||fresh,lastReadAt:old?.lastReadAt||null,retryAt:old?.retryAt||null};}
          lanes[lane]={...lanes[lane],nextDueAt:new Date(Date.parse(observedAt)+(lane==='head'?K.headMs:K.sweepMs)).toISOString(),lastObservedAt:observedAt,state:'observed'};
          if(lane==='sweep'){lanes.sweep.cursor=next;lanes.sweep.seenCursors=next?[...(lanes.sweep.seenCursors||[]),next]:[];if(!next)lanes.sweep.round=Number(lanes.sweep.round||0)+1;}
        }else{
          if(!Array.isArray(data.actions))throw new AnalysticError('ACTIONS_SCHEMA_CHANGED',502);
          const normalized=data.actions.map((a,observationIndex)=>normalizeAction(a,selected.ticket,observedAt,{observationIndex})).filter(Boolean);
          events=normalized.filter(e=>e.occurredAt&&Date.parse(e.occurredAt)>=Date.parse(cfg.observationStart)&&Date.parse(e.occurredAt)<Date.parse(cutoff));
          const arrivedAfterCutoff=normalized.some(e=>e.occurredAt&&Date.parse(e.occurredAt)>=Date.parse(cutoff));
          queue.tickets[selected.ticket.id]={...selected,fresh:arrivedAfterCutoff,lastReadAt:observedAt,throughAt:cutoff,retryAt:null,lastError:null};queue.actionSequence=Number(queue.actionSequence||0)+1;
          lanes.actions={nextDueAt:new Date(Date.parse(observedAt)+K.actionsMs).toISOString(),lastObservedAt:observedAt,state:'observed'};
        }
        phase='commit';await commit('completed',{members,attendance,events},true);reason=null;return {lane,requests,events:events.length,changedHeads:members.length};
      }catch(e){
        failure=e instanceof AnalysticError?e.code:'COLLECTOR_FAILED';reason=failure;
        if(['COLLECTOR_FENCED','LEADER_FENCED'].includes(failure)||lease.signal?.aborted)return {lane,fenced:true,error:failure};
        if(phase==='commit')return {lane,error:'COLLECTOR_COMMIT_UNCONFIRMED'}; // Read/reconcile stable slot on the next wake; never rewind a possibly committed checkpoint.
        retryAt=e.retryAt||new Date(Date.parse(now())+Math.max(60000,e.retryAfterMs||0)).toISOString();
        // Do not advance cursor/read time or persist partial data on failed/refused requests.
        const original=makeLanes(state.lanes,cfg);original[lane]={...original[lane],nextDueAt:retryAt,state:'deferred'};
        const errorCoverage=coverage(cfg,original,now(),[failure]);
        await store.commitBatch({runId,at:now(),actor,lease,guard,runState:'partial_error',runData:{input:{kind:'collector',lane,configRevision:cfg.revision,observationStart:cfg.observationStart,throughAt:cutoff},requests,retryAt,error:failure},coverage:errorCoverage,afterWrite:async c=>{await store.putControl(c,S.lanes,original);if(selected){const q=structuredClone(state.queue);q.tickets[selected.ticket.id]={...selected,retryAt,lastError:failure};await store.putControl(c,S.queue,q);}}});
        return {lane,error:failure,retryAt};
      }
    });
  }
  async function tick(){if(work)return {skipped:'already_running'};abort=new AbortController();lastTickAt=now();const current=runTick();work=current;try{return await current;}catch(e){reason=e instanceof AnalysticError?e.code:'COLLECTOR_FAILED';return {error:reason};}finally{if(work===current)work=null;abort=null;}}
  async function arm(gen=generation){
    if(!live||gen!==generation)return;const s=await store.readControlState();let delay=30000;
    if(s.ready&&effectiveEnabled(s.config,now())&&!s.control.blockedReason){const l=makeLanes(s.lanes,s.config),dates=['roster','head','sweep',...(selectAction(s.queue,now())?['actions']:[])].map(k=>Date.parse(l[k]?.nextDueAt||now()));const next=Math.max(Date.parse(s.control.cooldownUntil||'')||0,Math.min(...dates));delay=Math.min(30000,Math.max(1000,next-Date.parse(now())));}
    if(!live||gen!==generation)return;timer=timers.set(()=>{if(!live||gen!==generation)return;timer=null;void tick().finally(()=>arm(gen).catch(()=>{}));},delay);timer?.unref?.();
  }
  async function reload(){const gen=++generation;if(timer){timers.clear(timer);timer=null;}abort?.abort();if(work)await work.catch(()=>{});reason=null;await arm(gen);}
  async function start(){if(live)return;live=true;await arm(++generation);}
  async function stop(){live=false;++generation;if(timer){timers.clear(timer);timer=null;}abort?.abort();if(work)await work.catch(()=>{});}
  return {status,tick,start,stop,reload};
}
