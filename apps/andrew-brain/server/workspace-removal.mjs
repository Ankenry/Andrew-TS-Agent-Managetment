import {createHash,randomUUID} from 'node:crypto';
import {stateHasPending} from './request-resolutions.mjs';
import {acquireWorkspaceFence} from './workspace-fence.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const cleanInventory=i=>({terminals:[...(i.terminals||[])].map(t=>({handle:t.handle,incarnationId:t.incarnationId,worktreeId:t.worktreeId,title:t.title,engine:t.engine,connected:t.connected,orphaned:t.orphaned,processes:t.processes||[]})).sort((a,b)=>a.handle.localeCompare(b.handle)),structuredSessions:i.structuredSessions||{known:false,count:null},hostBrowserTabs:i.hostBrowserTabs||{known:false,count:null}});
const footprint=(row,inventory,state)=>hash({row:{id:row.id,name:row.name,path:row.path,root:row.root,instanceId:row.instanceId||null,revision:row.revision||null},inventory:cleanInventory(inventory),state});
export const protectedWorkspace=(row,config)=>row.root||row.id===config.defaultWorktreeId||config.protectedWorktreeIds?.includes(row.id);
export function removalProjection(op){return{id:op.id,kind:op.kind,name:op.name,workspaceId:op.workspaceId,at:op.at,state:op.state,outcome:op.outcome||null,nativeOutcome:op.nativeOutcome||null};}
export function createRemovalHandler({catalog,provider,config,readState,statePath,input,readIntent,records,mutate,fail}){
 const previews=new Map();
 async function allowed(row){if(!row)fail(409,'WORKSPACE_CHANGED','Workspace không còn trong danh sách.');if(protectedWorkspace(row,config()))fail(409,'PROTECTED_WORKSPACE','Không gỡ root hoặc workspace điều phối.');if(provider().canRemoveConfirmed!==true)fail(409,'REMOVE_UNAVAILABLE','Contract native remove của phiên bản này chưa được xác minh.');if(stateHasPending(await readState(row.id)))fail(409,'WORKSPACE_PENDING','Workspace còn request pending/uncertain. Không gỡ hoặc tự ACK.');}
 async function observe(op){try{return await provider().readback(op.workspaceId,op.inventory);}catch{return{entryRemoved:null,sessionsStopped:null,terminalsStopped:null,source:'Native readback chưa khả dụng; không retry gỡ.',observedAt:new Date().toISOString()};}}
 return async(req,url,send)=>{
  if(req.method==='GET'&&url.pathname==='/api/workspaces/removal-preview'){
   readIntent(req);const rows=await catalog(),row=rows.find(r=>r.id===url.searchParams.get('workspaceId'));await allowed(row);
   const inventory=await provider().inventory(row.id),state=await readState(row.id);if(stateHasPending(state))fail(409,'WORKSPACE_PENDING','Request vừa thay đổi. Không gỡ.');
   for(const[k,v]of previews)if(v.expiresAt<Date.now())previews.delete(k);if(previews.size>=64)fail(409,'PREVIEW_LIMIT','Đóng confirmation cũ rồi thử lại.');
   const nonce=randomUUID(),expiresAt=Date.now()+120000,fingerprint=footprint(row,inventory,state);previews.set(nonce,{row,inventory,fingerprint,expiresAt});
   send(200,{nonce,fingerprint,expiresAt,row:{id:row.id,name:row.name,path:row.path},inventory:{terminals:cleanInventory(inventory).terminals.map(({processes,...t})=>t),structuredSessions:inventory.structuredSessions,hostBrowserTabs:inventory.hostBrowserTabs,source:inventory.source,capturedAt:inventory.capturedAt},impact:'Đóng TẤT CẢ terminal/session/task và dọn native tabs, PTY scrollback/history, host-browser tabs của đúng instance. Không xóa folder/.git/Brain hoặc Andrew Brain state.'});return true;
  }
  if(req.method==='GET'&&url.pathname==='/api/workspaces/removal-readback'){
   readIntent(req);await catalog();const op=(await records())[url.searchParams.get('requestId')];if(!op||op.kind!=='remove'||!op.inventory)fail(404,'OPERATION_MISSING','Không có removal receipt này.');send(200,{...removalProjection(op),outcome:await observe(op),readOnly:true,replayed:false});return true;
  }
  if(req.method!=='POST'||url.pathname!=='/api/workspaces/remove')return false;
  const d=await input(req);await catalog();if(d.closeAllSessions!==true||d.nativeCleanup!==true||d.savedDrafts!==true||d.hasDraft!==false||typeof d.typedName!=='string'||!/^[a-f0-9]{64}$/.test(d.fingerprint||''))fail(400,'REMOVE_CONSENT_REQUIRED','Cần gõ đúng tên và chủ động xác nhận toàn bộ tác động native.');
  const digest=hash(['remove',config().repoId,d.workspaceId,d.typedName,d.fingerprint]);const old=(await records())[d.requestId];
  if(old){if(old.kind!=='remove'||old.digest!==digest)fail(409,'REQUEST_CHANGED','Request ID đã thuộc thao tác khác.');send(200,{...removalProjection(old),replayed:true});return true;}
  const preview=previews.get(d.nonce);if(!preview||preview.expiresAt<Date.now()||preview.row.id!==d.workspaceId||preview.row.name!==d.typedName||preview.fingerprint!==d.fingerprint)fail(409,'PREVIEW_CHANGED','Confirmation hết hạn hoặc không khớp. Đọc lại inventory, không tự xác nhận.');
  let release,op;
  try{
   release=await acquireWorkspaceFence(statePath(d.workspaceId));const rows=await catalog(),row=rows.find(r=>r.id===d.workspaceId);await allowed(row);
   const inventory=await provider().inventory(row.id),state=await readState(row.id);if(stateHasPending(state)||footprint(row,inventory,state)!==preview.fingerprint)fail(409,'PREVIEW_CHANGED','Tên/inventory/state vừa thay đổi. Xem lại confirmation trước khi gỡ.');
   const reserved=await mutate(all=>{if(all[d.requestId]){if(all[d.requestId].digest!==digest)fail(409,'REQUEST_CHANGED','Request ID đã thay đổi.');return{old:all[d.requestId]};}if(Object.values(all).some(x=>['sending','unknown'].includes(x.state)&&(x.kind==='create'||x.workspaceId===row.id)))fail(409,'WORKSPACE_UNKNOWN','Còn thao tác chưa rõ kết quả; chỉ đối chiếu đọc, không gỡ lại.');if(Object.keys(all).length>=1000)fail(409,'OPERATION_LIMIT','Đã đạt giới hạn thao tác.');op={id:d.requestId,kind:'remove',name:row.name,workspaceId:row.id,digest,state:'sending',at:new Date().toISOString(),inventory:cleanInventory(inventory),fingerprint:preview.fingerprint,confirmation:{typedName:row.name,fullId:row.id,path:row.path,closeAllSessions:true,nativeCleanup:true,savedDrafts:true,source:'explicit same-origin app confirmation',readerPid:process.pid}};all[d.requestId]=op;return{};});
   if(reserved.old){send(200,{...removalProjection(reserved.old),replayed:true});return true;}
   previews.delete(d.nonce);let nativeOutcome='unknown';try{const result=await provider().removeConfirmed({id:row.id,requestId:d.requestId});if(result.accepted===true)nativeOutcome='accepted';}catch{/* Never retry or kill an orphan. Read the native outcome instead. */}
   const outcome=await observe(op),stateName=outcome.entryRemoved===true?(outcome.sessionsStopped===true?'succeeded':'partial'):'unknown';
   await mutate(all=>Object.assign(all[d.requestId],{state:stateName,nativeOutcome,outcome}));send(200,{...removalProjection((await records())[d.requestId]),replayed:false});return true;
  }finally{await release?.();}
 };
}
