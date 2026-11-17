import {useEffect,useState} from 'react';
import {type ActivityFrame} from './agent-activity';
// One request loop for the whole strip, independent of selection and conversation.
export function useAgentActivity(workspaceId:string,intent:string,enabled:boolean){
  const [sample,setSample]=useState<{scope:string;frame:ActivityFrame|null}>({scope:'',frame:null});
  const [now,setNow]=useState(Date.now);
  const scope=workspaceId+'\0'+intent;
  useEffect(()=>{
    if(!enabled||!intent)return;
    let disposed=false,epoch=0,timer:ReturnType<typeof setTimeout>|undefined,controller:AbortController|undefined,lastGeneration=-1;
    const empty=()=>({source:'orcaReported' as const,workspaceId,available:false,items:[],generation:0});
    function stop(){epoch++;clearTimeout(timer);controller?.abort();controller=undefined;}
    async function read(){
      if(disposed||document.hidden||!navigator.onLine)return;
      const current=epoch,c=new AbortController();controller=c;
      const deadline=setTimeout(()=>c.abort(),12000);
      try{
        const r=await fetch('/api/workspace/agents/activity',{signal:c.signal,headers:{'X-Andrew-Intent':intent}}),frame=await r.json();
        if(!r.ok||frame.source!=='orcaReported'||frame.workspaceId!==workspaceId||!Array.isArray(frame.items)||!Number.isSafeInteger(frame.generation)||frame.generation<lastGeneration)throw Error('ACTIVITY_UNAVAILABLE');
        if(!disposed&&current===epoch){lastGeneration=frame.generation;setSample({scope,frame});setNow(Date.now());}
      }catch{if(!disposed&&current===epoch){setSample({scope,frame:empty()});setNow(Date.now());}}
      finally{clearTimeout(deadline);if(!disposed&&current===epoch){controller=undefined;timer=setTimeout(()=>void read(),5000);}}
    }
    function resume(){stop();setSample({scope,frame:null});setNow(Date.now());if(!document.hidden&&navigator.onLine)void read();else if(!navigator.onLine)setSample({scope,frame:empty()});}
    const clock=setInterval(()=>{if(!document.hidden)setNow(Date.now());},1000);
    document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);window.addEventListener('offline',resume);resume();
    return()=>{disposed=true;stop();clearInterval(clock);document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);window.removeEventListener('offline',resume);};
  },[scope,enabled]);
  return{frame:enabled&&sample.scope===scope?sample.frame:null,now};
}
