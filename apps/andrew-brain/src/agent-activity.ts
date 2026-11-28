export type AgentBinding={id:string;incarnationId:string;worktreeId:string;connected:boolean};
export type ActivityState='working'|'idle'|'interrupted'|'permission'|'waiting'|'failed'|'unknown'|'offline'|'stale';
export type ActivityRow={id:string;incarnationId:string;worktreeId:string;status:ActivityState;fetchedAt:string|null};
export type ActivityFrame={source:'orcaReported';workspaceId:string;available:boolean;items:ActivityRow[];generation:number};
export const activityLabels:Record<ActivityState,string>={working:'đang xử lý',idle:'đang rảnh',interrupted:'đã ngắt',permission:'chờ cấp quyền',waiting:'đang chờ',failed:'gặp lỗi',unknown:'chưa rõ trạng thái',offline:'mất tín hiệu',stale:'trạng thái đã cũ'};
export function activityFor(agent:AgentBinding,frame:ActivityFrame|null,now:number):{state:ActivityState;tooltip:string}{
  const row=frame?.source==='orcaReported'&&frame.workspaceId===agent.worktreeId?frame.items.find(r=>r.id===agent.id&&r.incarnationId===agent.incarnationId&&r.worktreeId===agent.worktreeId):undefined;
  const fetched=Date.parse(row?.fetchedAt||'');
  let state:ActivityState=!agent.connected?'offline':!frame?'unknown':!frame.available?'offline':row?.status||'unknown';
  if(row&&(!Number.isFinite(fetched)||fetched>now+1000))state='unknown';
  else if(row&&now-fetched>15000)state='stale';
  if(!Object.hasOwn(activityLabels,state))state='unknown';
  const label=state==='working'?'Orca báo đang xử lý':state==='idle'?'Orca báo đang rảnh':state==='interrupted'?'Orca báo đã ngắt':state==='permission'?'Orca báo chờ cấp quyền':state==='waiting'?'Orca báo đang chờ':state==='failed'?'Orca báo gặp lỗi':state==='stale'?'Trạng thái Orca đã cũ — chưa rõ hoạt động hiện tại':state==='offline'?'Mất kết nối trạng thái Orca':'Chưa rõ trạng thái Orca';
  return{state,tooltip:label+(Number.isFinite(fetched)?' · Truy vấn lúc '+new Date(fetched).toLocaleTimeString('vi-VN'):'')+' · Trạng thái Orca báo, không phải nội dung suy luận hoặc biên nhận giao lệnh.'};
}
