import {useEffect,useRef,useState,type RefObject} from 'react';
import {ArrowUpRight,Send,MessageSquare} from 'lucide-react';
import {activityFor,activityLabels,type ActivityFrame} from './agent-activity';
type Agent={id:string;title:string;engine:string;incarnationId:string;worktreeId:string;connected:boolean;writable:boolean;openAvailable?:boolean};
type Props={agent:Agent|null;agents:Agent[];current:boolean;instanceId:string;intent:string;draft:string;setDraft:(v:string)=>void;chooseAgent:(id:string)=>void;draftField:RefObject<HTMLTextAreaElement|null>;activity:ActivityFrame|null;now:number;message:string};
export default function ExternalAgent({agent,agents,current,instanceId,intent,draft,setDraft,chooseAgent,draftField,activity,now,message}:Props){
 const[busy,setBusy]=useState(false),[notice,setNotice]=useState('');const active=useRef(true),lock=useRef(false);
 const identity=[agent?.id,agent?.incarnationId,agent?.worktreeId,instanceId,intent].join(':');const latest=useRef(identity);latest.current=identity;
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 useEffect(()=>{setNotice('');setBusy(false);lock.current=false;},[identity]);
 async function open(){
  if(!agent||!current||!agent.openAvailable||lock.current)return;
  const frozen={agentId:agent.id,incarnationId:agent.incarnationId,worktreeId:agent.worktreeId,instanceId,engine:agent.engine,confirm:true},expected=identity;
  lock.current=true;setBusy(true);setNotice('');
  try{const r=await fetch('/api/workspace/agents/open',{method:'POST',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json','X-Andrew-Intent':intent},body:JSON.stringify(frozen)});const data=await r.json();if(!r.ok)throw Error(data.error?.message||'Chưa mở được đúng phiên. Kiểm tra trong Orca rồi tải lại.');if(data.opened!==true||data.sent!==false||data.worktreeId!==frozen.worktreeId||data.instanceId!==frozen.instanceId||data.agentId!==frozen.agentId||data.incarnationId!==frozen.incarnationId)throw Error('Chưa đối chiếu được đúng phiên vừa mở; giữ bản nháp và kiểm tra trong Orca.');if(active.current&&latest.current===expected)setNotice('Đã mở agent trong Orca. Bản nháp vẫn giữ ở app, chưa gửi nội dung.');}
  catch(e){if(active.current&&latest.current===expected)setNotice((e as Error).message);}
  finally{if(active.current&&latest.current===expected){lock.current=false;setBusy(false);}}
 }
 const status=agent?activityFor(agent,activity,now):null;
 return <div className="wm-native-chat">
  <div className="wm-chat-body wm-native-messages"><div className="wm-empty-chat"><MessageSquare size={30}/><h3>Antigravity trong Orca</h3><p>{message}</p><p>Chọn agent ở trên rồi mở đúng phiên để gửi lệnh và xem câu trả lời. App không đọc nội dung terminal.</p>{agent&&<p role="status" title={status?.tooltip}>{agent.title} · {status?activityLabels[status.state]:'chưa rõ trạng thái'}</p>}</div></div>
  <form className="wm-composer" onSubmit={e=>e.preventDefault()}>
   <label htmlFor="wm-external-agent">Agent nhận việc</label><select id="wm-external-agent" value={agent?.id||''} onChange={e=>chooseAgent(e.target.value)}><option value="">Chọn agent…</option>{agents.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select>
   <label className="sr-only" htmlFor="wm-external-draft">Bản nháp chỉ thị</label><textarea id="wm-external-draft" ref={draftField} value={draft} onChange={e=>setDraft(e.target.value)} maxLength={8000} placeholder="Giữ bản nháp ở đây; gửi và xem phản hồi trong Orca…"/>
   <div className="wm-compose-bottom"><span>{draft.length}/8000</span><button type="button" disabled={!current||!agent?.openAvailable||busy} title={!current?'Chọn lại đúng phiên đang kết nối.':!agent?.openAvailable?'Chưa xác minh được cơ chế mở đúng phiên trên Orca hiện tại.':'Chỉ mở đúng tab Orca; không gửi bản nháp.'} onClick={()=>void open()}>{busy?'Đang mở…':'Mở agent trong Orca'}<ArrowUpRight size={15}/></button></div>
   <div className="wm-compose-bottom"><span>Chỉ giữ bản nháp</span><button type="button" disabled title="App chưa có đường gửi Antigravity được xác minh; hãy gửi trong Orca.">Gửi từ app chưa khả dụng <Send size={14}/></button></div>
   <p role="status" className="wm-chat-hint">{notice||'Bản nháp theo đúng workspace và agent, không tự chuyển hoặc gửi.'}</p>
  </form>
 </div>;
}
