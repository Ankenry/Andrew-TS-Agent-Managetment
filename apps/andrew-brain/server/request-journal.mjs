// Versioned metadata-only sidecar. Callers hold the workspace state lock for writes.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
const attached=Symbol('request-journal');
export const journalPath=file=>file+'.requests-v1.json';
export const sha=text=>createHash('sha256').update(text).digest('hex');
export const textHash=text=>sha(text.replace(/\r\n/g,'\n').trim());
export const requestKey=r=>sha(JSON.stringify([r.id,r.sessionId,r.digest,r.messageHash||null,r.command||null]));
export const JOURNAL_BYTE_LIMIT=16*1024*1024;
const journalError=(code,details={})=>Object.assign(Error(code),{code,status:503,...details});
const fail=()=>{throw journalError('REQUEST_JOURNAL_INVALID');};
export function encodeJournal(j){
 validateJournal(j);let bytes;try{bytes=Buffer.from(JSON.stringify(j),'utf8');}catch{throw journalError('REQUEST_JOURNAL_SERIALIZATION_FAILED');}
 if(bytes.length>JOURNAL_BYTE_LIMIT)throw journalError('REQUEST_JOURNAL_CAPACITY',{limitBytes:JOURNAL_BYTE_LIMIT,requiredBytes:bytes.length});
 // The writer must commit a document accepted by the same reader/schema.
 validateJournal(JSON.parse(bytes.toString('utf8')));return bytes;
}

const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
function validateRelease(e){const p=e.proof,o=p?.originalBinding,c=p?.currentBinding;
 if(e.completed!==false||e.userConfirmed!==true||!/^[a-f0-9]{64}$/.test(e.recordDigest||'')||e.actor?.kind!=='local-app-confirmation'||e.actor?.authMethod!=='same-origin-intent'||p?.eligible!==true||p.nativeActivity!=='idle'||!['absent','nonlive','nonlive-incarnation','same-incarnation'].includes(p.oldTarget)||!o||!c||o.worktreeId!==e.workspaceId||c.worktreeId!==e.workspaceId||c.sessionId!==e.sessionId||![o.agentId,o.incarnationId,c.agentId,c.incarnationId].every(v=>typeof v==='string'&&v.length>0)||!Number.isFinite(Date.parse(p.observedAt||'')))fail();
}

