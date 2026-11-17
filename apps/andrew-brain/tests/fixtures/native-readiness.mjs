// Synthetic explicit provider contract; production never uses this helper.
export const fixtureReady=async(binding,source)=>({ready:true,...binding,sessionId:source.sessionId,observedAt:new Date().toISOString(),source:'Synthetic positive native readiness',nativeAtomicInputFence:false});

export const idleFixtureEvents=[{type:'turn_context',payload:{turn_id:'00000000-0000-4000-8000-000000000001'}},{type:'event_msg',payload:{type:'task_complete',turn_id:'00000000-0000-4000-8000-000000000001'}}].map(r=>JSON.stringify({...r,timestamp:'2026-01-01T00:00:00.000Z'})).join('\n')+'\n';

export const releaseFixture=(request,workspaceId,id)=>({id,at:new Date().toISOString(),recordDigest:'a'.repeat(64),userConfirmed:true,actor:{kind:'local-app-confirmation',authMethod:'same-origin-intent'},proof:{eligible:true,source:'synthetic proof',observedAt:new Date().toISOString(),nativeActivity:'idle',oldTarget:'absent',originalBinding:{agentId:'term_old',incarnationId:'old',worktreeId:workspaceId},currentBinding:{agentId:'term_new',incarnationId:'new',worktreeId:workspaceId,sessionId:request.sessionId}}});
