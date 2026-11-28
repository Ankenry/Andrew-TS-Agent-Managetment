import {digest,iso} from './contracts.mjs';
export function attendanceIntervals(events=[],asOf=new Date().toISOString()){
  const byId=new Map(),conflict=new Set();
  for(const e of events){if(!e.id||!e.memberId||!iso(e.actualAt)||e.timestampBasis!=='authoritative_event'||!['checkin','checkout'].includes(e.type))continue;
    const old=byId.get(e.id);if(old&&digest({...old,observedAt:null})!==digest({...e,observedAt:null}))conflict.add(e.id);else byId.set(e.id,e);
  }
  const members=new Map();for(const e of byId.values()){const rows=members.get(e.memberId)||[];rows.push(e);members.set(e.memberId,rows);}
  const result=[];
  for(const[id,rows]of members){rows.sort((a,b)=>Date.parse(a.actualAt)-Date.parse(b.actualAt)||(a.sourceOrder??0)-(b.sourceOrder??0)||a.id.localeCompare(b.id));let open=null;const byTime=new Map();for(const e of rows){const t=Date.parse(e.actualAt),group=byTime.get(t)||[];group.push(e);byTime.set(t,group);}
    for(let i=0;i<rows.length;i++){
      const e=rows[i],same=byTime.get(Date.parse(e.actualAt));
      const ambiguous=conflict.has(e.id)||(same.length>1&&same.some(x=>x.sourceOrder==null))||e.completeness!=='history_complete';
      if(e.type==='checkin'){
        if(open){open.state='ambiguous';open.qualityFlags.push('missing_checkout_before_next_checkin');open.verifiedThrough=open.checkInAt;}
        open={id:'shift:'+digest([id,e.id]).slice(0,32),memberId:id,checkInAt:iso(e.actualAt),checkOutAt:null,state:ambiguous?'ambiguous':'open',verifiedThrough:ambiguous?null:asOf,sourceEventIds:[e.id],qualityFlags:ambiguous?['unproven_or_conflicting_event']:[],effectiveWindow:null};result.push(open);
      }else if(open){open.checkOutAt=iso(e.actualAt);open.sourceEventIds.push(e.id);if(ambiguous||open.state==='ambiguous'){open.state='ambiguous';open.qualityFlags.push('unproven_checkout');}else{open.state='closed';open.verifiedThrough=open.checkOutAt;}open=null;
      }else result.push({id:'shift:'+digest([id,e.id]).slice(0,32),memberId:id,checkInAt:null,checkOutAt:iso(e.actualAt),state:'incomplete',verifiedThrough:null,sourceEventIds:[e.id],qualityFlags:['missing_checkin'],effectiveWindow:null});
    }
  }return result.sort((a,b)=>(a.checkInAt||a.checkOutAt||'').localeCompare(b.checkInAt||b.checkOutAt||'')||a.memberId.localeCompare(b.memberId)||a.id.localeCompare(b.id));
}
export function onlineAt(id,time,intervals,coverage=[]){
  const t=Date.parse(time);
  if(!coverage.some(w=>w.complete===true&&(w.memberIds||[]).includes(id)&&Date.parse(w.from)<=t&&t<Date.parse(w.toExclusive)))return null;
  const uncertain=intervals.some(s=>s.memberId===id&&['incomplete','ambiguous'].includes(s.state)&&(!s.checkInAt||Date.parse(s.checkInAt)<=t)&&(!s.checkOutAt||t<Date.parse(s.checkOutAt)));
  if(uncertain)return null;
  return intervals.some(s=>s.memberId===id&&['open','closed'].includes(s.state)&&Date.parse(s.checkInAt)<=t&&t<Date.parse(s.checkOutAt||s.verifiedThrough||'')&&t<Date.parse(s.verifiedThrough||''));
}
export function intersect(a,b){const from=Math.max(Date.parse(a.from),Date.parse(b.from)),to=Math.min(Date.parse(a.toExclusive),Date.parse(b.toExclusive));return to>from?{from:new Date(from).toISOString(),toExclusive:new Date(to).toISOString()}:null;}
export const inWindows=(time,windows)=>windows.some(w=>Date.parse(w.from)<=Date.parse(time)&&Date.parse(time)<Date.parse(w.toExclusive));
