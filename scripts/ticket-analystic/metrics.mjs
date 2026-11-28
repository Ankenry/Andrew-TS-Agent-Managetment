import {digest,DEFAULT_POLICY,COUNT_UNITS,quantity,dateWindow,iso,AnalysticError} from './contracts.mjs';
import {policy,membershipAt,rosterAt,observedMember} from './registry.mjs';
import {attendanceIntervals,onlineAt,intersect,inWindows} from './attendance.mjs';

const modes=['manual_confirmed','automatic_confirmed','system','unknown'];
const emptyExcluded=()=>Object.fromEntries(['unknownProvenance','unresolvedRecipients','unknownActorRole','unknownAttendance','offlineRecipients','unsupportedBenchmark','invalidTime','conflicts'].map(k=>[k,0]));
export function buildProjection(dataset,filterEcho,asOf){
  const p=policy(dataset.policy),members=(dataset.members||[]).map(observedMember),directory=new Map(members.map(m=>[m.memberId,m]));
  const intervals=attendanceIntervals(dataset.attendanceEvents,asOf),dateRange=dateWindow(filterEcho,asOf);
  const focusShifts=intervals.filter(s=>s.memberId===filterEcho.focusMemberId);
  const selected=filterEcho.shiftIds.length?focusShifts.filter(s=>filterEcho.shiftIds.includes(s.id)):[];
  if(filterEcho.shiftIds.length&&selected.length!==filterEcho.shiftIds.length)throw new AnalysticError('SHIFT_NOT_FOUND',404);
  const windows=filterEcho.shiftIds.length?selected.flatMap(s=>s.checkInAt?([intersect(dateRange,{from:s.checkInAt,toExclusive:s.checkOutAt||asOf})].filter(Boolean)):[]):[dateRange].filter(w=>Date.parse(w.toExclusive)>Date.parse(w.from));
  const label=id=>directory.get(id)?.label||id||'Chưa xác minh người nhận';
  const coverage={status:dataset.coverage?.status||'unavailable',axes:{ticketUniverse:'unknown',actions:'unproven_end',manualProvenance:'partial',recipientIdentity:'partial',roster:'unavailable',attendance:'unavailable',...dataset.coverage?.axes},reasons:[...(dataset.coverage?.reasons||[])],windows,gaps:dataset.coverage?.gaps||[],excluded:emptyExcluded()};
  const revisions={dataset:String(dataset.revision||'0'),policy:String(dataset.policyRevision||'0'),attendance:String(dataset.attendanceRevision||'0')};
  const cohort={id:'cohort:'+digest([filterEcho,revisions,windows]).slice(0,24),method:'equal-online-v1',focusMemberId:filterEcho.focusMemberId,countUnit:COUNT_UNITS.benchmark,windows,clippedByDate:selected.some(s=>s.checkInAt&&Date.parse(s.checkInAt)<Date.parse(dateRange.from)||s.checkOutAt&&Date.parse(s.checkOutAt)>Date.parse(dateRange.toExclusive)),clippedByCutoff:Date.parse(filterEcho.to+'T00:00:00+07:00')+86400000>Date.parse(asOf)||selected.some(s=>!s.checkOutAt||Date.parse(s.checkOutAt)>Date.parse(asOf))};
  const sourceEvents=new Map(),conflicts=new Set();for(const e of dataset.events||[]){const old=sourceEvents.get(e.eventKey);if(old&&digest(old)!==digest(e))conflicts.add(e.eventKey);else sourceEvents.set(e.eventKey,e);}
  const rows=[],comparable=[],candidates=[],eventEvidence=new Map(),offlineRows=new Set();let removals=0,snapshots=0;
  for(const e of sourceEvents.values()){
    eventEvidence.set(e.eventKey,{refs:e.evidenceRefs||[],hashes:e.sourceVersionHashes||[]});
    if(!e.sourceEventId){coverage.excluded.conflicts++;coverage.reasons.push('MISSING_SOURCE_EVENT_ID');continue;}
    if(conflicts.has(e.eventKey)){coverage.excluded.conflicts++;continue;}
    if(!iso(e.occurredAt)){coverage.excluded.invalidTime++;continue;}
    if(!inWindows(e.occurredAt,windows))continue;
    if(filterEcho.csIds.length&&!filterEcho.csIds.includes(e.actor?.memberId))continue;
    if(filterEcho.apps.length&&!filterEcho.apps.includes(e.app))continue;
    if(filterEcho.types.length&&!filterEcho.types.includes(e.ticketType))continue;
    if(filterEcho.assignmentKind!=='all'&&({initial:'initial_assignment',transfer:'transfer',reassignment:'reassignment'}[filterEcho.assignmentKind]!==e.operation))continue;
    const mode=modes.includes(e.provenance)&&!(e.provenance==='manual_confirmed'&&!e.manualEvidenceRef)?e.provenance:'unknown';if(filterEcho.provenance!=='all'&&mode!==filterEcho.provenance)continue;
    if(e.operation==='remove'){removals++;continue;}if(!e.additions?.length){snapshots++;continue;}
    const roleAt=membershipAt(dataset.registry||{},e.actor?.memberId,e.occurredAt),current=directory.get(e.actor?.memberId);
    const actor={memberId:e.actor?.memberId||null,label:label(e.actor?.memberId),role:roleAt?.role||current?.role||null,roleBasis:roleAt?'effective':current?.role?'current':'unknown',accountKind:roleAt?.accountKind||e.actor?.accountKind||'unknown'};
    const roster=rosterAt(dataset.registry||{},e.occurredAt,p);let eligible=null,attendanceUnknown=true;
    if(roster){const states=roster.map(id=>onlineAt(id,e.occurredAt,intervals,dataset.attendanceCoverage));attendanceUnknown=states.includes(null);if(!attendanceUnknown)eligible=roster.filter((_,i)=>states[i]);}
    let reason=null;
    if(conflicts.has(e.eventKey)){reason='SOURCE_EVENT_CONFLICT';coverage.excluded.conflicts++;}
    else if(mode!=='manual_confirmed'){reason=mode==='unknown'?'MANUAL_PROVENANCE_UNVERIFIED':'NON_MANUAL';if(mode==='unknown')coverage.excluded.unknownProvenance++;}
    else if(!roleAt||!p.csRoles.includes(roleAt.role)||roleAt.accountKind!=='human'){reason='CS_ROLE_AT_EVENT_UNVERIFIED';coverage.excluded.unknownActorRole++;}
    else if(e.additions.length!==1||!e.additions[0].memberId||e.additions[0].identity!=='verified'||!e.sourceEventId){reason='UNSUPPORTED_BENCHMARK_GRANT';coverage.excluded.unsupportedBenchmark++;}
    else if(e.actor.memberId===e.additions[0].memberId){reason='SELF_ASSIGNMENT';coverage.excluded.unsupportedBenchmark++;}
    else if(attendanceUnknown){reason='ATTENDANCE_OR_ROSTER_UNKNOWN';coverage.excluded.unknownAttendance++;}
    else if(!eligible.includes(filterEcho.focusMemberId)){reason='FOCUS_OFFLINE';}
    else if(!eligible.includes(e.additions[0].memberId)){
      if(roster.includes(e.additions[0].memberId)){reason='RECIPIENT_OFFLINE';coverage.excluded.offlineRecipients++;}
      else{reason='RECIPIENT_OUTSIDE_ELIGIBLE_ROSTER';coverage.excluded.unsupportedBenchmark++;}
    }
    if(!reason)comparable.push({event:e,eligible,actor});
    candidates.push(e);
    for(let i=0;i<e.additions.length;i++){
      const recipient=e.additions[i];if(!recipient.memberId)coverage.excluded.unresolvedRecipients++;
      if(eligible&&roster.includes(recipient.memberId)&&!eligible.includes(recipient.memberId))offlineRows.add(e.eventKey+':'+i);
      rows.push({rowId:e.eventKey+':'+i,eventKey:e.eventKey,sourceEventId:e.sourceEventId||null,ticketId:e.ticketId,ticketReference:e.ticketReference||null,occurredAt:iso(e.occurredAt),observedAt:iso(e.observedAt)||asOf,actor,recipient:{memberId:recipient.memberId||null,label:recipient.label||label(recipient.memberId),identity:recipient.identity||'unknown'},operation:['initial_assignment','transfer','reassignment','add'].includes(e.operation)?e.operation:'unknown',provenance:mode,manualEvidenceRef:e.manualEvidenceRef||null,fromIds:e.beforeIds??null,toIds:e.afterIds??null,app:e.app||null,ticketType:e.ticketType||null,eligibleIds:eligible,comparisonIncluded:!reason,exclusionReason:reason,links:{audit:'/api/ticket-analystic/events/'+encodeURIComponent(e.eventKey),helpdeskTicket:e.ticketReference?'https://helpdesk.avada.net/tickets/'+encodeURIComponent(e.ticketReference):null}});
    }
  }
  rows.sort((a,b)=>b.occurredAt.localeCompare(a.occurredAt)||a.rowId.localeCompare(b.rowId));
  if(coverage.excluded.unknownProvenance)coverage.axes.manualProvenance='partial';
  if(coverage.excluded.unresolvedRecipients)coverage.axes.recipientIdentity='partial';
  if(coverage.excluded.unknownActorRole)coverage.axes.roster='partial';
  if(coverage.excluded.unknownAttendance)coverage.axes.attendance='partial';
  if(coverage.excluded.invalidTime||coverage.excluded.conflicts){coverage.axes.actions='partial';coverage.reasons.push('QUARANTINED_EVENT');}
  const complete=coverage.status==='complete'&&Object.values(coverage.axes).every(v=>v==='complete');
  if(!complete&&coverage.status==='complete')coverage.status='partial';
  const ids=new Set([...members.filter(m=>m.group===p.technicalGroup&&p.technicalRoles.includes(m.role)).map(m=>m.memberId),...rows.map(r=>r.recipient.memberId)]);
  const expectations=new Map(),actuals=new Map();for(const c of comparable){for(const id of c.eligible)expectations.set(id,(expectations.get(id)||0)+1/c.eligible.length);const id=c.event.additions[0].memberId;actuals.set(id,(actuals.get(id)||0)+1);}
  const N=comparable.length,focusId=filterEcho.focusMemberId;
  const comparison=(actual,expected,n)=>({actual:n?actual:null,expected,actualShare:n?actual/n:null,expectedShare:n&&expected!==null?expected/n:null,deltaSharePp:n&&expected!==null?100*(actual-expected)/n:null,deficit:expected===null?null:expected-actual,shortfall:expected===null?null:Math.max(expected-actual,0),underAllocation:n&&expected!==null?Math.max(expected-actual,0)/n:null});
  const hasBenchmark=N>0;
  const byRecipient=new Map(),byActor=new Map();for(const row of rows){for(const [map,key]of [[byRecipient,row.recipient.memberId],[byActor,row.actor.memberId]]){const rr=map.get(key)||[];rr.push(row);map.set(key,rr);}}
  const memberRows=[...ids].map(id=>{const rr=byRecipient.get(id)||[];return {memberId:id,label:label(id),observedAdditions:rr.length,observedActions:new Set(rr.map(r=>r.eventKey)).size,uniqueTickets:new Set(rr.map(r=>r.ticketId)).size,benchmarkActual:hasBenchmark&&id!==null?(actuals.get(id)||0):null,expected:hasBenchmark&&id!==null?(expectations.get(id)||0):null,actualShare:N&&id!==null?(actuals.get(id)||0)/N:null,expectedShare:N&&id!==null?(expectations.get(id)||0)/N:null};}).filter(r=>r.observedAdditions||r.expected!==null||r.memberId!==null);
  const csIds=[...new Set(rows.filter(r=>p.csRoles.includes(r.actor.role)).map(r=>r.actor.memberId))].filter(Boolean);
  const csRows=csIds.map(id=>{const rr=byActor.get(id)||[],cc=comparable.filter(c=>c.actor.memberId===id),n=cc.length,expected=new Map(),actual=new Map();for(const c of cc){for(const m of c.eligible)expected.set(m,(expected.get(m)||0)+1/c.eligible.length);const m=c.event.additions[0].memberId;actual.set(m,(actual.get(m)||0)+1);}
    const focus=comparison(actual.get(focusId)||0,n?expected.get(focusId)||0:null,n),tvd=n?[...new Set([...expected.keys(),...actual.keys()])].reduce((sum,m)=>sum+Math.abs((actual.get(m)||0)-(expected.get(m)||0)),0)/(2*n):null;
    return {memberId:id,label:label(id),observedAdditions:rr.length,observedUniqueTickets:new Set(rr.map(r=>r.ticketId)).size,observedRoleBasis:rr.every(r=>r.actor.roleBasis==='effective')?'effective':'current',sampleEvents:n,sampleTickets:new Set(cc.map(c=>c.event.ticketId)).size,focus,tvd,score:filterEcho.metric==='andrew_under_allocation'?focus.underAllocation:tvd,metric:filterEcho.metric,minimumSample:p.minimumSample,sampleStatus:n>=p.minimumSample?'sufficient':n?'insufficient_sample':'unavailable',rank:null,coverageStatus:coverage.status};});
  csRows.sort((a,b)=>(b.score??-1)-(a.score??-1)||b.sampleEvents-a.sampleEvents||a.memberId.localeCompare(b.memberId));
  const rankable=csRows.filter(r=>r.sampleStatus==='sufficient');const rankingAvailable=complete&&rankable.length>0;
  if(rankingAvailable)rankable.forEach((r,i)=>r.rank=i+1);
  const ranking={metric:filterEcho.metric,minimumSample:p.minimumSample,thresholdLabel:'Ngưỡng số mẫu, không phải ý nghĩa thống kê',status:rankingAvailable?'complete':hasBenchmark?(complete?'insufficient_sample':'verified_subset'):'unavailable',rankingAvailable,reason:rankingAvailable?null:!hasBenchmark?'NO_COMPARABLE_EVENTS':!complete?'PARTIAL_COVERAGE':'INSUFFICIENT_SAMPLE',topCsId:rankingAvailable&&rankable[0].score>0?rankable[0].memberId:null,rows:csRows};
  const visibleRows=filterEcho.tsIds.length?rows.filter(r=>filterEcho.tsIds.includes(r.recipient.memberId)):rows;
  const visibleMembers=memberRows.filter(r=>!filterEcho.tsIds.length||filterEcho.tsIds.includes(r.memberId));
  const chartRows=visibleMembers.filter(r=>r.observedAdditions).map(r=>({memberId:r.memberId,label:r.label,count:r.observedAdditions,share:visibleRows.length?r.observedAdditions/visibleRows.length:null}));
  const chart={basis:COUNT_UNITS.observed,includesUnknownProvenance:visibleRows.some(r=>r.provenance==='unknown'),includesUnresolvedRecipients:visibleRows.some(r=>!r.recipient.memberId),denominator:visibleRows.length,rows:chartRows};
  const countRows=fn=>visibleRows.filter(fn).length,actionCount=fn=>new Set(visibleRows.filter(fn).map(r=>r.eventKey)).size;
  const rawComplete=coverage.axes.ticketUniverse==='complete'&&coverage.axes.actions==='complete'&&(!filterEcho.tsIds.length||coverage.axes.recipientIdentity==='complete')&&(!filterEcho.csIds.length||coverage.axes.roster==='complete');
  const counts=Object.fromEntries(Object.entries({additions:visibleRows.length,actions:actionCount(()=>true),uniqueTickets:new Set(visibleRows.map(r=>r.ticketId)).size,csAccountAdditions:countRows(r=>p.csRoles.includes(r.actor.role)),manualConfirmedAdditions:countRows(r=>r.provenance==='manual_confirmed'),automaticAdditions:countRows(r=>r.provenance==='automatic_confirmed'),systemAdditions:countRows(r=>r.provenance==='system'),unknownProvenanceAdditions:countRows(r=>r.provenance==='unknown'),unresolvedRecipientAdditions:countRows(r=>!r.recipient.memberId),transfers:actionCount(r=>r.operation==='transfer'),reassignments:actionCount(r=>r.operation==='reassignment'),selfAssignments:actionCount(r=>r.actor.memberId&&r.actor.memberId===r.recipient.memberId),removalActions:removals,snapshotActions:snapshots,offlineRecipientAdditions:countRows(r=>offlineRows.has(r.rowId))}).map(([k,n])=>[k,quantity(n,rawComplete&&(k!=='offlineRecipientAdditions'||coverage.axes.attendance==='complete'&&coverage.axes.roster==='complete'))]));
  const focusRows=rows.filter(r=>r.recipient.memberId===focusId);
  const summary={countUnit:COUNT_UNITS.observed,counts,focus:{memberId:focusId,observedAdditions:focusRows.length,observedCsAccountAdditions:focusRows.filter(r=>p.csRoles.includes(r.actor.role)).length,...comparison(actuals.get(focusId)||0,N?expectations.get(focusId)||0:null,N)},benchmark:{countUnit:COUNT_UNITS.benchmark,status:!N?'unavailable':complete?'complete':'verified_subset',comparableEvents:N,excludedActions:candidates.length-N,reason:!N?'NO_COMPARABLE_EVENTS':!complete?'PARTIAL_COVERAGE':null},members:visibleMembers,bars:chart,pie:chart,ranking};
  const byTicket=new Map();for(const row of visibleRows){const rr=byTicket.get(row.ticketId)||[];rr.push(row);byTicket.set(row.ticketId,rr);}
  const tickets=[...byTicket].map(([id,rr])=>({ticketId:id,ticketReference:rr[0].ticketReference,observedAdditions:rr.length,observedActions:new Set(rr.map(r=>r.eventKey)).size,eventKeys:[...new Set(rr.map(r=>r.eventKey))],helpdeskTicket:rr[0].links.helpdeskTicket}));
  const shifts=focusShifts.filter(s=>!s.checkInAt||Date.parse(s.checkInAt)<Date.parse(dateRange.toExclusive)).filter(s=>!s.checkOutAt||Date.parse(s.checkOutAt)>Date.parse(dateRange.from)).map(s=>({...s,effectiveWindow:s.checkInAt?intersect(dateRange,{from:s.checkInAt,toExclusive:s.checkOutAt||asOf}):null}));
  return {asOf,revisions,filterEcho,cohort,coverage,summary,rows:visibleRows,tickets,members,shifts,eventEvidence,policy:p};
}
