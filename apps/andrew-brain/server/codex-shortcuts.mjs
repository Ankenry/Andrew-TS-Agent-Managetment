import {requireReadiness} from './request-readiness.mjs';
import {requestSettled} from './request-journal.mjs';
import {createHash} from 'node:crypto';
import {isChatPending} from './request-resolutions.mjs';
export const SHORTCUTS=Object.freeze([
 {id:'status',command:'/status',label:'Trạng thái phiên',kind:'read',description:'Metadata đã xác minh; không phải output native nguyên văn.'},
 {id:'pwd',command:'/pwd',label:'Workspace của phiên',kind:'read',description:'Đọc cwd đã được ràng buộc với phiên.'},
 {id:'model',command:'/model',label:'Chọn model',kind:'control',description:'Đến control Model; không tự đổi lựa chọn.'},
 {id:'permissions',command:'/permissions',label:'Quyền của phiên',kind:'control',description:'Đến control Quyền; giữ xác nhận native.'},
 {id:'mcp',command:'/mcp',label:'MCP trong Orca',kind:'native',description:'Chỉ liệt kê MCP trong Orca; không gọi từng tool.'},
 {id:'skills',command:'/skills',label:'Picker skill trong Orca',kind:'native',description:'Mở picker; dùng $skill trong prompt người dùng để gọi skill.'},
]);
export const nativePending=(saved,sessionId)=>Object.values(saved.nativeCommandRequests||{}).filter(r=>r.sessionId===sessionId&&isChatPending(r,saved));
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function shortcutCatalog(settings,{busy=false,blocked=false,ready=true}={}) {
 const known=/^0\.167\.\d+$/.test(settings.nativeVersion||'');
 return SHORTCUTS.map(c=>{const available=c.kind==='read'||(c.kind==='control'?settings.supported===true:known)&&ready&&!busy&&!blocked;return{...c,available,reason:available?'':!ready?'Chưa xác minh phiên sẵn sàng nhận lệnh.':busy?'Chờ lượt hiện tại kết thúc.':blocked?'Đối chiếu yêu cầu đang chờ trong Orca.':c.kind==='native'?'Chưa xác minh contract lệnh cho version này.':'Control chưa khả dụng.'};});
}
export function statusProjection(session,settings,now=new Date()) {
 const snap=session.snapshot(),usage=snap.usage;const at=usage?.observedAt;const age=at&&Number.isFinite(Date.parse(at))?Math.max(0,now.getTime()-Date.parse(at)):null;
 const valid=usage&&Number.isSafeInteger(usage.used)&&usage.used>=0&&Number.isSafeInteger(usage.total)&&usage.total>0;
 return {kind:'verified-metadata-projection',capturedAt:now.toISOString(),source:'Binding process/workspace/session + matching native runtime row + native token_count sample',sessionId:session.source.sessionId,cwd:session.source.root,nativeVersion:settings.nativeVersion||null,
  runtime:{model:settings.runtime?.model||null,effort:settings.runtime?.effort||null,permission:settings.runtime?.permission||null,approvalPolicy:settings.runtime?.approvalPolicy||null,serviceTier:snap.status?.serviceTier||null},
  activity:{state:snap.status?.state||'unknown',activity:snap.status?.activity||'unknown',startedAt:snap.status?.startedAt||null},
  context:valid?{used:usage.used,total:usage.total,observedAt:at||null,ageMs:age,stale:age===null||age>60000||snap.status?.state==='running'}:null,
  quota:{state:'unknown',message:'Chưa có readback quota được xác minh; /status này không refresh quota native.'}};
}
export function createShortcutHandler({chat,orca,state,mutate,fail,input,readIntent,chatFailure,journalAdmission=async()=>{},blocksCurrentChat=async(s,session)=>Object.values(s.chatRequests||{}).some(r=>r.sessionId===session.source.sessionId&&isChatPending(r,s))}) {
 async function verify(id,binding){if(!chat)fail(503,'CHAT_UNAVAILABLE','Chọn phiên Codex đã kết nối.');try{return await chat.verify(id,binding);}catch(e){chatFailure(e);}}
 async function readSettings(session){return typeof orca.inspectSettings==='function'?orca.inspectSettings(session.source):{supported:false,nativeVersion:null,runtime:{}};}
 const pendingRows=(s,id)=>nativePending(s,id).map(r=>({id:r.id,command:r.command,state:r.state,createdAt:r.createdAt}));
 return async(req,url,send)=>{
  if(req.method==='GET'&&['/api/workspace/chat/shortcuts','/api/workspace/chat/status'].includes(url.pathname)) {
   readIntent(req);const binding=Object.fromEntries(['agentId','incarnationId','worktreeId'].map(k=>[k,url.searchParams.get(k)]));const session=await verify(url.searchParams.get('id'),binding);const settings=await readSettings(session);
   // READ projection deliberately does not use settingsSnapshot/syncChat: no ledger mutation.
   if(url.pathname.endsWith('/status')){send(200,statusProjection(session,settings));return true;}
   const saved=await state(),pending=pendingRows(saved,session.source.sessionId);const blocked=pending.length>0||await blocksCurrentChat(saved,session,'control')||Object.values(saved.controlRequests||{}).some(r=>r.sessionId===session.source.sessionId&&['sending','accepted','unconfirmed'].includes(r.state));
   const requested=saved.nativeCommandRequests?.[url.searchParams.get('requestId')];
   const requestState=requested?.sessionId===session.source.sessionId?requested.state:null;
   send(200,{items:shortcutCatalog(settings,{busy:session.status.state==='running',blocked,ready:['idle','completed','interrupted'].includes(session.status.state)}),nativeVersion:settings.nativeVersion||null,pending,requestState,toolCalling:'not-supported-inline'});return true;
  }
  if(req.method!=='POST'||!['/api/workspace/chat/shortcut','/api/workspace/chat/shortcut/acknowledge'].includes(url.pathname))return false;
  const data=await input(req);if(data.confirm!==true||!/^[-a-zA-Z0-9_]{8,100}$/.test(data.requestId||''))fail(400,'INVALID_SHORTCUT','Lệnh cần intent và request ID rõ ràng.');
  const session=await verify(data.chatId,data);
  if(url.pathname.endsWith('/acknowledge'))fail(409,'EXPLICIT_RECOVERY_REQUIRED','Dùng Đối chiếu yêu cầu để bỏ chờ; không sửa receipt gốc.');
  if(!['mcp','skills'].includes(data.command)||data.args)fail(400,'UNSUPPORTED_SHORTCUT','Chỉ bare /mcp hoặc /skills đi qua native command transport.');
  try{const fresh=await orca.prepareConversation(data);if(fresh.sessionId!==session.source.sessionId)throw Error('AGENT_CHANGED');await session.refresh();}catch(e){chatFailure(e);}
  const settings=await readSettings(session);if(!/^0\.167\.\d+$/.test(settings.nativeVersion||''))fail(409,'COMMAND_CAPABILITY_UNKNOWN','Chưa xác minh native command của phiên này.');
  const bindingDigest=digest([session.source.sessionId,data.agentId,data.incarnationId,data.worktreeId,data.command]);
  const historicalChatBlocked=await blocksCurrentChat(await state(),session,'control');
  const reservation=await mutate(async s=>{
   s.nativeCommandRequests||={};const old=s.nativeCommandRequests[data.requestId];if(old){if(old.digest!==bindingDigest)fail(409,'REQUEST_CHANGED','Request ID đã thuộc nội dung hoặc binding khác.');return{existing:true,record:old};}
   if(session.status.state==='running')fail(409,'CHAT_BUSY','Chờ lượt hiện tại kết thúc.');
   if(nativePending(s,session.source.sessionId).length||historicalChatBlocked||Object.values(s.controlRequests||{}).some(r=>r.sessionId===session.source.sessionId&&['sending','accepted','unconfirmed'].includes(r.state)))fail(409,'COMMAND_PENDING','Đối chiếu yêu cầu trước trong Orca trước khi chạy tiếp.');
   if(Object.keys(s.nativeCommandRequests).length>=1000)fail(409,'SESSION_LIMIT','Đã đạt giới hạn native command trong state.');
   const record={id:data.requestId,sessionId:session.source.sessionId,command:data.command,digest:bindingDigest,requestVersion:1,binding:{agentId:data.agentId,incarnationId:data.incarnationId,worktreeId:data.worktreeId},state:'sending',createdAt:new Date().toISOString()};await journalAdmission(record);s.nativeCommandRequests[data.requestId]=record;return{existing:false,record};
  });
  if(reservation.existing){send(200,{accepted:reservation.record.state==='accepted',completed:false,replayed:true,pending:pendingRows(await state(),session.source.sessionId)});return true;}
  try{await requireReadiness(session,data,orca);const receipt=await orca.send({...data,message:'/'+data.command,conversationSource:session.source,beforeDispatch:()=>requireReadiness(session,data,orca)});if(receipt.accepted!==true)throw Error('SEND_UNCONFIRMED');await mutate(s=>{const r=s.nativeCommandRequests[data.requestId];r.state='accepted';r.nativeReceiptId=receipt.requestId||null;if(receipt.delivery)r.delivery=receipt.delivery;});send(200,{accepted:true,completed:false,pending:pendingRows(await state(),session.source.sessionId)});}
  catch(e){await mutate(s=>{s.nativeCommandRequests[data.requestId].state=e.notDispatched?'not_dispatched':'unconfirmed';});if(e.notDispatched)fail(409,'REQUEST_NOT_READY','Readiness thay đổi; chưa gửi lệnh native.');fail(502,'NATIVE_COMMAND_UNCONFIRMED','Chưa xác nhận giao lệnh. Kiểm tra Orca; không gửi lại.');}
  return true;
 };
}
