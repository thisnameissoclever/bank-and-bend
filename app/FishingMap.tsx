'use client';
import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import type {ComponentProps} from 'react';
import type LeafletMap from './LeafletFishingMap';
import {MAP_STATE_KEY,readMapState,type MapState} from '../lib/map-state';
import {GOOGLE_AUTH_FAILURE} from '../lib/google-maps-loader';
const LeafletFishingMap=lazy(()=>import('./LeafletFishingMap'));
const GoogleFishingMap=lazy(()=>import('./GoogleFishingMap'));
export type FishingMapProps=ComponentProps<typeof LeafletMap>;
/** The rendered width of a stocking flag, which the marker grouping counts as part of the marker. */
export function createFlagMeasure(){
 const widths=new Map<string,number>();
 return {
  width(container:HTMLElement,{flag,assumed}:{flag:string;assumed:boolean}):number{
   const key=`${flag}|${assumed}`;const known=widths.get(key);if(known)return known;
   const probe=document.createElement('div');probe.className='fit-marker has-stocking';probe.style.cssText='position:absolute;left:0;top:0;visibility:hidden';
   const element=document.createElement('b');element.className='stocking-flag'+(assumed?' assumed':'');element.textContent=flag;
   probe.appendChild(element);container.appendChild(probe);const width=element.offsetWidth;probe.remove();
   if(width)widths.set(key,width);
   return width;
  },
  clear(){widths.clear()},
 };
}
/** The map key's current box in map pixels, so a fit can stay clear of it whether it is open or folded. */
export function mapKeyBox(container:HTMLElement){
 const key=container.closest('.map-area')?.querySelector('.map-legend')?.getBoundingClientRect();
 if(!key?.width)return null;
 const area=container.getBoundingClientRect();
 return {left:key.left-area.left,top:key.top-area.top,right:key.right-area.left,bottom:key.bottom-area.top};
}
/** How far the controls over the top of the map reach down, in map pixels. */
export function mapTopControls(container:HTMLElement){
 const controls=container.closest('.map-area')?.querySelectorAll('.map-top *')??[];
 const top=container.getBoundingClientRect().top;
 return Math.max(0,...[...controls].map(element=>{const box=element.getBoundingClientRect();return box.width?box.bottom-top:0}));
}
export const isPhoneWidth=()=>window.matchMedia('(max-width:760px)').matches;
export default function FishingMap(props:FishingMapProps){
 const initialView=useRef<MapState>({});
 const [config,setConfig]=useState<{browserKey:string|null}|null>(null);
 const [error,setError]=useState('');
 const [fallback,setFallback]=useState(false);
 useEffect(()=>{
  try{initialView.current=readMapState(localStorage.getItem(MAP_STATE_KEY))}catch{}
  const controller=new AbortController();
  const timeout=setTimeout(()=>{setConfig({browserKey:null});controller.abort()},8000);
  fetch('/api/maps-config',{cache:'no-store',signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json() as Promise<{browserKey:string|null}>}).then(value=>{clearTimeout(timeout);setConfig(value)}).catch(()=>{if(!controller.signal.aborted)setConfig({browserKey:null})});
  const authFailed=()=>setError('Google Maps could not authorize this site.');
  window.addEventListener(GOOGLE_AUTH_FAILURE,authFailed);
  return()=>{clearTimeout(timeout);controller.abort();window.removeEventListener(GOOGLE_AUTH_FAILURE,authFailed)};
 },[]);
 const useGoogle=!!config?.browserKey&&!fallback;
 return <>
  <Suspense fallback={<div className="map-loading">Opening the map…</div>}>
   {config?(useGoogle?<GoogleFishingMap {...props} initialView={initialView.current} browserKey={config.browserKey!} onError={setError}/>:<LeafletFishingMap {...props} initialView={initialView.current}/>):<div className="map-loading">Opening the map…</div>}
  </Suspense>
  {error&&useGoogle&&<div className="map-error google-provider-error" role="alert">{error} <button onClick={()=>{try{initialView.current=readMapState(localStorage.getItem(MAP_STATE_KEY))}catch{}setFallback(true)}}>Use the backup map</button></div>}
  {config&&props.layer==='satellite'&&<div className="imagery-note">{useGoogle?'Google satellite imagery':'USDA / USGS aerial imagery'}; capture dates vary. Waterlines and paths may have changed.</div>}
 </>;
}
