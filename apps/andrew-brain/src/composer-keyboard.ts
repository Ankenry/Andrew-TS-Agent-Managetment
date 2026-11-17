import {useRef,type KeyboardEvent} from 'react';
export type ImeState={composing:boolean;commitPending:boolean};
export function compositionConsumes<T extends HTMLElement>(e:KeyboardEvent<T>,ime:ImeState){
 if(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229||ime.composing)return true;
 if(ime.commitPending&&e.key==='Enter'){e.preventDefault();return true;}
 if(e.key!=='Enter'&&!['Shift','Control','Meta','Alt'].includes(e.key))ime.commitPending=false;
 return false;
}
export function useComposerKeyboard(submit:()=>void,menu?:(e:KeyboardEvent<HTMLTextAreaElement>)=>boolean){
 const ime=useRef<ImeState>({composing:false,commitPending:false});
 return {ime,
  onCompositionStart:()=>{ime.current.composing=true;ime.current.commitPending=false;},
  onCompositionEnd:()=>{ime.current.composing=false;ime.current.commitPending=true;},
  onKeyUp:(e:KeyboardEvent<HTMLTextAreaElement>)=>{if(e.key==='Enter')ime.current.commitPending=false;},
  onBlur:()=>{ime.current.composing=false;ime.current.commitPending=false;},
  onKeyDown:(e:KeyboardEvent<HTMLTextAreaElement>)=>{
   if(e.defaultPrevented||compositionConsumes(e,ime.current))return;
   if(e.key==='Enter'&&e.shiftKey)return;
   if(menu?.(e))return;
   if(e.key==='Enter'&&!e.altKey){e.preventDefault();if(!e.repeat)submit();}
  }};
}
