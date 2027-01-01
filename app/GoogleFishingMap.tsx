'use client';
/// <reference types="google.maps" />
import {useEffect,useRef,useState} from 'react';
import type {FishingMapProps} from './FishingMap';
import {REGION_CENTER,overall,color,scoreInk,recordFor,availabilityFor,supportedPin,formatScore} from '../lib/model';
import {MAP_STATE_KEY,readMapState,mergeMapState,shouldCenterSelection,recordInspectionFit,type MapState} from '../lib/map-state';
import {stockingMarker} from '../lib/stocking-view';
import {loadGoogleMaps} from '../lib/google-maps-loader';
import {createGrouper,countLabel,countOffset,countWidth,ringReach,fitAccess,fitMarkers,footprint,NARROW_MAP,oncePerFrame,groupView,placePins,pinsShown,type MarkerGroup,type MarkerItem} from '../lib/marker-groups';
import {createFlagMeasure,keySymbols} from './FishingMap';
import {mapObstacles,selectedCovered,settleMarkers} from '../lib/map-overlay';

const VIEW_BUFFER=256;
const RECULL_DISTANCE=128;

type Mercator={wx:number;wy:number};
function mercator(lat:number,lng:number):Mercator{
 const clamped=Math.max(-85.05112878,Math.min(85.05112878,lat));
 const sin=Math.sin(clamped*Math.PI/180);
 return {wx:(lng+180)/360,wy:0.5-Math.log((1+sin)/(1-sin))/(4*Math.PI)};
}
const REF_A={lat:45,lng:-124,...mercator(45,-124)};
const REF_B={lat:47,lng:-120,...mercator(47,-120)};
const REF_SPAN_WX=REF_B.wx-REF_A.wx;
const REF_SPAN_WY=REF_B.wy-REF_A.wy;

type DivTransform={scaleX:number;scaleY:number;originX:number;originY:number};
type PinEntry={
 element:HTMLButtonElement;
 merc:Mercator;
 contentSig:string;
 divX:number;
 divY:number;
 transform?:string;
 zIndex?:string;
};
type CountEntry={
 element:HTMLButtonElement;
 span:HTMLSpanElement;
 merc:Mercator;
 countSig:string;
 divX:number;
 divY:number;
 transform?:string;
 zIndex?:string;
 width?:string;
 activate:(event:MouseEvent)=>void;
};
type AccessPinEntry={
 element:HTMLButtonElement;
 badge:HTMLElement;
 point:{lat:number;lng:number};
 merc:Mercator;
 baseMerc:Mercator;
 moved:boolean;
};
type DrawState={
 entries:Map<string,{
  s:FishingMapProps['spots'][number];
  score:number|null;
  visited:boolean;
  active:boolean;
  stock:ReturnType<typeof stockingMarker>|null;
  flagWidth:number;
  ring:number;
  merc:Mercator;
 }>;
 groups:MarkerGroup[];
 memberCount:Map<string,number>;
};

const latLng=([lat,lng]:[number,number])=>({lat,lng});

function createPinButton(className:string,title:string,onClick?:(event:MouseEvent)=>void):HTMLButtonElement{
 const element=document.createElement('button');
 element.type='button';
 element.className='google-pin '+className;
 if(title){element.title=title;element.setAttribute('aria-label',title);}
 if(onClick)element.addEventListener('click',onClick);
 // Keep marker clicks separate while letting wheel and drag gestures reach the map.
 google.maps.OverlayView.preventMapHitsFrom(element);
 return element;
}

function setPositionStyle(entry:{element:HTMLButtonElement;divX:number;divY:number},x:number,y:number){
 const rx=Math.round(x*2)/2,ry=Math.round(y*2)/2;
 if(entry.divX===rx&&entry.divY===ry)return;
 entry.divX=rx;entry.divY=ry;
 entry.element.style.left=`${rx}px`;
 entry.element.style.top=`${ry}px`;
}

