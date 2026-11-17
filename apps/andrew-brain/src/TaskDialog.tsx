import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import {priorities,type Task,type TaskDraft,type TaskFields,type TaskResult} from './task-types';
type Props={workspaceId:string;intent:string;supported:boolean;value:TaskDraft;onChange:(v:TaskDraft)=>boolean;onClose:()=>void;onSaved:(task:Task|null,close:boolean)=>void};
const equal=(a:TaskFields,b:TaskFields)=>a.title.trim()===b.title.trim()&&a.description.replace(/\r\n/g,'\n')===b.description.replace(/\r\n/g,'\n')&&a.priority===b.priority;
export default function TaskDialog({workspaceId,intent,supported,value,onChange,onClose,onSaved}:Props){
 const panel=useRef<HTMLDivElement>(null),first=useRef<HTMLInputElement>(null),lock=useRef(false),alive=useRef(true),current=useRef(value);current.current=value;
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[unsupported,setUnsupported]=useState(false);
 const editable=!busy&&!value.uncertain;
 useEffect(()=>{alive.current=true;const opener=document.activeElement as HTMLElement|null;first.current?.focus();const guard=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();e.stopPropagation();if(!lock.current)onClose();return;}if(e.key==='Tab'&&!panel.current?.contains(document.activeElement)){e.preventDefault();(panel.current?.querySelector<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled)')||panel.current)?.focus();}};const contain=(e:FocusEvent)=>{if(panel.current&&!panel.current.contains(e.target as Node))(panel.current.querySelector<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled)')||panel.current).focus();};document.addEventListener('keydown',guard,true);document.addEventListener('focusin',contain);return()=>{alive.current=false;document.removeEventListener('keydown',guard,true);document.removeEventListener('focusin',contain);if(opener?.isConnected)requestAnimationFrame(()=>opener.focus());};},[]);
 function change(next:TaskDraft){current.current=next;return onChange(next);}
 function update(fields:TaskFields){change({...current.current,fields});}
 async function request(url:string,options:RequestInit={}):Promise<TaskResult>{const r=await fetch(url,{...options,signal:AbortSignal.timeout(12000),headers:{'X-Andrew-Intent':intent,...options.headers}});const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error?.message||'Chưa lưu được công việc.'),{status:r.status,code:data.error?.code});return data;}
 function accept(result:TaskResult,expected:NonNullable<TaskDraft['request']>){
  if(result.workspaceId!==workspaceId||result.requestId!==expected.requestId||!result.found||!['present','removed'].includes(result.state||''))throw Error('Chưa đối chiếu được biên nhận đúng workspace.');
  if(!alive.current)return;
  if(result.state==='removed'){change({...current.current,request:null,uncertain:false});onSaved(null,true);return;}
  const task=result.task;if(!task||typeof task.id!=='string'||typeof task.title!=='string'||typeof task.description!=='string'||!priorities.includes(task.priority!))throw Error('Backend chưa trả đủ dữ liệu task; giữ nháp để đối chiếu.');
  if(!equal(expected.fields,{title:task.title,description:task.description,priority:task.priority!})){
   onSaved(task,false);change({...current.current,request:null,uncertain:false});setError('Yêu cầu trước đã lưu một nội dung khác. Các ô hiện tại vẫn là nháp; Add sẽ là yêu cầu mới.');return;
  }
  onSaved(task,true);
 }
 async function save(){
  if(lock.current||!supported||unsupported)return;
  const draft=current.current;if(!draft.fields.title.trim()||!priorities.includes(draft.fields.priority))return;
  lock.current=true;setBusy(true);setError('');
  const pending=draft.request||{requestId:crypto.randomUUID(),workspaceId,version:2 as const,fields:{...draft.fields}};
  if(pending.workspaceId!==workspaceId){setError('Nháp thuộc workspace khác. Giữ lại và quay về đúng workspace.');setBusy(false);lock.current=false;return;}
  try{
   if(draft.uncertain){const result=await request('/api/workspace/tasks/create-status?'+new URLSearchParams({workspaceId,requestId:pending.requestId}));if(!alive.current)return;
    if(result.workspaceId!==workspaceId||result.requestId!==pending.requestId)throw Error('Biên nhận không khớp workspace.');
    if(result.found)accept(result,pending);else{change({...current.current,uncertain:false});setError('Chưa có biên nhận. Có thể bấm Add để thử lại cùng request ID; không tự gửi lại.');}
   }else{
    const next={...pending,fields:{...draft.fields}};if(!change({...draft,request:next,uncertain:true})){change({...draft,request:next,uncertain:false});setError('Chưa gửi: cửa sổ không lưu được mã chống trùng. Giữ nháp và kiểm tra quyền lưu trữ của app.');return;}
    const result=await request('/api/workspace/tasks/create',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:2,requestId:next.requestId,workspaceId,...next.fields})});accept(result,next);
   }
  }catch(e){if(alive.current){const x=e as Error&{status?:number;code?:string};if(x.status===405||x.code==='TASK_SCHEMA_REQUIRED'){setUnsupported(true);change({...current.current,uncertain:false});setError('');}
   else{const known=x.status&&x.status<500&&x.code!=='TASK_REQUEST_CHANGED';if(known)change({...current.current,uncertain:false});setError(x.status?x.message:x.name==='TimeoutError'?'Hết thời gian chờ lưu công việc.':'Chưa nhận được phản hồi từ app.');}
  }}finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 function close(){if(!lock.current)onClose();}
 return createPortal(<div className="wm-task-dialog-overlay"><div ref={panel} className="wm-task-dialog" role="dialog" aria-modal="true" aria-busy={busy} aria-labelledby="wm-task-dialog-title" tabIndex={-1} onKeyDown={e=>{
  e.stopPropagation();if(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229)return;
  if(e.key==='Escape'){e.preventDefault();close();}
  if(e.key==='Tab'){const nodes=[...(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled)')||[])];if(!nodes.length){e.preventDefault();panel.current?.focus();return;}const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
 }}><header><h2 id="wm-task-dialog-title">Thêm công việc</h2><button type="button" className="icon-button" aria-label="Đóng thêm công việc" disabled={busy} onClick={close}><X size={18}/></button></header>
 <form onSubmit={e=>e.preventDefault()}><label htmlFor="wm-task-title">Tiêu đề <span aria-hidden="true">*</span></label><input id="wm-task-title" ref={first} value={value.fields.title} required aria-required="true" maxLength={500} disabled={!editable} onChange={e=>update({...value.fields,title:e.target.value})}/>
 <label htmlFor="wm-task-description">Miêu tả <small>không bắt buộc · tối đa 4.000 ký tự</small></label><textarea id="wm-task-description" value={value.fields.description} maxLength={4000} disabled={!editable} onChange={e=>update({...value.fields,description:e.target.value})}/>
 <label htmlFor="wm-task-priority">Ưu tiên</label><select id="wm-task-priority" value={value.fields.priority} disabled={!editable} onChange={e=>update({...value.fields,priority:e.target.value as TaskFields['priority']})}>{priorities.map(p=><option key={p} value={p}>{p}</option>)}</select>
 {(!supported||unsupported)&&<p className="wm-task-dialog-error" role="alert">Cửa sổ này chưa hỗ trợ lưu miêu tả và ưu tiên. Giữ nháp, dùng bản Andrew Brain đã cập nhật.</p>}
 {busy&&<p className="wm-task-dialog-status" role="status">Đang lưu hoặc đối chiếu công việc…</p>}
 {value.uncertain&&!busy&&<p className="wm-task-dialog-status" role="status">Có yêu cầu chưa rõ kết quả. Kiểm tra biên nhận trước; không tự gửi lại.</p>}
 {error&&<p className="wm-task-dialog-error" role="alert">{error}</p>}
 <footer><button type="button" disabled={busy} onClick={close}>Cancel</button><button type="button" className="wm-task-add-confirm" disabled={!supported||unsupported||busy||!value.fields.title.trim()||!priorities.includes(value.fields.priority)} onClick={()=>void save()}>{busy?'Đang xử lý…':value.uncertain?'Kiểm tra kết quả':'Add'}</button></footer></form>
 </div></div>,document.body);
}
