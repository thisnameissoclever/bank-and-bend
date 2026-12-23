'use client';
import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import type {ComponentProps} from 'react';
import type LeafletMap from './LeafletFishingMap';
import {MAP_STATE_KEY,readMapState,type MapState} from '../lib/map-state';
import {GOOGLE_AUTH_FAILURE} from '../lib/google-maps-loader';
import {isCut,isInView} from '../lib/marker-groups';
import {availabilityFor,overall,supportedPin,type Spot,type ScoreWeights} from '../lib/model';
const LeafletFishingMap=lazy(()=>import('./LeafletFishingMap'));
const GoogleFishingMap=lazy(()=>import('./GoogleFishingMap'));
export type FishingMapProps=ComponentProps<typeof LeafletMap>;
/** The rendered width of a stocking flag, which the marker grouping counts as part of the marker. */
export function createFlagMeasure(){
 const widths=new Map<string,number>();
 return {
  width(container:HTMLElement,{flag,assumed}:{flag:string;assumed:boolean},selected=false):number{
   const key=`${flag}|${assumed}|${selected}`;const known=widths.get(key);if(known)return known;
   const probe=document.createElement('div');probe.className='fit-marker has-stocking'+(selected?' is-selected':'');probe.style.cssText='position:absolute;left:0;top:0;visibility:hidden';
   const element=document.createElement('b');element.className='stocking-flag'+(assumed?' assumed':'');element.textContent=flag;
   probe.appendChild(element);container.appendChild(probe);const width=element.offsetWidth;probe.remove();
   if(width)widths.set(key,width);
   return width;
  },
  clear(){widths.clear()},
 };
}
/** What a fit keeps markers clear of, measured in map pixels: everything drawn over the map. */
const OBSTACLES='.map-top > *, .map-legend, .map-tools, .leaflet-control-zoom, .google-map-zoom, .leaflet-control-scale, .leaflet-control-attribution, .gm-style-cc, .imagery-note';
/** Which of the key's conditional symbols are on the map. */
export type KeySymbols={pins?:boolean;unavailable?:boolean;noScore?:boolean};
function showKeyRows(view:Element|null,{pins,unavailable,noScore}:KeySymbols){
 view?.toggleAttribute('data-pins',!!pins);view?.toggleAttribute('data-unavailable',!!unavailable);view?.toggleAttribute('data-no-score',!!noScore);
}
/** The symbols a view of these spots can show. Parking and fishing pins are the selected spot's. */
export function keySymbols(spots:Spot[],selected:Spot|null,weights:ScoreWeights):KeySymbols{
 return {pins:!!selected&&!!(supportedPin(selected,'parking')||supportedPin(selected,'fishing')),unavailable:spots.some(s=>!availabilityFor(s).active),noScore:spots.some(s=>overall(s,weights)===null)};
}
/**
 * Hides a marker's count and stocking tag when the map's edge cuts either, so that neither reads as a smaller number or
 * stands alone, and shows the key rows for the symbols in view. It runs after each move and redraw.
 */
export function settleMarkers(container:HTMLElement){
 const area=container.getBoundingClientRect(),boxes=(selector:string)=>[...container.querySelectorAll<HTMLElement>(selector)].map(element=>({element,box:element.getBoundingClientRect()}));
 // A count hides its whole button, so it takes no tap or Tab. A hidden element still measures, so it returns.
 const cut=new Set<string>(),parts:{id:string;element:HTMLElement}[]=[];
 for(const {element,box} of boxes('[data-spot]>.stocking-flag')){const id=element.parentElement!.dataset.spot!;parts.push({id,element});if(isCut(box,area))cut.add(id)}
 for(const {element,box} of boxes('[data-count-for]>span')){const button=element.parentElement!,id=button.dataset.countFor!;parts.push({id,element:button});if(isCut(box,area))cut.add(id)}
 for(const {id,element} of parts)element.style.visibility=cut.has(id)?'hidden':'';
 const inView=(selector:string)=>boxes(selector).some(({box})=>isInView(box,area));
 showKeyRows(container.closest('.map-view'),{pins:inView('.access-pin'),unavailable:inView('.inactive-marker'),noScore:inView('.no-score')});
}
/**
 * The boxes drawn over the map. `expected` opens the key rows the next view may need before the key is measured, so the
 * fit clears the whole key. It closes no row, and the check after the move sets them from what is in view.
 */
export function mapObstacles(container:HTMLElement,expected?:KeySymbols){
 const view=container.closest('.map-view');
 for(const [name,open] of [['data-pins',expected?.pins],['data-unavailable',expected?.unavailable],['data-no-score',expected?.noScore]] as const)if(open)view?.toggleAttribute(name,true);
 const area=container.getBoundingClientRect();
 return [...container.closest('.map-area')?.querySelectorAll(OBSTACLES)??[]].map(element=>element.getBoundingClientRect()).filter(box=>box.width&&box.height)
  .map(box=>({left:box.left-area.left,top:box.top-area.top,right:box.right-area.left,bottom:box.bottom-area.top}));
}
/** Whether the selected spot's score or one of its pins is past the map's edge or under something drawn on the map. */
export function selectedCovered(container:HTMLElement){
 const area=container.getBoundingClientRect(),over=mapObstacles(container),map={left:0,top:0,right:area.width,bottom:area.height};
 return [...container.querySelectorAll('.fit-marker.is-selected>span, .access-pin')].some(element=>{
  const {left,top,right,bottom}=element.getBoundingClientRect(),box={left:left-area.left,top:top-area.top,right:right-area.left,bottom:bottom-area.top};
  return isCut(box,map)||over.some(other=>box.left<other.right&&other.left<box.right&&box.top<other.bottom&&other.top<box.bottom);
 });
}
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
