import {createHash} from 'node:crypto';

export const CONTRACT_VERSION = 'ticket-analystic.v2';
export const TIMEZONE = 'Asia/Ho_Chi_Minh';
export const ANDREW_ID = 'HEYWuzF9rTdG59pE8TNtBKL6W1x1';
export const METRICS = ['andrew_under_allocation', 'team_tvd'];
export const COUNT_UNITS = {observed:'recipient_additions', actions:'assignment_actions', tickets:'unique_tickets', benchmark:'comparable_single_recipient_grants'};
export const DEFAULT_POLICY = Object.freeze({minimumSample:20, technicalRoles:['TS'], technicalGroup:'TS2', csRoles:['CS','CST','CSR','CSL'], focusMemberId:ANDREW_ID});
export class AnalysticError extends Error {
  constructor(code,status=400){super(code);this.code=code;this.status=status;}
}
export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const validTime = value => typeof value==='string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value));
export const iso = value => validTime(value)?new Date(value).toISOString():null;
const list = value => {
  const items=Array.isArray(value)?value:String(value||'').split(',');
  if(items.length>100)throw new AnalysticError('INVALID_FILTER');
  if(items.some(x=>typeof x!=='string'||x.length>200||/[\u0000-\u001f]/.test(x)))throw new AnalysticError('INVALID_FILTER');
  return [...new Set(items.map(x=>String(x).trim()).filter(Boolean))].sort();
};
function day(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value+'T00:00:00Z'))||new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value)throw new AnalysticError('INVALID_DATE');
  return value;
}
export function filters(input={},policy=DEFAULT_POLICY){
  const from=day(input.from),to=day(input.to);
  const start=Date.parse(from+'T00:00:00+07:00'),end=Date.parse(to+'T00:00:00+07:00')+86400000;
  if(end<=start||end-start>366*86400000)throw new AnalysticError('INVALID_RANGE');
  const assignmentKind=input.assignmentKind||'all',provenance=input.provenance||'all',metric=input.metric||'andrew_under_allocation';
  if(!['all','initial','transfer','reassignment'].includes(assignmentKind)||!['all','manual_confirmed','automatic_confirmed','system','unknown'].includes(provenance)||!METRICS.includes(metric))throw new AnalysticError('INVALID_FILTER');
  const focusMemberId=String(input.focusMemberId||policy.focusMemberId);
  if(!/^[\w:.-]{1,160}$/.test(focusMemberId))throw new AnalysticError('INVALID_MEMBER');
  return {from,to,timeZone:TIMEZONE,focusMemberId,shiftIds:list(input.shiftIds),tsIds:list(input.tsIds),csIds:list(input.csIds),apps:list(input.apps),types:list(input.types),assignmentKind,provenance,metric};
}
export function dateWindow(f,asOf){return {from:new Date(f.from+'T00:00:00+07:00').toISOString(),toExclusive:new Date(Math.min(Date.parse(f.to+'T00:00:00+07:00')+86400000,Date.parse(asOf))).toISOString()};}
export const quantity = (observed,complete) => ({observed,total:complete?observed:null,status:complete?'complete':'partial'});

