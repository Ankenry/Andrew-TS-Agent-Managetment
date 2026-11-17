import {requestSettled,journalEntry} from './request-journal.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {historicalCommandDigest} from './receipt-observation.mjs';
const resolved=Symbol('verified-request-resolutions');
const sha=text=>createHash('sha256').update(text).digest('hex');
export const STATUS_HASH=sha('/status');
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
export const recordDigest=record=>sha(JSON.stringify(canonical(record)));
export const resolutionPath=stateFile=>stateFile+'.resolutions.jsonl';
const hashOk=value=>/^[a-f0-9]{64}$/.test(value||'');
function validEvent(e){
 if(e.schemaVersion!==1||e.kind!=='release-legacy-native-status'||e.command!=='/status'||e.userConfirmed!==true||typeof e.id!=='string'||typeof e.requestId!=='string'||!hashOk(e.recordDigest)||!e.sessionId||!e.nativeReceiptId||!e.workspaceId||!e.proof||!/^0\.167\.\d+$/.test(e.proof.nativeVersion||'')||e.proof.bytesWritten!==20||!e.proof.stages?.includes('input_accepted')||!Number.isFinite(Date.parse(e.createdAt||''))||e.actor?.kind!=='local-app-confirmation')return false;
 if(e.proofVersion===undefined||e.proofVersion===1)return true;
 if(e.proofVersion!==2)return false;
 const p=e.proof,o=p.originalBinding,c=p.currentBinding;
 return !!o&&!!c&&o.worktreeId===e.workspaceId&&c.worktreeId===e.workspaceId&&c.sessionId===e.sessionId&&[o.agentId,o.incarnationId,c.agentId,c.incarnationId].every(v=>typeof v==='string'&&v.length>0)&&hashOk(p.originalReceiptDigest)&&p.originalRequestDigest===historicalCommandDigest(o,e.workspaceId)&&(o.agentId===c.agentId&&o.incarnationId===c.incarnationId?p.oldTarget==='same-incarnation':['absent','nonlive','nonlive-incarnation'].includes(p.oldTarget))&&p.nativeActivity==='idle';
}
export async function readResolutions(stateFile){
 let text;try{text=await fs.readFile(resolutionPath(stateFile),'utf8');}catch(e){if(e.code==='ENOENT')return[];throw e;}
 if(Buffer.byteLength(text)>4*1024*1024)throw Error('RESOLUTION_STORE_LIMIT');
 const events=text.split('\n').filter(Boolean).map(x=>JSON.parse(x));
 if(events.length>1000||events.some(e=>!validEvent(e)))throw Error('RESOLUTION_STORE_INVALID');
 return events;
}
export function attachResolutions(state,events,workspaceId=null){Object.defineProperty(state,resolved,{value:{events,workspaceId},enumerable:false});return state;}
export function resolutionFor(record,state){
 if(!record||record.messageHash!==STATUS_HASH||record.turnId||!['accepted','unconfirmed'].includes(record.state))return null;
 const data=state?.[resolved];return data?.events.find(e=>e.requestId===record.id&&e.recordDigest===recordDigest(record)&&e.nativeReceiptId===record.nativeReceiptId&&e.sessionId===record.sessionId&&(!data.workspaceId||e.workspaceId===data.workspaceId)&&(e.proofVersion!==2||e.proof.originalRequestDigest===record.digest))||null;
}
export function isChatPending(record,state){return !!record&&record.state!=='not_dispatched'&&!resolutionFor(record,state)&&!requestSettled(record,state)&&(record.requestVersion===1||!!journalEntry(record,state)||['sending','accepted','running','unconfirmed'].includes(record.state));}
export function stateHasPending(state){return Object.values(state.chatRequests||{}).some(r=>isChatPending(r,state))||['controlRequests','nativeCommandRequests'].some(k=>Object.values(state[k]||{}).some(r=>isChatPending(r,state)));}
export function resolutionProjection(e){return{id:e.id,requestId:e.requestId,command:e.command,kind:e.kind,createdAt:e.createdAt,source:e.proof.source,userConfirmed:true,completed:false};}
export function classifyLegacyStatus(record,{sessionId,binding,version,observation}){
 const historical=observation?.historical,receipt=historical?.available?historical.receipt:observation?.receipt;const recognized=record?.messageHash===STATUS_HASH&&!record.turnId&&['accepted','unconfirmed'].includes(record.state);
 let reason=null;
 if(!recognized)reason='Đây không phải legacy /status đủ điều kiện; không bỏ qua yêu cầu chat/interactive.';
 else if(record.sessionId!==sessionId)reason='Chọn đúng phiên Codex đã nhận /status; không chuyển xác nhận sang phiên khác.';
 else if(!version)reason='Chưa đọc được phiên bản của tiến trình Codex đang mở. Bấm Kiểm tra giao lệnh để đọc lại; không gửi lại /status.';
 else if(!/^0\.167\.\d+$/.test(version))reason='Chưa xác minh contract /status cho Codex '+version+'. Giữ bản nháp và báo hỗ trợ; không gửi lại lệnh.';
 else if(historical){
  const o=historical.originalBinding,c=historical.currentBinding;
  if(!historical.available)reason=({old_target_live_or_unknown:'Lần mở Orca cũ còn hoạt động hoặc chưa rõ. Đối chiếu đúng tab cũ trước khi xác nhận.',current_binding_changed:'Phiên hiện tại đã thay đổi. Chọn lại đúng agent rồi kiểm tra giao lệnh.',resumed_session_mismatch:'Chưa chứng minh cùng phiên Codex và workspace sau resume.',historical_request_digest_mismatch:'Hash yêu cầu không khớp receipt lịch sử. Giữ bản nháp và báo hỗ trợ.'})[historical.reason]||'Chưa đủ metadata receipt lịch sử. Bấm Kiểm tra giao lệnh; không gửi lại /status.';
  else if(!o||!c||c.sessionId!==sessionId||c.agentId!==binding.agentId||c.incarnationId!==binding.incarnationId||c.worktreeId!==binding.worktreeId||o.worktreeId!==binding.worktreeId||historical.originalRequestDigest!==record.digest||historicalCommandDigest(o,binding.worktreeId)!==record.digest||!hashOk(historical.receiptDigest)||receipt?.handle!==o.agentId||receipt?.processIncarnation!==o.incarnationId||!(o.agentId===c.agentId&&o.incarnationId===c.incarnationId?historical.oldTarget==='same-incarnation':['absent','nonlive','nonlive-incarnation'].includes(historical.oldTarget)))reason='Chưa khớp bằng chứng lần mở cũ với cùng phiên hiện tại; không giải phóng yêu cầu.';
 }
 else if(!observation?.available||receipt?.handle!==binding.agentId||receipt?.processIncarnation!==binding.incarnationId)reason='Receipt/hash/binding chưa đủ bằng chứng cho đúng /status.';
 if(!reason&&(receipt?.requestId!==record.nativeReceiptId||receipt?.provider!=='codex'||receipt?.accepted!==true||receipt?.bytesWritten!==20||!receipt?.stages?.includes('input_accepted')))reason='Receipt/hash/binding chưa đủ bằng chứng cho đúng /status.';
 if(!reason&&(historical?.nativeActivity??observation?.nativeActivity)!=='idle')reason='Chờ phiên idle rồi bấm Kiểm tra giao lệnh; không bỏ chờ khi agent đang xử lý hoặc chờ cấp quyền.';
 return{recognized:!!recognized,eligible:!reason,command:recognized?'/status':null,createsAiTurn:recognized?false:null,reason,recordDigest:record?recordDigest(record):null,receiptDigest:historical?.receiptDigest||null,resumed:historical?.resumed===true,originalBinding:historical?.originalBinding||null,currentBinding:historical?.currentBinding||null,source:historical?'Historical request digest + exact receipt + current resumed identity; Codex 0.167 /status':'App message SHA-256 + exact Orca receipt/binding + Codex 0.167 /status contract',observedAt:observation?.observedAt||new Date().toISOString()};
}
// Caller holds the same workspace state lock as normal writers. No write to the original state/receipt.
export async function appendResolution(stateFile,event){
 if(!validEvent(event))throw Error('RESOLUTION_EVENT_INVALID');
 const events=await readResolutions(stateFile);const old=events.find(e=>e.id===event.id||e.requestId===event.requestId&&e.recordDigest===event.recordDigest);
 if(old){if(old.requestId!==event.requestId||old.recordDigest!==event.recordDigest||old.nativeReceiptId!==event.nativeReceiptId||old.workspaceId!==event.workspaceId)throw Error('RESOLUTION_CONFLICT');return{event:old,replayed:true};}
 if(events.length>=1000)throw Error('RESOLUTION_STORE_LIMIT');await fs.mkdir(path.dirname(stateFile),{recursive:true,mode:0o700});const fd=await fs.open(resolutionPath(stateFile),'a',0o600);try{await fd.writeFile(JSON.stringify(event)+'\n');await fd.sync();}finally{await fd.close();}return{event,replayed:false};
}
