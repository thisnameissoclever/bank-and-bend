'use client';
import {useEffect,useRef} from 'react';
import {Heart} from 'lucide-react';
import './favorite-prompt.css';

export default function FavoritePrompt({name,onClose,onSignIn}:{name:string;onClose:()=>void;onSignIn:(mode:'login'|'signup')=>void}){
 const dialog=useRef<HTMLDialogElement>(null),title=useRef<HTMLHeadingElement>(null);
 const close=useRef(onClose);close.current=onClose;
 useEffect(()=>{
  const previous=document.activeElement as HTMLElement|null,element=dialog.current;
  if(!element)return;
  element.showModal();title.current?.focus({preventScroll:true});
  return()=>{element.close();if(previous?.isConnected)previous.focus({preventScroll:true})};
 },[]);
 return <dialog ref={dialog} className="favorite-prompt" aria-labelledby="favorite-prompt-title" onCancel={event=>{event.preventDefault();close.current()}} onKeyDown={event=>{if(event.key==='Escape')event.stopPropagation()}}>
  <div className="favorite-prompt-heading"><Heart aria-hidden="true"/><h2 ref={title} tabIndex={-1} id="favorite-prompt-title">Save {name} to favorites</h2></div>
  <div className="favorite-prompt-actions"><button type="button" className="favorite-prompt-action primary" onClick={()=>onSignIn('login')}>Log in</button><button type="button" className="favorite-prompt-action" onClick={()=>onSignIn('signup')}>Sign up</button></div>
  <div className="favorite-prompt-cancel"><button type="button" className="favorite-prompt-action cancel" onClick={onClose}>Cancel</button></div>
 </dialog>;
}
