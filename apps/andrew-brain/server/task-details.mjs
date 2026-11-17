import{createHash,randomUUID}from'node:crypto';
export const TASK_FEATURES=Object.freeze({version:2,titleMax:500,descriptionMax:4000,priorities:['low','normal','high','urgent'],idempotentCreate:true});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function taskView(task){return{...task,title:typeof task.title==='string'?task.title:typeof task.text==='string'?task.text:'',description:typeof task.description==='string'?task.description:'',priority:TASK_FEATURES.priorities.includes(task.priority)?task.priority:'normal'};}
export function taskCreateInput(data,workspaceId,fail){
 if(!data||data.version!==2)fail(400,'TASK_SCHEMA_REQUIRED','Cần phiên bản thêm công việc đầy đủ.');
 if(data.workspaceId!==workspaceId)fail(409,'WORKSPACE_CHANGED','Workspace đã thay đổi. Giữ nháp và chọn lại đúng workspace.');
 if(typeof data.requestId!=='string'||!uuid.test(data.requestId))fail(400,'INVALID_REQUEST','Yêu cầu thêm công việc chưa hợp lệ.');
 if(typeof data.title!=='string'||!data.title.trim()||data.title.trim().length>500||/[\x00-\x1f\x7f]/.test(data.title))fail(400,'INVALID_TASK_TITLE','Tiêu đề cần từ 1 đến 500 ký tự trên một dòng.');
 if(data.description!==undefined&&(typeof data.description!=='string'||data.description.length>4000||/[\x00\x7f]/.test(data.description)))fail(400,'INVALID_TASK_DESCRIPTION','Miêu tả cần là văn bản, tối đa 4.000 ký tự.');
 const priority=data.priority===undefined?'normal':data.priority;if(!TASK_FEATURES.priorities.includes(priority))fail(400,'INVALID_TASK_PRIORITY','Ưu tiên chỉ gồm low, normal, high hoặc urgent.');
 const title=data.title.trim(),description=(data.description||'').replace(/\r\n/g,'\n'),requestId=data.requestId.toLowerCase();const digest=createHash('sha256').update(JSON.stringify([workspaceId,title,description,priority])).digest('hex');return{requestId,workspaceId,title,description,priority,digest};
}
export function taskCreateStatus(state,id,workspaceId,fail){
 if(typeof id!=='string'||!uuid.test(id))fail(400,'INVALID_REQUEST','Mã yêu cầu chưa hợp lệ.');
 const receipt=state.taskCreateRequests?.[id.toLowerCase()];if(!receipt)return{found:false,workspaceId,requestId:id.toLowerCase()};
 if(receipt.workspaceId!==workspaceId)fail(409,'TASK_RECEIPT_SCOPE','Biên nhận không thuộc workspace hiện tại.');
 const task=state.tasks.find(t=>t.id===receipt.taskId);return{found:true,workspaceId,requestId:id.toLowerCase(),taskId:receipt.taskId,state:task?'present':'removed',task:task?taskView(task):null};
}
export function createDetailedTask(state,input,fail){
 const ledger=state.taskCreateRequests;if(ledger&&(!Object.isExtensible(ledger)||typeof ledger!=='object'||Array.isArray(ledger)))fail(503,'TASK_RECEIPTS_INVALID','Biên nhận công việc chưa đọc được; giữ nháp.');
 const old=ledger?.[input.requestId];if(old){if(old.digest!==input.digest||old.workspaceId!==input.workspaceId)fail(409,'TASK_REQUEST_CHANGED','Yêu cầu này đã gắn với nội dung khác. Đối chiếu kết quả trước khi thêm.');return{...taskCreateStatus(state,input.requestId,input.workspaceId,fail),replayed:true};}
 if(state.tasks.length>=1000)fail(409,'TASK_LIMIT','Checklist đã có 1.000 công việc.');
 if(Object.keys(ledger||{}).length>=2000)fail(409,'TASK_RECEIPT_LIMIT','Đã đạt hạn mức biên nhận; không tự xóa dữ liệu.');
 const task={id:randomUUID(),title:input.title,description:input.description,priority:input.priority,done:false,createdAt:new Date().toISOString()};state.tasks.push(task);state.taskCreateRequests||={};state.taskCreateRequests[input.requestId]={workspaceId:input.workspaceId,digest:input.digest,taskId:task.id,createdAt:task.createdAt};return{found:true,workspaceId:input.workspaceId,requestId:input.requestId,taskId:task.id,state:'present',task:taskView(task),replayed:false};
}
