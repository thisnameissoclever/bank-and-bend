import {useLayoutEffect,useRef} from 'react';
import {Heart,RefreshCw} from 'lucide-react';

export default function FavoriteButton({name,favorite,busy=false,disabled=false,compact=false,onClick}:{name:string;favorite:boolean;busy?:boolean;disabled?:boolean;compact?:boolean;onClick:()=>void}) {
 const saveRef=useRef<HTMLButtonElement>(null),removeRef=useRef<HTMLButtonElement>(null),statusRef=useRef<HTMLSpanElement>(null),previous=useRef(favorite),pendingFocus=useRef(false);
 useLayoutEffect(()=>{
  if(!compact&&previous.current!==favorite){
   const active=document.activeElement;
   if(favorite&&pendingFocus.current&&(active===saveRef.current||active===document.body))statusRef.current?.focus({preventScroll:true});
   if(!favorite&&pendingFocus.current&&(active===removeRef.current||active===document.body))saveRef.current?.focus({preventScroll:true});
  }
  if(previous.current!==favorite)pendingFocus.current=false;
  previous.current=favorite;
 },[favorite,compact]);
 const label=favorite?'Remove from favorites':'Add to favorites';
 if(compact)return <button type="button" className={'favorite-button '+(favorite?'is-favorite ':'')+'is-compact'} aria-label={label+': '+name} aria-pressed={favorite} aria-busy={busy} title={label} disabled={disabled||busy} onClick={onClick}>
  {busy?<RefreshCw size={19} className="spinning"/>:<Heart size={19} fill={favorite?'currentColor':'none'}/>}
 </button>;
 return <>
  <button ref={saveRef} type="button" className="favorite-button favorite-save" aria-label={'Add to favorites: '+name} aria-busy={busy} aria-disabled={disabled||busy} hidden={favorite} onClick={()=>{if(!disabled&&!busy){pendingFocus.current=true;onClick()}}}>
   {busy?<RefreshCw size={19} className="spinning"/>:<Heart size={19}/>}<span>{busy?'Saving…':'Add to favorites'}</span>
  </button>
  <span ref={statusRef} className="favorite-state" role="status" tabIndex={-1} hidden={!favorite}><Heart size={19} fill="currentColor"/>Favorited</span>
  <button ref={removeRef} type="button" className={'favorite-remove '+(!favorite?'is-unavailable':'')} aria-label={'Remove from favorites: '+name} aria-busy={busy} aria-disabled={disabled||busy} tabIndex={favorite?0:-1} onClick={()=>{if(favorite&&!disabled&&!busy){pendingFocus.current=true;onClick()}}}>Remove</button>
 </>;
}
