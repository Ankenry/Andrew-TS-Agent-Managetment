// Shared positive admission. A fresh read is awaited, never inferred from a title or an old idle snapshot.
export async function requireReadiness(session,binding,orca,{maxAgeMs=1500,now=Date.now}={}){
 const denied=(reason)=>{throw Object.assign(Error('REQUEST_NOT_READY'),{code:'REQUEST_NOT_READY',notDispatched:true,reason});};
 await session.refresh();
 if(!session.agent||session.agent.id!==binding.agentId||session.agent.incarnationId!==binding.incarnationId||session.agent.worktreeId!==binding.worktreeId)denied('binding_changed');
 if(!Number.isFinite(session.refreshedAt)||now()-session.refreshedAt>maxAgeMs||now()<session.refreshedAt)denied('stale_public_read');
 if(!['idle','completed','interrupted'].includes(session.status.state)||['waiting_input','source_changed','unbound_turn'].includes(session.status.activity))denied('public_readiness_unknown_or_busy');
 if(typeof orca.inspectReadiness!=='function')denied('native_readiness_unavailable');
 let native;try{native=await orca.inspectReadiness({agentId:binding.agentId,incarnationId:binding.incarnationId,worktreeId:binding.worktreeId},session.source);}catch{denied('native_readiness_unavailable');}
 if(native?.ready!==true||native.agentId!==binding.agentId||native.incarnationId!==binding.incarnationId||native.worktreeId!==binding.worktreeId||native.sessionId!==session.source.sessionId||!Number.isFinite(Date.parse(native.observedAt||''))||now()-Date.parse(native.observedAt)>maxAgeMs||now()<Date.parse(native.observedAt))denied(native?.reason||'native_readiness_unknown_or_stale');
 // A refresh in progress here is coalesced; this catches a turn that began during native reads.
 await session.refresh();
 if(!['idle','completed','interrupted'].includes(session.status.state)||now()-session.refreshedAt>maxAgeMs||now()-Date.parse(native.observedAt)>maxAgeMs)denied('readiness_changed');
 return native;
}
