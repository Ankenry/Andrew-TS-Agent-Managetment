import {randomUUID,createHmac,timingSafeEqual} from 'node:crypto';
import {CONTRACT_VERSION,COUNT_UNITS,DEFAULT_POLICY,AnalysticError,filters,digest,validateResponse,errorEnvelope} from './contracts.mjs';
import {buildProjection} from './metrics.mjs';

export const emptyDataset=()=>({schemaReady:false,revision:'0',policyRevision:'0',attendanceRevision:'0',members:[],events:[],attendanceEvents:[],attendanceCoverage:[],registry:{memberships:[],coverage:[]},policy:{...DEFAULT_POLICY},coverage:{status:'unavailable',reasons:['SCHEMA_UNAVAILABLE']}});

export function createReadApi({load,now=()=>new Date().toISOString(),ttlMs=600000,maxSnapshots=64,id=()=>randomUUID(),secret=randomUUID()}={}){
  const snapshots=new Map();
  const pack=value=>{const data=Buffer.from(JSON.stringify(value)).toString('base64url');return data+'.'+createHmac('sha256',secret).update(data).digest('base64url');};
  const unpack=value=>{try{const[a,b]=value.split('.'),expected=createHmac('sha256',secret).update(a).digest('base64url');if(!b||b.length!==expected.length||!timingSafeEqual(Buffer.from(b),Buffer.from(expected)))throw Error();return JSON.parse(Buffer.from(a,'base64url'));}catch{throw new AnalysticError('CURSOR_STALE',409);}};
  function envelope(route,s,data){return validateResponse({ok:true,contractVersion:CONTRACT_VERSION,route,dataMode:s.dataset.dataMode==='synthetic_fixture'?'synthetic_fixture':'live',serverTime:now(),asOf:s.asOf,snapshotId:s.snapshotId,revisions:s.revisions,filterEcho:s.filterEcho,cohort:s.cohort,coverage:s.coverage,data});}
  function page(s,rows,countUnit,params){
    const limit=Number(params.get('limit')||50);if(!Number.isInteger(limit)||limit<1||limit>200)throw new AnalysticError('INVALID_LIMIT');
    let offset=0;const cursor=params.get('cursor');if(cursor){const decoded=unpack(cursor);if(decoded.snapshotId!==s.snapshotId||decoded.countUnit!==countUnit||decoded.filterHash!==digest(s.filterEcho)||!Number.isSafeInteger(decoded.offset)||decoded.offset<0)throw new AnalysticError('CURSOR_STALE',409);offset=decoded.offset;}
    const items=rows.slice(offset,offset+limit),next=offset+items.length;
    const populationComplete=s.coverage.axes.ticketUniverse==='complete'&&s.coverage.axes.actions==='complete'&&(!s.filterEcho.tsIds.length||s.coverage.axes.recipientIdentity==='complete')&&(!s.filterEcho.csIds.length||s.coverage.axes.roster==='complete');
    return {countUnit,items,total:rows.length,populationTotal:populationComplete?rows.length:null,limit,nextCursor:next<rows.length?pack({snapshotId:s.snapshotId,countUnit,filterHash:digest(s.filterEcho),offset:next}):null,complete:populationComplete};
  }
  async function read(url){
    const u=url instanceof URL?url:new URL(url,'http://localhost'),path=u.pathname.replace(/^\/api\/ticket-analystic\/?/,'').split('/').filter(Boolean);
    let route=path[0]||'capabilities';if(route==='options')route='capabilities';if(route==='events'&&path.length===2)route='event';
    const params=u.searchParams;let s=null;
    try{
      if(!['capabilities','members','shifts','summary','events','tickets','cs-ranking','registry','coverage','event','sync'].includes(route)||path.length>(route==='event'?2:1))throw new AnalysticError('NOT_FOUND',404);
      const queryKeys=new Set(['snapshotId','cursor','limit','from','to','focusMemberId','shiftIds','tsIds','csIds','apps','types','assignmentKind','provenance','metric']);
      if([...params.keys()].some(k=>!queryKeys.has(k)||params.getAll(k).length!==1))throw new AnalysticError('INVALID_FILTER');
      const token=params.get('snapshotId');
      if(token){s=snapshots.get(token);if(!s||Date.parse(now())-Date.parse(s.asOf)>=ttlMs)throw new AnalysticError('CURSOR_STALE',409);
        const allowed=new Set(['snapshotId','cursor','limit']);
        if([...params.keys()].some(k=>!allowed.has(k))){const supplied=Object.fromEntries(params);if(digest(filters({...s.filterEcho,...supplied},s.policy))!==digest(s.filterEcho))throw new AnalysticError('CURSOR_STALE',409);}
      }else{
        if(['events','tickets','cs-ranking','coverage','event'].includes(route))throw new AnalysticError('SNAPSHOT_REQUIRED',400);
        const dataset=await load(),asOf=now(),date=new Date(Date.parse(asOf)+7*3600000).toISOString().slice(0,10);
        const f=filters(route==='summary'||route==='shifts'?Object.fromEntries(params):{from:date,to:date},dataset.policy);
        const projection=buildProjection(dataset,f,asOf),snapshotId=['summary','shifts'].includes(route)?id():null;
        s={...projection,dataset,snapshotId};if(snapshotId){snapshots.set(snapshotId,s);while(snapshots.size>maxSnapshots)snapshots.delete(snapshots.keys().next().value);}
        else{s.filterEcho=null;s.cohort={...s.cohort,id:null,windows:[]};}
      }
      let data;
      if(route==='summary')data=s.summary;
      if(route==='members')data={items:s.members,total:s.members.length,complete:s.dataset.membersComplete===true};
      if(route==='shifts')data={items:s.shifts,total:s.shifts.length,complete:s.coverage.axes.attendance==='complete'};
      if(route==='registry')data={revision:s.revisions.policy,policy:s.policy,effectiveMembershipCount:s.dataset.registry?.memberships?.length||0,historyStatus:s.coverage.axes.roster};
      if(route==='coverage')data=s.coverage;
      if(route==='cs-ranking')data=s.summary.ranking;
      if(route==='events')data=page(s,s.rows,COUNT_UNITS.observed,params);
      if(route==='tickets')data=page(s,s.tickets,COUNT_UNITS.tickets,params);
      if(route==='event'){const key=decodeURIComponent(path[1]),rows=s.rows.filter(r=>r.eventKey===key);const ev=s.eventEvidence.get(key);if(!ev)throw new AnalysticError('NOT_FOUND',404);data={eventKey:key,rows,evidenceRefs:ev.refs,sourceVersionHashes:ev.hashes};}
      if(route==='capabilities')data={schemaReady:s.dataset.schemaReady===true,trackingStartedAt:s.dataset.trackingStartedAt||null,writesEnabled:s.dataset.writesEnabled===true,scheduleEnabled:s.dataset.scheduleEnabled===true,attendanceAccess:s.dataset.attendanceAccess||'history_not_verified',assignmentAccess:s.dataset.assignmentAccess||'not_yet_verified',setupRequirements:s.dataset.setupRequirements||s.coverage.reasons,defaultPolicy:s.policy};
      if(route==='sync')data={enabled:s.dataset.writesEnabled===true,running:s.dataset.sync?.state==='running',lastRun:s.dataset.sync?.lastRun||null,state:s.dataset.sync?.state||'disabled',retryAt:s.dataset.sync?.retryAt||null};
      return {status:200,body:envelope(route,s,data)};
    }catch(e){return errorEnvelope(e instanceof AnalysticError?e.code:'READ_UNAVAILABLE',e instanceof AnalysticError?e.status:503,{route,snapshot:s,now:now(),dataMode:s?.dataset?.dataMode||'live'});}
  }
  return {read,snapshots};
}
