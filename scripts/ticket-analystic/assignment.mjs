import {digest,iso} from './contracts.mjs';
const text=(v,max=160)=>typeof v==='string'?v.replace(/[\u0000-\u001f]/g,' ').slice(0,max):null;
const id=v=>typeof v==='string'&&/^[\w:.-]{1,200}$/.test(v)?v:null;
function memberIds(value){
  if(!Array.isArray(value))return null;const ids=value.map(x=>typeof x==='string'?id(x):id(x?.memberId||x?.id));
  return ids.some(x=>!x)?null:[...new Set(ids)].sort();
}
export function normalizeMember(row,observedAt){
  const memberId=id(row.id||row.memberId);if(!memberId)return null;
  // Never copy the raw member (crmToken/fcmToken/etc). Current role is not history.
  return {memberId,label:text(row.displayName)||memberId,role:text(row.role,20),group:text(row.group,40),active:typeof row.active==='boolean'?row.active:null,observedAt:iso(observedAt),lastCheckinAt:iso(row.lastCheckinAt),lastCheckoutAt:iso(row.lastCheckoutAt),activeUpdatedAt:iso(row.activeUpdatedAt),deletedAt:iso(row.deletedAt),accountKind:'unknown'};
}
export function normalizeAction(action,ticket,observedAt,{attest=()=>null,observationIndex=0}={}){
  const m=action.metadata||{};if(m.field!=='members'&&!['assignTicket','unassignTicket'].includes(action.type))return null;
  const ticketId=id(ticket.id||action.ticketId);if(!ticketId)return null;
  const sourceEventId=id(action.id),beforeIds=memberIds(m.oldValue),afterIds=memberIds(m.newValue);
  const actor={memberId:id(action.author?.memberId),accountKind:'unknown'};
  let additions=[],operation='snapshot';
  if(beforeIds&&afterIds){
    additions=afterIds.filter(x=>!beforeIds.includes(x)).map(memberId=>({memberId,label:memberId,identity:'verified'}));
    const removed=beforeIds.filter(x=>!afterIds.includes(x));
    operation=additions.length?(removed.length?'transfer':beforeIds.length?'add':'initial_assignment'):removed.length?'remove':'snapshot';
  }else{
    // Preserve an observed addition without guessing its historical member ID.
    const added=/^Added member (.{1,160})$/.exec(m.description||''),removed=/^Removed member (.{1,160})$/.exec(m.description||'');
    if(added){operation='add';additions=[{memberId:null,label:text(added[1]),identity:'name_only'}];}
    else if(removed)operation='remove';
  }
  const safe={ticketId,sourceEventId,type:text(action.type,50),field:'members',occurredAt:iso(action.createdAt),actorId:actor.memberId,beforeIds,afterIds,operation,additions};
  const hash=digest(safe),eventKey='hd:'+digest(sourceEventId?[ticketId,sourceEventId]:[ticketId,'unidentified-observation',hash,observedAt,observationIndex]).slice(0,40);
  // Only a reviewed producer adapter can attest exact immutable evidence. Raw flags are ignored.
  const proof=sourceEventId?attest({sourceEventId,ticketId,evidenceHash:hash}):null;
  const verified=proof?.evidenceHash===hash&&proof?.sourceEventId===sourceEventId&&typeof proof?.reference==='string';
  const provenance=verified&&['manual_confirmed','automatic_confirmed','system'].includes(proof.mode)?proof.mode:'unknown';
  if(verified&&['human','service'].includes(proof.accountKind))actor.accountKind=proof.accountKind;
  return {eventKey,sourceEventId,ticketId,ticketReference:text(ticket.ticketId,80),occurredAt:safe.occurredAt,observedAt:iso(observedAt),actor,provenance,manualEvidenceRef:provenance==='manual_confirmed'?text(proof.reference,200):null,operation,beforeIds,afterIds,additions,app:text(ticket.appName),ticketType:text(ticket.type,60),attributeTimeBasis:'current_snapshot',evidenceRefs:['helpdesk:ticket:'+ticketId+':action:'+(sourceEventId||'unidentified')],sourceVersionHashes:[hash]};
}
