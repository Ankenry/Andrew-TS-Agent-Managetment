// Composite admission: native null is unavailable, neither a grant nor a veto.
// The caller holds canonical app operation locks/pending guards; native typing is not atomic.
import {projectInputOwner} from './native-input-proof.mjs';
export async function requireReadiness(session,binding,orca,{maxAgeMs=1500,now=Date.now}={}){
 const denied=reason=>{throw Object.assign(Error('REQUEST_NOT_READY'),{code:'REQUEST_NOT_READY',notDispatched:true,reason});};
 const fresh=at=>Number.isFinite(at)&&now()>=at&&now()-at<=maxAgeMs;
 const checkPublic=()=>{
  if(!session.agent||session.agent.id!==binding.agentId||session.agent.incarnationId!==binding.incarnationId||session.agent.worktreeId!==binding.worktreeId)denied('binding_changed');
  if(!fresh(session.refreshedAt))denied('stale_public_read');
  const p=session.publicRest;
  if(!p?.rest||p.coverageComplete!==true||!p.turnId||!p.terminal||(!Number.isFinite(Date.parse(p.eventAt))||Date.parse(p.eventAt)>now())||p.sessionId!==session.source.sessionId||!fresh(Date.parse(p.observedAt)))denied(p?.reason||'public_rest_unproven');
  if(['running','disconnected','error'].includes(session.status.state)||['waiting_input','source_changed','unbound_turn'].includes(session.status.activity))denied('public_known_negative');
 };
 await session.refresh();checkPublic();
 if(typeof orca.inspectReadiness!=='function')denied('native_observation_unavailable');
 let native;try{native=await orca.inspectReadiness({agentId:binding.agentId,incarnationId:binding.incarnationId,worktreeId:binding.worktreeId,...(typeof binding.requestId==='string'?{requestId:binding.requestId}:{})},session.source);}catch{denied('native_observation_unavailable');}
 if(native?.ready===false||native?.schemaValid!==true||native.bindingVerified!==true||native.processVerified!==true||native.isRunningAgent!==true||native.agentId!==binding.agentId||native.incarnationId!==binding.incarnationId||native.worktreeId!==binding.worktreeId||native.sessionId!==session.source.sessionId||!fresh(Date.parse(native.observedAt)))denied(native?.reason||'native_identity_or_observation_unknown');
 if(![null,'idle'].includes(native.reportedStatus))denied('native_'+(native.reportedStatus||'unknown'));
 const input=native.input;
 if(!input?.supported||input.placeholderObserved!==true||input.noKnownDialogInRegion!==true||input.noKnownQueueInRegion!==true||!input.observationRegion||!fresh(Date.parse(input.observedAt)))denied(input?.reason||'native_input_unproven');
 const inputOwner=projectInputOwner(native.inputOwner,{binding,source:{sessionId:session.source.sessionId,sourceIdentity:session.publicRest.sourceIdentity},requestId:binding.requestId,observedAt:native.inputOwner?.observedAt,now});
 if(!inputOwner.supported||!fresh(Date.parse(inputOwner.observedAt)))denied(inputOwner.reason||'input_owner_or_dialog_unverified');
 await session.refresh();checkPublic();
 if(!fresh(Date.parse(native.observedAt))||!fresh(Date.parse(input.observedAt))||Date.parse(inputOwner.expiresAt)<=now()||inputOwner.sourceIdentity!==session.publicRest.sourceIdentity)denied('readiness_changed');
 return{...native,inputOwner,ready:true,publicRest:{...session.publicRest},nativeAtomicInputFence:false};
}
