import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createOrcaCliRuntimeResolver} from './orca-cli-read.mjs';

export const EXTERNAL_CONTROL=Object.freeze({mode:'open-in-orca',send:false,responseView:'orca',message:'Antigravity hiện chỉ mở và xem phản hồi trong Orca. App chưa xác minh được đường gửi an toàn cho phiên đang mở; bản nháp không được tự gửi.'});
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
export function validateExternalConfig(doc){
 if(doc?.version!==1||!Array.isArray(doc.workspaces)||doc.workspaces.length>8)throw Error('EXTERNAL_CONFIG_INVALID');
 const ids=new Set();return doc.workspaces.map(e=>{
  if(!e||!uuid(e.repoId)||!uuid(e.instanceId)||!uuid(e.incarnationId)||typeof e.path!=='string'||!path.isAbsolute(e.path)||path.resolve(e.path)!==e.path||e.path==='/'||/[\x00-\x1f\x7f]/.test(e.path)||e.id!==e.repoId+'::'+e.path||e.engine!=='antigravity'||!/^term_[0-9a-f-]{36}$/.test(e.terminalHandle)||!['name','projectName'].every(k=>typeof e[k]==='string'&&e[k].length>0&&e[k].length<=160&&!/[\x00-\x1f\x7f]/.test(e[k]))||ids.has(e.id))throw Error('EXTERNAL_CONFIG_INVALID');
  ids.add(e.id);return Object.freeze({...e,external:true,root:false,scopeKey:'external:'+createHash('sha256').update(JSON.stringify([e.id,e.instanceId])).digest('hex')});
 });
}
export async function loadExternalConfig(){return validateExternalConfig(JSON.parse(await fs.readFile(new URL('./external-workspaces.json',import.meta.url),'utf8')));}
export function createExternalAccess({entries,resolveRead=createOrcaCliRuntimeResolver(),readCatalog}={}){
 let issue=null;
 const read=readCatalog||async function(){const r=await resolveRead(),c=new r.RuntimeClient(undefined,6000,null,null),v=await c.call('worktree.list',{limit:500});if(v.ok!==true)return null;return v.result;};
 async function verified(entry){
  const data=await read();if(!Array.isArray(data?.worktrees)||data.truncated===true)throw Error('EXTERNAL_CATALOG_UNAVAILABLE');
  const candidates=data.worktrees.filter(w=>w.id===entry.id);if(candidates.length!==1)throw Error('EXTERNAL_WORKSPACE_CHANGED');const w=candidates[0];
  if(w.instanceId!==entry.instanceId||w.repoId!==entry.repoId||w.path!==entry.path||w.hostId!=='local'||w.isArchived===true||w.isHidden===true)throw Error('EXTERNAL_WORKSPACE_CHANGED');
  if(await fs.realpath(entry.path)!==entry.path||!(await fs.lstat(entry.path)).isDirectory())throw Error('EXTERNAL_PATH_CHANGED');
  return entry;
 }
 return{entries,verify:verified,get issue(){return issue;},async list(){issue=null;const rows=[];for(const e of entries)try{await verified(e);rows.push(e);}catch{issue='Workspace ngoài chưa khớp allowlist/instance hoặc chưa đọc được Orca. Giữ bản nháp, kiểm tra workspace trong Orca.';}return rows;}};
}
