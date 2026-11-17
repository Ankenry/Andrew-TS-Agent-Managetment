import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile);
const ticks=text=>text.slice(text.lastIndexOf(')')+2).trim().split(/\s+/)[19];
export function createCodexVersionProbe({io=fs,uid=()=>process.getuid(),execute=async executable=>(await run(executable,['--version'],{timeout:3000,maxBuffer:4096})).stdout}={}){
 const cache=new Map();
 async function identity(source){
  if(!Number.isSafeInteger(source.pid)||source.pid<1)throw Error('CODEX_PROCESS_CHANGED');
  const dir=path.join(source.procRoot||'/proc',String(source.pid));
  const [owner,cwd,root,stat,exe]=await Promise.all([io.stat(dir),io.realpath(path.join(dir,'cwd')),io.realpath(source.root),io.readFile(path.join(dir,'stat'),'utf8'),io.stat(path.join(dir,'exe'))]);
  const startTicks=ticks(stat);if(owner.uid!==uid()||cwd!==root||!/^\d+$/.test(startTicks||'')||source.startTicks&&source.startTicks!==startTicks||!exe.isFile())throw Error('CODEX_PROCESS_CHANGED');
  return{pid:source.pid,startTicks,uid:owner.uid,cwd,dev:exe.dev,ino:exe.ino,executable:path.join(dir,'exe')};
 }
 return async source=>{
  const before=await identity(source),key=JSON.stringify(before);
  let version=cache.get(key);
  // Execute the live process image, not the readlink target which can be unlinked by an update.
  if(!version){const output=await execute(before.executable);const match=/^codex(?:-cli)?\s+(\d+\.\d+\.\d+)\s*$/m.exec(output);if(!match)throw Error('CODEX_VERSION_UNKNOWN');version=match[1];}
  if(JSON.stringify(await identity(source))!==key)throw Error('CODEX_PROCESS_CHANGED');
  if(cache.size>=64&&!cache.has(key))cache.delete(cache.keys().next().value);cache.set(key,version);
  return{version,process:{pid:before.pid,startTicks:before.startTicks,uid:before.uid,cwd:before.cwd,dev:before.dev,ino:before.ino}};
 };
}
export const probeCodexVersion=createCodexVersionProbe();
