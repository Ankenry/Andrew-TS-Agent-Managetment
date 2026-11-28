import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createOrcaAdapter} from './orca-adapter.mjs';
import {createCodexChatBridge,validateCodexConversation} from './codex-conversation.mjs';
import {controlCommand} from './codex-controls.mjs';
import {requestProjection} from './receipt-observation.mjs';
import {STATUS_HASH,readResolutions,attachResolutions,isChatPending,resolutionFor,resolutionProjection,recordDigest,classifyLegacyStatus,appendResolution} from './request-resolutions.mjs';
import {createShortcutHandler,nativePending} from './codex-shortcuts.mjs';
import {readJournal,saveJournal,attachJournal,journalEntry,releaseFor,recordOutcome,appendRelease,requestKey,assertAdmissionCapacity} from './request-journal.mjs';
import {scanPublicMetadata,sourceFence} from './public-request-metadata.mjs';
import {requireReadiness} from './request-readiness.mjs';
import {recoveryProposal} from './request-recovery.mjs';
import{TASK_FEATURES,taskView,taskCreateInput,taskCreateStatus,createDetailedTask}from'./task-details.mjs';
const run=promisify(execFile);
const denied=/^(?:\.|node_modules$|runtime$|apps_doc$|knowledge-base$|db$|dist$|coverage$|private$|secrets?$|credentials?|service[-_]?account|auth(?:\.|$)|logs?$|sessions?$|memories$|tokens?$|test-results$|playwright-report$)/i;
const textFiles=/\.(?:md|txt|json|[cm]?js|jsx|ts|tsx|css|html|svg|py|sh|ya?ml|toml|patch|sql)$/i;
class WorkspaceError extends Error{constructor(status,code,message){super(message);this.status=status;this.code=code;}}
export function createRequestNotifications(sync,snapshot){
 const flights=new WeakMap();
 return(session,frame)=>{
  if(!['message','status','requests-scan'].includes(frame.type)||session.closed)return;
  if(flights.has(session)){session.requestScanDirty=true;return flights.get(session);}
  session.requestScanDirty=false;
  const flight=Promise.resolve().then(()=>sync(session)).then(async()=>{if(!session.closed)session.publish('requests',await snapshot(session));}).catch(()=>{}).finally(()=>{flights.delete(session);if(session.requestScanDirty&&!session.closed)session.needsRequestScan=true;});
  flights.set(session,flight);return flight;
 };
}
export function createWorkspaceApi({root,stateFile=path.join(os.homedir(),'.local/state/andrew-brain/workspace.json'),orca=null,fixture=false,worktreeId=null}={}){
  root=path.resolve(root);orca||=createOrcaAdapter(root,{worktreeId});
  const intent=randomBytes(24).toString('hex');let writes=Promise.resolve(),journalIssue=null;const commands=new Map();
  const fail=(status,code,message)=>{throw new WorkspaceError(status,code,message);};
  const journalMessage=code=>code==='REQUEST_JOURNAL_CAPACITY'?'Dữ liệu biên nhận mới vượt giới hạn 16 MiB. Bản đã lưu được giữ nguyên; chưa lưu đối chiếu mới. Giữ nháp, không gửi lại và cần phương án dung lượng được duyệt.':code==='REQUEST_JOURNAL_COMMIT_UNCERTAIN'?'Đã thay file nhưng chưa xác minh đồng bộ thư mục. Đọc lại đúng mã yêu cầu; không gửi lại hoặc ghi xác nhận lần hai.':'Chưa lưu được biên nhận. Giữ bản nháp và đối chiếu trước khi gửi tiếp.';
  const noteJournalFailure=e=>{if(String(e.code||'').startsWith('REQUEST_JOURNAL_'))journalIssue=e.code;};
  async function commitJournal(j){try{const result=await saveJournal(stateFile,j);journalIssue=null;return result;}catch(e){noteJournalFailure(e);throw e;}}
  async function journalAdmission(record){if(journalIssue)fail(503,journalIssue,journalMessage(journalIssue));try{assertAdmissionCapacity(await readJournal(stateFile),record,worktreeId||'project');}catch(e){noteJournalFailure(e);throw e;}}
  async function files(){
    const {stdout}=await run('git',['-C',root,'ls-files','--cached','--others','--exclude-standard','-z'],{timeout:8000,maxBuffer:4*1024*1024});
    return [...new Set(stdout.split('\0').filter(Boolean))].filter(p=>!p.split('/').some(s=>denied.test(s))&&!p.startsWith('docs/reports/')&&textFiles.test(p)).sort();
  }
  async function state(){try{const data=JSON.parse(await fs.readFile(stateFile,'utf8'));if(!Array.isArray(data.tasks))throw Error();return attachJournal(attachResolutions(data,await readResolutions(stateFile),worktreeId),await readJournal(stateFile),worktreeId);}catch(e){if(e.code==='ENOENT')return{tasks:[]};if(String(e.code||'').startsWith('REQUEST_JOURNAL_'))fail(503,e.code,journalMessage(e.code));fail(503,'STATE_UNAVAILABLE','Chưa đọc được checklist. Thử mở lại ứng dụng.');}}
  async function lock(){
    await fs.mkdir(path.dirname(stateFile),{recursive:true,mode:0o700});const lockFile=stateFile+'.lock';
    for(let attempt=0;attempt<100;attempt++){
      try{const fd=await fs.open(lockFile,'wx',0o600);try{await fd.writeFile(JSON.stringify({pid:process.pid}));}catch(e){await fd.close();await fs.unlink(lockFile).catch(()=>{});throw e;}return async()=>{await fd.close();await fs.unlink(lockFile);};}
      catch(e){if(e.code!=='EEXIST')throw e;try{const owner=JSON.parse(await fs.readFile(lockFile,'utf8'));if(Number.isInteger(owner.pid)&&owner.pid>0){try{process.kill(owner.pid,0);}catch(error){if(error.code==='ESRCH')await fs.unlink(lockFile).catch(()=>{});}}}catch{}await new Promise(r=>setTimeout(r,25));}
    }
    fail(503,'CHECKLIST_BUSY','Checklist đang cập nhật. Chờ một chút rồi thử lại.');
  }
  async function mutate(fn){const work=writes.then(async()=>{const release=await lock();try{const data=await state(),before=JSON.stringify(data);const result=await fn(data),after=JSON.stringify(data);if(after!==before){const temp=stateFile+'.tmp';await fs.writeFile(temp,after,{mode:0o600});await fs.rename(temp,stateFile);}return result;}finally{await release();}});writes=work.catch(()=>{});return work;}
  const messageHash=text=>createHash('sha256').update(text.replace(/\r\n/g,'\n').trim()).digest('hex');
  const pending=(r,s)=>isChatPending(r,s);
  const syncFlights=new Map();
  async function syncRequests(session){
    if(journalIssue){session.needsRequestScan=false;session.scanAwaitingBytes=false;session.requestIssue=journalIssue;return;} // Storage failures require operator remediation, not a write retry loop.
    const sid=session.source.sessionId;if(syncFlights.has(sid))return syncFlights.get(sid);
    const flight=(async()=>{session.needsRequestScan=false;session.scanAwaitingBytes=false;const release=await lock();try{
      const saved=await state(),requests=Object.values(saved.chatRequests||{}).filter(r=>r.sessionId===session.source.sessionId&&r.messageHash&&r.messageHash!==STATUS_HASH);
      if(!requests.some(r=>pending(r,saved))){session.requestIssue=null;return;}
      const journal=await readJournal(stateFile),before=JSON.stringify(journal);
      if(!await validateCodexConversation(session.source))throw Error('REQUEST_SOURCE_CHANGED');
      const scan=await scanPublicMetadata({filename:session.source.filename,sessionId:session.source.sessionId,root,requests:requests.map(r=>({...r,correlationWorkspace:worktreeId||'project',uncertainHistorical:(!!releaseFor(r,saved)||r.state==='acknowledged_by_user')&&!['completed','interrupted','failed'].includes(journalEntry(r,saved)?.outcome)})),checkpoint:journal.checkpoints[session.source.sessionId],owners:journal.occurrences,startOffset:Math.min(...requests.filter(r=>pending(r,saved)).map(r=>r.sourceFence?.lineOffset||0))});
      if(!await validateCodexConversation(session.source))throw Error('REQUEST_SOURCE_CHANGED');
      for(const result of scan.results){const record=requests.find(r=>r.id===result.requestId);if(pending(record,saved)||record.requestVersion===1||journal.entries[record.id])recordOutcome(journal,record,worktreeId,result);}
      session.needsRequestScan=scan.more;session.scanAwaitingBytes=!scan.coverageComplete;
      journal.checkpoints[session.source.sessionId]=scan.checkpoint;
      if(JSON.stringify(journal)!==before)await commitJournal(journal);
    }catch(e){noteJournalFailure(e);session.needsRequestScan=false;session.scanAwaitingBytes=false;session.requestIssue=e.message||'REQUEST_RECONCILIATION_UNAVAILABLE';return;}finally{await release();}
    session.requestIssue=null;
    })().finally(()=>{syncFlights.delete(sid);});syncFlights.set(sid,flight);return flight;
  }
  async function blocksCurrentChat(saved,session,kind='chat'){
    const records=Object.values(saved.chatRequests||{}).filter(r=>r.sessionId===session.source.sessionId&&pending(r,saved));
    if(kind==='chat')return records.length>0;
    for(const r of records){
      const b=r.binding||{agentId:r.delivery?.handle,incarnationId:r.delivery?.processIncarnation};
      if(!b.agentId||b.agentId===session.agent?.id&&b.incarnationId===session.agent?.incarnationId||!orca.observeRequestRecovery)return true;
      const binding={agentId:session.agent.id,incarnationId:session.agent.incarnationId,worktreeId:session.agent.worktreeId};
      const o=await orca.observeRequestRecovery(r,binding,session.source),proof=recoveryProposal(r,{binding,sessionId:session.source.sessionId,status:session.status,observation:o});
      if(!proof.eligible||o.oldTarget==='same-incarnation')return true;
    }return false;
  }
  const projectRequest=(record,saved)=>({...requestProjection(record),turnId:journalEntry(record,saved)?.turnId||record.turnId||null,outcome:journalEntry(record,saved)?.outcome||'unknown',waitStatus:releaseFor(record,saved)?'released':pending(record,saved)?'held':'settled',proof:journalEntry(record,saved)||null});
  async function requestSnapshot(session){const saved=await state(),records=Object.values(saved.chatRequests||{}).filter(r=>r.sessionId===session.source.sessionId);return{pending:records.filter(r=>pending(r,saved)).map(r=>projectRequest(r,saved)),requests:records.slice(-100).map(r=>projectRequest(r,saved)),resolutions:records.map(r=>{const legacy=resolutionFor(r,saved),general=releaseFor(r,saved);return legacy?resolutionProjection(legacy):general?{id:general.id,requestId:r.id,command:'',kind:general.kind,createdAt:general.at,source:general.proof.source,userConfirmed:true,completed:false}:null;}).filter(Boolean),requestIssue:journalIssue||session.requestIssue||null,requestFeatures:{version:1,durable:true},admission:{controlsBlocked:await blocksCurrentChat(saved,session,'control')}};}
  const notifyRequests=createRequestNotifications(syncRequests,requestSnapshot);
  const chat=typeof orca.prepareConversation==='function'?createCodexChatBridge({root,orca,onChange:notifyRequests}):null;
  async function chatSnapshot(session){await syncRequests(session);return{...session.snapshot(),...await requestSnapshot(session)};}
  const nameKey=a=>createHash('sha256').update(JSON.stringify([root,a.agentId||a.id,a.incarnationId,a.worktreeId])).digest('hex');
  const unresolved=r=>['sending','accepted','unconfirmed'].includes(r.state);
  async function settingsSnapshot(session){
    const settings=typeof orca.inspectSettings==='function'?await orca.inspectSettings(session.source):{supported:false,models:[],permissions:[],runtime:{},message:'Phiên này chưa hỗ trợ điều khiển cấu hình.'};
    const runtime={...settings.runtime};if(session.status.serviceTier)runtime.serviceTier=session.status.serviceTier==='default'?'standard':session.status.serviceTier;
    if(!runtime.permission&&runtime.permissionFingerprint&&runtime.permissionFingerprint===session.status.permissionFingerprint)runtime.permission=session.status.permission;
    if(runtime.model&&runtime.model!==session.status.model){session.setUsage(null);session.setStatus({model:runtime.model});}
    if(runtime.permission&&runtime.permission!==session.status.permission)session.setStatus({permission:runtime.permission,approvalPolicy:runtime.approvalPolicy});
    const saved=await state(),records=Object.values(saved.controlRequests||{}).filter(r=>r.sessionId===session.source.sessionId&&unresolved(r));
    const matches=r=>r.state!=='sending'&&r.state!=='unconfirmed'&&({model:runtime.model,speed:runtime.serviceTier,permission:runtime.permission})[r.action]===r.value;
    if(records.some(matches))await mutate(data=>{for(const r of Object.values(data.controlRequests||{}))if(r.sessionId===session.source.sessionId&&unresolved(r)&&matches(r))r.state='confirmed';});
    return{...settings,runtime,pending:records.filter(r=>!matches(r)).map(r=>({id:r.id,action:r.action,value:r.value,state:r.state}))};
  }
  function readIntent(req){if(req.headers['x-andrew-intent']!==intent||req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`)fail(403,'USER_ACTION_REQUIRED','Mở hội thoại từ cửa sổ Andrew Brain.');}
  async function observeRequest(record,binding,session){
    if(record.messageHash===STATUS_HASH&&!record.turnId&&['accepted','unconfirmed'].includes(record.state)&&typeof orca.observeLegacyStatus==='function'){
      const historical=await orca.observeLegacyStatus(record,binding,session.source);
      return{available:false,reason:'historical_receipt_separate',historical,nativeActivity:historical?.nativeActivity||'unknown',observedAt:historical?.observedAt||new Date().toISOString(),source:historical?.source||'Historical recovery metadata unavailable'};
    }
    return orca.observeDelivery?orca.observeDelivery(record,binding):{available:false,reason:'receipt_adapter_unavailable',observedAt:new Date().toISOString()};
  }
  function chatFailure(error){
    const code=error.message;
    if(code==='AGENT_CHANGED')fail(409,code,'Phiên agent đã thay đổi. Tải lại và chọn lại agent.');
    if(code==='CHAT_PROVIDER_UNSUPPORTED')fail(409,code,'Chat trực tiếp hiện hỗ trợ Codex local. Chọn một phiên Codex trong Orca.');
    fail(503,'CODEX_CONVERSATION_UNAVAILABLE','Chưa nối được hội thoại của phiên Codex này. Kiểm tra phiên trong Orca rồi chọn lại.');
  }
  async function input(req){
    if(req.headers.origin!==`http://${req.headers.host}`||req.headers['x-andrew-intent']!==intent)fail(403,'USER_ACTION_REQUIRED','Thao tác cần được gửi từ cửa sổ Andrew Brain.');
    if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))fail(415,'JSON_REQUIRED','Định dạng yêu cầu chưa hợp lệ.');
    const chunks=[];let size=0;for await(const b of req){size+=b.length;if(size>16000)fail(413,'TOO_LARGE','Nội dung quá dài.');chunks.push(b);}
    try{return JSON.parse(Buffer.concat(chunks));}catch{fail(400,'INVALID_JSON','Nội dung yêu cầu chưa hợp lệ.');}
  }
  async function file(relative){
    if(typeof relative!=='string'||path.isAbsolute(relative)||relative.includes('\\')||relative.split('/').some(s=>s==='..'||denied.test(s)))fail(404,'FILE_DENIED','File không nằm trong phạm vi đọc.');
    if(!(await files()).includes(relative))fail(404,'FILE_DENIED','Không tìm thấy file trong workspace.');
    if(await fs.realpath(root)!==root)fail(403,'ROOT_CHANGED','Đường dẫn workspace đã thay đổi.');
    let current=root;for(const segment of relative.split('/')){current=path.join(current,segment);if((await fs.lstat(current)).isSymbolicLink())fail(403,'SYMLINK_DENIED','Không đọc file qua symlink.');}
    const stat=await fs.lstat(current);if(!stat.isFile())fail(404,'FILE_DENIED','Đây không phải file văn bản.');
    if(stat.size>256*1024)fail(413,'FILE_TOO_LARGE','File lớn hơn 256 KB. Mở bằng trình soạn thảo để đọc đầy đủ.');
    const fd=await fs.open(current,constants.O_RDONLY|constants.O_NOFOLLOW);
    try{const opened=await fd.stat();if(opened.ino!==stat.ino||opened.dev!==stat.dev)fail(409,'FILE_CHANGED','File vừa thay đổi. Chọn lại file.');const bytes=await fd.readFile();if(await fs.realpath(current)!==current||await fs.realpath(root)!==root)fail(403,'SYMLINK_DENIED','Đường dẫn file đã thay đổi.');if(bytes.length>256*1024||bytes.includes(0))fail(415,'NOT_TEXT','Chưa hỗ trợ xem file này.');const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);return{path:relative,text,bytes:bytes.length};}finally{await fd.close();}
  }
  const shortcuts=createShortcutHandler({chat,orca,state,mutate,fail,input,readIntent,chatFailure,blocksCurrentChat,journalAdmission});
  const handle=async(req,url,send,res)=>{
    if(!url.pathname.startsWith('/api/workspace'))return false;
    try{
      if(req.method==='POST'&&url.pathname==='/api/workspace/commands'&&orca.control?.send===false){await input(req);fail(409,'ANTIGRAVITY_SEND_UNAVAILABLE',orca.control.message);}
      if(req.method==='POST'&&url.pathname==='/api/workspace/agents/open'){
        const data=await input(req);if(data.confirm!==true||typeof orca.openAgent!=='function')fail(409,'EXTERNAL_OPEN_UNAVAILABLE','Mở đúng phiên trong Orca; app chưa hỗ trợ thao tác này.');
        try{send(200,await orca.openAgent(data));}catch(e){fail(409,e.message==='EXTERNAL_AGENT_CHANGED'?'EXTERNAL_AGENT_CHANGED':'EXTERNAL_OPEN_UNCONFIRMED','Chưa xác nhận mở đúng phiên. Giữ bản nháp, kiểm tra workspace/agent trong Orca rồi tải lại; không gửi nội dung.');}return true;
      }
      if(await shortcuts(req,url,send))return true;
      if(req.method==='GET'&&url.pathname==='/api/workspace/agents/activity'){
        readIntent(req);
        send(200,typeof orca.activity==='function'?await orca.activity():{source:'orcaReported',workspaceId:worktreeId,available:false,items:[],intervalMs:5000,staleAfterMs:15000});return true;
      }
      if(req.method==='GET'&&url.pathname==='/api/workspace'){
        const [data,listing,agents]=await Promise.all([state(),files(),orca.list()]);
        agents.items=agents.items.map(a=>({...a,...(data.agentNames?.[nameKey(a)]?{title:data.agentNames[nameKey(a)].title}:{})}));agents.renameAvailable=typeof orca.rename==='function';
        send(200,{id:'project',name:path.basename(root),path:root,intent,taskFeatures:TASK_FEATURES,tasks:data.tasks.map(taskView),files:listing,agents,...(orca.control?{control:orca.control}:{}),chat:{available:!!chat,engine:'codex-local',via:'orca'},dataset:fixture?'fixture':'local'});return true;
      }
      if(req.method==='GET'&&url.pathname==='/api/workspace/chat'){
        readIntent(req);if(!chat)fail(503,'CHAT_UNAVAILABLE','Cầu nối hội thoại chưa sẵn sàng.');
        const binding=Object.fromEntries(['agentId','incarnationId','worktreeId'].map(k=>[k,url.searchParams.get(k)]));
        if(!Object.values(binding).every(v=>typeof v==='string'&&v.length>0&&v.length<1000))fail(400,'INVALID_AGENT','Chọn lại agent nhận việc.');
        try{const session=await chat.open(binding);if(url.searchParams.get('sessionId')&&url.searchParams.get('sessionId')!==session.source.sessionId)throw Error('AGENT_CHANGED');send(200,await chatSnapshot(session));}catch(e){chatFailure(e);}return true;
      }
      if(req.method==='GET'&&url.pathname==='/api/workspace/chat/request'){
        readIntent(req);const saved=await state(),record=saved.chatRequests?.[url.searchParams.get('requestId')];
        if(!record){send(200,{found:false,replayed:false});return true;}
        if(record.sessionId!==url.searchParams.get('sessionId'))fail(409,'REQUEST_CHANGED','Request không thuộc phiên đã chọn.');
        send(200,{found:true,request:projectRequest(record,saved),replayed:false});return true;
      }
      if(['GET','POST'].includes(req.method)&&url.pathname==='/api/workspace/chat/recovery'){
        const data=req.method==='POST'?await input(req):Object.fromEntries(url.searchParams);
        if(req.method==='GET')readIntent(req);
        let session;try{session=await chat.verify(data.chatId,data);if(req.method==='POST')await session.refresh();}catch(e){chatFailure(e);}
        const readProof=async()=>{const saved=await state(),r=saved.chatRequests?.[data.requestId]||saved.nativeCommandRequests?.[data.requestId];if(!r||r.sessionId!==session.source.sessionId)fail(404,'REQUEST_MISSING','Yêu cầu không thuộc phiên đang mở.');const observation=typeof orca.observeRequestRecovery==='function'?await orca.observeRequestRecovery(r,data,session.source):{available:false};return{saved,record:r,observation,proposal:recoveryProposal(r,{binding:data,sessionId:session.source.sessionId,status:session.status,observation,pending:pending(r,saved)})};};
        if(req.method==='GET'){const proof=await readProof();if(journalIssue){proof.proposal.eligible=false;proof.proposal.reason=journalMessage(journalIssue);}send(200,{request:projectRequest(proof.record,proof.saved),proposal:proof.proposal,resolution:releaseFor(proof.record,proof.saved),readOnly:true});return true;}
        if(data.confirm!==true||data.checkedOrcaAndDraft!==true||data.understandsUnknownOutcome!==true||!/^[-a-zA-Z0-9_]{8,100}$/.test(data.resolutionId||''))fail(400,'EXPLICIT_RESOLUTION_REQUIRED','Cần xác nhận riêng việc bỏ chờ, không gửi lại yêu cầu.');
        if(journalIssue)fail(503,journalIssue,journalMessage(journalIssue));
        const release=await lock();try{
          const proof=await readProof(),journal=await readJournal(stateFile),prior=journal.events.find(e=>e.kind==='release-wait'&&e.requestId===proof.record.id&&e.key===requestKey(proof.record));
          if(prior){send(200,{resolution:prior,replayed:true,completed:false});return true;}
          if(recordDigest(proof.record)!==data.expectedRecordDigest)fail(409,'REQUEST_CHANGED','Request thay đổi; đọc lại trước khi xác nhận.');
          if(!proof.proposal.eligible)fail(409,'RECOVERY_NOT_READY',proof.proposal.reason);
          if((proof.proposal.receiptDigest||null)!==(data.expectedReceiptDigest||null))fail(409,'RECEIPT_CHANGED','Receipt thay đổi; đọc lại, không gửi lại.');
          const result=appendRelease(journal,proof.record,worktreeId,{id:data.resolutionId,at:new Date().toISOString(),recordDigest:recordDigest(proof.record),userConfirmed:true,proof:{...proof.proposal,oldTarget:proof.observation.oldTarget,nativeActivity:proof.observation.nativeActivity},actor:{kind:'local-app-confirmation',authMethod:'same-origin-intent',readerPid:process.pid}});
          await commitJournal(journal);send(200,{resolution:result.event,replayed:result.replayed,completed:false});return true;
        }finally{await release();}
      }
      if(req.method==='GET'&&url.pathname==='/api/workspace/chat/delivery'){
        readIntent(req);const binding=Object.fromEntries(['agentId','incarnationId','worktreeId'].map(k=>[k,url.searchParams.get(k)]));let session;try{session=await chat.verify(url.searchParams.get('id'),binding);}catch(e){chatFailure(e);}
        const record=(await state()).chatRequests?.[url.searchParams.get('requestId')];if(!record||record.id!==url.searchParams.get('requestId')||record.sessionId!==session.source.sessionId)fail(404,'REQUEST_MISSING','Yêu cầu không thuộc phiên đã chọn.');
        let observation;try{observation=await observeRequest(record,binding,session);}catch(e){chatFailure(e);}
        const settings=typeof orca.inspectSettings==='function'?await orca.inspectSettings(session.source):{};const classification=classifyLegacyStatus(record,{sessionId:session.source.sessionId,binding,version:settings.nativeVersion,observation});const resolution=resolutionFor(record,await state());send(200,{request:requestProjection(record),observation,classification,resolution:resolution?resolutionProjection(resolution):null,readOnly:true,replayed:false});return true;
      }
      if(req.method==='POST'&&url.pathname==='/api/workspace/chat/resolve-native'){
        const data=await input(req);if(data.confirm!==true||data.confirmNativeStatus!==true||data.checkedOrcaAndDraft!==true||!/^[-a-zA-Z0-9_]{8,100}$/.test(data.resolutionId||'')||!/^[a-f0-9]{64}$/.test(data.expectedRecordDigest||''))fail(400,'EXPLICIT_RESOLUTION_REQUIRED','Cần xác nhận chủ động đúng yêu cầu native.');
        let session;try{session=await chat.verify(data.chatId,data);}catch(e){chatFailure(e);}
        const before=await state(),record=before.chatRequests?.[data.requestId];if(!record||record.id!==data.requestId||record.sessionId!==session.source.sessionId||recordDigest(record)!==data.expectedRecordDigest)fail(409,'REQUEST_CHANGED','Request đã thay đổi; đọc lại trước khi xác nhận.');
        const prior=resolutionFor(record,before);if(prior){send(200,{resolution:resolutionProjection(prior),replayed:true,completed:false});return true;}
        if(!(orca.observeLegacyStatus||orca.observeDelivery)||!orca.inspectSettings)fail(409,'RESOLUTION_UNVERIFIABLE','Chưa có adapter xác minh legacy command.');
        const release=await lock();let result;try{
          const latest=await state(),current=latest.chatRequests?.[data.requestId];if(!current||recordDigest(current)!==data.expectedRecordDigest)fail(409,'REQUEST_CHANGED','Request vừa thay đổi. Không giải phóng guard.');
          const existing=resolutionFor(current,latest);if(existing){send(200,{resolution:resolutionProjection(existing),replayed:true,completed:false});return true;}
          try{await chat.verify(data.chatId,data);}catch(e){chatFailure(e);}
          const observation=await observeRequest(current,data,session),settings=await orca.inspectSettings(session.source);
          const proof=classifyLegacyStatus(current,{sessionId:session.source.sessionId,binding:data,version:settings.nativeVersion,observation});
          if(!proof.eligible)fail(409,'RESOLUTION_UNVERIFIABLE',proof.reason);
          if(session.status.state==='running')fail(409,'RESOLUTION_UNVERIFIABLE','Phiên đang xử lý. Giữ bản nháp và kiểm tra lại khi idle.');
          if(proof.receiptDigest&&data.expectedReceiptDigest!==proof.receiptDigest)fail(409,'RECEIPT_CHANGED','Receipt đã thay đổi; bấm Kiểm tra giao lệnh và xác nhận lại.');
          const h=observation.historical,receipt=h?.receipt||observation.receipt;
          result=await appendResolution(stateFile,{schemaVersion:1,...(h?{proofVersion:2}:{}),id:data.resolutionId,kind:'release-legacy-native-status',command:'/status',requestId:record.id,nativeReceiptId:record.nativeReceiptId,sessionId:record.sessionId,workspaceId:data.worktreeId,recordDigest:proof.recordDigest,userConfirmed:true,createdAt:new Date().toISOString(),actor:{kind:'local-app-confirmation',authMethod:'same-origin-intent',readerPid:process.pid},proof:{source:proof.source,observedAt:proof.observedAt,nativeVersion:settings.nativeVersion,processIncarnation:data.incarnationId,handle:data.agentId,receiptUpdatedAt:h?.receiptUpdatedAt||observation.receiptUpdatedAt,bytesWritten:receipt.bytesWritten,stages:receipt.stages,...(h?{originalBinding:h.originalBinding,currentBinding:h.currentBinding,originalRequestDigest:h.originalRequestDigest,originalReceiptDigest:h.receiptDigest,oldTarget:h.oldTarget,nativeActivity:h.nativeActivity}: {})}});
        }finally{await release();}
        send(200,{resolution:resolutionProjection(result.event),replayed:result.replayed,completed:false});return true;
      }
      if(req.method==='GET'&&url.pathname==='/api/workspace/chat/events'){
        readIntent(req);if(!chat||!chat.subscribe(url.searchParams.get('id'),Math.max(0,Number(url.searchParams.get('after'))||0),req,res))fail(404,'CHAT_EXPIRED','Kết nối hội thoại đã hết hạn. Chọn lại agent.');return true;
      }
      if(req.method==='POST'&&url.pathname==='/api/workspace/agents/name'){
        const data=await input(req);
        if(!data||typeof data.title!=='string'||!data.title.trim()||data.title.trim().length>80||/[\x00-\x1f\x7f]/.test(data.title))fail(400,'INVALID_NAME','Tên phiên cần từ 1 đến 80 ký tự trên một dòng.');
        if(typeof orca.rename!=='function')fail(503,'RENAME_UNAVAILABLE','Chưa đổi được tên tab Orca.');
        if(![data.agentId,data.incarnationId,data.worktreeId].every(v=>typeof v==='string'&&v.length>0&&v.length<1000))fail(400,'INVALID_AGENT','Chọn lại phiên cần đổi tên.');
        const title=data.title.trim();try{await orca.rename({...data,title});}catch(e){if(e.message==='AGENT_CHANGED')chatFailure(e);fail(502,'RENAME_UNCONFIRMED','Chưa xác nhận được tên mới trong Orca. Kiểm tra tab rồi thử lại.');}
        await mutate(s=>{s.agentNames||={};s.agentNames[nameKey(data)]={title};});send(200,{renamed:true,title});return true;
      }
      if(req.method==='GET'&&url.pathname==='/api/workspace/chat/settings'){
        readIntent(req);if(!chat)fail(503,'CHAT_UNAVAILABLE','Mở hội thoại trước khi chọn cấu hình.');
        const binding=Object.fromEntries(['agentId','incarnationId','worktreeId'].map(k=>[k,url.searchParams.get(k)]));
        try{const session=await chat.verify(url.searchParams.get('id'),binding);send(200,await settingsSnapshot(session));}catch(e){chatFailure(e);}return true;
      }
      if(req.method==='POST'&&url.pathname==='/api/workspace/chat/settings/acknowledge'){
        const data=await input(req);if(!chat||typeof data.requestId!=='string')fail(400,'INVALID_CONTROL','Yêu cầu cấu hình chưa hợp lệ.');
        let session;try{session=await chat.verify(data.chatId,data);}catch(e){chatFailure(e);}
        await mutate(s=>{const r=s.controlRequests?.[data.requestId];if(r&&r.sessionId===session.source.sessionId&&unresolved(r))r.state='acknowledged_by_user';});send(200,{acknowledged:true});return true;
      }
      if(req.method==='POST'&&url.pathname==='/api/workspace/chat/settings'){
        const data=await input(req);if(!chat||data.confirm!==true||!/^[-a-zA-Z0-9_]{8,100}$/.test(data.requestId||''))fail(400,'INVALID_CONTROL','Chọn cấu hình từ cửa sổ chat.');
        let session;try{session=await chat.verify(data.chatId,data);const fresh=await orca.prepareConversation(data);if(fresh.sessionId!==session.source.sessionId)throw Error('AGENT_CHANGED');await session.refresh();}catch(e){chatFailure(e);}
        if(session.status.state==='running')fail(409,'CHAT_BUSY','Chờ lượt hiện tại kết thúc trước khi đổi cấu hình.');
        const settings=await settingsSnapshot(session);let message;
        try{message=controlCommand(data,settings,settings.runtime.model||session.status.model);}catch(e){fail(400,e.message,'Lựa chọn này chưa khả dụng trong phiên Codex.');}
        const digest=createHash('sha256').update(JSON.stringify([session.source.sessionId,data.action,data.value])).digest('hex');
        const historicalChatBlocked=await blocksCurrentChat(await state(),session,'control');
        const reservation=await mutate(async s=>{
          if(nativePending(s,session.source.sessionId).length)fail(409,'NATIVE_UI_PENDING','Hoàn tất hoặc đối chiếu native UI trong Orca trước.');
          s.controlRequests||={};const old=s.controlRequests[data.requestId];if(old){if(old.digest!==digest)fail(409,'REQUEST_CHANGED','Cấu hình yêu cầu đã thay đổi.');return{existing:true,record:old};}
          if(Object.keys(s.controlRequests).length>=1000)fail(409,'SESSION_LIMIT','Đã đạt giới hạn yêu cầu cấu hình.');
          if(historicalChatBlocked||Object.values(s.controlRequests).some(r=>r.sessionId===session.source.sessionId&&unresolved(r)))fail(409,'CONTROL_PENDING','Đối chiếu yêu cầu trước trong Orca trước khi đổi tiếp.');
          const record={id:data.requestId,sessionId:session.source.sessionId,action:data.action,value:data.value,digest,state:'sending',createdAt:new Date().toISOString()};await journalAdmission(record);s.controlRequests[data.requestId]=record;return{existing:false,record};
        });
        if(reservation.existing){send(200,{accepted:reservation.record.state!=='unconfirmed',applied:reservation.record.state==='confirmed',replayed:true,settings:await settingsSnapshot(session)});return true;}
        try{await requireReadiness(session,data,orca);const receipt=await orca.send({...data,message,conversationSource:session.source,beforeDispatch:()=>requireReadiness(session,data,orca)});if(receipt.accepted!==true)throw Error('SEND_UNCONFIRMED');await mutate(s=>{s.controlRequests[data.requestId].state='accepted';});send(200,{accepted:true,applied:false,settings:await settingsSnapshot(session)});}
        catch(e){await mutate(s=>{s.controlRequests[data.requestId].state=e.notDispatched?'not_dispatched':'unconfirmed';});if(e.notDispatched)fail(409,'REQUEST_NOT_READY','Readiness thay đổi; chưa gửi thay đổi cấu hình.');fail(502,'CONTROL_UNCONFIRMED','Chưa xác nhận được yêu cầu cấu hình. Kiểm tra Orca, không tự gửi lại.');}return true;
      }
      if(req.method==='POST'&&url.pathname==='/api/workspace/chat/acknowledge'){
        await input(req);fail(409,'EXPLICIT_RECOVERY_REQUIRED','Dùng Đối chiếu yêu cầu và xác nhận bỏ chờ; biên nhận gốc được giữ nguyên.');
      }
      if(req.method==='GET'&&url.pathname==='/api/workspace/file'){send(200,await file(url.searchParams.get('path')));return true;}
      if(req.method==='GET'&&url.pathname==='/api/workspace/tasks/create-status'){
        readIntent(req);if(url.searchParams.get('workspaceId')!==(worktreeId||'project'))fail(409,'WORKSPACE_CHANGED','Workspace không khớp.');send(200,taskCreateStatus(await state(),url.searchParams.get('requestId'),worktreeId||'project',fail));return true;
      }
      if(req.method==='POST'&&url.pathname==='/api/workspace/tasks/create'){
        const payload=taskCreateInput(await input(req),worktreeId||'project',fail);const result=await mutate(s=>createDetailedTask(s,payload,fail));send(result.replayed?200:201,result);return true;
      }
      if(req.method==='DELETE'&&url.pathname==='/api/workspace/tasks'){
        const data=await input(req);
        if(!data||typeof data.id!=='string'||!/^[-a-zA-Z0-9_]{1,100}$/.test(data.id))fail(400,'INVALID_TASK','Chọn công việc cần xóa.');
        // Idempotent after a lost response; only the selected checklist entry changes.
        send(200,await mutate(s=>{s.tasks=s.tasks.filter(task=>task.id!==data.id);return{id:data.id,deleted:true};}));return true;
      }
      if(req.method==='POST'&&url.pathname==='/api/workspace/tasks'){
        const data=await input(req);
        if(typeof data.title==='string'){
          const title=data.title.trim();if(!title||title.length>500)fail(400,'INVALID_TASK','Nhập công việc từ 1 đến 500 ký tự.');
          send(201,await mutate(s=>{if(s.tasks.length>=1000)fail(409,'TASK_LIMIT','Checklist đã có 1.000 công việc.');const task={id:randomUUID(),title,done:false,createdAt:new Date().toISOString()};s.tasks.push(task);return task;}));return true;
        }
        if(typeof data.id!=='string'||typeof data.done!=='boolean')fail(400,'INVALID_TASK','Công việc chưa hợp lệ.');
        send(200,await mutate(s=>{const task=s.tasks.find(t=>t.id===data.id);if(!task)fail(404,'TASK_MISSING','Không tìm thấy công việc.');task.done=data.done;return taskView(task);}));return true;
      }
      if(req.method==='POST'&&url.pathname==='/api/workspace/commands'){
        const data=await input(req);
        if(data.confirm!==true||typeof data.message!=='string'||!data.message.trim()||data.message.length>8000||/\x00/.test(data.message))fail(400,'INVALID_COMMAND','Chọn agent và nhập chỉ thị trước khi gửi.');
        if(![data.agentId,data.incarnationId,data.worktreeId].every(x=>typeof x==='string'&&x.length<1000))fail(400,'INVALID_AGENT','Chọn lại agent nhận việc.');
        if(typeof data.requestId!=='string'||!/^[-a-zA-Z0-9_]{8,100}$/.test(data.requestId))fail(400,'REQUEST_ID_REQUIRED','Yêu cầu cần mã xác nhận.');
        if(/^\s*\//.test(data.message))fail(400,'SLASH_NOT_CHAT','Dùng ô Lệnh Codex; slash không được gửi như tin nhắn thường.');
        const digest=createHash('sha256').update(JSON.stringify([data.agentId,data.incarnationId,data.worktreeId,data.message])).digest('hex');
        let pending=commands.get(data.requestId);
        if(pending&&pending.digest!==digest)pending=null; // Revalidate persistent hash/session under lock; never dispatch twice.
        if(!pending){
          if(commands.size>=1000)fail(409,'SESSION_LIMIT','Mở lại app trước khi tiếp tục gửi chỉ thị.');
          const work=(async()=>{
            let session;
            if(!chat)fail(503,'CHAT_UNAVAILABLE','Chưa có binding hội thoại để gửi an toàn.');
            if(chat){
              if(typeof data.chatId!=='string')fail(409,'CHAT_REQUIRED','Mở lại hội thoại trước khi gửi tin nhắn.');
              try{session=await chat.verify(data.chatId,data);await session.refresh();await syncRequests(session);}catch(e){chatFailure(e);}
              const priorState=await state(),known=priorState.chatRequests?.[data.requestId];
              if(known){if(known.sessionId!==session.source.sessionId||(known.requestVersion===1?known.messageHash!==messageHash(data.message):known.digest!==digest))fail(409,'REQUEST_CHANGED','Mã yêu cầu đã thuộc nội dung/phiên khác.');return{accepted:['accepted','running','completed'].includes(known.state),completed:projectRequest(known,priorState).outcome==='completed',id:data.requestId,request:projectRequest(known,priorState),replayed:true,message:'Đọc lại cùng mã yêu cầu; không gửi lại input.'};}
              try{await requireReadiness(session,data,orca);}catch(e){fail(409,'REQUEST_NOT_READY','Phiên chưa xác minh sẵn sàng nhận lệnh ('+(e.reason||'unknown')+'). Giữ bản nháp.');}
              const sourceAtSend=await sourceFence(session.source.filename);
              const reservation=await mutate(async s=>{
                if(nativePending(s,session.source.sessionId).length)fail(409,'NATIVE_UI_PENDING','Hoàn tất hoặc đối chiếu native UI trong Orca trước khi gửi.');
                if(Object.values(s.controlRequests||{}).some(r=>r.sessionId===session.source.sessionId&&unresolved(r)&&(r.action==='permission'||['sending','unconfirmed'].includes(r.state))))fail(409,'CONTROL_PENDING','Cấu hình đang chờ xác nhận. Kiểm tra Orca trước khi gửi tin nhắn.');
                s.chatRequests||={};const old=s.chatRequests[data.requestId];if(old){if((old.requestVersion===1?old.messageHash!==messageHash(data.message):old.digest!==digest)||old.sessionId!==session.source.sessionId)fail(409,'REQUEST_CHANGED','Nội dung yêu cầu đã thay đổi.');return{existing:true,record:old};}
                if(session.status.state==='running')fail(409,'CHAT_BUSY','Chờ lượt hiện tại kết thúc; xác nhận legacy không cho phép chen vào lượt đang chạy.');
                if(!['idle','completed','interrupted'].includes(session.status.state))fail(409,'CHAT_NOT_READY','Chưa xác minh phiên sẵn sàng nhận lệnh. Giữ bản nháp và kiểm tra Orca.');
                if(Object.values(s.chatRequests).some(r=>r.sessionId===session.source.sessionId&&isChatPending(r,s)))fail(409,'CHAT_PENDING','Tin nhắn trước vẫn đang chờ phản hồi. Kiểm tra hội thoại trước khi gửi tiếp.');
                const record={id:data.requestId,requestVersion:1,digest,messageHash:messageHash(data.message),binding:{agentId:data.agentId,incarnationId:data.incarnationId,worktreeId:data.worktreeId},workspaceId:worktreeId||'project',sourceFence:sourceAtSend,sessionId:session.source.sessionId,createdAt:new Date().toISOString(),state:'sending'};await journalAdmission(record);s.chatRequests[data.requestId]=record;return{existing:false,record};
              });
              if(reservation.existing)return{accepted:['accepted','running','completed'].includes(reservation.record.state),completed:reservation.record.state==='completed',id:data.requestId,chatId:session.id,sessionId:session.source.sessionId,message:'Đang đối chiếu tin nhắn đã gửi; không gửi lại.'};
            }
            try{await requireReadiness(session,data,orca);const receipt=await orca.send({...data,conversationSource:session.source,beforeDispatch:()=>requireReadiness(session,data,orca)});if(receipt.accepted!==true)throw Error('SEND_UNCONFIRMED');
              // Transport return/file length is not a semantic end of delayed public logging.
              if(session)await mutate(s=>{const r=s.chatRequests[data.requestId];if(r.state==='sending'||r.state==='unconfirmed')r.state='accepted';r.nativeReceiptId=receipt.requestId||null;r.transportAcceptedAt=new Date().toISOString();if(receipt.delivery)r.delivery=receipt.delivery;});
              return{accepted:true,completed:false,requestId:receipt.requestId||null,id:data.requestId,...(session?{chatId:session.id,sessionId:session.source.sessionId}:{}),delivery:receipt.delivery||null,message:session?'Orca đã nhận input; chưa xác minh Codex đã nhận lượt.':'Orca đã nhận input. Chưa có xác nhận hoàn thành từ agent.'};
            }catch(e){if(session)await mutate(s=>{const r=s.chatRequests[data.requestId];if(r.state==='sending')r.state=e.notDispatched?'not_dispatched':'unconfirmed';});if(e.notDispatched)fail(409,'REQUEST_NOT_READY','Readiness thay đổi trước khi ghi input. Chưa dispatch; giữ bản nháp.');if(e.message==='AGENT_CHANGED')fail(409,'AGENT_CHANGED','Phiên agent đã thay đổi. Tải lại danh sách rồi chọn lại agent.');fail(502,'SEND_UNCONFIRMED','Chưa xác nhận được việc gửi. Kiểm tra hội thoại Codex hoặc Orca trước khi thử lại.');}
          })();
          pending={digest,work};commands.set(data.requestId,pending);void work.catch(()=>{if(commands.get(data.requestId)?.work===work)commands.delete(data.requestId);});
        }
        send(200,await pending.work);return true;
      }
      send(405,{error:{code:'METHOD_DENIED',message:'Thao tác chưa được hỗ trợ.'}});return true;
    }catch(e){noteJournalFailure(e);if(String(e.code||'').startsWith('REQUEST_JOURNAL_')){send(503,{error:{code:e.code,message:journalMessage(e.code)}});return true;}send(e.status||503,{error:{code:e.code||'WORKSPACE_UNAVAILABLE',message:e instanceof WorkspaceError?e.message:'Chưa đọc được workspace. Kiểm tra thư mục rồi thử lại.'}});return true;}
  };
  handle.intent=intent;handle.close=()=>{chat?.close();orca.closeActivity?.();};return handle;
}
