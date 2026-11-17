// Only public user hashes + turn lifecycle/final booleans. Never retain text/reasoning/tools.
import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import {textHash,sha,requestKey} from './request-journal.mjs';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const stamp=s=>`${s.dev}:${s.ino}`;
const source='Exact request public hash + source offset + turn lifecycle metadata';
export function reducePublicMetadata(state,record,offset,requests){
 const type=record.type,p=record.payload||{},at=record.timestamp;if(!Number.isFinite(Date.parse(at))){state.active=null;state.finalFrontier=null;state.userTurn=null;state.userCount=0;return;}
 if(type==='session_meta')return;
 if(type==='compacted'||type==='event_msg'&&p.type==='context_compacted'){state.active=null;state.finalFrontier=null;state.userTurn=null;state.userCount=0;return;}
 if(type==='turn_context'||type==='event_msg'&&p.type==='task_started'){
  if(!uuid(p.turn_id)){state.active=null;state.finalFrontier=null;return;}if(state.finalFrontier!==p.turn_id)state.finalFrontier=null;state.active=p.turn_id;
  // A future context is not evidence for an earlier user. Only a preceding
  // native boundary or explicit user turn ID can associate the occurrence.
  if(state.userTurn!==p.turn_id){state.userTurn=p.turn_id;state.userCount=0;}
  return;
 }
 if(type==='response_item'&&p.type==='message'&&p.role==='user'){
  // A user boundary invalidates implicit final ownership independently of an earlier target's explicit ID.
  state.finalFrontier=null;
  const text=Array.isArray(p.content)?p.content.filter(x=>x.type==='input_text'&&typeof x.text==='string').map(x=>x.text).join('\n'):'';
  if(!text){state.userCount=(state.userCount||0)+1;return;}const hash=textHash(text),explicit=uuid(p.turn_id);
  if(explicit&&state.active!==p.turn_id){state.active=p.turn_id;state.userTurn=p.turn_id;state.userCount=0;}
  const associatedTurn=explicit?p.turn_id:state.active&&state.userCount===0?state.active:null;state.finalFrontier=associatedTurn;
  if(!explicit&&state.active&&state.userCount>0){for(const match of state.matches)if(match.turnId===state.active&&!match.explicitTurn){match.turnId=null;match.ambiguousBoundary=true;}}
  state.userCount=(state.userCount||0)+1;
  for(const r of requests){
   const lower=r.sourceFence?.offset??0,until=Date.parse(r.delivery?.capturedAt||r.createdAt)+10000;
   if(r.messageHash!==hash||offset<lower||Date.parse(at)<Date.parse(r.createdAt)-(r.sourceFence?500:0)||Date.parse(at)>until)continue;
   const binding=r.binding||{agentId:r.delivery?.handle,incarnationId:r.delivery?.processIncarnation,worktreeId:r.correlationWorkspace};
   const digestMatches=!!binding.agentId&&!!binding.incarnationId&&!!binding.worktreeId&&sha(JSON.stringify([binding.agentId,binding.incarnationId,binding.worktreeId,text.replace(/\r\n/g,'\n').trim()]))===r.digest;
   const prior=state.matches.find(x=>x.requestId===r.id&&x.offset===offset);if(prior)continue;
   state.matches.push({requestId:r.id,key:requestKey(r),offset,at,hash,digestMatches,explicitTurn:explicit,turnId:associatedTurn});
   if(state.matches.length>2000)throw Error('REQUEST_METADATA_LIMIT');
  }return;
 }
 if(type==='response_item'&&p.type==='message'&&p.role==='assistant'&&['final','final_answer'].includes(p.phase)&&p.channel!=='analysis'){
  const turn=uuid(p.turn_id)?p.turn_id:state.finalFrontier;if(turn&&state.matches.some(m=>m.turnId===turn))state.turns[turn]={...state.turns[turn],final:true,finalAt:at};return;
 }
 if(type==='event_msg'&&['task_complete','task_aborted','turn_aborted','task_interrupted','turn_failed'].includes(p.type)){
  const turn=uuid(p.turn_id)?p.turn_id:null;
  if(turn&&state.matches.some(m=>m.turnId===turn))state.turns[turn]={...state.turns[turn],terminal:p.type==='task_complete'?'completed':p.type==='turn_failed'?'failed':'interrupted',at};
  if(turn===state.active)state.active=null;if(turn===state.finalFrontier)state.finalFrontier=null;
 }
}
export async function sourceFence(filename){const fd=await fs.open(filename,constants.O_RDONLY|constants.O_NOFOLLOW);try{const s=await fd.stat(),tail=Buffer.alloc(Math.min(512,s.size));await fd.read(tail,0,tail.length,s.size-tail.length);const boundary=Buffer.alloc(Math.min(4*1024*1024,s.size));await fd.read(boundary,0,boundary.length,s.size-boundary.length);const newline=boundary.lastIndexOf(10);if(newline<0)throw Error('REQUEST_RECORD_LIMIT');return{identity:stamp(s),offset:s.size,lineOffset:s.size-boundary.length+newline+1,tail:sha(tail)};}finally{await fd.close();}}
export async function scanPublicMetadata({filename,sessionId,root,requests,checkpoint=null,owners={},startOffset=0,maxBytes=32*1024*1024,now=Date.now()}){
 const fd=await fs.open(filename,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
  const st=await fd.stat(),identity=stamp(st);if(!Number.isSafeInteger(startOffset)||startOffset<0||startOffset>st.size)throw Error('REQUEST_SOURCE_CHANGED');
  const first=Buffer.alloc(Math.min(65536,st.size));await fd.read(first,0,first.length,0);const nl=first.indexOf(10);if(nl<0)throw Error('REQUEST_SOURCE_HEADER');const header=JSON.parse(first.subarray(0,nl));if(header.type!=='session_meta'||header.payload?.id!==sessionId||header.payload?.cwd!==root)throw Error('REQUEST_SOURCE_BINDING');
  const scope=sha(JSON.stringify(requests.map(r=>[r.id,requestKey(r)]).sort())),prefix=sha(first.subarray(0,nl+1));
  let cp=checkpoint;if(cp&&(cp.parserVersion!==4||cp.identity!==identity||cp.prefix!==prefix||cp.offset>st.size||cp.scope!==scope))cp=null;
  if(cp?.tail){const probe=Buffer.alloc(Math.min(512,cp.offset));await fd.read(probe,0,probe.length,cp.offset-probe.length);if(sha(probe)!==cp.tail)cp=null;}
  const state=cp?structuredClone(cp.state):{active:null,finalFrontier:null,userTurn:null,userCount:0,matches:[],turns:{}};let offset=cp?.offset??Math.max(nl+1,startOffset),carry=Buffer.alloc(0),lineStart=offset,read=0;const deadline=Date.now()+4000;
  while(offset<st.size){if(read>=maxBytes||Date.now()>deadline)break;const chunk=Buffer.alloc(Math.min(262144,st.size-offset,maxBytes-read)),{bytesRead}=await fd.read(chunk,0,chunk.length,offset);if(!bytesRead)break;offset+=bytesRead;read+=bytesRead;carry=Buffer.concat([carry,chunk.subarray(0,bytesRead)]);
   for(;;){const end=carry.indexOf(10);if(end<0)break;const line=carry.subarray(0,end),position=lineStart;lineStart+=end+1;carry=carry.subarray(end+1);if(line.length){const r=JSON.parse(line.toString('utf8'));if(['turn_context','event_msg','response_item','compacted'].includes(r.type))reducePublicMetadata(state,r,position,requests);}}
   if(carry.length>4*1024*1024)throw Error('REQUEST_RECORD_LIMIT');
  }
  const end=await fd.stat();if(stamp(end)!==identity||end.size<st.size)throw Error('REQUEST_SOURCE_CHANGED');
  const tail=Buffer.alloc(Math.min(512,lineStart));await fd.read(tail,0,tail.length,lineStart-tail.length);
  const invalidFences=new Set();for(const r of requests){const f=r.sourceFence;if(!f)continue;if(f.identity!==identity||f.offset>st.size){invalidFences.add(r.id);continue;}const tail=Buffer.alloc(Math.min(512,f.offset));await fd.read(tail,0,tail.length,f.offset-tail.length);if(f.tail&&sha(tail)!==f.tail)invalidFences.add(r.id);}
  const coverageComplete=lineStart===end.size;
  const occurrenceId=m=>m.turnId?sha(JSON.stringify([sessionId,m.turnId,m.hash,new Date(m.at).toISOString()])):null;
  const ownedByKey=new Map();for(const [id,owner]of Object.entries(owners)){const set=ownedByKey.get(owner.key)||new Set();set.add(id);ownedByKey.set(owner.key,set);}
  const claimers=new Map();for(const m of state.matches){const id=occurrenceId(m);if(ownedByKey.has(m.key)&&!ownedByKey.get(m.key).has(id))continue;if(id){const set=claimers.get(id)||new Set();set.add(m.requestId);claimers.set(id,set);}}
  const results=requests.map(r=>{
   const owned=ownedByKey.get(requestKey(r));const m=state.matches.filter(x=>x.requestId===r.id&&x.key===requestKey(r)&&(!owned||owned.has(occurrenceId(x))));const occurrence=m.length===1?occurrenceId(m[0]):null;const occupied=occurrence&&owners[occurrence]&&owners[occurrence].key!==requestKey(r);const tied=!!occurrence&&(claimers.get(occurrence)?.size>1||!!occupied);
   const fenceValid=!invalidFences.has(r.id);
   const unresolvedPredecessor=requests.some(other=>other.id!==r.id&&other.messageHash===r.messageHash&&other.uncertainHistorical===true&&!ownedByKey.has(requestKey(other)));
   const unique=coverageComplete&&m.length===1&&!tied&&fenceValid&&!unresolvedPredecessor,turn=unique&&m[0].turnId?state.turns[m[0].turnId]:null;
   const trusted=unique&&(r.requestVersion===1||m[0].digestMatches)&&r.nativeReceiptId&&(r.delivery?.accepted===true||r.requestVersion===1&&!!r.transportAcceptedAt);
   let outcome='unknown',reason=!coverageComplete?'scan_incomplete':unresolvedPredecessor?'unowned_historical_same_hash':m.length>1||tied?'ambiguous_public_match':!fenceValid?'source_replaced':m.length===0?'public_match_missing':m[0]?.ambiguousBoundary?'ambiguous_user_boundary':!m[0]?.turnId?'turn_association_unknown':'submission_not_verified';
   if(trusted&&m[0].turnId){outcome='running';reason=null;if(turn?.terminal==='completed'){if(turn.final)outcome='completed';else{outcome='unknown';reason='public_final_missing';}}else if(['interrupted','failed'].includes(turn?.terminal))outcome=turn.terminal;}
   return{requestId:r.id,outcome,reason,coverageComplete,occurrenceId:unique?occurrence:null,turnId:unique?m[0]?.turnId||null:null,matchCount:m.length,source,observedAt:new Date(now).toISOString(),...(unique?{userAt:m[0].at,userOffset:m[0].offset}:{}),...(turn?.final?{publicFinal:true,finalAt:turn.finalAt}:{}),...(turn?.terminal?{terminalObserved:turn.terminal,finishedAt:turn.at}:{}),sourceIdentity:identity};
  });
  return{checkpoint:{parserVersion:4,identity,prefix,scope,offset:lineStart,tail:sha(tail),state},results,bytesRead:read,coverageComplete,more:offset<end.size};
 }finally{await fd.close();}
}
