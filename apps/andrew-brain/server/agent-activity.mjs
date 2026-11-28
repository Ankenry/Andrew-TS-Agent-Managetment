// Presentation only. This feed must never participate in delivery or permission gates.
export const ACTIVITY_POLICY = Object.freeze({intervalMs:5000,staleAfterMs:15000,concurrency:3,maxPerCycle:12});
const same = (a,b) => a.id===b.id && a.incarnationId===b.incarnationId && a.worktreeId===b.worktreeId;
const key = a => JSON.stringify([a.id,a.incarnationId,a.worktreeId]);
export function normalizedActivity(reply,agent){
  if(!reply || reply.handle!==agent.id)return 'unknown';
  if(reply.isRunningAgent!==true)return reply.isRunningAgent===false?'offline':'unknown';
  // These are API values, never parsed from terminal titles/output or request receipts.
  const statuses={working:'working',idle:'idle',interrupted:'interrupted',permission:'permission',waiting:'waiting',failed:'failed',failure:'failed',done:'idle',completed:'idle',unknown:'unknown'};
  return Object.hasOwn(statuses,reply.status)?statuses[reply.status]:'unknown';
}
export function createAgentActivity({root,worktreeId,readTerminals,readStatus,now=Date.now,policy=ACTIVITY_POLICY}){
  let flight=null,cache=null,lastAttempt=-Infinity,cursor=0,generation=0,closed=false;
  const scoped=rows=>rows.filter(t=>t.workspacePath===root && t.worktreeId===worktreeId && typeof t.id==='string' && typeof t.incarnationId==='string' && t.incarnationId.length>0);
  const frame=(available,items)=>({source:'orcaReported',workspaceId:worktreeId,available,items,generation,intervalMs:policy.intervalMs,staleAfterMs:policy.staleAfterMs});
  async function refresh(){
    const epoch=++generation;lastAttempt=now();
    try{
      const before=scoped(await readTerminals());
      if(closed||epoch!==generation)return frame(false,[]);
      const outcomes=new Map(),active=before.filter(a=>a.connected),count=Math.min(active.length,policy.maxPerCycle),chosen=Array.from({length:count},(_,i)=>active[(cursor+i)%active.length]);
      cursor=active.length?(cursor+count)%active.length:0;
      let next=0;
      await Promise.all(Array.from({length:Math.min(policy.concurrency,chosen.length)},async()=>{
        while(!closed&&epoch===generation&&next<chosen.length){const agent=chosen[next++];let status='unknown';try{status=normalizedActivity(await readStatus(agent),agent);}catch{}outcomes.set(key(agent),{status,fetchedAt:new Date(now()).toISOString()});}
      }));
      const after=scoped(await readTerminals());
      if(closed||epoch!==generation)return frame(false,[]);
      const previous=new Map((cache?.items||[]).map(a=>[key(a),a]));
      const items=after.map(agent=>{
        const binding={id:agent.id,incarnationId:agent.incarnationId,worktreeId:agent.worktreeId};
        if(!agent.connected)return{...binding,status:'offline',fetchedAt:new Date(now()).toISOString()};
        // A newly/rebound terminal cannot inherit either this cycle or a cached observation.
        if(!before.some(a=>same(a,agent)&&a.connected))return{...binding,status:'unknown',fetchedAt:null};
        const observation=outcomes.get(key(agent))||previous.get(key(agent));
        if(!observation)return{...binding,status:'unknown',fetchedAt:null};
        const stale=now()-Date.parse(observation.fetchedAt)>policy.staleAfterMs;
        return{...binding,status:stale?'stale':observation.status,fetchedAt:observation.fetchedAt};
      });
      return cache=frame(true,items);
    }catch{return cache=frame(false,[]);}
  }
  return{
    read(){if(closed)return Promise.resolve(frame(false,[]));if(flight)return flight;if(cache&&now()-lastAttempt<policy.intervalMs)return Promise.resolve(cache);flight=refresh().finally(()=>{flight=null;});return flight;},
    close(){closed=true;generation++;cache=null;}
  };
}
