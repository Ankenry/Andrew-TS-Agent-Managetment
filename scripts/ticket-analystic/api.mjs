import {createReadApi} from './read-api.mjs';
import {createSync} from './sync.mjs';
import {AnalysticError,errorEnvelope,validateResponse} from './contracts.mjs';
import {createCollector} from './collector.mjs';
export function createApi({store,source,authorize,readBody,writesEnabled=false,now=()=>new Date().toISOString()}={}){
  const reads=createReadApi({load:async()=>({...await store.load(),writesEnabled}),now});
  const sync=createSync({store,source,enabled:writesEnabled,now});
  const collector=createCollector({store,source,now});
  const collectorEnvelope=async()=>{const r=await reads.read('/api/ticket-analystic/capabilities');if(r.status!==200)return r;return {status:200,body:validateResponse({...r.body,route:'collector',data:await collector.status()})};};
  async function handle(req,url){
    const u=url instanceof URL?url:new URL(url,'http://localhost');if(u.pathname!=='/api/ticket-analystic'&&!u.pathname.startsWith('/api/ticket-analystic/'))return null;
    const route=u.pathname.slice('/api/ticket-analystic/'.length);
    try{
      if(req.method==='GET'){
        if(route==='collector'){if(u.search)throw new AnalysticError('LIVE_CONTROL_REQUIRES_NO_SNAPSHOT');return await collectorEnvelope();}
        return reads.read(u);
      }
      if(!writesEnabled)throw new AnalysticError('WRITES_DISABLED',403);
      const authorization=await authorize(req);if(!authorization?.canWrite||authorization.actor?.channel!=='web')throw new AnalysticError('WRITE_NOT_AUTHORIZED',403);
      if(!/^application\/json(?:;|$)/i.test(req.headers?.['content-type']||''))throw new AnalysticError('JSON_REQUIRED',400);
      const control=route==='collector'||route==='collector/transition';
      if(control&&(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket?.remoteAddress)||req.headers?.forwarded||req.headers?.['x-forwarded-for']||req.headers?.['x-real-ip']))throw new AnalysticError('LOCAL_OWNER_REQUIRED',403);
      if(!((req.method==='POST'&&['sync','collector/transition'].includes(route))||(req.method==='PUT'&&['registry','collector'].includes(route))))throw new AnalysticError('METHOD_NOT_ALLOWED',405);
      const body=await readBody(req);
      const allowed=route==='sync'?['requestId','from','to','requestBudget']:route==='collector'?['expectedRevision','enabled','confirm','observeUntil','clearSourceBlock']:route==='collector/transition'?['expectedCheckpointHash','requestId']:['expectedRevision','policy','registry'];
      if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!allowed.includes(k)))throw new AnalysticError('INVALID_BODY');
      if(route==='collector'){await store.configureCollector(body,authorization.actor);await collector.reload();return await collectorEnvelope();}
      if(route==='collector/transition'){await store.transitionCollectorLegacy(body,authorization.actor);return await collectorEnvelope();}
      if(route==='sync')await sync.run(body,authorization.actor);
      else await store.saveRegistry(body,authorization.actor);
      return reads.read('/api/ticket-analystic/'+route);
    }catch(e){return errorEnvelope(e instanceof AnalysticError?e.code:'WRITE_UNAVAILABLE',e instanceof AnalysticError?e.status:503,{route,now:now()});}
  }
  return {handle,reads,start:collector.start,stop:collector.stop,collector};
}
