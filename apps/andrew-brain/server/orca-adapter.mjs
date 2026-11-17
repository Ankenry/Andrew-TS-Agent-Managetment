import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {resolveCodexConversation,validateCodexConversation} from './codex-conversation.mjs';
import {inspectCodexSettings} from './codex-controls.mjs';
import {createOrcaRuntimeResolver} from './orca-runtime.mjs';
import {receiptMetadata,readReceiptMetadata,readHistoricalStatusReceipt,readHistoricalRequestReceipt} from './receipt-observation.mjs';
import {createAgentActivity} from './agent-activity.mjs';
import {observeResumedStatus,verifyRecoverySource} from './legacy-status-observation.mjs';
const run=promisify(execFile);
const fallback=path.join(os.homedir(),'.config/orca/linux-orca-cli-shim/orca');

export function createOrcaAdapter(root,{worktreeId=null,cli=fallback}={}){
  let activityClient,activityIdentity;
  const resolveRuntime=createOrcaRuntimeResolver({shim:cli});
  async function activityRuntime(){
    const runtime=await resolveRuntime();
    if(runtime.identity!==activityIdentity){activityClient=new runtime.RuntimeClient(undefined,2000,null,null);activityIdentity=runtime.identity;}
    return activityClient;
  }
  const activity=createAgentActivity({root,worktreeId,
    readTerminals:async()=>{
      if(!worktreeId)throw Error('WORKSPACE_UNBOUND');
      const c=await activityRuntime(),r=await c.call('terminal.list',{worktree:'id:'+worktreeId,includePreview:false,includeVisualLayouts:false,requireFreshPtyLiveness:true},{timeoutMs:2000});
      if(r.ok!==true||r.result?.truncated||!Array.isArray(r.result?.terminals))throw Error('INVENTORY_UNAVAILABLE');
      return r.result.terminals.filter(t=>['codex','claude'].includes(t.agentIdentity)).map(t=>({id:t.handle,incarnationId:t.incarnationId,worktreeId:t.worktreeId,workspacePath:t.worktreePath,connected:t.connected===true&&!t.orphaned}));
    },
    readStatus:async a=>{const c=await activityRuntime(),r=await c.call('terminal.agentStatus',{terminal:a.id,expectedIncarnationId:a.incarnationId},{timeoutMs:1500});if(r.ok!==true)throw Error('STATUS_UNAVAILABLE');const s=r.result?.agentStatus;return s?{handle:s.handle,isRunningAgent:s.isRunningAgent,status:s.status}:null;}
  });
  async function call(args){
    const {stdout}=await run(cli,args,{cwd:root,timeout:12000,maxBuffer:2*1024*1024});
    const data=JSON.parse(stdout);if(!data.ok)throw Error('ORCA_UNAVAILABLE');return data.result;
  }
  async function list(){
    try{
      const args=['terminal','list','--environment','local','--json'];
      if(worktreeId)args.push('--worktree','id:'+worktreeId);
      const data=await call(args);
      // Terminal previews, transcripts and output are never returned to the UI.
      const items=(data.terminals||[]).filter(t=>t.worktreePath===root&&(!worktreeId||t.worktreeId===worktreeId)&&!t.orphaned&&t.connected&&['codex','claude'].includes(t.agentIdentity))
        .map(t=>({id:t.handle,title:t.title,engine:t.agentIdentity,connected:!!t.connected,
          writable:!!t.writable,incarnationId:t.incarnationId,worktreeId:t.worktreeId,
          workspacePath:t.worktreePath}));
      return{available:true,items};
    }catch{return{available:false,items:[],message:'Chưa kết nối được Orca. Mở Orca rồi tải lại danh sách agent.'};}
  }
  async function inspectReadiness(binding,source){
    binding={agentId:binding.agentId,incarnationId:binding.incarnationId,worktreeId:binding.worktreeId};
    const deny=reason=>({ready:false,reason,observedAt:new Date().toISOString()});
    if(!source||source.root!==root||!source.sessionId)return deny('source_missing');
    const current=await list(),target=current.items.find(t=>t.id===binding.agentId&&t.incarnationId===binding.incarnationId&&t.worktreeId===binding.worktreeId&&t.writable&&t.engine==='codex');
    if(!target)return deny('binding_changed');
    const c=await activityRuntime();
    const verify=()=>verifyRecoverySource({source,validateSource:()=>validateCodexConversation(source),readForegroundPid:async()=>{const r=await c.call('terminal.inspectProcess',{terminal:binding.agentId,expectedIncarnationId:binding.incarnationId,scanChildProcesses:false},{timeoutMs:2500});return r.ok===true?r.result?.process?.foregroundProcessEvidence?.fence?.process?.pid:null;},readChildPids:async pid=>(await fs.readFile(`/proc/${pid}/task/${pid}/children`,'utf8')).trim().split(/\s+/).filter(Boolean).map(Number)});
    try{if(!await verify())return deny('foreground_changed');const r=await c.call('terminal.agentStatus',{terminal:binding.agentId,expectedIncarnationId:binding.incarnationId},{timeoutMs:2500}),status=r.result?.agentStatus,observedAt=new Date().toISOString();
      if(r.ok!==true||status?.handle!==binding.agentId||status.isRunningAgent!==true||status.status!=='idle')return deny('native_not_positive_idle');
      const fresh=await list();if(!fresh.items.some(t=>t.id===binding.agentId&&t.incarnationId===binding.incarnationId&&t.worktreeId===binding.worktreeId&&t.writable)||!await verify())return deny('binding_changed');
      return{ready:true,...binding,sessionId:source.sessionId,observedAt,source:'Fresh public source + native foreground identity + Orca-reported idle',inputPolicy:'No simultaneous native typing; CLI text+Enter has no atomic empty-composer guard',nativeAtomicInputFence:false};
    }catch{return deny('native_readiness_unavailable');}
  }
  async function input({agentId,incarnationId,worktreeId:expectedWorkspace,message,title,operation,source}){
    const current=await list();
    const target=current.items.find(a=>a.id===agentId&&a.incarnationId===incarnationId&&a.worktreeId===expectedWorkspace&&(!worktreeId||a.worktreeId===worktreeId)&&a.writable);
    if(!target)throw Object.assign(Error('AGENT_CHANGED'),{notDispatched:true});
    if(operation!=='rename'){const ready=await inspectReadiness({agentId,incarnationId,worktreeId:expectedWorkspace},source);if(!ready.ready||Date.now()-Date.parse(ready.observedAt)>1500)throw Object.assign(Error('REQUEST_NOT_READY'),{notDispatched:true,reason:ready.reason||'stale_native_readiness'});}
    // Read the installed CLI entry point; the CLI shim must still be valid.
    // The exported CLI main receives text in memory, never in OS argv.
    const shim=await fs.readFile(cli,'utf8');
    const launcher=/^launcher='([^']+)'/m.exec(shim)?.[1];
    if(!launcher)throw Error('ORCA_INPUT_UNAVAILABLE');
    const entry=path.resolve(path.dirname(launcher),'../app.asar.unpacked/out/cli/index.js');
    const helper=fileURLToPath(new URL('./orca-input.mjs',import.meta.url));
    const response=await new Promise((resolve,reject)=>{
      const child=execFile('/usr/bin/node',[helper,entry],{cwd:root,timeout:20000,maxBuffer:1024*1024},
        (error,stdout)=>error?reject(Error('SEND_UNCONFIRMED')):resolve(stdout));
      child.stdin.on('error',()=>{});
      child.stdin.end(JSON.stringify({root,terminal:target.id,message,title,operation}));
    });
    let receipt;try{receipt=JSON.parse(response);}catch{throw Error('SEND_UNCONFIRMED');}
    if(operation==='rename'){
      if(receipt.ok!==true||receipt.result?.rename?.handle!==target.id||receipt.result.rename.title!==title)throw Error('RENAME_UNCONFIRMED');
      return{renamed:true,title};
    }
    const delivery=receipt.result?.send;
    if(receipt.ok!==true||delivery?.accepted!==true||!delivery.prompt?.requestId||delivery.prompt.provider==='old-host')throw Error('SEND_UNCONFIRMED');
    const projected=receiptMetadata(delivery,{agentId:target.id,incarnationId:target.incarnationId});if(!projected)throw Error('SEND_UNCONFIRMED');
    return{accepted:true,requestId:delivery.prompt.requestId,completed:false,delivery:projected};
  }
  async function prepareConversation({agentId,incarnationId,worktreeId:expectedWorkspace}){
    const current=await list();const target=current.items.find(a=>a.id===agentId&&a.incarnationId===incarnationId&&a.worktreeId===expectedWorkspace&&(!worktreeId||a.worktreeId===worktreeId)&&a.writable);
    if(!target)throw Error('AGENT_CHANGED');if(target.engine!=='codex')throw Error('CHAT_PROVIDER_UNSUPPORTED');
    return resolveCodexConversation(root,target);
  }
  async function observeDelivery(record,binding){
    const current=await list();const target=current.items.find(a=>a.id===binding.agentId&&a.incarnationId===binding.incarnationId&&a.worktreeId===binding.worktreeId);if(!target)throw Error('AGENT_CHANGED');
    try{const {getDefaultUserDataPath,RuntimeClient}=await resolveRuntime();
      const result=await readReceiptMetadata({database:path.join(getDefaultUserDataPath(),'orchestration.db'),record,binding});let nativeActivity='unknown';try{const c=new RuntimeClient(undefined,5000,null,null),r=await c.call('terminal.agentStatus',{terminal:target.id,expectedIncarnationId:target.incarnationId});const value=r.result?.agentStatus?.status;if(['idle','working','waiting','permission','unknown'].includes(value))nativeActivity=value;}catch{}
      return{...result,nativeActivity,nativeActivitySource:'Orca terminal.agentStatus (current activity only; not evidence for this request)'};
    }catch{return{available:false,reason:'receipt_adapter_unavailable',observedAt:new Date().toISOString()};}
  }
  async function observeLegacyStatus(record,binding,source,generic=false){
    if(binding.worktreeId!==worktreeId)return{available:false,reason:'resumed_session_mismatch'};
    const c=await activityRuntime();const{getDefaultUserDataPath}=await resolveRuntime();
    const historical=await (generic?readHistoricalRequestReceipt:readHistoricalStatusReceipt)({database:path.join(getDefaultUserDataPath(),'orchestration.db'),record,worktreeId});
    return observeResumedStatus({historical,binding,record,source,root,
      verifySource:()=>verifyRecoverySource({source,validateSource:()=>validateCodexConversation(source),readForegroundPid:async()=>{const r=await c.call('terminal.inspectProcess',{terminal:binding.agentId,expectedIncarnationId:binding.incarnationId,scanChildProcesses:false},{timeoutMs:2500});return r.ok===true?r.result?.process?.foregroundProcessEvidence?.fence?.process?.pid:null;},readChildPids:async pid=>(await fs.readFile(`/proc/${pid}/task/${pid}/children`,'utf8')).trim().split(/\s+/).filter(Boolean).map(Number)}),
      readInventory:async()=>{const handles=[...new Set([binding.agentId,historical?.originalBinding?.agentId].filter(Boolean))];const r=await c.call('terminal.list',{handles,includePreview:false,includeVisualLayouts:false,requireFreshPtyLiveness:true},{timeoutMs:2500});if(r.ok!==true||r.result?.truncated||!Array.isArray(r.result?.terminals))throw Error('INVENTORY_UNAVAILABLE');return r.result.terminals.map(t=>({handle:t.handle,incarnationId:t.incarnationId,worktreeId:t.worktreeId,worktreePath:t.worktreePath,connected:t.connected,orphaned:t.orphaned,agentIdentity:t.agentIdentity}));},
      readActivity:async()=>{const r=await c.call('terminal.agentStatus',{terminal:binding.agentId,expectedIncarnationId:binding.incarnationId},{timeoutMs:2500});return r.ok===true?r.result?.agentStatus:null;}
    });
  }
  return{list,activity:()=>activity.read(),closeActivity:()=>activity.close(),observeDelivery,observeLegacyStatus,inspectReadiness,observeRequestRecovery:(record,binding,source)=>observeLegacyStatus(record,binding,source,true),send:data=>input({agentId:data.agentId,incarnationId:data.incarnationId,worktreeId:data.worktreeId,message:data.message,source:data.conversationSource}),rename:data=>input({agentId:data.agentId,incarnationId:data.incarnationId,worktreeId:data.worktreeId,title:data.title,operation:'rename'}),prepareConversation,inspectSettings:inspectCodexSettings};
}
