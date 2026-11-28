import type {WorkspaceCatalog,WorkspaceRow,CatalogWorkspace} from './WorkspacePicker';
export type WorkspaceChild={key:string;metadata:CatalogWorkspace|null;action:WorkspaceRow|undefined};
export type WorkspaceGroup={id:string;repoId:string;name:string;path:string;order:string;children:WorkspaceChild[]};
const basename=(value:string)=>value.replace(/\/$/,'').split('/').at(-1)||'Folder project';
// Presentation only: discovery never adds selection or file/agent authority.
export function workspaceGroups(catalog:WorkspaceCatalog):WorkspaceGroup[]{
 const claimed=new Set<string>();
 const groups:WorkspaceGroup[]=(catalog.discovery?.projects||[]).map(g=>({...g,children:g.children.map(w=>{
  const action=catalog.items.find(a=>w.id.startsWith(w.repoId+'::')&&a.id===w.id&&a.path===w.path&&a.instanceId===w.instanceId&&w.hostId==='local');
  if(action)claimed.add(action.id);
  return{key:JSON.stringify(['metadata',w.hostId,w.id,w.instanceId]),metadata:w,action};
 })}));
 for(const row of catalog.items.filter(w=>!claimed.has(w.id))){
  const repoId=row.id.includes('::')?row.id.split('::')[0]:'';
  let group=groups.find(g=>g.repoId===repoId&&g.path===row.path&&!g.children.some(c=>c.metadata?.id===row.id));
  if(!group){const id='app:'+JSON.stringify([repoId,row.path]);group=groups.find(g=>g.id===id);if(!group){const root=catalog.items.find(w=>w.path===row.path&&w.root);group={id,repoId,name:root?.name||basename(row.path),path:row.path,order:'app-scope',children:[]};groups.push(group);}}
  group.children.push({key:JSON.stringify(['action',row.id,row.instanceId||null]),metadata:null,action:row});
 }
 return groups;
}
export function groupForWorkspace(groups:WorkspaceGroup[],id:string|null|undefined){return groups.find(g=>g.children.some(c=>c.action?.id===id));}
