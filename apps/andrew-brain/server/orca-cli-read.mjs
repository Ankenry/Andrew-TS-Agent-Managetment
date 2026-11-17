import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readOrcaInstallation,defaultOrcaShim} from './orca-runtime.mjs';
const execute=promisify(execFile),error=code=>Object.assign(Error(code),{code});
const selector=v=>typeof v==='string'&&v.startsWith('id:')&&v.length>3&&v.length<=8192&&!/[\x00-\x1f\x7f]/.test(v);
export function readArguments(method,params={}){
 const keys=Object.keys(params),only=allowed=>keys.every(k=>allowed.includes(k));let args;
 if(method==='status'&&keys.length===0)args=['status'];
 else if(method==='repo.list'&&keys.length===0)args=['repo','list'];
 else if(method==='repo.show'&&only(['repo'])&&selector(params.repo))args=['repo','show','--repo',params.repo];
 else if(method==='worktree.list'&&only(['repo','limit'])&&(params.repo===undefined||selector(params.repo))&&Number.isInteger(params.limit)&&params.limit>=1&&params.limit<=500)args=['worktree','list',...(params.repo?['--repo',params.repo]:[]),'--limit',String(params.limit)];
 else throw error('ORCA_READ_METHOD_DENIED');
 return [...args,'--environment','local','--json'];
}
const pick=(value,keys)=>Object.fromEntries(keys.filter(k=>value&&Object.hasOwn(value,k)).map(k=>[k,value[k]]));
const repoKeys=['id','path','displayName','kind','hostId'];
const workspaceKeys=['id','instanceId','repoId','projectId','hostId','path','displayName','isMainWorktree','isArchived','isHidden','sortOrder'];
function project(method,data){
 if(data?.ok!==true||!data.result||typeof data._meta?.runtimeId!=='string'||!data._meta.runtimeId)throw error('ORCA_CLI_SCHEMA');
 let result;
 if(method==='status'){if(typeof data.result.runtime?.reachable!=='boolean'||!Array.isArray(data.result.runtime?.capabilities))throw error('ORCA_CLI_SCHEMA');result={runtime:pick(data.result.runtime,['reachable','runtimeId','capabilities'])};}
 if(method==='repo.show'){if(typeof data.result.repo?.id!=='string')throw error('ORCA_CLI_SCHEMA');result={repo:pick(data.result.repo,repoKeys)};}
 if(method==='repo.list'){if(!Array.isArray(data.result.repos))throw error('ORCA_CLI_SCHEMA');result={...pick(data.result,['totalCount','truncated','hostScope']),repos:data.result.repos.map(r=>pick(r,repoKeys))};}
 if(method==='worktree.list'){if(!Array.isArray(data.result.worktrees))throw error('ORCA_CLI_SCHEMA');result={...pick(data.result,['totalCount','truncated','hostScope']),worktrees:data.result.worktrees.map(w=>pick(w,workspaceKeys))};}
 return{ok:true,result,_meta:{runtimeId:data._meta.runtimeId}};
}
// Executes only public, read-only JSON commands. No generic RPC or mutation fallback.
export function createOrcaCliRuntimeResolver({shim=defaultOrcaShim,run=execute,inspect=()=>readOrcaInstallation(shim,{forExec:true})}={}){
 let cache,flight;
 async function load(){const installation=await inspect();if(cache?.identity===installation.key)return cache;
  const env={...process.env};delete env.ORCA_PAIRING_CODE;delete env.ORCA_REMOTE_PAIRING;env.ORCA_ENVIRONMENT='local';
  let version;try{version=(await run(installation.shimFile.real,['--version'],{timeout:5000,maxBuffer:4096,env})).stdout.trim();}catch{throw error('ORCA_CLI_VERSION_UNAVAILABLE');}
  if(!/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(version))throw error('ORCA_CLI_VERSION_UNVERIFIED');
  if((await inspect()).key!==installation.key)throw error('ORCA_CLI_CHANGED');
  class ReadClient{
   constructor(_dataPath,timeout=5000,remote=null,environment=null){if(remote!==null||environment!==null)throw error('ORCA_READ_REMOTE_DENIED');this.timeout=Math.min(12000,Math.max(500,timeout));this.runtimeId=null;}
   async call(method,params={},options={}){const args=readArguments(method,params);if((await inspect()).key!==installation.key)throw error('ORCA_CLI_CHANGED');let stdout;
    try{({stdout}=await run(installation.shimFile.real,args,{timeout:Math.min(this.timeout,options.timeoutMs||this.timeout),maxBuffer:4*1024*1024,env}));}catch{throw error('ORCA_CLI_READ_FAILED');}
    if((await inspect()).key!==installation.key)throw error('ORCA_CLI_CHANGED');let data;try{data=project(method,JSON.parse(stdout));}catch(e){if(e.code==='ORCA_CLI_SCHEMA')throw e;throw error('ORCA_CLI_SCHEMA');}
    if(this.runtimeId&&this.runtimeId!==data._meta.runtimeId)throw error('ORCA_CLI_RUNTIME_CHANGED');this.runtimeId=data._meta.runtimeId;return data;
   }
   getCliStatus(){return this.call('status');}
  }
  cache=Object.freeze({identity:installation.key,RuntimeClient:ReadClient,readOrcaCliVersion:()=>version});return cache;
 }
 return()=>{if(!flight)flight=load().finally(()=>{flight=null;});return flight;};
}
