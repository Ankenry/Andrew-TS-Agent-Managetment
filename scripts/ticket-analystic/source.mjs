import {request as httpsRequest} from 'node:https';
import {AnalysticError} from './contracts.mjs';
const BASE='https://helpdesk.avada.net/api/external';
export function validateSourcePath(path){
  if(typeof path!=='string'||!path.startsWith('/')||path.startsWith('//'))throw new AnalysticError('SOURCE_PATH_REJECTED');
  const u=new URL(BASE+path);if(u.origin!=='https://helpdesk.avada.net'||u.hash||u.username||u.password)throw new AnalysticError('SOURCE_PATH_REJECTED');
  const p=u.pathname.replace('/api/external',''),allowed=p==='/members'?['limit','includeDeleted']:p==='/tickets/admin'?['limit','cursor']: /^\/tickets\/[\w-]+\/actions$/.test(p)?['limit','type']:null;
  if(!allowed||[...u.searchParams.keys()].some(k=>!allowed.includes(k))||[...new Set(u.searchParams.keys())].some(k=>u.searchParams.getAll(k).length>1))throw new AnalysticError('SOURCE_PATH_REJECTED');
  const limit=Number(u.searchParams.get('limit')||100);if(!Number.isInteger(limit)||limit<1||limit>(p==='/members'?1000:100))throw new AnalysticError('SOURCE_LIMIT_REJECTED');
  return u;
}
export function retryAfterMs(value,now=Date.now()){
  if(value==null)return null;const seconds=Number(value);if(Number.isFinite(seconds)&&seconds>=0)return Math.ceil(seconds*1000);
  const d=Date.parse(value);return Number.isFinite(d)?Math.max(0,d-now):null;
}
export function createSource({key,store,request=httpsRequest,timeoutMs=15000,maxBytes=8*1024*1024}={}){
  return {async get(path,{method='GET',body,signal,lease,configRevision}={}){
    if(method!=='GET'||body!==undefined)throw new AnalysticError('HELPDESK_WRITE_FORBIDDEN',403);
    const u=validateSourcePath(path);if(!key)throw new AnalysticError('SOURCE_CREDENTIAL_MISSING',503);
    if(!store?.sourceRequest&&request===httpsRequest)throw new AnalysticError('SOURCE_GUARD_REQUIRED',503);
    const transport=signal=>new Promise((resolve,reject)=>{
      let settled=false;const fail=(code,status=502,delay=null)=>{if(settled)return;settled=true;const e=new AnalysticError(code,status);e.retryAfterMs=delay;reject(e);};
      const q=request(u,{method:'GET',family:4,rejectUnauthorized:true,headers:{'X-API-Key':key,Accept:'application/json'},signal},r=>{
        const status=r.statusCode;
        if(status!==200){r.resume();q.destroy();fail(status===401||status===403?'SOURCE_AUTH_REQUIRED':status===429?'SOURCE_RATE_LIMITED':'SOURCE_HTTP_ERROR',status===429?429:status===401||status===403?403:502,retryAfterMs(r.headers['retry-after']));return;}
        const chunks=[];let size=0;r.on('data',b=>{size+=b.length;if(size>maxBytes){fail('SOURCE_RESPONSE_TOO_LARGE');q.destroy();}else chunks.push(b);});r.on('aborted',()=>fail('SOURCE_RESPONSE_INTERRUPTED'));r.on('error',()=>fail('SOURCE_RESPONSE_INTERRUPTED'));
        r.on('end',()=>{if(settled)return;let d;try{d=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{fail('SOURCE_INVALID_JSON');return;}if(d?.success!==true||!d.data||typeof d.data!=='object'){fail('SOURCE_API_REJECTED');return;}settled=true;resolve(d.data);});
      });q.setTimeout(timeoutMs,()=>{fail('SOURCE_TIMEOUT');q.destroy();});q.on('error',()=>fail('SOURCE_TRANSPORT_ERROR'));q.end();
    }).catch(e=>{if(e instanceof AnalysticError)throw e;throw new AnalysticError('SOURCE_TRANSPORT_ERROR',502);});
    return store?.sourceRequest?store.sourceRequest({path,lease,configRevision,signal},transport):transport(signal);
  }};
}
