// Recovery-only identity/liveness fence. Inputs are native metadata, never titles or chat text.
export async function verifyRecoverySource({source,readForegroundPid,readChildPids,validateSource}){
 try{
  if(!Number.isSafeInteger(source.pid)||source.pid<1||!await validateSource())return false;
  const pid=await readForegroundPid();if(!Number.isSafeInteger(pid)||pid<1)return false;
  // Native Codex can be the foreground process or its CLI wrapper's direct child.
  if(pid!==source.pid&&!(await readChildPids(pid)).includes(source.pid))return false;
  return await validateSource();
 }catch{return false;}
}
export async function observeResumedStatus({historical,binding,record,source,root,readInventory,readActivity,verifySource}){
 const deny=reason=>({available:false,reason,observedAt:new Date().toISOString()});
 if(!historical?.available)return historical||deny('historical_receipt_unavailable');
 if(!source||source.sessionId!==record.sessionId||source.root!==root||binding.worktreeId!==historical.originalBinding.worktreeId)return deny('resumed_session_mismatch');
 const matches=t=>t.handle===binding.agentId&&t.incarnationId===binding.incarnationId&&t.worktreeId===binding.worktreeId&&t.worktreePath===root&&t.connected===true&&!t.orphaned&&t.agentIdentity==='codex';
 const old=historical.originalBinding;
 const oldState=rows=>{
  const exact=rows.find(t=>t.handle===old.agentId&&t.incarnationId===old.incarnationId);
  if(!exact)return rows.some(t=>t.handle===old.agentId)?'nonlive-incarnation':'absent';
  return exact.connected===false?'nonlive':'live-or-unknown';
 };
 try{
  const before=await readInventory();if(!before.some(matches)||!await verifySource())return deny('current_binding_changed');
  const resumed=old.agentId!==binding.agentId||old.incarnationId!==binding.incarnationId;
  if(resumed&&oldState(before)==='live-or-unknown')return deny('old_target_live_or_unknown');
  const activity=await readActivity();
  const after=await readInventory();if(!after.some(matches)||!await verifySource())return deny('current_binding_changed');
  if(resumed&&oldState(after)==='live-or-unknown')return deny('old_target_live_or_unknown');
  return{...historical,resumed,currentBinding:{agentId:binding.agentId,incarnationId:binding.incarnationId,worktreeId:binding.worktreeId,sessionId:source.sessionId,pid:source.pid||null,startTicks:source.startTicks||null},oldTarget:resumed?oldState(after):'same-incarnation',nativeActivity:activity?.handle===binding.agentId&&activity.isRunningAgent===true?activity.status:'unknown',observedAt:new Date().toISOString()};
 }catch{return deny('resumed_identity_unavailable');}
}
