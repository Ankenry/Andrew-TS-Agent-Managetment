// Metadata-only current-rest frontier. Not request outcome proof or business success.
import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const hash=b=>createHash('sha256').update(b).digest('hex');
const identity=s=>`${s.dev}:${s.ino}`;
const messageTurn=p=>{
 const nested=p.internal_chat_message_metadata_passthrough?.turn_id;
 if(nested!=null&&(!uuid(nested)||p.turn_id!=null&&p.turn_id!==nested))return false;
 return nested??p.turn_id;
};
function initialContextMessage(state,record){
 const p=record.payload,m=p.internal_chat_message_metadata_passthrough,e=record.metadata;
 // ResponseItem::Message keeps id at payload.id and passthrough turn/provenance
 // inside the named metadata object. Harness envelope metadata is record.metadata.
 // Constructors assign msg_<UUID>, not the admitted msg_input_<UUID> namespace.
 if(!state.startupContract||!state.startupPrefix||state.ambiguous||state.terminal||!['developer','user'].includes(p.role)||typeof p.id!=='string'||!/^msg_[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(p.id)||p.phase!=null||p.status!=null||p.encrypted_content!=null||!m||m.turn_id!==state.turnId||p.turn_id!=null||!Number.isFinite(m.create_time)||m.create_time<0)return false;
 if(Object.keys(m).some(k=>!['turn_id','create_time','content_item_kinds','content_item_metadata'].includes(k)))return false;
 if(e!=null&&(typeof e!=='object'||Array.isArray(e)||Object.keys(e).some(k=>!['history_sequence','client_authored'].includes(k))||e.client_authored!=null&&e.client_authored!==false||e.history_sequence!=null&&(!Number.isSafeInteger(e.history_sequence)||e.history_sequence<0)))return false;
 const content=p.content,kinds=m.content_item_kinds,parts=m.content_item_metadata;
 if(!Array.isArray(content)||!content.length||!content.every(c=>c?.type==='input_text'&&typeof c.text==='string'&&c.text.length>0)||!Array.isArray(kinds)||kinds.length!==content.length||!kinds.every(k=>typeof k==='string'&&k.length>0)||!Array.isArray(parts)||parts.length!==content.length)return false;
 return parts.every(c=>{
  const v=c?.provenance;
  if(!v||!['developer_instructions','agents_md','skills','harness'].includes(v.type))return false;
  return v.type==='developer_instructions'?typeof v.from_additional_requirements==='boolean':v.type==='harness'?typeof v.hook==='boolean':true;
 });
}
export const initialRest=(startupContract=false)=>({turnId:null,terminal:null,eventAt:null,lastEventMs:null,userSeen:false,ambiguous:false,reason:'public_header_only',startupContract,startupAvailable:startupContract,startupPrefix:false});
export function reduceRest(state,record){
 const p=record.payload||{},kind=record.type==='event_msg'?p.type:record.type;
 if(kind==='session_meta')return;
 const at=typeof record.timestamp==='string'?Date.parse(record.timestamp):NaN;
 if(!Number.isFinite(at)||state.lastEventMs!==null&&at<state.lastEventMs){state.terminal=null;state.ambiguous=true;state.reason='public_event_clock_unknown';return;}
 state.lastEventMs=at;
 if(kind==='compacted'||kind==='context_compacted'){Object.assign(state,initialRest(),{lastEventMs:at,reason:'public_compaction_boundary'});return;}
 if(kind==='turn_context'||kind==='task_started'){
  if(!uuid(p.turn_id)){state.terminal=null;state.ambiguous=true;state.reason='public_unbound_turn';return;}
  // Codex0.169.0's first task_started precedes initial model-visible context;
  // that context is persisted BEFORE its first TurnContextItem and user input.
  // The versioned first-position window never reopens after a user/rest/compaction.
  const firstStart=kind==='task_started'&&state.startupAvailable&&!state.turnId&&!state.ambiguous;
  state.startupAvailable=false;
  if(kind==='turn_context')state.startupPrefix=false;
  else if(firstStart)state.startupPrefix=true;
  else if(state.startupPrefix){state.startupPrefix=false;state.ambiguous=true;state.reason='public_startup_position_unknown';}
  if(state.turnId&&state.turnId!==p.turn_id&&!state.terminal){state.ambiguous=true;state.reason='public_overlapping_turns';}
  if(state.turnId!==p.turn_id){state.userSeen=false;}
  state.turnId=p.turn_id;state.terminal=null;state.eventAt=null;if(!state.ambiguous)state.reason='public_active_turn';return;
 }
 if(kind==='response_item'&&p.type==='message'&&initialContextMessage(state,record))return;
 if(kind==='response_item'&&p.type==='message'&&p.role==='user'){
  // This single startup position is established by header version and native
  // boundaries, never by text. All later/unassociated user boundaries invalidate.
  state.startupAvailable=false;
  const text=Array.isArray(p.content)?p.content.filter(c=>c.type==='input_text'&&typeof c.text==='string').map(c=>c.text).join('\n'):'';
  const turn=messageTurn(p),associated=!!text&&!!state.turnId&&!state.terminal&&!state.userSeen&&turn!==false&&(turn==null||turn===state.turnId)&&!state.startupPrefix;
  state.terminal=null;state.eventAt=null;state.userSeen=true;
  if(!associated){state.ambiguous=true;state.reason='public_unassociated_user';}else state.reason='public_active_turn';return;
 }
 // Legacy user_message is a second public channel. An unassociated boundary
 // after rest is never ignored merely because no response_item has flushed yet.
 if(kind==='user_message'){
  state.startupAvailable=false;state.startupPrefix=false;
  if(!uuid(p.turn_id)||!state.turnId||state.terminal||p.turn_id!==state.turnId){state.ambiguous=true;state.reason='public_unassociated_user';}
  state.terminal=null;state.eventAt=null;return;
 }
 if(['task_complete','task_aborted','turn_aborted','task_interrupted','turn_failed'].includes(kind)){
  if(state.startupPrefix){state.startupPrefix=false;state.ambiguous=true;state.reason='public_startup_context_incomplete';state.terminal=null;state.eventAt=null;return;}
  if(uuid(p.turn_id)&&p.turn_id===state.turnId&&!state.ambiguous){state.terminal=kind;state.eventAt=new Date(at).toISOString();state.reason=null;}
  else{state.terminal=null;state.reason='public_terminal_unassociated';state.ambiguous=true;}return;
 }
 const active=kind==='response_item'&&['message','reasoning','function_call','function_call_output','custom_tool_call','custom_tool_call_output'].includes(p.type)||['agent_reasoning','reasoning','error','item_completed'].includes(kind);
 if(active){if(state.startupPrefix||!state.turnId){state.startupAvailable=false;state.startupPrefix=false;state.ambiguous=true;state.reason='public_startup_position_unknown';}else if(state.terminal){state.ambiguous=true;state.reason='public_activity_after_terminal';}else if(!state.ambiguous)state.reason='public_active_turn';state.terminal=null;state.eventAt=null;}
}
export async function readPublicRest(source,checkpoint=null,{maxBytes=8*1024*1024,now=Date.now}={}){
 const fd=await fs.open(source.filename,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
  const start=await fd.stat(),current=await fs.lstat(source.filename),id=identity(start);
  if(!current.isFile()||current.isSymbolicLink()||identity(current)!==id||source.ino!==undefined&&(source.ino!==start.ino||source.dev!==start.dev))throw Error('public_source_changed');
  const first=Buffer.alloc(Math.min(65536,start.size));await fd.read(first,0,first.length,0);const nl=first.indexOf(10);if(nl<0)throw Error('public_header_incomplete');
  const header=JSON.parse(first.subarray(0,nl));if(header.type!=='session_meta'||header.payload?.id!==source.sessionId||header.payload?.cwd!==source.root)throw Error('public_source_binding');
  const prefix=hash(first.subarray(0,nl+1));let cp=checkpoint;
  if(cp&&(cp.identity!==id||cp.prefix!==prefix||cp.offset>start.size))throw Error('public_source_changed');
  if(cp){const b=Buffer.alloc(Math.min(512,cp.offset));await fd.read(b,0,b.length,cp.offset-b.length);if(hash(b)!==cp.tail)throw Error('public_source_changed');}
  const startupContract=header.payload.source==='cli'&&['0.169.0','0.169.1'].includes(header.payload.cli_version)&&!header.payload.parent_thread_id&&!header.payload.forked_from_id;
  let offset=cp?.offset??nl+1,lineStart=offset,carry=Buffer.alloc(0),bytesRead=0;const state=cp?structuredClone(cp.state):initialRest(startupContract),deadline=Date.now()+1500;
  while(offset<start.size&&bytesRead<maxBytes&&Date.now()<deadline){
   const b=Buffer.alloc(Math.min(262144,start.size-offset,maxBytes-bytesRead)),r=await fd.read(b,0,b.length,offset);if(!r.bytesRead)break;offset+=r.bytesRead;bytesRead+=r.bytesRead;carry=Buffer.concat([carry,b.subarray(0,r.bytesRead)]);
   for(;;){const n=carry.indexOf(10);if(n<0)break;const line=carry.subarray(0,n);carry=carry.subarray(n+1);lineStart+=n+1;if(line.length)reduceRest(state,JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(line)));}
   if(carry.length>4*1024*1024)throw Error('public_record_too_large');
  }
  const end=await fd.stat(),named=await fs.lstat(source.filename);if(identity(end)!==id||identity(named)!==id||!named.isFile()||end.size<start.size)throw Error('public_source_changed');
  const tail=Buffer.alloc(Math.min(512,lineStart));await fd.read(tail,0,tail.length,lineStart-tail.length);
  const complete=lineStart===end.size&&named.size===end.size,observedAt=new Date(now()).toISOString();
  return{checkpoint:{identity:id,prefix,offset:lineStart,tail:hash(tail),state},proof:{rest:complete&&!!state.terminal&&!state.ambiguous,coverageComplete:complete,reason:!complete?'public_coverage_incomplete':state.reason,turnId:state.turnId,terminal:state.terminal,eventAt:state.eventAt,observedAt,sourceIdentity:id,offset:lineStart,sessionId:source.sessionId},bytesRead};
 }finally{await fd.close();}
}
