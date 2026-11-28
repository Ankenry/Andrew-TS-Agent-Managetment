import fs from 'node:fs/promises';
// Synthetic explicit provider contract; production never uses this helper.
export const fixtureInputOwner=(binding,sourceIdentity,sessionId)=>({supported:true,source:'coordinated-owner-confirmation',scope:'one-shot-no-native-input',confirmationId:'00000000-0000-4000-8000-000000000099',...binding,sessionId,sourceIdentity,requestId:binding.requestId,composerOwnsInput:true,noDialog:true,noConcurrentNativeInput:true,confirmedAt:new Date(Date.now()-1000).toISOString(),expiresAt:new Date(Date.now()+30000).toISOString(),observedAt:new Date().toISOString()});
export const fixtureReady=async(binding,source)=>{
 const stat=source.filename?await fs.stat(source.filename):null,sourceIdentity=stat?`${stat.dev}:${stat.ino}`:'fixture-source';
 return{schemaValid:true,bindingVerified:true,processVerified:true,isRunningAgent:true,reportedStatus:'idle',...binding,sessionId:source.sessionId,observedAt:new Date().toISOString(),input:{supported:true,placeholderObserved:true,noKnownDialogInRegion:true,noKnownQueueInRegion:true,observationRegion:{kind:'synthetic-input-region'},observedAt:new Date().toISOString(),source:'Synthetic input proof'},inputOwner:fixtureInputOwner(binding,sourceIdentity,source.sessionId),nativeAtomicInputFence:false};
};
export const restFixture=sessionId=>({rest:true,coverageComplete:true,turnId:'00000000-0000-4000-8000-000000000001',terminal:'task_complete',eventAt:'2026-01-01T00:00:00.000Z',observedAt:new Date().toISOString(),sessionId,sourceIdentity:'fixture-source'});

export const idleFixtureEvents=[{type:'turn_context',payload:{turn_id:'00000000-0000-4000-8000-000000000001'}},{type:'event_msg',payload:{type:'task_complete',turn_id:'00000000-0000-4000-8000-000000000001'}}].map(r=>JSON.stringify({...r,timestamp:'2026-01-01T00:00:00.000Z'})).join('\n')+'\n';

export const releaseFixture=(request,workspaceId,id)=>({id,at:new Date().toISOString(),recordDigest:'a'.repeat(64),userConfirmed:true,actor:{kind:'local-app-confirmation',authMethod:'same-origin-intent'},proof:{eligible:true,source:'synthetic proof',observedAt:new Date().toISOString(),nativeActivity:'idle',oldTarget:'absent',originalBinding:{agentId:'term_old',incarnationId:'old',worktreeId:workspaceId},currentBinding:{agentId:'term_new',incarnationId:'new',worktreeId:workspaceId,sessionId:request.sessionId}}});
