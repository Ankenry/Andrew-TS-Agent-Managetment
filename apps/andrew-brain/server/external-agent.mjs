import {createOrcaRuntimeResolver} from './orca-runtime.mjs';
import {createAgentActivity} from './agent-activity.mjs';
import {EXTERNAL_CONTROL} from './external-workspaces.mjs';
const denied=()=>Object.assign(Error('EXTERNAL_AGENT_CHANGED'),{notDispatched:true});
// This adapter has no send, terminal.read, transcript or configuration operation.
export function createExternalAgentAdapter(entry,{verifyScope,resolveRuntime=createOrcaRuntimeResolver()}={}){
 async function context(){await verifyScope(entry);const r=await resolveRuntime();return{runtime:r,client:new r.RuntimeClient(undefined,4000,null,null)};}
 const match=t=>t?.handle===entry.terminalHandle&&t.incarnationId===entry.incarnationId&&t.worktreeId===entry.id&&t.worktreePath===entry.path&&t.agentIdentity===entry.engine&&t.executionHostId==='local'&&!t.orphaned;
 async function inventory(){
  const {runtime,client}=await context(),r=await client.call('terminal.list',{handles:[entry.terminalHandle],includePreview:false,includeVisualLayouts:false,requireFreshPtyLiveness:true});
  if(r.ok!==true||r.result?.truncated||!Array.isArray(r.result?.terminals))throw denied();
  const rows=r.result.terminals.filter(t=>t.handle===entry.terminalHandle);if(rows.length>1)throw denied();const native=rows.find(match);
  const base={id:entry.terminalHandle,title:'Antigravity',engine:entry.engine,incarnationId:entry.incarnationId,worktreeId:entry.id,workspacePath:entry.path,instanceId:entry.instanceId};
  const agent={...base,...(native?{title:typeof native.title==='string'?native.title:base.title,connected:native.connected===true,writable:native.connected===true&&native.writable===true}: {connected:false,writable:false}),openAvailable:!!native&&native.connected===true&&runtime.readOrcaCliVersion()==='1.4.263'};
  return{runtime,client,agent};
 }
 const activity=createAgentActivity({root:entry.path,worktreeId:entry.id,readTerminals:async()=>[(await inventory()).agent],readStatus:async a=>{const {client}=await context(),r=await client.call('terminal.agentStatus',{terminal:a.id,expectedIncarnationId:a.incarnationId});const s=r.ok===true?r.result?.agentStatus:null;return s?{handle:s.handle,status:s.status,isRunningAgent:s.isRunningAgent}:null;}});
 return{control:EXTERNAL_CONTROL,activity:()=>activity.read(),closeActivity:()=>activity.close(),
  async list(){try{return{available:true,items:[(await inventory()).agent]};}catch{return{available:false,items:[],message:'Chưa xác minh được Antigravity trong workspace này. Kiểm tra đúng phiên trong Orca rồi tải lại.'};}},
  async openAgent(binding){
   if(binding.agentId!==entry.terminalHandle||binding.incarnationId!==entry.incarnationId||binding.worktreeId!==entry.id||binding.instanceId!==entry.instanceId||binding.engine!==entry.engine)throw denied();
   const before=await inventory();if(!before.agent.openAvailable)throw denied();const presence=await before.client.call('terminal.agentStatus',{terminal:entry.terminalHandle,expectedIncarnationId:entry.incarnationId});if(presence.ok!==true||presence.result?.agentStatus?.handle!==entry.terminalHandle||presence.result.agentStatus.isRunningAgent!==true)throw denied();await verifyScope(entry);
   if((await resolveRuntime()).identity!==before.runtime.identity)throw denied();
   const result=await before.client.call('terminal.focus',{terminal:entry.terminalHandle,expectedIncarnationId:entry.incarnationId,navigation:'host'});
   if(result.ok!==true||result.result?.focus?.navigated!==true)throw Error('EXTERNAL_OPEN_UNCONFIRMED');
   const after=await inventory();if(!after.agent.openAvailable||after.runtime.identity!==before.runtime.identity)throw Error('EXTERNAL_OPEN_UNCONFIRMED');
   return{opened:true,sent:false,worktreeId:entry.id,instanceId:entry.instanceId,agentId:entry.terminalHandle,incarnationId:entry.incarnationId};
  }
 };
}
