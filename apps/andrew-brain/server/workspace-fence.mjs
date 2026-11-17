import fs from 'node:fs/promises';import path from 'node:path';import{spawn}from'node:child_process';import{fileURLToPath}from'node:url';
const busy=()=>Object.assign(Error('Workspace đang có thao tác ghi/gỡ. Giữ bản nháp và đối chiếu trước khi tiếp tục.'),{status:409,code:'WORKSPACE_WRITE_BUSY'});
export async function acquireWorkspaceFence(stateFile){
 await fs.mkdir(path.dirname(stateFile),{recursive:true,mode:0o700});
 const child=spawn('/usr/bin/python3',[fileURLToPath(new URL('./workspace-fence.py',import.meta.url)),stateFile+'.operation-lock'],{stdio:['pipe','pipe','pipe']});
 let exitResolve;const exited=new Promise(r=>exitResolve=r);child.once('close',()=>exitResolve());child.stdin.on('error',()=>{});child.stderr.on('data',()=>{});
 await new Promise((resolve,reject)=>{let buffer='',settled=false;const finish=(error)=>{if(settled)return;settled=true;clearTimeout(timer);child.stdout.removeAllListeners('data');if(error){child.stdin.end();reject(error);}else resolve();};const timer=setTimeout(()=>{child.kill('SIGTERM');finish(busy());},2500);child.once('error',()=>finish(busy()));child.once('close',()=>finish(busy()));child.stdout.on('data',b=>{buffer+=b;if(buffer.length>1000)return finish(busy());const at=buffer.indexOf('\n');if(at>=0)try{finish(JSON.parse(buffer.slice(0,at)).locked===true?null:busy());}catch{finish(busy());}});});
 let released=false;return async()=>{if(released)return;released=true;child.stdin.end();await exited;};
}
