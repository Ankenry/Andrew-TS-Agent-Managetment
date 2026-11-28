// Test-only synthetic inputs. Never imported by the production API/store/source.
export const F={A:'fixture:ts-a',B:'fixture:ts-b',C:'fixture:ts-c',X:'fixture:cs-x',Y:'fixture:cs-y'};
export const AT='2026-11-13T00:00:00.000Z';
export const time=(h,m=0)=>`2026-11-12T${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:00.000Z`;
export function fixtureDataset(kind='complete'){
  const {A,B,C,X,Y}=F,from=time(15),toExclusive=time(23),members=[A,B,C,X,Y].map(memberId=>({memberId,label:memberId,role:[X,Y].includes(memberId)?'CS':'TS',group:[X,Y].includes(memberId)?'CS1':'TS2',active:true,accountKind:'human',observedAt:AT}));
  const attendanceEvents=[];
  for(const [memberId,start,end]of [[A,15,23],[B,15,23],[C,16,20]])for(const[type,hour]of [['checkin',start],['checkout',end]])attendanceEvents.push({id:memberId+':'+type,memberId,type,actualAt:time(hour),observedAt:AT,timestampBasis:'authoritative_event',sourceOrder:type==='checkin'?1:2,completeness:'history_complete'});
  const event=(i,occurredAt,recipient,actor)=>({eventKey:'fixture:event-'+i,sourceEventId:'fixture:source-'+i,ticketId:'fixture:ticket-'+i,ticketReference:'FIXTURE-'+i,occurredAt,observedAt:AT,actor:{memberId:actor,accountKind:'human'},provenance:'manual_confirmed',manualEvidenceRef:'fixture:trusted-producer-'+i,operation:'initial_assignment',beforeIds:[],afterIds:[recipient],additions:[{memberId:recipient,label:recipient,identity:'verified'}],app:'fixture:app',ticketType:'fixture:bug',evidenceRefs:['fixture:evidence-'+i],sourceVersionHashes:['fixture:hash-'+i]});
  const events=[event(1,time(15,30),B,X),event(2,time(16,30),B,X),event(3,time(17,30),C,Y),event(4,time(20,30),A,Y)];
  const dataset={schemaReady:true,dataMode:'synthetic_fixture',revision:'fixture:1',policyRevision:'fixture:1',attendanceRevision:'fixture:1',policy:{minimumSample:2,focusMemberId:A},members,membersComplete:true,events,attendanceEvents,attendanceCoverage:[{from,toExclusive,complete:true,memberIds:[A,B,C]}],registry:{memberships:members.map(m=>({...m,verified:true,effectiveFrom:'2026-11-01T00:00:00.000Z',effectiveTo:null})),coverage:[{from,toExclusive,complete:true}]},coverage:{status:'complete',axes:{ticketUniverse:'complete',actions:'complete',manualProvenance:'complete',recipientIdentity:'complete',roster:'complete',attendance:'complete'},reasons:[]}};
  if(kind==='zero')dataset.events=[];
  if(kind==='partial'){
    events[0].provenance='unknown';events[0].manualEvidenceRef=null;
    events.push({...event(5,time(21),A,X),additions:[{memberId:null,label:'Unresolved fixture name',identity:'name_only'}],afterIds:null});
    dataset.coverage={status:'partial',axes:{...dataset.coverage.axes,ticketUniverse:'open_only',actions:'unproven_end',manualProvenance:'partial',recipientIdentity:'partial'},reasons:['OPEN_TICKETS_ONLY','UNVERIFIED_PROVENANCE']};
  }
  if(kind==='nohistory'){
    dataset.attendanceEvents=[];dataset.attendanceCoverage=[];dataset.attendanceAccess='auth_contract_mismatch';dataset.coverage={status:'partial',axes:{...dataset.coverage.axes,attendance:'latest_only'},reasons:['ATTENDANCE_HISTORY_ACCESS_UNVERIFIED']};
  }
  if(kind==='multi-recipient'){
    events.push({...event(5,time(21),A,X),operation:'add',afterIds:[A,B],additions:[{memberId:A,label:A,identity:'verified'},{memberId:B,label:B,identity:'verified'}]});
    events.push({...event(6,time(21,30),A,X),operation:'transfer',ticketId:'fixture:ticket-1',beforeIds:[B]});
  }
  return dataset;
}
