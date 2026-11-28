import {AnalysticError,iso} from './contracts.mjs';
export const COLLECTOR_SETTINGS=Object.freeze({rosterMs:60000,headMs:120000,sweepMs:300000,actionsMs:30000,maxRequests:20,windowMs:300000,minGapMs:1000,rosterReservation:5,maxQueue:5000});
export const CONTROL_SCOPES=Object.freeze({config:'collector_config:v1',lanes:'collector_lanes:v1',queue:'collector_queue:v1',source:'source_control:v1',fence:'writer_fence:v1',hold:'legacy_hold_current:v1'});
export const emptyConfig=()=>({version:1,revision:0,enabled:false,observationStart:null,observeUntil:null,updatedAt:null});
export const effectiveEnabled=(c,now)=>c.enabled===true&&(!c.observeUntil||Date.parse(now)<Date.parse(c.observeUntil));
export function nextConfig(input,previous,now){
  if(!input||Object.keys(input).some(k=>!['expectedRevision','enabled','confirm','observeUntil','clearSourceBlock'].includes(k))||!Number.isSafeInteger(input.expectedRevision)||typeof input.enabled!=='boolean')throw new AnalysticError('INVALID_COLLECTOR_CONFIG');
  if(input.expectedRevision!==previous.revision)throw new AnalysticError('COLLECTOR_CONFIG_CHANGED',409);
  if(input.enabled&&input.confirm!=='enable-continuous-observations')throw new AnalysticError('COLLECTOR_INTENT_REQUIRED',403);
  const until=input.observeUntil===undefined?previous.observeUntil:input.observeUntil;
  if(until!==null&&(!iso(until)||input.enabled&&(Date.parse(until)<=Date.parse(now)||Date.parse(until)-Date.parse(now)>86400000)))throw new AnalysticError('INVALID_OBSERVATION_WINDOW');
  if(input.clearSourceBlock&&(input.enabled||input.confirm!=='verified-source-contract-recovery'))throw new AnalysticError('SOURCE_RECOVERY_INTENT_REQUIRED',403);
  return {version:1,revision:previous.revision+1,enabled:input.enabled,observationStart:input.enabled&&!effectiveEnabled(previous,now)?now:previous.observationStart,observeUntil:until?iso(until):null,updatedAt:now};
}
export function limiterDecision(state,nowMs,lane){
  const s=COLLECTOR_SETTINGS,attempts=(state.attempts||[]).filter(a=>a.at>nowMs-s.windowMs);
  if(state.blockedReason)return {allowed:false,code:state.blockedReason,retryAt:null,attempts};
  if(state.inFlight)return {allowed:false,code:'SOURCE_INFLIGHT_UNCERTAIN',retryAt:null,attempts};
  if(state.cooldownUntil&&Date.parse(state.cooldownUntil)>nowMs)return {allowed:false,code:'SOURCE_COOLDOWN',retryAt:state.cooldownUntil,attempts};
  if(attempts.length>=s.maxRequests)return {allowed:false,code:'SOURCE_BUDGET',retryAt:new Date(attempts[0].at+s.windowMs).toISOString(),attempts};
  // Reserve five of twenty rolling slots for roster observations, including manual /members.
  const laneAttempts=attempts.filter(a=>lane==='roster'?a.lane==='roster':a.lane!=='roster');
  const cap=lane==='roster'?s.rosterReservation:s.maxRequests-s.rosterReservation;
  if(laneAttempts.length>=cap)return {allowed:false,code:'SOURCE_LANE_BUDGET',retryAt:new Date(laneAttempts[0].at+s.windowMs).toISOString(),attempts};
  if(state.nextAllowedAt&&Date.parse(state.nextAllowedAt)>nowMs)return {allowed:false,code:'SOURCE_GAP',retryAt:state.nextAllowedAt,attempts};
  return {allowed:true,attempts};
}
export const headFingerprint=m=>JSON.stringify(['memberId','label','role','group','active','lastCheckinAt','lastCheckoutAt','activeUpdatedAt','deletedAt','accountKind'].map(k=>m[k]??null));
export function emptyCollectorStatus(){return {schemaVersion:1,stateInitialized:false,configRevision:0,enabled:false,effectiveEnabled:false,observationStart:null,observeUntil:null,settings:{...COLLECTOR_SETTINGS},runtime:{state:'disabled',lastTickAt:null,inFlight:false,reason:null},limiter:{used:0,remaining:20,nextAllowedAt:null,cooldownUntil:null,blockedReason:null,uncertainInFlight:false},lanes:[],queue:{known:0,pendingFresh:0,heldLegacy:0,oldestReadAt:null},legacy:{status:'absent',checkpointHash:null,pendingTickets:0}};}