// Schema is the canonical machine contract; all fixtures and API responses validate against it.
const str={type:'string'},num={type:'number'},int={type:'integer'},bool={type:'boolean'};
const nullable=s=>({anyOf:[s,{type:'null'}]});
const enumeration=values=>({type:'string',enum:values});
const array=items=>({type:'array',items});
const object=(properties,required=Object.keys(properties),extra=false)=>({type:'object',properties,required,additionalProperties:extra});
const q=object({observed:int,total:nullable(int),status:enumeration(['complete','partial','unavailable'])});
const windowSchema=object({from:str,toExclusive:str});
const filterSchema=object({from:str,to:str,timeZone:{const:TIMEZONE},focusMemberId:str,shiftIds:array(str),tsIds:array(str),csIds:array(str),apps:array(str),types:array(str),assignmentKind:enumeration(['all','initial','transfer','reassignment']),provenance:enumeration(['all','manual_confirmed','automatic_confirmed','system','unknown']),metric:enumeration(METRICS)});
const coverageSchema=object({status:enumeration(['complete','partial','unavailable']),axes:object({ticketUniverse:str,actions:str,manualProvenance:str,recipientIdentity:str,roster:str,attendance:str}),reasons:array(str),windows:array(windowSchema),gaps:array(object({from:nullable(str),toExclusive:nullable(str),reason:str})),excluded:object({unknownProvenance:int,unresolvedRecipients:int,unknownActorRole:int,unknownAttendance:int,offlineRecipients:int,unsupportedBenchmark:int,invalidTime:int,conflicts:int})});
const revisionsSchema=object({dataset:str,policy:str,attendance:str});
const cohortSchema=object({id:nullable(str),method:{const:'equal-online-v1'},focusMemberId:str,countUnit:{const:COUNT_UNITS.benchmark},windows:array(windowSchema),clippedByDate:bool,clippedByCutoff:bool});
const countsSchema=object({additions:q,actions:q,uniqueTickets:q,csAccountAdditions:q,manualConfirmedAdditions:q,automaticAdditions:q,systemAdditions:q,unknownProvenanceAdditions:q,unresolvedRecipientAdditions:q,transfers:q,reassignments:q,selfAssignments:q,removalActions:q,snapshotActions:q,offlineRecipientAdditions:q});
const comparisonFields={actual:nullable(int),expected:nullable(num),actualShare:nullable(num),expectedShare:nullable(num),deltaSharePp:nullable(num),deficit:nullable(num),shortfall:nullable(num),underAllocation:nullable(num)};
const memberRow=object({memberId:nullable(str),label:str,observedAdditions:int,observedActions:int,uniqueTickets:int,benchmarkActual:nullable(int),expected:nullable(num),actualShare:nullable(num),expectedShare:nullable(num)});
const csRow=object({memberId:str,label:str,observedAdditions:int,observedUniqueTickets:int,observedRoleBasis:enumeration(['effective','current','unknown']),sampleEvents:int,sampleTickets:int,focus:object(comparisonFields),tvd:nullable(num),score:nullable(num),metric:enumeration(METRICS),minimumSample:int,sampleStatus:enumeration(['sufficient','insufficient_sample','unavailable']),rank:nullable(int),coverageStatus:enumeration(['complete','partial','unavailable'])});
const chartSchema=object({basis:{const:COUNT_UNITS.observed},includesUnknownProvenance:bool,includesUnresolvedRecipients:bool,denominator:int,rows:array(object({memberId:nullable(str),label:str,count:int,share:nullable(num)}))});
const rankingSchema=object({metric:enumeration(METRICS),minimumSample:int,thresholdLabel:str,status:enumeration(['complete','verified_subset','unavailable','insufficient_sample']),rankingAvailable:bool,reason:nullable(str),topCsId:nullable(str),rows:array(csRow)});
const eventSchema=object({rowId:str,eventKey:str,sourceEventId:nullable(str),ticketId:str,ticketReference:nullable(str),occurredAt:nullable(str),observedAt:str,actor:object({memberId:nullable(str),label:str,role:nullable(str),roleBasis:enumeration(['effective','current','unknown']),accountKind:enumeration(['human','service','unknown'])}),recipient:object({memberId:nullable(str),label:str,identity:enumeration(['verified','name_only','unknown'])}),operation:enumeration(['initial_assignment','transfer','reassignment','add','unknown']),provenance:enumeration(['manual_confirmed','automatic_confirmed','system','unknown']),manualEvidenceRef:nullable(str),fromIds:nullable(array(str)),toIds:nullable(array(str)),app:nullable(str),ticketType:nullable(str),eligibleIds:nullable(array(str)),comparisonIncluded:bool,exclusionReason:nullable(str),links:object({audit:str,helpdeskTicket:nullable(str)})});
const pageSchema=item=>object({countUnit:str,items:array(item),total:int,populationTotal:nullable(int),limit:int,nextCursor:nullable(str),complete:bool});
const memberSchema=object({memberId:str,label:str,role:nullable(str),group:nullable(str),observedAt:nullable(str),effectiveFrom:nullable(str),effectiveTo:nullable(str),accountKind:enumeration(['human','service','unknown']),currentOnline:nullable(bool),currentStateBasis:{const:'latest_observation_not_history'}});
const shiftSchema=object({id:str,memberId:str,checkInAt:nullable(str),checkOutAt:nullable(str),state:enumeration(['closed','open','incomplete','ambiguous']),verifiedThrough:nullable(str),sourceEventIds:array(str),qualityFlags:array(str),effectiveWindow:nullable(windowSchema)});
const policySchema=object({minimumSample:int,technicalRoles:array(str),technicalGroup:str,csRoles:array(str),focusMemberId:str});
const collectorSchema=object({schemaVersion:{const:1},stateInitialized:bool,configRevision:int,enabled:bool,effectiveEnabled:bool,observationStart:nullable(str),observeUntil:nullable(str),settings:object({rosterMs:{const:60000},headMs:{const:120000},sweepMs:{const:300000},actionsMs:{const:30000},maxRequests:{const:20},windowMs:{const:300000},minGapMs:{const:1000},rosterReservation:{const:5},maxQueue:{const:5000}}),runtime:object({state:str,lastTickAt:nullable(str),inFlight:bool,reason:nullable(str)}),limiter:object({used:int,remaining:int,nextAllowedAt:nullable(str),cooldownUntil:nullable(str),blockedReason:nullable(str),uncertainInFlight:bool}),lanes:array(object({name:str,nextDueAt:nullable(str),lastObservedAt:nullable(str),state:str})),queue:object({known:int,pendingFresh:int,heldLegacy:int,oldestReadAt:nullable(str)}),legacy:object({status:str,checkpointHash:nullable(str),pendingTickets:int})});
const dataSchemas={
  collector:collectorSchema,
  capabilities:object({schemaReady:bool,trackingStartedAt:nullable(str),writesEnabled:bool,scheduleEnabled:bool,attendanceAccess:str,assignmentAccess:str,setupRequirements:array(str),defaultPolicy:policySchema}),
  members:object({items:array(memberSchema),total:int,complete:bool}),
  shifts:object({items:array(shiftSchema),total:int,complete:bool}),
  summary:object({countUnit:{const:COUNT_UNITS.observed},counts:countsSchema,focus:object({memberId:str,observedAdditions:int,observedCsAccountAdditions:int,...comparisonFields}),benchmark:object({countUnit:{const:COUNT_UNITS.benchmark},status:enumeration(['complete','verified_subset','unavailable']),comparableEvents:int,excludedActions:int,reason:nullable(str)}),members:array(memberRow),bars:chartSchema,pie:chartSchema,ranking:rankingSchema}),
  events:pageSchema(eventSchema),
  tickets:pageSchema(object({ticketId:str,ticketReference:nullable(str),observedAdditions:int,observedActions:int,eventKeys:array(str),helpdeskTicket:nullable(str)})),
  'cs-ranking':rankingSchema,
  registry:object({revision:str,policy:policySchema,effectiveMembershipCount:int,historyStatus:str}),
  coverage:coverageSchema,
  event:object({eventKey:str,rows:array(eventSchema),evidenceRefs:array(str),sourceVersionHashes:array(str)}),
  sync:object({enabled:bool,running:bool,lastRun:nullable(str),state:str,retryAt:nullable(str)})
};
const common={ok:{const:true},contractVersion:{const:CONTRACT_VERSION},route:str,dataMode:enumeration(['live','synthetic_fixture']),serverTime:str,asOf:str,snapshotId:nullable(str),revisions:revisionsSchema,filterEcho:nullable(filterSchema),cohort:cohortSchema,coverage:coverageSchema};
export const RESPONSE_SCHEMAS=Object.fromEntries(Object.entries(dataSchemas).map(([route,data])=>[route,object({...common,route:{const:route},data})]));
export const ERROR_SCHEMA=object({ok:{const:false},contractVersion:{const:CONTRACT_VERSION},route:str,dataMode:enumeration(['live','synthetic_fixture']),serverTime:str,asOf:nullable(str),snapshotId:nullable(str),revisions:nullable(revisionsSchema),filterEcho:nullable(filterSchema),cohort:nullable(cohortSchema),coverage:nullable(coverageSchema),error:object({code:str,message:str,retryAfterMs:nullable(int)})});
export const API_SCHEMA={$schema:'https://json-schema.org/draft/2020-12/schema',title:CONTRACT_VERSION,oneOf:[...Object.values(RESPONSE_SCHEMAS),ERROR_SCHEMA]};

