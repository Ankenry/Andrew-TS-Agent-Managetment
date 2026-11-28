// Supported terminal.read --screen projection. Raw rows/draft never leave this function.
// Shape-gated snapshot, NOT an atomic input lock or a hidden-queue oracle.
const placeholders=new Set(['Ask Codex to do anything','Summarize recent commits','Find and fix a bug in @filename','Write tests for @filename','Improve documentation in @filename','Explain this codebase','Implement {feature}','Use /skills to list available skills']);
// 0.169.1: 23 pinned renderer/public/config source pairs match 0.169.0.
// Executable identity/version is still probed by the adapter, never package.json.
const versions=new Set(['0.169.0/1.4.261','0.169.0/1.4.262','0.169.1/1.4.262']);
const effort='(?:minimal|none|low|medium|high|xhigh|max)';
const percent=s=>/^(?:100|[1-9]?\d)%$/.test(s);
const literal=s=>typeof s==='string'&&s.length>0&&s.length<=512&&!/[\r\n\t\u0000-\u001f·…]/u.test(s)&&!s.includes('...')&&s===s.trim();
function passiveHint(text){
 // Source-derived reading order, reviewed default ?/Left/F2 key profile only.
 // Spacing between left navigation and right warning groups is paint padding.
 const s=text.replace(/ {2,}/g,' ');
 const match=/^(?:← for agents(?: · \? for shortcuts)?|\? for shortcuts)(?: (?:· )?⚠ ([1-9]\d{0,3})(?:(?: (warnings?) · f2 to view)|(?: · f2))?)?$/.exec(s);
 return !!match&&(!match[2]||match[2]===(match[1]==='1'?'warning':'warnings'));
}
function statusSurface(rows,context){
 if(!context||!Array.isArray(context.modelLabels)||!context.modelLabels.length||!Array.isArray(context.cwdLabels)||!context.cwdLabels.length)return 'input_status_metadata_unavailable';
 const models=context.modelLabels.filter(literal),cwds=context.cwdLabels.filter(literal),thread=literal(context.threadLabel)?context.threadLabel:null;
 // Rejoin only whitespace break opportunities. Never drop a glyph, guess a
 // partial word/opaque label, or accept renderer clipping as a whole field.
 const logical=rows.join(' ');if(logical.includes('…')||logical.includes('...'))return 'input_status_clipped';
 const segments=logical.split(' · ');if(segments.length<3||segments.length>7)return 'input_status_profile_unknown';
 const kinds=[];
 for(const segment of segments){
  const matches=[];
  if(models.some(m=>segment===m||new RegExp('^'+m.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+' '+effort+'(?: (?:Fast|Standard))?$').test(segment)))matches.push('model');
  if(cwds.includes(segment))matches.push('cwd');
  if(thread===segment)matches.push('thread');
  if(/^(?:[1-9]\d{0,5})(?:\.\d)?[KM]? window$/.test(segment))matches.push('window');
  const m=/^Context (\d{1,3}%) (left|used)$/.exec(segment);if(m&&percent(m[1]))matches.push(m[2]);
  if(['Fast','Standard'].includes(segment))matches.push('speed');
  if(matches.length!==1)return thread===null?'input_status_profile_or_thread_unknown':'input_status_profile_unknown';
  kinds.push(matches[0]);
 }
 if(kinds[0]!=='model'||!kinds.includes('cwd')||!kinds.some(k=>['window','left','used'].includes(k))||new Set(kinds).size!==kinds.length)return 'input_status_profile_unknown';
 return null;
}
function compactQuantity(value){
 const m=/^([1-9]\d{0,6})(?:\.(\d{1,2}))?([KMBT])?$/.exec(value);if(!m)return false;
 const n=Number(m[1]),decimals=m[2]?.length||0;
 if(!m[3])return !decimals&&n<1000;
 if(n>=(m[3]==='T'?9223373:1000)||m[2]?.endsWith('0'))return false;
 return decimals<=(n<10?2:n<100?1:0);
}
function profiledStatusSurface(rows,context){
 const profile=context.profileItems,known=new Set(['model-with-reasoning','model-name','current-dir','thread-name','context-remaining','context-used','context-window-size','used-tokens','fast-mode']);
 if(!Array.isArray(profile)||profile.length>9||profile.some(x=>!known.has(x))||new Set(profile).size!==profile.length)return 'input_status_profile_unknown';
 const models=context.modelLabels?.filter(literal)||[],cwds=context.cwdLabels?.filter(literal)||[],thread=literal(context.threadLabel)?context.threadLabel:null;
 const logical=rows.join(' ');if(logical.includes('…')||logical.includes('...'))return 'input_status_clipped';
 const segments=logical?logical.split(' · '):[];
 const descriptors=[];
 for(const item of profile){
  if(item==='thread-name'&&!thread)continue; // Native renderer omits an unset explicit name.
  if(['model-name','model-with-reasoning'].includes(item)&&!models.length||item==='current-dir'&&!cwds.length)return 'input_status_metadata_unavailable';
  if(item==='model-with-reasoning'&&!new RegExp('^'+effort+'$').test(context.reasoningEffort||''))return 'input_status_metadata_unavailable';
  descriptors.push({optional:['context-remaining','context-used','context-window-size','used-tokens'].includes(item),matches:s=>{
   if(item==='model-name')return models.includes(s);
   if(item==='model-with-reasoning')return models.some(m=>s===m+' '+context.reasoningEffort||s===m+' '+context.reasoningEffort+' Fast'||s===m+' '+context.reasoningEffort+' Standard');
   if(item==='current-dir')return cwds.includes(s);
   if(item==='thread-name')return s===thread;
   if(item==='fast-mode')return ['Fast','Standard'].includes(s);
   if(item==='context-window-size'||item==='used-tokens'){
    const suffix=item==='used-tokens'?' used':' window';return s.endsWith(suffix)&&compactQuantity(s.slice(0,-suffix.length));
   }
   const suffix=item==='context-used'?' used':' left';return s.startsWith('Context ')&&s.endsWith(suffix)&&percent(s.slice(8,-suffix.length));
  }});
 }
 // Consume the complete configured sequence. Numeric items may be omitted by
 // the native renderer when unavailable; never silently skip an opaque value.
 const count=(i,j)=>i===descriptors.length?Number(j===segments.length):Math.min(2,(descriptors[i].optional?count(i+1,j):0)+(j<segments.length&&descriptors[i].matches(segments[j])?count(i+1,j+1):0));
 return count(0,0)===1?null:'input_status_profile_unknown';
}
export function projectNativeInput(terminal,{binding,codexVersion,orcaVersion,observedAt,statusContext=null}){
 const base={source:'Orca supported rendered input-region snapshot',observedAt,atomic:false,cursorEvidence:'not separately exposed by terminal.read'};
 const deny=reason=>({...base,supported:false,reason});
 if(!versions.has(codexVersion+'/'+orcaVersion))return deny('input_version_unverified');
 if(statusContext?.supported===false)return deny(statusContext.reason||'input_status_metadata_unavailable');
 if(terminal?.handle!==binding.agentId||terminal.source!=='screen'||terminal.status!=='running')return deny('input_screen_unavailable');
 // Cursor-aware producer extraction vetoes a recognized draft. Absence alone
 // proves neither emptiness nor composer input ownership (dialog backdrop).
 if(Object.hasOwn(terminal,'draft')&&terminal.draft!==undefined&&terminal.draft!=='')return deny('native_input_draft');
 const rows=terminal.tail,meta=terminal.tailRows;
 if(!Array.isArray(rows)||rows.length<2||rows.length>12||!rows.every(s=>typeof s==='string'&&s.length<=4096)||!Array.isArray(meta)||meta.length!==rows.length)return deny('input_shape_unknown');
 const region=rows.map(s=>s.trim());
 if(region.some(s=>/esc to interrupt|to queue|\bqueued\b|queue:\s*[1-9]|press.*(?:approve|confirm)|allow once|allow this|would you like|waiting for|select an option|search history|reverse.i.search|press.*quit|esc to (?:close|cancel)/i.test(s)))return deny('native_input_busy_dialog_or_queue');
 const row=region.findLastIndex(s=>s.startsWith('› '));if(row<0||!placeholders.has(region[row].slice(2)))return deny('input_placeholder_unknown');
 const rest=region.slice(row+1);
 if(meta.slice(row).some(m=>m?.wrapped!==false||!Number.isSafeInteger(m.trailingSpaces)||m.trailingSpaces<0))return deny('input_wrapped_or_cursor_shape_unknown');
 let shape;
 if(Array.isArray(statusContext?.profileItems)&&statusContext.profileItems.length){
  if(rest.length<1||rest.length>4||!passiveHint(rest.at(-1)))return deny('input_passive_hint_unknown');
  const reason=profiledStatusSurface(rest.slice(0,-1),statusContext);if(reason)return deny(reason);
  shape='codex-'+codexVersion+'-profiled-native-status';
 }else if(rest.length===4&&statusContext?.profileItems===undefined){
  if(!passiveHint(rest[3]))return deny('input_passive_hint_unknown');
  const reason=statusSurface(rest.slice(0,3),statusContext);if(reason)return deny(reason);
  shape='codex-0.169.0-F4-native-status';
 }else if(rest.length===1||rest.length===2){
  // Preserve only the closed historical compact help/context profile. The old
  // arbitrary gpt-prefix footer rule cannot establish a positive input shape.
  const compact=rest.join(' ').replace(/ {2,}/g,' '),m=/^(?:\? for shortcuts(?: (\d{1,3}%) context left)?|(\d{1,3}%) context left \? for shortcuts)$/.exec(compact);
  if(!m||m[1]&&!percent(m[1])||m[2]&&!percent(m[2]))return deny('input_footer_or_dialog_unknown');
  shape='codex-0.169.0-compact-help';
 }else return deny('input_footer_or_dialog_unknown');
 // Scope these claims to the observed region. A centered dialog can preserve
 // this exact footer; requireReadiness independently requires input ownership.
 return{...base,supported:true,placeholderObserved:true,noKnownDialogInRegion:true,noKnownQueueInRegion:true,observationRegion:{kind:'bounded-screen-tail',returnedRows:rows.length,promptRowFromBottom:rows.length-row,footerRows:rest.length},reason:null,shape,producerDraftExtraction:'cursor-aware; raw cursor not exposed'};
}
// A private server provider may supply a separately authorized, exact-request
// one-shot coordination confirmation. Neither terminal text nor HTTP supplies it.
export function projectInputOwner(evidence,{binding,source,requestId,observedAt,now=Date.now}){
 const deny=reason=>({supported:false,reason,observedAt});
 if(!evidence)return deny('input_owner_or_dialog_unverified');
 if(evidence.source!=='coordinated-owner-confirmation'||evidence.scope!=='one-shot-no-native-input'||evidence.composerOwnsInput!==true||evidence.noDialog!==true||evidence.noConcurrentNativeInput!==true)return deny('input_owner_confirmation_unknown');
 if(typeof requestId!=='string'||!requestId||requestId.length>180||evidence.requestId!==requestId||evidence.agentId!==binding.agentId||evidence.incarnationId!==binding.incarnationId||evidence.worktreeId!==binding.worktreeId||evidence.sessionId!==source.sessionId||evidence.sourceIdentity!==source.sourceIdentity||typeof source.sourceIdentity!=='string'||!source.sourceIdentity||typeof evidence.confirmationId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(evidence.confirmationId))return deny('input_owner_binding_unknown');
 const at=Date.parse(evidence.confirmedAt),until=Date.parse(evidence.expiresAt),t=now();
 if(!Number.isFinite(at)||!Number.isFinite(until)||at>t||until<=t||until-at>60000||until<=at)return deny('input_owner_confirmation_expired');
 return{supported:true,source:evidence.source,scope:evidence.scope,confirmationId:evidence.confirmationId,requestId,agentId:binding.agentId,incarnationId:binding.incarnationId,worktreeId:binding.worktreeId,sessionId:source.sessionId,sourceIdentity:source.sourceIdentity,composerOwnsInput:true,noDialog:true,noConcurrentNativeInput:true,confirmedAt:evidence.confirmedAt,expiresAt:evidence.expiresAt,observedAt,atomic:false};
}
export function nativeObservation(status,binding,observedAt){
 if(status?.handle!==binding.agentId||typeof status.isRunningAgent!=='boolean'||!(status.status===null||['idle','working','permission','waiting','unknown'].includes(status.status)))return{schemaValid:false,reportedStatus:null,observedAt};
 return{schemaValid:true,isRunningAgent:status.isRunningAgent,reportedStatus:status.status,observedAt,source:'Orca terminal.agentStatus; nullable hint, may use title fallback'};
}
