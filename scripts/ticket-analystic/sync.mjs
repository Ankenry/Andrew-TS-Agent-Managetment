import {AnalysticError,digest,filters,dateWindow} from './contracts.mjs';
import {normalizeAction,normalizeMember} from './assignment.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export function createSync({store,source,enabled=false,now=()=>new Date().toISOString(),wait=sleep,maxDurationMs=45000}={}){
  async function run(input,actor){
    if(!enabled)throw new AnalysticError('WRITES_DISABLED',403);
    if(!/^[\w:.-]{1,120}$/.test(input.requestId||''))throw new AnalysticError('REQUEST_ID_REQUIRED');
    if(input.requestId.startsWith('collector:'))throw new AnalysticError('RESERVED_REQUEST_ID');
    const f=filters(input),budget=Number(input.requestBudget||30);if(!Number.isInteger(budget)||budget<2||budget>200)throw new AnalysticError('INVALID_BUDGET');
    const canonicalInput={from:f.from,to:f.to,requestBudget:budget};
    return store.withSyncLock(async lease=>{
      const prior=await store.runRecord(input.requestId);if(prior){if(prior.request_hash!==digest(canonicalInput))throw new AnalysticError('REQUEST_ID_CONFLICT',409);return {replayed:true,state:prior.state,runId:input.requestId};}
      let cp=await store.checkpoint(),requests=0,events=0,membersComplete=false,state='running',retryAt=null,error=null;
      const rangeFingerprint=digest(['external-open-actions-v1',f.from,f.to]);
      const checkpointResetReason=cp.rangeFingerprint&&cp.rangeFingerprint!==rangeFingerprint?'range_changed':!cp.rangeFingerprint?'initial_range_binding':null;
      if(cp.rangeFingerprint!==rangeFingerprint||!cp.cursor&&!cp.pending.length)cp={cursor:null,pending:[],pageNext:null,seenCursors:[],rangeFingerprint};
      const started=Date.parse(now());
      const window=dateWindow(f,now());
      const coverage={status:'partial',membersComplete:false,axes:{ticketUniverse:'open_only',actions:'unproven_end',manualProvenance:'partial',recipientIdentity:'partial',roster:'unavailable',attendance:'observations_only'},reasons:['OPEN_TICKETS_ONLY','ACTION_PAGINATION_UNPROVEN','MANUAL_SOURCE_UNKNOWN','ROSTER_HISTORY_UNVERIFIED','ATTENDANCE_LATEST_ONLY','CURRENT_TICKET_ATTRIBUTES'],gaps:[],attendanceWindows:[]};
      const data=()=>({input:canonicalInput,requests,events,retryAt,error,coverage:coverage.status,checkpointResetReason});
      const commit=async(batch={})=>store.commitBatch({runId:input.requestId,at:now(),actor,checkpoint:cp,coverage:{...coverage,membersComplete},runState:state,runData:data(),lease,...batch});
      const get=async path=>{if(requests>=budget||Date.parse(now())-started>=maxDurationMs)throw new AnalysticError('BUDGET_EXHAUSTED');if(requests)await wait(1000);try{const result=await source.get(path,{lease});requests++;return result;}catch(e){if(e.sourceDispatched!==false)requests++;throw e;}};
      // Register before reads, so an uncertain caller retry cannot dispatch the same run twice.
      await commit();
      try{
        const d=await get('/members?includeDeleted=true&limit=1000');if(!Array.isArray(d.members))throw new AnalysticError('MEMBERS_SCHEMA_CHANGED',502);
        const at=now(),members=d.members.map(m=>normalizeMember(m,at)).filter(Boolean);membersComplete=d.hasMore===false&&!d.nextCursor&&Number(d.total)===d.members.length;
        const attendance=members.map(m=>({id:'head:'+digest([m.memberId,m.active,m.lastCheckinAt,m.lastCheckoutAt,m.activeUpdatedAt]),memberId:m.memberId,type:'state_observation',actualAt:null,reportedTransitionAt:m.activeUpdatedAt,observedAt:at,timestampBasis:'server_latest_field',state:m.active===true?'online':m.active===false?'offline':'unknown',lastCheckinAt:m.lastCheckinAt,lastCheckoutAt:m.lastCheckoutAt,sourceEventId:null,completeness:'head_only'}));
        await commit({members,attendance});
        while(requests<budget){
          if(!cp.pending.length){
            const path='/tickets/admin?limit=50'+(cp.cursor?'&cursor='+encodeURIComponent(cp.cursor):'');const t=await get(path);if(!Array.isArray(t.tickets))throw new AnalysticError('TICKETS_SCHEMA_CHANGED',502);
            const next=typeof t.nextCursor==='string'&&t.nextCursor?t.nextCursor:null;
            if(next&&(next===cp.cursor||cp.seenCursors.includes(next)))throw new AnalysticError('SOURCE_CURSOR_LOOP',502);
            cp={...cp,pending:t.tickets.map(t=>({id:t.id,ticketId:t.ticketId,appName:t.appName,type:t.type})),pageNext:next};await commit();
            if(!cp.pending.length){if(next){cp.cursor=next;cp.seenCursors.push(next);await commit();continue;}break;}
          }
          if(requests>=budget)break;
          const ticket=cp.pending[0];if(!/^[\w-]{1,160}$/.test(ticket.id||''))throw new AnalysticError('TICKET_ID_INVALID',502);
          const d=await get('/tickets/'+encodeURIComponent(ticket.id)+'/actions?limit=100');if(!Array.isArray(d.actions))throw new AnalysticError('ACTIONS_SCHEMA_CHANGED',502);
          const normalized=d.actions.map((a,observationIndex)=>normalizeAction(a,ticket,now(),{observationIndex})).filter(e=>e&&(!e.occurredAt||Date.parse(window.from)<=Date.parse(e.occurredAt)&&Date.parse(e.occurredAt)<Date.parse(window.toExclusive)));events+=normalized.length;
          const nextCp={...cp,pending:cp.pending.slice(1)};if(!nextCp.pending.length){nextCp.cursor=nextCp.pageNext;if(nextCp.cursor)nextCp.seenCursors=[...nextCp.seenCursors,nextCp.cursor];}
          await commit({events:normalized,checkpoint:nextCp});cp=nextCp;
          if(!cp.pending.length&&!cp.cursor)break;
        }
        state=cp.pending.length||cp.cursor?'partial_budget':'completed';
      }catch(e){state=/SOURCE_(RATE_LIMITED|COOLDOWN|BUDGET|LANE_BUDGET|GAP)/.test(e.code||'')?'rate_limited':'partial_error';error=e instanceof AnalysticError?e.code:'SYNC_FAILED';retryAt=e.retryAt||null;if(e.code==='SOURCE_RATE_LIMITED')retryAt=new Date(Date.parse(now())+Math.max(2000,e.retryAfterMs||0)).toISOString();coverage.reasons.push(error);}
      await commit();return {runId:input.requestId,state,requests,events,retryAt,error};
    });
  }
  return {run};
}