export default function GoogleFishingMap(props:FishingMapProps&{browserKey:string;onError:(message:string)=>void}){
 const {origin,spots,selected,onSelect,layer,action,journal,weights,browserKey,onError,stocking,stockingDay,nowMs,availabilityKey,sortChoice,filterChoice,density}=props;
 const el=useRef<HTMLDivElement>(null),map=useRef<google.maps.Map|null>(null);
 const layerDiv=useRef<HTMLDivElement|null>(null),overlay=useRef<google.maps.OverlayView|null>(null);
 const divTransform=useRef<DivTransform|null>(null);
 const refLatLngs=useRef<{a:google.maps.LatLng;b:google.maps.LatLng}|null>(null);
 const viewportSize=useRef({width:0,height:0});
 const lastCullCenter=useRef<{wx:number;wy:number;scaleX:number;scaleY:number}|null>(null);
 const markers=useRef(new Map<string,PinEntry>());
 const counts=useRef(new Map<string,CountEntry>());
 const pins=useRef<AccessPinEntry[]>([]);
 const locationPin=useRef<PinEntry|null>(null);
 const accuracy=useRef<google.maps.Circle|null>(null);
 const groups=useRef<MarkerGroup[]>([]);
 const drawState=useRef<DrawState>({entries:new Map(),groups:[],memberCount:new Map()});
 const mercCache=useRef(new Map<string,Mercator>());
 const callback=useRef(onSelect),latest=useRef(props),saved=useRef<MapState>({}),lastSelection=useRef<string|null|undefined>(undefined),positioned=useRef(false);
 const grouper=useRef(createGrouper()),flags=useRef(createFlagMeasure());
 const drawnZoom=useRef<number|undefined>(undefined),zooming=useRef(false),counting=useRef(false),focusAfterZoom=useRef<string|null>(null);
 const draw=useRef(()=>{});
 const syncVisible=useRef((_force?:boolean)=>{});
 const itemsRef=useRef<(ids?:string[])=>MarkerItem[]>(()=>[]);
 const inspected=useRef<{id:string;center:google.maps.LatLng;zoom:number}|null>(null);
 const size=useRef(''),waiting=useRef<(()=>void)[]>([]),sizeOf=(element:HTMLElement)=>element.clientWidth+'x'+element.clientHeight;
 const onceSized=(move:()=>void)=>{if(el.current&&sizeOf(el.current)!==size.current)waiting.current.push(move);else move()};
 const [settleSoon]=useState(()=>oncePerFrame(()=>{if(el.current)settleMarkers(el.current)},frame=>requestAnimationFrame(frame)));

 const mercFor=(lat:number,lng:number):Mercator=>{
  const key=`${lat},${lng}`;
  let m=mercCache.current.get(key);
  if(!m){m=mercator(lat,lng);if(mercCache.current.size>4000)mercCache.current.clear();mercCache.current.set(key,m);}
  return m;
 };

 const readTransform=(projection:google.maps.MapCanvasProjection|undefined):DivTransform|null=>{
  if(!projection||!refLatLngs.current)return null;
  const pa=projection.fromLatLngToDivPixel(refLatLngs.current.a);
  const pb=projection.fromLatLngToDivPixel(refLatLngs.current.b);
  if(!pa||!pb)return null;
  const scaleX=(pb.x-pa.x)/REF_SPAN_WX;
  const scaleY=(pb.y-pa.y)/REF_SPAN_WY;
  return {scaleX,scaleY,originX:pa.x-REF_A.wx*scaleX,originY:pa.y-REF_A.wy*scaleY};
 };

 const toDiv=(merc:Mercator,t:DivTransform)=>({x:t.originX+merc.wx*t.scaleX,y:t.originY+merc.wy*t.scaleY});

 // Positions mounted pins inside the single overlay layer using 2-point calibrated Mercator scaling.
 const positionMounted=(t:DivTransform)=>{
  markers.current.forEach(entry=>{
   if(!entry.element.isConnected)return;
   const p=toDiv(entry.merc,t);
   setPositionStyle(entry,p.x,p.y);
  });
  counts.current.forEach(entry=>{
   if(!entry.element.isConnected)return;
   const p=toDiv(entry.merc,t);
   setPositionStyle(entry,p.x,p.y);
  });
  for(const pin of pins.current){
   if(!pin.element.isConnected)continue;
   const p=toDiv(pin.moved?pin.baseMerc:pin.merc,t);
   pin.element.style.left=`${Math.round(p.x*2)/2}px`;
   pin.element.style.top=`${Math.round(p.y*2)/2}px`;
  }
  if(locationPin.current?.element.isConnected){
   const p=toDiv(locationPin.current.merc,t);
   setPositionStyle(locationPin.current,p.x,p.y);
  }
 };

 // Shows the selected spot's pins from zoom 12, and moves any that would cover its marker or each other.
 const showPins=()=>{
  const m=map.current,container=layerDiv.current,spot=latest.current.selected;
  if(!m||!container)return;
  const show=pinsShown(m.getZoom()??0);
  const t=divTransform.current??readTransform(overlay.current?.getProjection());
  for(const pin of pins.current){
   if(show){if(!pin.element.isConnected)container.appendChild(pin.element);}
   else if(pin.element.isConnected)pin.element.remove();
  }
  if(!show||!spot||!t)return;
  const points=pins.current.map(p=>toDiv(p.merc,t));
  const state=drawState.current;
  const spotEntry=state.entries.get(spot.id);
  const baseMerc=mercFor(spot.lat,spot.lng);
  const baseDiv=toDiv(baseMerc,t);
  const item:MarkerItem|null=spotEntry?{id:spot.id,x:baseDiv.x,y:baseDiv.y,flagWidth:spotEntry.flagWidth,paid:!!spotEntry.s.paidFishing,ring:spotEntry.ring}:null;
  const ownFootprint=item?footprint(item,state.memberCount.get(spot.id)??0):[];
  const reach=196;
  const others:ReturnType<typeof footprint>=[];
  for(let i=0;i<state.groups.length;i++){
   const g=state.groups[i];
   if(g.id===spot.id)continue;
   const other=state.entries.get(g.id);
   if(!other)continue;
   const p=toDiv(other.merc,t);
   if(!points.some(pt=>Math.abs(p.x-pt.x)<reach+other.flagWidth+40&&Math.abs(p.y-pt.y)<reach+60))continue;
   others.push(...footprint({id:g.id,x:p.x,y:p.y,flagWidth:other.flagWidth,paid:!!other.s.paidFishing,ring:other.ring},g.memberIds.length));
  }
  const places=placePins(item,ownFootprint,points,others);
  pins.current.forEach((pin,i)=>{
   const {x,y,angle}=places[i];
   const moved=angle!==null;
   pin.moved=moved;
   pin.baseMerc=baseMerc;
   // A moved pin stays anchored to the spot, so it moves with the marker while the map zooms.
   pin.element.classList.toggle('moved',moved);
   if(angle===null)pin.element.style.removeProperty('--pin-angle');
   else pin.element.style.setProperty('--pin-angle',`${Math.round(angle)}deg`);
   pin.element.style.transform=angle===null?'':`translate(calc(-50% + ${Math.round(x-baseDiv.x)}px),calc(-100% + ${Math.round(y-baseDiv.y)}px))`;
   const target=toDiv(moved?baseMerc:pin.merc,t);
   pin.element.style.left=`${Math.round(target.x*2)/2}px`;
   pin.element.style.top=`${Math.round(target.y*2)/2}px`;
  });
 };

 const [projected,setProjected]=useState(false),[fontsLoaded,setFontsLoaded]=useState(false);
 useEffect(()=>{let cancelled=false;void document.fonts.ready.then(()=>{if(!cancelled){flags.current.clear();setFontsLoaded(true)}});return()=>{cancelled=true}},[]);
 callback.current=onSelect;latest.current=props;
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false);
 useEffect(()=>{const fit=props.inspectionFit;if(fit?.center&&fit.zoom!==undefined&&fit.id===selected?.id&&ready)inspected.current={id:fit.id,center:new google.maps.LatLng(...fit.center),zoom:fit.zoom}},[props.inspectionFit,selected?.id,ready]);

 syncVisible.current=(force=false)=>{
  const m=map.current,host=layerDiv.current,container=el.current;
  const t=divTransform.current??readTransform(overlay.current?.getProjection());
  if(!ready||!m||!host||!container||!t)return;
  const center=m.getCenter();
  const zoom=m.getZoom();
  if(!center||zoom===undefined)return;
  const cw=viewportSize.current.width||container.clientWidth;
  const ch=viewportSize.current.height||container.clientHeight;
  const cMerc=mercator(center.lat(),center.lng());
  if(!force&&lastCullCenter.current&&lastCullCenter.current.scaleX===t.scaleX&&lastCullCenter.current.scaleY===t.scaleY){
   const dx=(cMerc.wx-lastCullCenter.current.wx)*t.scaleX;
   const dy=(cMerc.wy-lastCullCenter.current.wy)*t.scaleY;
   if(Math.hypot(dx,dy)<RECULL_DISTANCE)return;
  }
  lastCullCenter.current={wx:cMerc.wx,wy:cMerc.wy,scaleX:t.scaleX,scaleY:t.scaleY};

  const state=drawState.current;
  const selectedId=latest.current.selected?.id??null;
  const focused=document.activeElement;
  const minX=-VIEW_BUFFER,minY=-VIEW_BUFFER,maxX=cw+VIEW_BUFFER,maxY=ch+VIEW_BUFFER;
  const wantedLeaders=new Set<string>();
  const wantedCounts=new Set<string>();

  for(let i=0;i<state.groups.length;i++){
   const g=state.groups[i];
   const info=state.entries.get(g.id);
   if(!info)continue;
   const sx=cw/2+(info.merc.wx-cMerc.wx)*t.scaleX;
   const sy=ch/2+(info.merc.wy-cMerc.wy)*t.scaleY;
   const count=g.memberIds.length;
   const left=sx-(info.s.paidFishing?26:21);
   const right=sx+(count?countOffset(info.flagWidth,info.ring)+countWidth(count):info.flagWidth?14+info.flagWidth:21);
   const top=sy-(info.s.paidFishing?26:21);
   const bottom=sy+(count?22:21);
   const keep=g.id===selectedId||g.id===focusAfterZoom.current||(right>=minX&&left<=maxX&&bottom>=minY&&top<=maxY);
   const existingLeader=markers.current.get(g.id);
   const existingCount=counts.current.get(g.id);
   const leaderFocused=!!existingLeader&&existingLeader.element===focused;
   const countFocused=!!existingCount&&existingCount.element===focused;
   if(keep||leaderFocused||countFocused){
    wantedLeaders.add(g.id);
    if(count)wantedCounts.add(g.id);
   }
  }

  for(const [id,entry] of markers.current){
   if(!state.entries.has(id)){entry.element.remove();markers.current.delete(id);}
   else if(!wantedLeaders.has(id)&&entry.element.isConnected)entry.element.remove();
  }
  for(const [id,entry] of counts.current){
   if(!state.entries.has(id)||!state.memberCount.get(id)){entry.element.remove();counts.current.delete(id);}
   else if(!wantedCounts.has(id)&&entry.element.isConnected)entry.element.remove();
  }

  const fragment=document.createDocumentFragment();
  for(let i=0;i<state.groups.length;i++){
   const {id,memberIds}=state.groups[i];
   if(!wantedLeaders.has(id))continue;
   const info=state.entries.get(id)!;
   const {s,score,visited,active,stock,flagWidth,ring,merc}=info;
   const isSelected=s.id===selectedId;
   const name=`${s.name}${s.paidFishing?', paid fishing':''}${active?'':' (unavailable)'}, fit ${formatScore(score)} out of 10${stock?', '+stock.label:''}`;
   const scoreText=formatScore(score);
   const contentSig=`${isSelected?1:0}|${active?1:0}|${visited?1:0}|${scoreText}|${stock?.flag??''}|${stock?.assumed?1:0}|${s.paidFishing?1:0}|${latest.current.stocking?1:0}|${name}`;

   let pin=markers.current.get(s.id);
   if(!pin){
    const element=createPinButton('fit-marker',name,()=>{if(!counting.current)callback.current(s.id);});
    element.dataset.spot=s.id;
    pin={element,merc,contentSig:'',divX:NaN,divY:NaN};
    markers.current.set(s.id,pin);
   }else pin.merc=merc;

   if(pin.contentSig!==contentSig){
    pin.contentSig=contentSig;
    const button=pin.element;
    button.title=name;
    button.setAttribute('aria-label',name);
    button.setAttribute('aria-pressed',String(isSelected));
    button.className='google-pin fit-marker'+(latest.current.stocking?' has-stocking':'')+(isSelected?' is-selected':'')+(!active?' inactive-marker':'')+(score===null?' no-score':'');
    const nextZ=isSelected?'1000':'1';
    if(pin.zIndex!==nextZ){pin.zIndex=nextZ;button.style.zIndex=nextZ;}
    const badge=document.createElement('span');
    badge.style.setProperty('--score',color(score));
    badge.style.color=scoreInk(score);
    badge.textContent=scoreText;
    if(visited){const tick=document.createElement('i');tick.textContent='\u2713';badge.appendChild(tick);}
    button.replaceChildren(badge);
    if(s.paidFishing){const paid=document.createElement('b');paid.className='paid-marker';paid.textContent='$';paid.setAttribute('aria-hidden','true');button.appendChild(paid);}
    if(stock){const flag=document.createElement('b');flag.className='stocking-flag'+(stock.assumed?' assumed':'');flag.textContent=stock.flag;button.appendChild(flag);}
   }

   const pos=toDiv(merc,t);
   setPositionStyle(pin,pos.x,pos.y);

   const count=memberIds.length;
   let plusNode:HTMLButtonElement|null=null;
   if(count&&wantedCounts.has(id)){
    const activate=(event:MouseEvent)=>{
     event.stopPropagation();if(zooming.current)return;
     const current=overlay.current?.getProjection();if(!current)return;
     const next=groupView(itemsRef.current([id,...memberIds]),{zoom:m.getZoom()??zoom,width:container.clientWidth,height:container.clientHeight,obstacles:mapObstacles(container,keySymbols(latest.current.spots,latest.current.selected,latest.current.weights,latest.current.nowMs)),snap:1,minZoom:6,density:latest.current.density});
     const nextCenter=current.fromDivPixelToLatLng(new google.maps.Point(next.x,next.y))!;
     // detail is 0 when a keyboard or a screen reader activated the button.
     focusAfterZoom.current=event.detail===0?id:null;zooming.current=true;positioned.current=true;
     // The second tap of a double tap lands on a marker sliding past, so markers wait for the zoom to end.
     counting.current=true;
     const from=m.getZoom(),at=m.getCenter();
     m.setZoom(next.zoom);m.setCenter(nextCenter);
     // A clamped zoom can leave the map where it was, and then no idle follows to clear the flags.
     const now=m.getCenter(),same=(a?:number,b?:number)=>Math.abs((a??0)-(b??0))<1e-7;
     if(m.getZoom()===from&&same(now?.lat(),at?.lat())&&same(now?.lng(),at?.lng()))zooming.current=counting.current=false;
    };
    let entry=counts.current.get(id);
    if(!entry){
     const span=document.createElement('span');
     const created={activate} as CountEntry;
     created.element=createPinButton('group-count','',event=>created.activate(event));
     created.element.addEventListener('dblclick',event=>{event.stopPropagation();event.preventDefault();});
     created.element.dataset.countFor=id;
     created.element.appendChild(span);
     created.span=span;
     created.merc=merc;
     created.countSig='';
     created.divX=NaN;
     created.divY=NaN;
     counts.current.set(id,entry=created);
    }else{entry.activate=activate;entry.merc=merc;}

    const countSig=`${count}|${s.name}|${flagWidth}|${ring}|${isSelected?1:0}`;
    if(entry.countSig!==countSig){
     entry.countSig=countSig;
     const plus=entry.element;
     plus.removeAttribute('title');
     plus.setAttribute('aria-label',countLabel(count,s.name));
     const nextW=`${countWidth(count)}px`;
     if(entry.width!==nextW){entry.width=nextW;plus.style.width=nextW;}
     const nextT=`translate(${countOffset(flagWidth,ring)}px,-50%)`;
     if(entry.transform!==nextT){entry.transform=nextT;plus.style.transform=nextT;}
     const nextZ=isSelected?'999':'0';
     if(entry.zIndex!==nextZ){entry.zIndex=nextZ;plus.style.zIndex=nextZ;}
     entry.span.textContent='+'+count;
    }
    setPositionStyle(entry,pos.x,pos.y);
    plusNode=entry.element;
   }

   if(!pin.element.isConnected){
    fragment.appendChild(pin.element);
    if(plusNode&&!plusNode.isConnected)fragment.appendChild(plusNode);
   }else if(plusNode){
    if(pin.element.nextElementSibling!==plusNode)pin.element.after(plusNode);
   }
  }
  if(fragment.childNodes.length)host.appendChild(fragment);
 };

 const [checkPanSoon]=useState(()=>oncePerFrame(()=>{syncVisible.current(false);},frame=>requestAnimationFrame(frame)));

 useEffect(()=>{
  let cancelled=false;let observer:ResizeObserver|undefined;const listeners:google.maps.MapsEventListener[]=[];
  try{saved.current=props.initialView??readMapState(localStorage.getItem(MAP_STATE_KEY))}catch{}
  loadGoogleMaps(browserKey).then(async()=>{
   const {Map:GoogleMap}=await google.maps.importLibrary('maps') as google.maps.MapsLibrary;
   const {ColorScheme}=await google.maps.importLibrary('core') as google.maps.CoreLibrary;
   if(cancelled||!el.current)return;
   refLatLngs.current={a:new google.maps.LatLng(REF_A.lat,REF_A.lng),b:new google.maps.LatLng(REF_B.lat,REF_B.lng)};
   positioned.current=!!saved.current.center||!!latest.current.selected;
   const m=new GoogleMap(el.current,{
    center:latLng(saved.current.center||REGION_CENTER),zoom:saved.current.zoom??9,minZoom:6,
    mapTypeId:latest.current.layer==='satellite'?'hybrid':'roadmap',colorScheme:ColorScheme.DARK,
    mapTypeControl:false,streetViewControl:false,fullscreenControl:false,zoomControl:false,cameraControl:false,
    rotateControl:false,tilt:0,heading:0,gestureHandling:'greedy',clickableIcons:false,scaleControl:true,
   });
   map.current=m;
   viewportSize.current={width:el.current.clientWidth,height:el.current.clientHeight};
   class PinLayer extends google.maps.OverlayView{
    container=document.createElement('div');
    constructor(){
     super();
     this.container.className='google-pins-layer';
     this.container.style.cssText='position:absolute;left:0;top:0;width:0;height:0;overflow:visible';
    }
    onAdd(){
     layerDiv.current=this.container;
     this.getPanes()?.overlayMouseTarget.appendChild(this.container);
    }
    draw(){
     const next=readTransform(this.getProjection());
     if(!next)return;
     const prev=divTransform.current;
     divTransform.current=next;
     const changed=!prev||prev.scaleX!==next.scaleX||prev.scaleY!==next.scaleY||Math.abs(prev.originX-next.originX)>0.01||Math.abs(prev.originY-next.originY)>0.01;
     if(!prev)setProjected(true);
     else if(changed){positionMounted(next);}
    }
    onRemove(){
     this.container.remove();
     if(layerDiv.current===this.container)layerDiv.current=null;
    }
   }
   overlay.current=new PinLayer();
   overlay.current.setMap(m);
   listeners.push(
    m.addListener('zoom_changed',()=>{zooming.current=true;}),
    m.addListener('center_changed',()=>{if(!zooming.current)checkPanSoon();}),
    m.addListener('idle',()=>{
     zooming.current=false;counting.current=false;
     const nextT=readTransform(overlay.current?.getProjection());
     if(nextT)divTransform.current=nextT;
     if(m.getZoom()!==drawnZoom.current)draw.current();
     else syncVisible.current(true);
     showPins();settleSoon();
     const id=focusAfterZoom.current;focusAfterZoom.current=null;
     if(id)(markers.current.get(id)?.element.isConnected?markers.current.get(id)!.element:el.current)?.focus({preventScroll:true});
     const p=m.getCenter(),zoom=m.getZoom();if(!p||zoom===undefined)return;
     try{localStorage.setItem(MAP_STATE_KEY,JSON.stringify(mergeMapState(localStorage.getItem(MAP_STATE_KEY),{center:[Number(p.lat().toFixed(6)),Number(p.lng().toFixed(6))],zoom})))}catch{}
    }),
    m.addListener('dragstart',()=>{positioned.current=true;}),
   );
   size.current=sizeOf(el.current);
   observer=new ResizeObserver(()=>{
    if(!el.current)return;
    viewportSize.current={width:el.current.clientWidth,height:el.current.clientHeight};
    google.maps.event.trigger(m,'resize');
    m.setOptions({scaleControl:el.current.clientWidth>=NARROW_MAP});
    size.current=sizeOf(el.current);
    waiting.current.splice(0).forEach(move=>move());
    syncVisible.current(true);
    settleSoon();
   });observer.observe(el.current);
   setReady(true);
  }).catch(error=>{if(!cancelled){setFailed(true);onError(error instanceof Error?error.message:'Google Maps could not load.')}});
  return()=>{
   cancelled=true;observer?.disconnect();listeners.forEach(l=>l.remove());
   markers.current.forEach(p=>p.element.remove());markers.current.clear();
   counts.current.forEach(c=>c.element.remove());counts.current.clear();
   pins.current.forEach(p=>p.element.remove());pins.current=[];
   locationPin.current?.element.remove();locationPin.current=null;
   overlay.current?.setMap(null);overlay.current=null;
   accuracy.current?.setMap(null);accuracy.current=null;
   divTransform.current=null;map.current=null;
  };
 },[browserKey,onError,checkPanSoon,settleSoon]);

 useEffect(()=>{if(ready)map.current?.setMapTypeId(layer==='satellite'?'hybrid':'roadmap')},[ready,layer]);

 // Computes full-catalog groups for exact leader selection, then mounts only the buffered viewport slice.
 draw.current=()=>{
  const m=map.current,projection=overlay.current?.getProjection(),container=el.current;
  if(!ready||!m||!projection||!container)return;
  const zoom=m.getZoom();if(zoom===undefined)return;
  drawnZoom.current=zoom;
  const t=readTransform(projection);
  if(!t)return;
  divTransform.current=t;
  const entries=new Map<string,DrawState['entries'] extends Map<string,infer V>?V:never>();
  const allItems:MarkerItem[]=new Array(spots.length);
  const selectedId=selected?.id??null;
  for(let i=0;i<spots.length;i++){
   const s=spots[i];
   const score=overall(s,weights,stockingDay);
   const visited=recordFor(s,journal).visited;
   const active=availabilityFor(s,nowMs).active;
   const stock=stocking&&stockingDay?stockingMarker(s.stocking,stocking,stockingDay):null;
   const flagWidth=stock?flags.current.width(container,stock,s.id===selectedId):0;
   const ring=ringReach(s.id===selectedId,!active);
   const merc=mercFor(s.lat,s.lng);
   entries.set(s.id,{s,score,visited,active,stock,flagWidth,ring,merc});
   const p=toDiv(merc,t);
   allItems[i]={id:s.id,x:p.x,y:p.y,flag:stock?.flag,flagWidth,paid:!!s.paidFishing,ring};
  }
  itemsRef.current=ids=>{
   const curT=divTransform.current??readTransform(overlay.current?.getProjection());
   if(!curT)return [];
   if(!ids)return [...entries.values()].map(({s,stock,flagWidth,ring,merc})=>{const p=toDiv(merc,curT);return {id:s.id,x:p.x,y:p.y,flag:stock?.flag,flagWidth,paid:!!s.paidFishing,ring};});
   return ids.map(id=>{const e=entries.get(id)!;const p=toDiv(e.merc,curT);return {id:e.s.id,x:p.x,y:p.y,flag:e.stock?.flag,flagWidth:e.flagWidth,paid:!!e.s.paidFishing,ring:e.ring};});
  };
  groups.current=grouper.current(allItems,{zoom,selectedId,sort:sortChoice,weights:JSON.stringify(weights),filters:filterChoice,density});
  const memberCount=new Map<string,number>();
  for(let i=0;i<groups.current.length;i++)memberCount.set(groups.current[i].id,groups.current[i].memberIds.length);
  drawState.current={entries,groups:groups.current,memberCount};
  syncVisible.current(true);
 };

 useEffect(()=>{draw.current();showPins();settleSoon()},[ready,projected,spots,selected?.id,journal,weights,stocking,stockingDay,availabilityKey,sortChoice,filterChoice,fontsLoaded,density]);

 useEffect(()=>{
  const m=map.current,host=layerDiv.current;if(!ready||!m)return;
  pins.current.forEach(p=>p.element.remove());pins.current=[];
  if(!selected){lastSelection.current=null;return;}
  const baseMerc=mercFor(selected.lat,selected.lng);
  for(const [kind,point] of [['P',supportedPin(selected,'parking')],['F',supportedPin(selected,'fishing')]] as const){
   if(!point)continue;
   const title=(kind==='P'?'Parking: ':'Fishing access: ')+point.label;
   const element=createPinButton('access-pin '+(kind==='P'?'parking':'fishing'),title);
   element.style.zIndex='1200';
   const badge=document.createElement('b');badge.textContent=kind;element.appendChild(badge);
   if(host&&pinsShown(m.getZoom()??0))host.appendChild(element);
   pins.current.push({element,badge,point:{lat:point.lat,lng:point.lng},merc:mercFor(point.lat,point.lng),baseMerc,moved:false});
  }
  showPins();
  if(shouldCenterSelection(selected.id,lastSelection.current,saved.current)){positioned.current=true;onceSized(()=>{m.setZoom(Math.max(m.getZoom()??9,11));m.panTo({lat:selected.lat,lng:selected.lng})})}
  settleSoon();
  lastSelection.current=selected.id;
 },[ready,projected,selected]);

 useEffect(()=>{
  const m=map.current,host=layerDiv.current;if(!ready||!m)return;
  if(!origin){locationPin.current?.element.remove();locationPin.current=null;accuracy.current?.setMap(null);accuracy.current=null;return;}
  const point={lat:origin.lat,lng:origin.lng};
  const merc=mercFor(origin.lat,origin.lng);
  const title=origin?'Your location · accuracy about '+Math.round(origin.accuracy*3.28084)+' ft':'Regional overview';
  if(!locationPin.current){
   const element=createPinButton('',title);
   locationPin.current={element,merc,contentSig:'',divX:NaN,divY:NaN};
  }
  const pin=locationPin.current;
  if(host&&!pin.element.isConnected)host.appendChild(pin.element);
  pin.merc=merc;
  pin.element.className='google-pin '+(origin?'current-location-pin':'home-pin');
  pin.element.title=title;pin.element.setAttribute('aria-label',title);pin.element.style.zIndex='1600';
  const dot=document.createElement('span');dot.textContent=origin?'':'\u2302';pin.element.replaceChildren(dot);
  const t=divTransform.current??readTransform(overlay.current?.getProjection());
  if(t){const p=toDiv(merc,t);setPositionStyle(pin,p.x,p.y);}
  if(origin){
   if(!accuracy.current)accuracy.current=new google.maps.Circle({map:m,strokeColor:'#61b5ff',strokeWeight:1,fillColor:'#46a2ff',fillOpacity:.12,clickable:false});
   accuracy.current.setCenter(point);accuracy.current.setRadius(origin.accuracy);
   if(!positioned.current&&!latest.current.selected){positioned.current=true;m.setZoom(9);m.panTo(point)}
  }else{accuracy.current?.setMap(null);accuracy.current=null;}
 },[ready,projected,origin]);

 useEffect(()=>{
  const m=map.current;if(!ready||!m||!action.nonce)return;
  positioned.current=true;
  onceSized(()=>{
  if(action.type==='home'){m.setZoom(11);m.panTo(origin?{lat:origin.lat,lng:origin.lng}:latLng(REGION_CENTER))}
  const projection=overlay.current?.getProjection(),container=el.current,zoom=m.getZoom();
  if(action.type==='fit'&&spots.length&&projection&&container&&zoom!==undefined){
   const next=fitMarkers(itemsRef.current(),{zoom,width:container.clientWidth,height:container.clientHeight,obstacles:mapObstacles(container,keySymbols(spots,selected,weights,nowMs)),snap:1,minZoom:6,maxZoom:12,selectedId:selected?.id,density});
   const center=projection.fromDivPixelToLatLng(new google.maps.Point(next.x,next.y))!;
   m.setZoom(next.zoom);m.setCenter(center);
  }
  const inspect=()=>{if(!selected||!projection||!container||zoom===undefined)return;
   const t=divTransform.current??readTransform(projection);if(!t)return;
   const points=[supportedPin(selected,'parking'),supportedPin(selected,'fishing')].filter(p=>!!p).map(p=>toDiv(mercFor(p.lat,p.lng),t));
   const spot=toDiv(mercFor(selected.lat,selected.lng),t);
   const next=fitAccess(itemsRef.current(),{id:selected.id,x:spot.x,y:spot.y},points,{zoom,width:container.clientWidth,height:container.clientHeight,obstacles:mapObstacles(container,keySymbols(spots,selected,weights,nowMs)),snap:1,minZoom:6,maxZoom:18,density});
   const center=projection.fromDivPixelToLatLng(new google.maps.Point(next.x,next.y))!;
   if(action.type==='access'){inspected.current={id:selected.id,center,zoom:next.zoom};recordInspectionFit(selected.id,[center.lat(),center.lng()],next.zoom)}
   m.setZoom(next.zoom);m.setCenter(center);
  };
  if(action.type==='access')inspect();
  // Google moves its overlays on its own frames after a resize, so the check waits for them.
  if(action.type==='reveal'&&container)requestAnimationFrame(()=>requestAnimationFrame(()=>{
   const left=inspected.current,now=m.getCenter(),view=overlay.current?.getProjection();
   if(!left||left.id!==selected?.id||left.zoom!==m.getZoom()||!now||!view)return;
   const from=view.fromLatLngToDivPixel(left.center)!,to=view.fromLatLngToDivPixel(now)!;
   if(Math.hypot(from.x-to.x,from.y-to.y)<=3&&selectedCovered(container)){inspect();settleSoon()}
  }));
  settleSoon();
  });
 },[ready,action.nonce]);
 return <>
  <div ref={el} tabIndex={-1} className="map-canvas google-map" aria-label="Google map of filtered fishing locations" onWheel={()=>{positioned.current=true}} onPointerDown={()=>{positioned.current=true}}/>
  {!ready&&!failed&&<div className="map-loading">Opening Google Maps…</div>}
  {ready&&<div className="google-map-zoom"><button aria-label="Zoom in" onClick={()=>{positioned.current=true;const m=map.current;if(m)m.setZoom((m.getZoom()??9)+1)}}>+</button><button aria-label="Zoom out" onClick={()=>{positioned.current=true;const m=map.current;if(m)m.setZoom(Math.max(6,(m.getZoom()??9)-1))}}>−</button></div>}
 </>;
}
