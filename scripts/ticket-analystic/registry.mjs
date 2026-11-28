import {DEFAULT_POLICY,AnalysticError,iso} from './contracts.mjs';
export function policy(input={}){
  const p={...DEFAULT_POLICY,...input};
  if(!Number.isInteger(p.minimumSample)||p.minimumSample<1||p.minimumSample>10000)throw new AnalysticError('INVALID_THRESHOLD');
  for(const k of ['technicalRoles','csRoles'])if(!Array.isArray(p[k])||!p[k].length||p[k].some(x=>typeof x!=='string'||!/^[A-Z]{1,10}$/.test(x)))throw new AnalysticError('INVALID_ROLES');
  if(typeof p.technicalGroup!=='string'||!p.technicalGroup||typeof p.focusMemberId!=='string')throw new AnalysticError('INVALID_REGISTRY');
  return Object.fromEntries(Object.keys(DEFAULT_POLICY).map(k=>[k,p[k]]));
}
export function membershipAt(registry,id,time){
  const t=Date.parse(time);const rows=(registry.memberships||[]).filter(m=>m.memberId===id&&m.verified===true&&iso(m.effectiveFrom)&&Date.parse(m.effectiveFrom)<=t&&(!m.effectiveTo||t<Date.parse(m.effectiveTo)));
  return rows.length===1?rows[0]:null;
}
export function rosterAt(registry,time,p){
  const t=Date.parse(time);
  if(!(registry.coverage||[]).some(w=>w.complete===true&&Date.parse(w.from)<=t&&t<Date.parse(w.toExclusive)))return null;
  const ids=[...new Set((registry.memberships||[]).map(m=>m.memberId))];const result=[];
  for(const id of ids){const overlap=(registry.memberships||[]).filter(m=>m.memberId===id&&m.verified===true&&Date.parse(m.effectiveFrom)<=t&&(!m.effectiveTo||t<Date.parse(m.effectiveTo)));if(overlap.length>1)return null;const m=membershipAt(registry,id,time);if(!m)continue;if(m.group===p.technicalGroup&&p.technicalRoles.includes(m.role)){
    if(m.accountKind==='unknown')return null;
    if(m.accountKind==='human')result.push(id);
  }}return result.sort();
}
export function observedMember(m){return {memberId:String(m.memberId||m.id||''),label:String(m.label||m.displayName||m.memberId||m.id||'Unknown').slice(0,160),role:typeof m.role==='string'?m.role:null,group:typeof m.group==='string'?m.group:null,observedAt:iso(m.observedAt),effectiveFrom:null,effectiveTo:null,accountKind:['human','service'].includes(m.accountKind)?m.accountKind:'unknown',currentOnline:typeof m.active==='boolean'?m.active:null,currentStateBasis:'latest_observation_not_history'};}
