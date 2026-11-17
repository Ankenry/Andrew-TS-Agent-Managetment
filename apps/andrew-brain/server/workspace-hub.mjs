import {attachJournal,readJournal} from './request-journal.mjs';
import fs from'node:fs/promises';import path from'node:path';import os from'node:os';import{createHash,randomBytes}from'node:crypto';
import{createWorkspaceApi}from'./workspace-api.mjs';
import{attachResolutions,readResolutions,stateHasPending}from'./request-resolutions.mjs';
import{acquireWorkspaceFence}from'./workspace-fence.mjs';
import{createRemovalHandler,protectedWorkspace,removalProjection}from'./workspace-removal.mjs';import{createOrcaAdapter}from'./orca-adapter.mjs';import{createWorkspaceCatalog}from'./workspace-catalog.mjs';
import {createCatalogDiscovery} from './orca-catalog-discovery.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
const pending=stateHasPending;
export function createWorkspaceHub({root,stateFile=path.join(os.homedir(),'.local/state/andrew-brain/workspace.json'),fixture=false,orca,worktreeId,registry:provided,catalog:injected,discovery:injectedDiscovery}={}){
 const token=randomBytes(24).toString('hex'),apis=new Map(),intents=new Map();let config=provided,provider=injected;const discovery=injectedDiscovery||(fixture?{read:async()=>null}:createCatalogDiscovery());
 const registryFile=path.join(path.dirname(stateFile),'workspace-registry.json'),operationsFile=path.join(path.dirname(stateFile),'workspace-operations.json');
 const fail=(status,code,message)=>{throw Object.assign(Error(message),{status,code});};
 async function setup(){if(!config){config=JSON.parse(await fs.readFile(registryFile,'utf8'));}if(config.schemaVersion!==1||config.root!==root||typeof config.repoId!=='string'||typeof config.defaultWorktreeId!=='string')fail(503,'WORKSPACE_CONFIG_INVALID','Chưa xác minh cấu hình workspace.');provider||=createWorkspaceCatalog(root,config);}
 async function catalog(){await setup();const rows=await provider.list();if(!Array.isArray(rows)||rows.some(r=>typeof r.id!=='string'||r.path!==root))fail(503,'WORKSPACE_CATALOG_INVALID','Danh sách workspace chưa xác minh.');return rows;}
 const statePath=id=>id===config.defaultWorktreeId?stateFile:path.join(path.dirname(stateFile),'workspaces',hash(id),'state.json');
 async function records(){try{const rows=JSON.parse(await fs.readFile(operationsFile,'utf8'));if(!rows||Array.isArray(rows)||typeof rows!=='object'||Object.entries(rows).some(([id,r])=>!r||r.id!==id||!['create','remove'].includes(r.kind)||!['sending','unknown','succeeded','not_dispatched','partial'].includes(r.state)||!/^[a-f0-9]{64}$/.test(r.digest||'')))fail(503,'OPERATION_STATE_INVALID','Ledger workspace chưa hợp lệ; giữ nguyên dữ liệu và đối chiếu hỗ trợ.');return rows;}catch(e){if(e.code==='ENOENT')return{};throw e;}}
 async function mutate(fn){await fs.mkdir(path.dirname(operationsFile),{recursive:true,mode:0o700});let fd;try{fd=await fs.open(operationsFile+'.lock','wx',0o600);}catch{fail(409,'WORKSPACE_OPERATION_BUSY','Thao tác workspace khác đang ghi nhận. Tải lại trước khi tiếp tục.');}
  try{const all=await records(),value=fn(all);await fs.writeFile(operationsFile+'.tmp',JSON.stringify(all),{mode:0o600});await fs.rename(operationsFile+'.tmp',operationsFile);return value;}finally{await fd.close();await fs.unlink(operationsFile+'.lock');}}
 async function readState(id){try{return attachJournal(attachResolutions(JSON.parse(await fs.readFile(statePath(id),'utf8')),await readResolutions(statePath(id)),id),await readJournal(statePath(id)),id);}catch(e){if(e.code==='ENOENT')return{tasks:[]};throw e;}}
 async function input(req){if(req.headers.origin!==`http://${req.headers.host}`||req.headers['x-andrew-intent']!==token)fail(403,'USER_ACTION_REQUIRED','Thao tác cần từ cửa sổ Andrew Brain.');if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))fail(415,'JSON_REQUIRED','Yêu cầu cần JSON.');let data='';for await(const b of req){data+=b;if(Buffer.byteLength(data)>8000)fail(413,'TOO_LARGE','Yêu cầu quá lớn.');}let d;try{d=JSON.parse(data);}catch{fail(400,'INVALID_JSON','Yêu cầu không hợp lệ.');}if(d.confirm!==true||!/^[-a-zA-Z0-9_]{8,100}$/.test(d.requestId||''))fail(400,'INVALID_REQUEST','Cần xác nhận và request ID.');return d;}
 async function apiFor(row){let api=apis.get(row.id);if(!api){api=createWorkspaceApi({root,stateFile:statePath(row.id),fixture,orca:orca?typeof orca==='function'?orca(row.id):orca:createOrcaAdapter(root,{worktreeId:row.id}),worktreeId:row.id});api.workspaceId=row.id;apis.set(row.id,api);intents.set(api.intent,api);}return api;}
 function readIntent(req){if(req.headers['x-andrew-intent']!==token||req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`)fail(403,'USER_ACTION_REQUIRED','Đọc confirmation từ cửa sổ Andrew Brain.');}
 const removal=createRemovalHandler({catalog,provider:()=>provider,config:()=>config,readState,statePath,input,readIntent,records,mutate,fail});
 const handler=async(req,url,send,res)=>{
  if(!url.pathname.startsWith('/api/workspace'))return false;
  try{
   if(await removal(req,url,send))return true;
   if(req.method==='GET'&&url.pathname==='/api/workspaces'){
    const rows=await catalog(),ops=await records(),globalCatalog=await discovery.read({refresh:url.searchParams.get('refresh')==='1'});send(200,{intent:token,defaultId:config.defaultWorktreeId,discovery:globalCatalog,items:await Promise.all(rows.map(async r=>({...r,pending:pending(await readState(r.id)),protected:protectedWorkspace(r,config),removeAvailable:provider.canRemoveConfirmed===true&&!protectedWorkspace(r,config),removeReason:protectedWorkspace(r,config)?'Root/workspace điều phối được bảo vệ.':provider.removeReason||'Gỡ sau xác nhận đóng toàn bộ phiên và native cleanup.'}))),createAvailable:provider.canCreate===true,operations:Object.values(ops).map(removalProjection),createNote:'Tạo instance cùng folder project; không tạo Git checkout hoặc chạy agent. Orca có thể mở một tab shell trống.'});return true;
   }
   if(req.method==='POST'&&url.pathname==='/api/workspaces/create'){
    const d=await input(req);await catalog();if(typeof d.name!=='string'||!d.name.trim()||d.name.trim().length>80||/[\x00-\x1f\x7f]/.test(d.name))fail(400,'INVALID_NAME','Tên workspace cần 1–80 ký tự trên một dòng.');const name=d.name.trim(),kind='create';if(provider.canCreate!==true)fail(409,'CREATE_UNAVAILABLE','Tạo workspace chưa khả dụng.');
    const digest=hash(JSON.stringify([kind,config.repoId,name,null]));const reserved=await mutate(all=>{const old=all[d.requestId];if(old){if(old.digest!==digest)fail(409,'REQUEST_CHANGED','Request ID đã thuộc thao tác khác.');return{old};}if(Object.values(all).some(x=>x.kind==='create'&&['sending','unknown'].includes(x.state)))fail(409,'WORKSPACE_UNKNOWN','Có create chưa rõ kết quả; tải lại và đối chiếu Orca, không tạo lại.');if(Object.keys(all).length>=1000)fail(409,'OPERATION_LIMIT','Đã đạt giới hạn thao tác.');all[d.requestId]={id:d.requestId,kind,name,digest,state:'sending',at:new Date().toISOString()};return{};});
    if(reserved.old){send(200,{...reserved.old,digest:undefined,replayed:true});return true;}let dispatched=false;
    try{const fresh=await catalog();if(fresh.some(r=>r.name===name))throw Error('NAME_ALREADY_PRESENT');dispatched=true;const result=await provider.create({name,requestId:d.requestId});if(!(await catalog()).some(r=>r.id===result.id&&r.path===root))throw Error('CREATE_UNCONFIRMED');await mutate(all=>Object.assign(all[d.requestId],{state:'succeeded',workspaceId:result.id}));send(200,{id:d.requestId,state:'succeeded',workspaceId:result.id,replayed:false});}
    catch{await mutate(all=>{all[d.requestId].state=dispatched?'unknown':'not_dispatched';});if(!dispatched)fail(409,'WORKSPACE_CHANGED','Workspace hoặc tên đã thay đổi. Chưa gửi thao tác; tải lại danh sách.');fail(502,'WORKSPACE_OUTCOME_UNKNOWN','Chưa xác minh kết quả. Tải lại danh sách và đối chiếu Orca; không tạo lại.');}return true;
   }
   if(url.pathname.startsWith('/api/workspace/')||url.pathname==='/api/workspace'){
    const rows=await catalog();let api;
    if(req.method==='GET'&&url.pathname==='/api/workspace'){const id=url.searchParams.get('workspaceId')||config.defaultWorktreeId;const row=rows.find(r=>r.id===id);if(!row)fail(409,'WORKSPACE_CHANGED','Workspace đã gỡ hoặc thay đổi; chọn lại từ danh sách.');api=await apiFor(row);return await api(req,url,(status,data)=>send(status,status===200?{...data,id:row.id,name:row.name}:data),res);}
    api=intents.get(req.headers['x-andrew-intent']);if(!api)fail(403,'WORKSPACE_INTENT_REQUIRED','Chọn workspace từ cửa sổ này trước.');if(!rows.some(r=>r.id===api.workspaceId))fail(409,'WORKSPACE_CHANGED','Workspace không còn trong Orca; giữ draft và chọn lại.');
    if(req.method==='GET')return await api(req,url,send,res);
    const release=await acquireWorkspaceFence(statePath(api.workspaceId));try{if(Object.values(await records()).some(o=>o.kind==='remove'&&o.workspaceId===api.workspaceId&&['sending','unknown','partial'].includes(o.state)))fail(409,'REMOVAL_PENDING','Workspace đang gỡ/chưa rõ kết quả. Giữ draft, chỉ đối chiếu đọc.');if(!(await catalog()).some(r=>r.id===api.workspaceId))fail(409,'WORKSPACE_CHANGED','Workspace vừa thay đổi.');return await api(req,url,send,res);}finally{await release();}
   }
   send(405,{error:{code:'METHOD_DENIED',message:'Thao tác chưa hỗ trợ.'}});return true;
  }catch(e){send(e.status||503,{error:{code:e.code||'WORKSPACE_CATALOG_UNAVAILABLE',message:e.status?e.message:'Chưa đọc được workspace Orca. Giữ draft và tải lại danh sách.'}});return true;}
 };
 handler.close=()=>{for(const api of apis.values())api.close();};return handler;
}
