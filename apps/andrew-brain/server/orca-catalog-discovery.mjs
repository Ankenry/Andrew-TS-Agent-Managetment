import {createOrcaCliRuntimeResolver} from './orca-cli-read.mjs';
const POLICY=Object.freeze({ttlMs:5000,minRefreshMs:1000,maxRepos:100,maxWorkspaces:500,timeoutMs:5000});
const text=(v,max=8192)=>typeof v==='string'&&v.length>0&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const source='Orca local repo.list + worktree.list (metadata only)';
// Pure whitelist projection. Discovery never grants workspace/content authority.
export function projectCatalog(repos,worktrees,{policy=POLICY}={}){
 if(!Array.isArray(repos?.repos)||!Array.isArray(worktrees?.worktrees))throw Error('CATALOG_SCHEMA_UNKNOWN');
 let invalid=0,archived=0,nonLocal=0,duplicate=0;const groups=new Map(),ids=new Set();
 for(const r of repos.repos.slice(0,policy.maxRepos)){
  if(!text(r.id)||!text(r.path)||!text(r.displayName,500)||!['folder','git'].includes(r.kind)){invalid++;continue;}
  if(groups.has(r.id)){duplicate++;continue;}
  groups.set(r.id,{id:r.id,repoId:r.id,name:r.displayName,path:r.path,kind:r.kind,hostId:'local',children:[],order:'returned-order-unknown'});
 }
 for(const w of worktrees.worktrees.slice(0,policy.maxWorkspaces)){
  if(w.hostId!=='local'){nonLocal++;continue;}
  if(w.isArchived===true||w.isHidden===true){archived++;continue;}
  if(!text(w.id)||!text(w.repoId)||!text(w.instanceId)||!text(w.path)||!text(w.displayName,500)||!w.id.startsWith(w.repoId+'::')){invalid++;continue;}
  const key=w.hostId+'\0'+w.id;if(ids.has(key)){duplicate++;continue;}ids.add(key);
  const g=groups.get(w.repoId);if(!g){invalid++;continue;}
  g.children.push({id:w.id,instanceId:w.instanceId,repoId:w.repoId,projectId:text(w.projectId)?w.projectId:null,name:w.displayName,path:w.path,hostId:w.hostId,root:w.isMainWorktree===true,sortOrder:Number.isFinite(w.sortOrder)?w.sortOrder:null,accessScope:'metadataOnly'});
 }
 const projects=[...groups.values()];for(const g of projects){if(g.children.every(w=>w.sortOrder!==null)){
  g.children.sort((a,b)=>b.sortOrder-a.sortOrder);g.order='native-sortOrder-desc';
 }}
 const scope=worktrees.hostScope;const hostScopeKnown=Array.isArray(scope?.hostIds)&&Array.isArray(scope?.omittedHostIds);
 const omittedHostIds=hostScopeKnown?scope.omittedHostIds.filter(x=>text(x,500)):[];
 const truncated=repos.truncated===true||worktrees.truncated===true||(Number.isSafeInteger(worktrees.totalCount)&&worktrees.totalCount>worktrees.worktrees.length)||repos.repos.length>policy.maxRepos||worktrees.worktrees.length>policy.maxWorkspaces;
 const partial=truncated||invalid>0||duplicate>0||!hostScopeKnown||omittedHostIds.length>0||nonLocal>0;
 return{projects,coverage:{state:partial?'partial':'complete',scope:'local native returned catalog',truncated,hostScopeKnown,omittedHostIds,excludedArchivedOrHidden:archived,excludedNonLocal:nonLocal,invalidRows:invalid,duplicateRows:duplicate,projectCount:projects.length,workspaceCount:projects.reduce((n,g)=>n+g.children.length,0),nativeTotal:Number.isSafeInteger(worktrees.totalCount)?worktrees.totalCount:null,limit:policy.maxWorkspaces}};
}
export function createCatalogDiscovery({resolveRuntime=createOrcaCliRuntimeResolver(),now=Date.now,policy=POLICY}={}){
 let cache=null,lastGood=null,inFlight=null,lastAttempt=-Infinity,generation=0,runtimeIdentity=null,client;
 async function refresh(){const attempt=++generation;lastAttempt=now();
  try{const runtime=await resolveRuntime();if(runtime.identity!==runtimeIdentity){cache=null;lastGood=null;runtimeIdentity=runtime.identity;}
   client=new runtime.RuntimeClient(undefined,policy.timeoutMs,null,null);const c=client;const [repos,worktrees]=await Promise.all([c.call('repo.list',{}, {timeoutMs:policy.timeoutMs}),c.call('worktree.list',{limit:policy.maxWorkspaces},{timeoutMs:policy.timeoutMs})]);
   if(repos.ok!==true||worktrees.ok!==true)throw Error('CATALOG_UNAVAILABLE');
   const current=await resolveRuntime();if(current.identity!==runtime.identity)throw Error('CATALOG_RUNTIME_CHANGED');
   const result=projectCatalog(repos.result,worktrees.result,{policy});cache={...result,available:true,stale:false,source,fetchedAt:new Date(now()).toISOString(),generation:attempt,cacheTtlMs:policy.ttlMs};lastGood=cache;return structuredClone(cache);
  }catch(error){const code=['CATALOG_SCHEMA_UNKNOWN','CATALOG_RUNTIME_CHANGED'].includes(error.message)?error.message:'CATALOG_UNAVAILABLE';
   const prior=lastGood;cache={projects:prior?.projects||[],coverage:{...(prior?.coverage||{projectCount:null,workspaceCount:null}),state:'unavailable'},available:false,stale:!!prior,source,fetchedAt:prior?.fetchedAt||null,attemptedAt:new Date(now()).toISOString(),generation:attempt,cacheTtlMs:policy.ttlMs,error:code};return structuredClone(cache);
  }
 }
 return{read({refresh:force=false}={}){if(inFlight)return inFlight.then(structuredClone);const age=now()-lastAttempt;if(cache&&age<(force?policy.minRefreshMs:policy.ttlMs))return Promise.resolve(structuredClone(cache));inFlight=refresh().finally(()=>{inFlight=null;});return inFlight.then(structuredClone);}};
}