export function emptyJournal(){return{schemaVersion:1,revision:0,entries:{},checkpoints:{},occurrences:{},events:[]};}
export function validateJournal(j){
 if(j?.schemaVersion!==1||!Number.isSafeInteger(j.revision)||j.revision<0||!j.entries||!j.checkpoints||!Array.isArray(j.events)||j.events.length>10000)fail();
 for(const [id,e]of Object.entries(j.entries))if(e.requestId!==id||!/^[a-f0-9]{64}$/.test(e.key)||!['unknown','submitted','running','completed','interrupted','failed'].includes(e.outcome)||typeof e.sessionId!=='string'||typeof e.workspaceId!=='string')fail();
 for(const e of j.events){if(e.schemaVersion!==1||!['outcome','release-wait'].includes(e.kind)||typeof e.id!=='string'||typeof e.requestId!=='string'||!/^[a-f0-9]{64}$/.test(e.key)||!Number.isFinite(Date.parse(e.at)))fail();if(e.kind==='release-wait')validateRelease(e);}
 for(const e of Object.values(j.entries)){if(['completed','interrupted','failed'].includes(e.outcome)&&(e.coverageComplete!==true||!uuid(e.turnId)||!e.nativeReceiptId||e.terminalObserved!==e.outcome||e.outcome==='completed'&&e.publicFinal!==true))fail();}
 j.occurrences||={};for(const o of Object.values(j.occurrences))if(!o||!o.requestId||!/^[a-f0-9]{64}$/.test(o.key))fail();return j;
}
export async function readJournal(file){try{const target=journalPath(file),s=await fs.stat(target);if(s.size>JOURNAL_BYTE_LIMIT)throw journalError('REQUEST_JOURNAL_CAPACITY',{limitBytes:JOURNAL_BYTE_LIMIT,requiredBytes:s.size});const b=await fs.readFile(target);if(b.length>JOURNAL_BYTE_LIMIT)throw journalError('REQUEST_JOURNAL_CAPACITY',{limitBytes:JOURNAL_BYTE_LIMIT,requiredBytes:b.length});let j;try{j=JSON.parse(b.toString('utf8'));}catch{fail();}return validateJournal(j);}catch(e){if(e.code==='ENOENT')return emptyJournal();throw e;}}
export async function saveJournal(file,j,{io=fs}={}){
 const bytes=encodeJournal(j); // Before opening a temp file or replacing the committed journal.
 const out=journalPath(file),temp=out+'.tmp-'+randomUUID();let renamed=false,fd;
 try{
  fd=await io.open(temp,'wx',0o600);try{await fd.writeFile(bytes);await fd.sync();}finally{await fd.close();fd=null;}
  await io.rename(temp,out);renamed=true;
  const directory=await io.open(path.dirname(out),'r');try{await directory.sync();}finally{await directory.close();}
  return{committed:true,directorySynced:true,bytes:bytes.length};
 }catch(e){throw journalError(renamed?'REQUEST_JOURNAL_COMMIT_UNCERTAIN':'REQUEST_JOURNAL_WRITE_FAILED',{commitState:renamed?'renamed_directory_sync_failed':'not_committed',causeCode:e.code||null});}
}
export function assertAdmissionCapacity(journal,record,workspaceId){
 const trial=structuredClone(journal);recordOutcome(trial,record,workspaceId,{outcome:'unknown',reason:'admission_capacity_check',turnId:null,source:'Metadata capacity preflight, not delivery',observedAt:record.createdAt});
 return encodeJournal(trial).length; // No journal write, reservation or outcome claim.
}
export function attachJournal(state,j,workspaceId){Object.defineProperty(state,attached,{value:{j,workspaceId},enumerable:false});return state;}
export function journalEntry(r,state){const a=state?.[attached],e=a?.j.entries[r.id];return e&&e.key===requestKey(r)&&e.sessionId===r.sessionId&&e.workspaceId===(a.workspaceId||'project')&&(!e.nativeReceiptId||e.nativeReceiptId===r.nativeReceiptId)?e:null;}
export function releaseFor(r,state){const a=state?.[attached];return a?.j.events.find(e=>e.kind==='release-wait'&&e.requestId===r.id&&e.key===requestKey(r)&&e.sessionId===r.sessionId&&e.workspaceId===(a.workspaceId||'project'))||null;}
export function requestSettled(r,state){return !!releaseFor(r,state)||['completed','interrupted','failed'].includes(journalEntry(r,state)?.outcome);}
export function recordOutcome(j,r,workspaceId,observation){
 const key=requestKey(r),prior=j.entries[r.id];if(prior&&(prior.key!==key||prior.nativeReceiptId&&prior.nativeReceiptId!==r.nativeReceiptId))throw Error('REQUEST_CHANGED');
 // An observed terminal outcome is immutable across newer turns, retention and compaction.
 if(prior&&['completed','interrupted','failed'].includes(prior.outcome))return false;
 j.occurrences||={};const occurrence=observation.occurrenceId;if(occurrence){const owner=j.occurrences[occurrence];if(owner&&owner.key!==key)observation={...observation,outcome:'unknown',reason:'occurrence_owned',turnId:null};else if(['running','completed','interrupted','failed'].includes(observation.outcome))j.occurrences[occurrence]={requestId:r.id,key,sessionId:r.sessionId,workspaceId:workspaceId||'project'};}
 const e={requestId:r.id,key,sessionId:r.sessionId,workspaceId:workspaceId||'project',nativeReceiptId:r.nativeReceiptId||null,...observation};
 if(prior&&JSON.stringify({...prior,observedAt:null})===JSON.stringify({...e,observedAt:null}))return false;
 j.entries[r.id]=e;
 if(prior?.outcome!==e.outcome||prior?.turnId!==e.turnId){j.events.push({schemaVersion:1,id:randomUUID(),kind:'outcome',requestId:r.id,key,sessionId:r.sessionId,workspaceId:e.workspaceId,outcome:e.outcome,turnId:e.turnId||null,source:e.source,at:e.observedAt});}
 j.revision++;return true;
}
export function appendRelease(j,r,workspaceId,event){
 const key=requestKey(r),previous=j.events.find(e=>e.id===event.id||e.kind==='release-wait'&&e.requestId===r.id&&e.key===key);
 if(previous){if(previous.kind!=='release-wait'||previous.key!==key||previous.requestId!==r.id)throw Error('RESOLUTION_CONFLICT');return{event:previous,replayed:true};}
 const row={...event,schemaVersion:1,kind:'release-wait',requestId:r.id,key,sessionId:r.sessionId,workspaceId:workspaceId||'project',completed:false};validateRelease(row);j.events.push(row);j.revision++;return{event:row,replayed:false};
}
