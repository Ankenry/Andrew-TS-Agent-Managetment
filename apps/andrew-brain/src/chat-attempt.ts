// One durable browser request ID; a refresh never silently becomes a new submission.
export type Attempt={version:1;id:string;sessionId:string;workspaceId:string;text:string;at:string;state:'sending'|'queued'|'unconfirmed'|'rejected'|'native-resolved'};
export const attemptKey=(workspaceId:string,sessionId:string)=>'andrew-chat-request-v1:'+encodeURIComponent(workspaceId)+':'+sessionId;
export function readAttempt(storage:Storage,workspaceId:string,sessionId:string):Attempt|null{const raw=storage.getItem(attemptKey(workspaceId,sessionId));if(!raw)return null;const a=JSON.parse(raw);if(a.version!==1||a.workspaceId!==workspaceId||a.sessionId!==sessionId||typeof a.id!=='string'||!/^[-a-zA-Z0-9_]{8,100}$/.test(a.id)||typeof a.text!=='string'||a.text.length>8000||!['sending','queued','unconfirmed','rejected','native-resolved'].includes(a.state))throw Error('Nháp/biên nhận không khớp phiên. Giữ dữ liệu và đối chiếu trước khi gửi.');return a;}
export function saveAttempt(storage:Storage,a:Attempt){const k=attemptKey(a.workspaceId,a.sessionId),raw=JSON.stringify(a);storage.setItem(k,raw);if(storage.getItem(k)!==raw)throw Error('Chưa lưu được mã yêu cầu. Chưa gửi tin nhắn.');}
export type DraftReceipt={requestId:string;revision:number;identity:string;text:string};
export function mayConsumeDraft(sent:DraftReceipt,current:{revision:number;identity:string;text:string},consumed:ReadonlySet<string>){return !consumed.has(sent.requestId)&&sent.revision===current.revision&&sent.identity===current.identity&&sent.text===current.text;}
export function durableTerminal(row:{waitStatus?:string}|undefined){return row?.waitStatus==='settled'||row?.waitStatus==='released';}
export type RequestProjection={id:string;state:string;createdAt:string;turnId:string|null;outcome?:string;waitStatus?:string};
export function attemptFromReadback(a:Attempt,read:{found:boolean;request?:RequestProjection}):Attempt{
 if(!read.found)return{...a,state:'unconfirmed'};
 if(!read.request||read.request.id!==a.id)throw Error('Biên nhận không khớp mã đã gửi. Giữ bản nháp.');
 return{...a,state:durableTerminal(read.request)?'native-resolved':read.request.state==='sending'?'unconfirmed':'queued'};
}
