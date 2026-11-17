import {recordDigest} from './request-resolutions.mjs';
import {requestKey} from './request-journal.mjs';
export function recoveryProposal(record,{binding,sessionId,status,observation,pending=true,now=Date.now()}){
 const o=observation,old=o?.originalBinding,current=o?.currentBinding;
 let reason=null;
 if(record.sessionId!==sessionId)reason='Yêu cầu thuộc phiên khác.';
 else if(!pending)reason='Yêu cầu không còn chờ đối chiếu.';
 else if(record.state==='sending'&&(!record.requestVersion||now-Date.parse(record.createdAt)<30000))reason='Thao tác gửi còn mới hoặc thiếu identity bền vững; không bỏ qua lượt gửi đang giữ chỗ.';
 else if(now-Date.parse(record.createdAt||'')<15000||!Number.isFinite(Date.parse(record.createdAt||'')))reason='Chờ biên nhận của lần gửi hiện tại trước khi đối chiếu.';
 else if(!o?.available||!old||!current||current.sessionId!==sessionId||current.worktreeId!==binding.worktreeId||old.worktreeId!==binding.worktreeId||current.agentId!==binding.agentId||current.incarnationId!==binding.incarnationId||o.originalRequestDigest!==record.digest)reason='Chưa xác minh đủ danh tính gốc và phiên đang mở; giữ bản nháp.';
 else if(!['absent','nonlive','nonlive-incarnation','same-incarnation'].includes(o.oldTarget))reason='Terminal cũ còn chạy hoặc chưa rõ trạng thái.';
 else if(o.nativeActivity!=='idle'||!['idle','completed','interrupted'].includes(status.state)||status.activity==='waiting_input')reason='Phiên đang xử lý, chờ quyền hoặc chưa rõ readiness. Kiểm tra Orca trước.';
 return{eligible:!reason,reason,requestId:record.id,recordDigest:recordDigest(record),key:requestKey(record),receiptDigest:o?.receiptDigest||null,originalBinding:old||null,currentBinding:current||null,source:o?.source||'Chưa có bằng chứng',observedAt:o?.observedAt||new Date(now).toISOString(),completed:false};
}
