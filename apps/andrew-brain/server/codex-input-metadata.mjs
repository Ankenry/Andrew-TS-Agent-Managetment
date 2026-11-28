// Private selected-session metadata. Never return this context through an API/log.
import fs from 'node:fs/promises';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {probeCodexVersion} from './codex-version.mjs';
import {validateCodexConversation} from './codex-conversation.mjs';
const script=fileURLToPath(new URL('./codex-input-metadata.py',import.meta.url));
const readPrivate=payload=>new Promise((resolve,reject)=>{
 const child=execFile('/usr/bin/python3',[script],{timeout:4500,maxBuffer:32768},(error,out)=>{
  if(error)return reject(Error('input_metadata_unavailable'));
  try{resolve(JSON.parse(out));}catch{reject(Error('input_metadata_unavailable'));}
 });child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify(payload));
});
export function createInputStatusContextReader({root,probe=probeCodexVersion,validate=validateCodexConversation,execute=readPrivate,userHome=os.homedir(),systemConfigDir='/etc/codex'}={}){
 return async({binding,source})=>{
  const denied=reason=>({supported:false,reason});
  if(!source||source.root!==root||!source.codexHome||!binding?.agentId||!binding.incarnationId||!binding.worktreeId)return denied('input_metadata_binding_unknown');
  const once=async()=>{
   if(!await validate(source))throw Error('input_metadata_process_or_source_changed');
   const version=await probe(source);
   if(!['0.169.0','0.169.1'].includes(version.version))throw Error('input_metadata_version_unqualified');
   const stat=await fs.lstat(source.filename);
   if(!stat.isFile()||stat.ino!==source.ino||stat.dev!==source.dev)throw Error('input_metadata_process_or_source_changed');
   const context=await execute({root:source.root,codexHome:source.codexHome,sessionId:source.sessionId,filename:source.filename,pid:source.pid,fd:source.fd,procRoot:source.procRoot||'/proc',startTicks:source.startTicks,dev:source.dev,ino:source.ino,image:version.process,userHome,systemConfigDir});
   if(!await validate(source)||JSON.stringify((await probe(source)).process)!==JSON.stringify(version.process))throw Error('input_metadata_process_or_source_changed');
   return context;
  };
  try{
   const context=await once();if(context.supported!==true)return denied(context.reason||'input_metadata_unavailable');
   return{...context,validate:async()=>{try{const next=await once();return next.supported===true&&next.privateFence===context.privateFence;}catch{return false;}}};
  }catch(e){return denied(/^input_[a-z_]+$/.test(e.message)?e.message:'input_metadata_unavailable');}
 };
}
