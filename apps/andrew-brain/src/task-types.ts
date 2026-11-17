export type Priority='low'|'normal'|'high'|'urgent';
export const priorities:Priority[]=['low','normal','high','urgent'];
export type Task={id:string;title:string;description?:string;priority?:Priority;done:boolean;createdAt?:string;text?:string};
export type TaskFeatures={version:number;titleMax:number;descriptionMax:number;priorities:Priority[];idempotentCreate:boolean};
export type TaskFields={title:string;description:string;priority:Priority};
export type TaskCreation={requestId:string;workspaceId:string;version:2;fields:TaskFields};
export type TaskDraft={originTitle:string;fields:TaskFields;request:TaskCreation|null;uncertain:boolean};
export type TaskResult={found:boolean;requestId:string;workspaceId:string;state?:'present'|'removed';task?:Task|null;replayed?:boolean};
export function displayTask(task:Task):Task{return{...task,title:typeof task.title==='string'?task.title:task.text||'',description:typeof task.description==='string'?task.description:'',priority:priorities.includes(task.priority as Priority)?task.priority:'normal'};}
export function taskPrompt(task:Task){const t=displayTask(task);return[t.title,t.description,t.priority!=='normal'?'Ưu tiên: '+t.priority:''].filter(Boolean).join('\n\n');}
