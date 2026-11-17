import {execFile} from 'node:child_process';import{promisify}from'node:util';import path from'node:path';import{fileURLToPath}from'node:url';
import {createHash} from 'node:crypto';
const run=promisify(execFile);
export function receiptMetadata(send,binding,requestId=null){
 const p=send?.prompt;if(!p||send.handle!==binding.agentId||p.processIncarnation!==binding.incarnationId||requestId&&p.requestId!==requestId||!/^[-a-zA-Z0-9_]{8,100}$/.test(p.requestId||''))return null;
 return{requestId:p.requestId,handle:send.handle,accepted:send.accepted===true,bytesWritten:Number.isSafeInteger(send.bytesWritten)?send.bytesWritten:null,processIncarnation:p.processIncarnation,provider:['codex','claude','unsupported','old-host'].includes(p.provider)?p.provider:'unknown',observation:typeof p.observation==='string'&&/^[a-z_]{1,60}$/.test(p.observation)?p.observation:'unknown',stages:Array.isArray(p.stages)?p.stages.filter(s=>typeof s==='string'&&/^[a-z_]{1,60}$/.test(s)).slice(0,12):[],generation:Number.isSafeInteger(p.generation)?p.generation:null,capturedAt:new Date().toISOString(),source:'Orca terminal.send receipt; input acceptance is not submission or completion'};
}
export async function readReceiptMetadata({database,record,binding}){
 const at=new Date().toISOString();if(!/^[-a-zA-Z0-9_]{8,100}$/.test(record.nativeReceiptId||''))return{available:false,reason:'missing_native_receipt',observedAt:at};
 try{const{stdout}=await run('/usr/bin/python3',[fileURLToPath(new URL('./receipt-observation.py',import.meta.url)),path.resolve(database),record.nativeReceiptId],{timeout:3000,maxBuffer:16000});const raw=JSON.parse(stdout);if(!raw.available)return{available:false,reason:raw.reason||'receipt_unavailable',observedAt:at};const receipt=receiptMetadata(raw.send,binding,record.nativeReceiptId);if(!receipt)return{available:false,reason:'receipt_binding_mismatch',observedAt:at};return{available:true,receipt,observedAt:at,receiptUpdatedAt:raw.updatedAt,receiptCreatedAt:raw.createdAt,source:'Orca mutation_receipts read-only, exact request ID; stored snapshot, no submission refresh',note:'RPC completed/native idle không chứng minh yêu cầu đã được xử lý.'};}catch{return{available:false,reason:'receipt_read_unavailable',observedAt:at};}
}
export function requestProjection(record){return{id:record.id,state:record.state,createdAt:record.createdAt,turnId:record.turnId||null,nativeReceiptId:record.nativeReceiptId||null,delivery:record.delivery||null};}
export const historicalCommandDigest=(binding,workspaceId)=>createHash('sha256').update(JSON.stringify([binding.agentId,binding.incarnationId,workspaceId,'/status'])).digest('hex');
// Separate recovery-only projection. Never use this to validate delivery to a current terminal.
export async function readHistoricalStatusReceipt({database,record,worktreeId}){
 const observedAt=new Date().toISOString(),deny=reason=>({available:false,reason,observedAt});
 if(record?.messageHash!==createHash('sha256').update('/status').digest('hex')||record.turnId||!['accepted','unconfirmed'].includes(record.state)||!/^[-a-zA-Z0-9_]{8,100}$/.test(record.nativeReceiptId||'')||!worktreeId)return deny('not_legacy_status');
 try{
  const {stdout}=await run('/usr/bin/python3',[fileURLToPath(new URL('./receipt-observation.py',import.meta.url)),path.resolve(database),record.nativeReceiptId],{timeout:3000,maxBuffer:16000}),raw=JSON.parse(stdout);
  if(!raw.available)return deny(raw.reason||'receipt_unavailable');
  const originalBinding={agentId:raw.send?.handle,incarnationId:raw.send?.prompt?.processIncarnation,worktreeId};
  if(![originalBinding.agentId,originalBinding.incarnationId].every(v=>typeof v==='string'&&v.length>0&&v.length<256))return deny('historical_identity_missing');
  const receipt=receiptMetadata(raw.send,originalBinding,record.nativeReceiptId);
  if(!receipt||receipt.provider!=='codex'||!receipt.accepted||receipt.bytesWritten!==20||!receipt.stages.includes('input_accepted')||!/^[a-f0-9]{64}$/.test(raw.receiptDigest||''))return deny('historical_receipt_unverified');
  if(historicalCommandDigest(originalBinding,worktreeId)!==record.digest)return deny('historical_request_digest_mismatch');
  return{available:true,originalBinding,receipt,receiptDigest:raw.receiptDigest,originalRequestDigest:record.digest,observedAt,receiptUpdatedAt:raw.updatedAt,receiptCreatedAt:raw.createdAt,source:'Exact historical Orca receipt + original request digest; not current delivery proof'};
 }catch{return deny('historical_receipt_read_unavailable');}
}

// Historical receipt projection for any registered request, NEVER a current send authorization.
export async function readHistoricalRequestReceipt({database,record,worktreeId}){
 const deny=reason=>({available:false,reason,observedAt:new Date().toISOString()});
 if(!record?.sessionId||!worktreeId)return deny('missing_request_identity');
 if(!record.nativeReceiptId){const b=record.binding;if(!b||b.worktreeId!==worktreeId||!b.agentId||!b.incarnationId)return deny('original_binding_missing');return{available:true,originalBinding:b,receipt:null,receiptDigest:null,originalRequestDigest:record.digest,observedAt:new Date().toISOString(),source:'Durable original request binding; native receipt unavailable, outcome unknown'};}
 try{const {stdout}=await run('/usr/bin/python3',[fileURLToPath(new URL('./receipt-observation.py',import.meta.url)),path.resolve(database),record.nativeReceiptId],{timeout:3000,maxBuffer:16000}),raw=JSON.parse(stdout);if(!raw.available)return deny(raw.reason);
 const originalBinding=record.binding||{agentId:record.delivery?.handle,incarnationId:record.delivery?.processIncarnation,worktreeId};
 if(originalBinding.worktreeId!==worktreeId||!originalBinding.agentId||!originalBinding.incarnationId)return deny('original_binding_missing');
 const receipt=receiptMetadata(raw.send,originalBinding,record.nativeReceiptId);
 if(!receipt||receipt.provider!=='codex'||!receipt.accepted||!/^[a-f0-9]{64}$/.test(raw.receiptDigest||''))return deny('historical_receipt_unverified');
 if(record.delivery&&(receipt.bytesWritten!==record.delivery.bytesWritten||receipt.handle!==record.delivery.handle||receipt.processIncarnation!==record.delivery.processIncarnation))return deny('historical_receipt_mismatch');
 return{available:true,originalBinding,receipt,receiptDigest:raw.receiptDigest,originalRequestDigest:record.digest,observedAt:new Date().toISOString(),receiptUpdatedAt:raw.updatedAt,source:'Exact original request/receipt metadata; historical identity proof, not current send proof'};
 }catch{return deny('historical_receipt_unavailable');}
}