export function validateSchema(value,schema,path='$'){
  if(schema.anyOf){if(!schema.anyOf.some(s=>{try{validateSchema(value,s,path);return true;}catch{return false;}}))throw Error(path+': anyOf');return;}
  if('const'in schema&&value!==schema.const)throw Error(path+': const');
  if(schema.enum&&!schema.enum.includes(value))throw Error(path+': enum');
  const type=value===null?'null':Array.isArray(value)?'array':typeof value;
  if(schema.type&&!(schema.type==='integer'?Number.isSafeInteger(value):type===schema.type))throw Error(path+': '+schema.type);
  if(type==='number'&&!Number.isFinite(value))throw Error(path+': finite');
  if(schema.type==='object'){
    for(const k of schema.required||[])if(!Object.hasOwn(value,k))throw Error(path+'.'+k+': required');
    for(const[k,v]of Object.entries(value)){if(!schema.properties[k]){if(schema.additionalProperties===false)throw Error(path+'.'+k+': unknown');}else validateSchema(v,schema.properties[k],path+'.'+k);}
  }
  if(schema.type==='array')value.forEach((v,i)=>validateSchema(v,schema.items,path+'['+i+']'));
}
export function validateResponse(value){validateSchema(value,value.ok?RESPONSE_SCHEMAS[value.route]||{}:ERROR_SCHEMA);if(value.ok&&!RESPONSE_SCHEMAS[value.route])throw Error('unknown route');return value;}
export function errorEnvelope(code,status=400,{route='',snapshot=null,now=new Date().toISOString(),dataMode='live'}={}){
  return {status,body:validateResponse({ok:false,contractVersion:CONTRACT_VERSION,route,dataMode,serverTime:now,asOf:snapshot?.asOf||null,snapshotId:snapshot?.snapshotId||null,revisions:snapshot?.revisions||null,filterEcho:snapshot?.filterEcho||null,cohort:snapshot?.cohort||null,coverage:snapshot?.coverage||null,error:{code,message:code,retryAfterMs:null}})};
}
