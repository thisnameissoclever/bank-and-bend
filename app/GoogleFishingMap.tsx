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

type Pin={element:HTMLButtonElement;setPosition:(point:google.maps.LatLngLiteral)=>void;setMap:(map:google.maps.Map|null)=>void;getMap:()=>unknown};
// OverlayView keeps score badges as accessible buttons without a separate map ID.
function createPin(map:google.maps.Map,point:google.maps.LatLngLiteral,className:string,title:string,onClick?:(event:MouseEvent)=>void,after?:HTMLElement,drawn?:()=>void):Pin{
 class MapPin extends google.maps.OverlayView{
  element=document.createElement('button');
  constructor(private point:google.maps.LatLngLiteral){
   super();this.element.type='button';this.element.className='google-pin '+className;
   this.element.title=title;this.element.setAttribute('aria-label',title);
   if(onClick)this.element.addEventListener('click',onClick);
   // Keep marker clicks separate while letting wheel and drag gestures reach the map.
   google.maps.OverlayView.preventMapHitsFrom(this.element);this.setMap(map);
  }
  onAdd(){this.getPanes()?.overlayMouseTarget.appendChild(this.element);this.follow()}
  // A +N button sits right after its leader, so it is next in the tab order.
  follow(){if(after?.isConnected&&this.element.isConnected&&after.nextElementSibling!==this.element)after.after(this.element)}
  draw(){this.follow();const p=this.getProjection()?.fromLatLngToDivPixel(new google.maps.LatLng(this.point));if(p){this.element.style.left=`${p.x}px`;this.element.style.top=`${p.y}px`;}drawn?.()}
  onRemove(){this.element.remove();drawn?.()}
  setPosition(point:google.maps.LatLngLiteral){this.point=point;this.draw()}
 }
 return new MapPin(point);
}
const latLng=([lat,lng]:[number,number])=>({lat,lng});
export default function GoogleFishingMap(props:FishingMapProps&{browserKey:string;onError:(message:string)=>void}){
 const {origin,spots,selected,onSelect,layer,action,journal,weights,browserKey,onError,stocking,stockingDay,nowMs,availabilityKey,sortChoice,filterChoice,density}=props;
 const el=useRef<HTMLDivElement>(null),map=useRef<google.maps.Map|null>(null);
 const markers=useRef(new Map<string,Pin>()),pins=useRef<{pin:Pin;point:google.maps.LatLngLiteral}[]>([]),groups=useRef<MarkerGroup[]>([]),location=useRef<Pin|null>(null),accuracy=useRef<google.maps.Circle|null>(null);
 const callback=useRef(onSelect),latest=useRef(props),saved=useRef<MapState>({}),lastSelection=useRef<string|null|undefined>(undefined),positioned=useRef(false);
 const counts=useRef(new Map<string,{pin:Pin;activate:(event:MouseEvent)=>void}>()),projector=useRef<google.maps.OverlayView|null>(null),grouper=useRef(createGrouper()),flags=useRef(createFlagMeasure());
 const drawnZoom=useRef<number|undefined>(undefined),zooming=useRef(false),counting=useRef(false),focusAfterZoom=useRef<string|null>(null),draw=useRef(()=>{});
 const itemsRef=useRef<(ids?:string[])=>MarkerItem[]>(()=>[]);
 const inspected=useRef<{id:string;center:google.maps.LatLng;zoom:number}|null>(null);
 // The canvas can change size in the same commit as a move, before Google has its new size. Such a move waits for the
 // resize observer, which runs before the next paint, so the map moves once.
 const size=useRef(''),waiting=useRef<(()=>void)[]>([]),sizeOf=(element:HTMLElement)=>element.clientWidth+'x'+element.clientHeight;
 const onceSized=(move:()=>void)=>{if(el.current&&sizeOf(el.current)!==size.current)waiting.current.push(move);else move()};
 // Google draws new overlays later than the change that made them, so each draw asks for the check too.
 const [settleSoon]=useState(()=>oncePerFrame(()=>{if(el.current)settleMarkers(el.current)},frame=>requestAnimationFrame(frame)));
 // Shows the selected spot's pins from zoom 12, and moves any that would cover its marker or each other.
 const showPins=()=>{
  const m=map.current,spot=latest.current.selected;if(!m)return;const show=pinsShown(m.getZoom()??0);
  for(const {pin} of pins.current)if(!!pin.getMap()!==show)pin.setMap(show?m:null);
  const projection=projector.current?.getProjection();if(!show||!spot||!projection)return;
  const pixel=(p:google.maps.LatLngLiteral)=>projection.fromLatLngToDivPixel(new google.maps.LatLng(p.lat,p.lng))!;
  const points=pins.current.map(p=>pixel(p.point));
  const items=new Map(itemsRef.current().map(i=>[i.id,i])),item=items.get(spot.id);
  const members=(id:string)=>groups.current.find(g=>g.id===id)?.memberIds.length??0;
  const others=groups.current.flatMap(g=>{const other=items.get(g.id);return g.id!==spot.id&&other?footprint(other,g.memberIds.length):[]});
  const places=placePins(item??null,item?footprint(item,members(spot.id)):[],points,others),base=item??pixel(spot);
  pins.current.forEach(({pin,point},i)=>{
   const {x,y,angle}=places[i];
   // A moved pin stays anchored to the spot, so it moves with the marker while the map zooms.
   pin.element.classList.toggle('moved',angle!==null);
   if(angle===null)pin.element.style.removeProperty('--pin-angle');else pin.element.style.setProperty('--pin-angle',`${Math.round(angle)}deg`);
   pin.element.style.transform=angle===null?'':`translate(calc(-50% + ${Math.round(x-base.x)}px),calc(-100% + ${Math.round(y-base.y)}px))`;
   pin.setPosition(angle===null?point:{lat:spot.lat,lng:spot.lng});
  });
 };
 const [projected,setProjected]=useState(false),[fontsLoaded,setFontsLoaded]=useState(false);
 useEffect(()=>{let cancelled=false;void document.fonts.ready.then(()=>{if(!cancelled){flags.current.clear();setFontsLoaded(true)}});return()=>{cancelled=true}},[]);
 callback.current=onSelect;latest.current=props;
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false);
 useEffect(()=>{const fit=props.inspectionFit;if(fit?.center&&fit.zoom!==undefined&&fit.id===selected?.id&&ready)inspected.current={id:fit.id,center:new google.maps.LatLng(...fit.center),zoom:fit.zoom}},[props.inspectionFit,selected?.id,ready]);
 useEffect(()=>{
  let cancelled=false;let observer:ResizeObserver|undefined;const listeners:google.maps.MapsEventListener[]=[];
  try{saved.current=props.initialView??readMapState(localStorage.getItem(MAP_STATE_KEY))}catch{}
  loadGoogleMaps(browserKey).then(async()=>{
   const {Map:GoogleMap}=await google.maps.importLibrary('maps') as google.maps.MapsLibrary;
   const {ColorScheme}=await google.maps.importLibrary('core') as google.maps.CoreLibrary;
   if(cancelled||!el.current)return;
   positioned.current=!!saved.current.center||!!latest.current.selected;
   const m=new GoogleMap(el.current,{
    center:latLng(saved.current.center||REGION_CENTER),zoom:saved.current.zoom??9,minZoom:6,
    mapTypeId:latest.current.layer==='satellite'?'hybrid':'roadmap',colorScheme:ColorScheme.DARK,
    mapTypeControl:false,streetViewControl:false,fullscreenControl:false,zoomControl:false,cameraControl:false,
    rotateControl:false,tilt:0,heading:0,gestureHandling:'greedy',clickableIcons:false,scaleControl:true,
   });
   map.current=m;
   // The map has no projection until an overlay is attached, so grouping starts on this one's first draw.
   class Projector extends google.maps.OverlayView{onAdd(){}draw(){setProjected(true)}onRemove(){}}
   projector.current=new Projector();projector.current.setMap(m);
   listeners.push(m.addListener('zoom_changed',()=>{zooming.current=true}),m.addListener('idle',()=>{
    zooming.current=false;counting.current=false;
    if(m.getZoom()!==drawnZoom.current)draw.current();
    showPins();settleSoon();
    const id=focusAfterZoom.current;focusAfterZoom.current=null;
    if(id)(markers.current.get(id)?.element.isConnected?markers.current.get(id)!.element:el.current)?.focus({preventScroll:true});
    const p=m.getCenter(),zoom=m.getZoom();if(!p||zoom===undefined)return;
    try{localStorage.setItem(MAP_STATE_KEY,JSON.stringify(mergeMapState(localStorage.getItem(MAP_STATE_KEY),{center:[Number(p.lat().toFixed(6)),Number(p.lng().toFixed(6))],zoom})))}catch{}
   }),m.addListener('dragstart',()=>{positioned.current=true}));
   size.current=sizeOf(el.current);
   observer=new ResizeObserver(()=>{
    google.maps.event.trigger(m,'resize');m.setOptions({scaleControl:el.current!.clientWidth>=NARROW_MAP});
    size.current=sizeOf(el.current!);waiting.current.splice(0).forEach(move=>move());settleSoon();
   });observer.observe(el.current);
   setReady(true);
  }).catch(error=>{if(!cancelled){setFailed(true);onError(error instanceof Error?error.message:'Google Maps could not load.')}});
  return()=>{cancelled=true;observer?.disconnect();listeners.forEach(l=>l.remove());markers.current.forEach(p=>p.setMap(null));markers.current.clear();counts.current.forEach(c=>c.pin.setMap(null));counts.current.clear();projector.current?.setMap(null);projector.current=null;pins.current.forEach(p=>p.pin.setMap(null));pins.current=[];location.current?.setMap(null);location.current=null;accuracy.current?.setMap(null);accuracy.current=null;map.current=null;};
 },[browserKey,onError]);
 useEffect(()=>{if(ready)map.current?.setMapTypeId(layer==='satellite'?'hybrid':'roadmap')},[ready,layer]);
 // Draws one pin for each group's leader, with +N beside it for the spots folded into it.
 draw.current=()=>{
  const m=map.current,projection=projector.current?.getProjection(),container=el.current;if(!ready||!m||!projection||!container)return;
  const zoom=m.getZoom();if(zoom===undefined)return;drawnZoom.current=zoom;
  const entries=new Map(spots.map(s=>[s.id,{s,score:overall(s,weights),visited:recordFor(s,journal).visited,stock:stocking&&stockingDay?stockingMarker(s.stocking,stocking,stockingDay):null}] as const));
  itemsRef.current=ids=>{const current=projector.current!.getProjection()!;return (ids?ids.map(id=>entries.get(id)!):[...entries.values()]).map(({s,stock})=>{const p=current.fromLatLngToDivPixel(new google.maps.LatLng(s.lat,s.lng))!;return {id:s.id,x:p.x,y:p.y,flag:stock?.flag,flagWidth:stock?flags.current.width(container,stock,s.id===selected?.id):0,paid:!!s.paidFishing,ring:ringReach(s.id===selected?.id,!availabilityFor(s,nowMs).active)}})};
  const items=itemsRef.current();
  groups.current=grouper.current(items,{zoom,selectedId:selected?.id??null,sort:sortChoice,weights:JSON.stringify(weights),filters:filterChoice,density});
  const itemById=new Map(items.map(i=>[i.id,i]));
  const leaders=new Set(groups.current.map(g=>g.id)),withCount=new Set(groups.current.filter(g=>g.memberIds.length).map(g=>g.id));
  for(const [id,p]of markers.current){if(!entries.has(id)){p.setMap(null);markers.current.delete(id)}else if(!leaders.has(id)&&p.getMap())p.setMap(null)}
  for(const [id,c]of counts.current)if(!withCount.has(id)){c.pin.setMap(null);counts.current.delete(id)}
  for(const {id,memberIds} of groups.current){
   const {s,score,visited,stock}=entries.get(id)!;
   const name=`${s.name}${s.paidFishing?', paid fishing':''}${availabilityFor(s,nowMs).active?'':' (unavailable)'}, fit ${formatScore(score)} out of 10${stock?', '+stock.label:''}`;
   let pin=markers.current.get(s.id);
   if(!pin){pin=createPin(m,{lat:s.lat,lng:s.lng},'fit-marker',name,()=>{if(!counting.current)callback.current(s.id)},undefined,settleSoon);markers.current.set(s.id,pin)}
   else{if(!pin.getMap())pin.setMap(m);pin.setPosition({lat:s.lat,lng:s.lng})}
   const button=pin.element;button.dataset.spot=s.id;button.title=name;button.setAttribute('aria-label',name);button.setAttribute('aria-pressed',String(s.id===selected?.id));
   button.className='google-pin fit-marker'+(stocking?' has-stocking':'')+(s.id===selected?.id?' is-selected':'')+(!availabilityFor(s,nowMs).active?' inactive-marker':'')+(score===null?' no-score':'');
   button.style.zIndex=s.id===selected?.id?'1000':'1';
   const badge=document.createElement('span');badge.style.setProperty('--score',color(score));badge.style.color=scoreInk(score);badge.textContent=formatScore(score);
   if(visited){const tick=document.createElement('i');tick.textContent='✓';badge.appendChild(tick)}button.replaceChildren(badge);
   if(s.paidFishing){const paid=document.createElement("b");paid.className="paid-marker";paid.textContent="$";paid.setAttribute("aria-hidden","true");button.appendChild(paid)}
   if(stock){const flag=document.createElement('b');flag.className='stocking-flag'+(stock.assumed?' assumed':'');flag.textContent=stock.flag;button.appendChild(flag)}
   const count=memberIds.length;if(!count)continue;
   const activate=(event:MouseEvent)=>{
    event.stopPropagation();if(zooming.current)return;
    const current=projector.current?.getProjection();if(!current)return;
    const next=groupView(itemsRef.current([id,...memberIds]),{zoom:m.getZoom()??zoom,width:container.clientWidth,height:container.clientHeight,obstacles:mapObstacles(container,keySymbols(latest.current.spots,latest.current.selected,latest.current.weights,latest.current.nowMs)),snap:1,minZoom:6,density:latest.current.density});
    const center=current.fromDivPixelToLatLng(new google.maps.Point(next.x,next.y))!;
    // detail is 0 when a keyboard or a screen reader activated the button.
    focusAfterZoom.current=event.detail===0?id:null;zooming.current=true;positioned.current=true;
    // The second tap of a double tap lands on a marker sliding past, so markers wait for the zoom to end.
    counting.current=true;
    const from=m.getZoom(),at=m.getCenter();
    m.setZoom(next.zoom);m.setCenter(center);
    // A clamped zoom can leave the map where it was, and then no idle follows to clear the flags.
    const now=m.getCenter(),same=(a?:number,b?:number)=>Math.abs((a??0)-(b??0))<1e-7;
    if(m.getZoom()===from&&same(now?.lat(),at?.lat())&&same(now?.lng(),at?.lng()))zooming.current=counting.current=false;
   };
   let entry=counts.current.get(id);
   if(!entry){
    const created={activate} as {pin:Pin;activate:(event:MouseEvent)=>void};
    created.pin=createPin(m,{lat:s.lat,lng:s.lng},'group-count','',event=>created.activate(event),button,settleSoon);
    created.pin.element.addEventListener('dblclick',event=>{event.stopPropagation();event.preventDefault()});
    counts.current.set(id,entry=created);
   }else{entry.activate=activate;entry.pin.setPosition({lat:s.lat,lng:s.lng})}
   const plus=entry.pin.element;plus.dataset.countFor=id;plus.removeAttribute('title');plus.setAttribute('aria-label',countLabel(count,s.name));
   plus.style.width=`${countWidth(count)}px`;plus.style.transform=`translate(${countOffset(itemById.get(id)!.flagWidth,itemById.get(id)!.ring)}px,-50%)`;plus.style.zIndex=s.id===selected?.id?'999':'0';
   const tab=document.createElement('span');tab.textContent='+'+count;plus.replaceChildren(tab);
   if(button.isConnected&&plus.isConnected&&button.nextElementSibling!==plus)button.after(plus);
  }
 };
 useEffect(()=>{draw.current();showPins();settleSoon()},[ready,projected,spots,selected?.id,journal,weights,stocking,stockingDay,availabilityKey,sortChoice,filterChoice,fontsLoaded,density]);
 useEffect(()=>{
  const m=map.current;if(!ready||!m)return;
  pins.current.forEach(p=>p.pin.setMap(null));pins.current=[];
  if(!selected){lastSelection.current=null;return;}
  for(const [kind,point]of [['P',supportedPin(selected,'parking')],['F',supportedPin(selected,'fishing')]] as const){
   if(!point)continue;const title=(kind==='P'?'Parking: ':'Fishing access: ')+point.label;
   const pin=createPin(m,point,'access-pin '+(kind==='P'?'parking':'fishing'),title,undefined,undefined,settleSoon);pin.element.style.zIndex='1200';
   const badge=document.createElement('b');badge.textContent=kind;pin.element.appendChild(badge);pins.current.push({pin,point:{lat:point.lat,lng:point.lng}});
  }
  showPins();
  if(shouldCenterSelection(selected.id,lastSelection.current,saved.current)){positioned.current=true;onceSized(()=>{m.setZoom(Math.max(m.getZoom()??9,11));m.panTo({lat:selected.lat,lng:selected.lng})})}
  settleSoon();
  lastSelection.current=selected.id;
 },[ready,selected]);
 useEffect(()=>{
  const m=map.current;if(!ready||!m)return;
  if(!origin){location.current?.setMap(null);location.current=null;accuracy.current?.setMap(null);accuracy.current=null;return;}
  const point={lat:origin.lat,lng:origin.lng};
  const title=origin?'Your location · accuracy about '+Math.round(origin.accuracy*3.28084)+' ft':'Regional overview';
  if(!location.current)location.current=createPin(m,point,'',title);
  const pin=location.current;pin.setPosition(point);pin.element.className='google-pin '+(origin?'current-location-pin':'home-pin');pin.element.title=title;pin.element.setAttribute('aria-label',title);pin.element.style.zIndex='1600';
  const dot=document.createElement('span');dot.textContent=origin?'':'⌂';pin.element.replaceChildren(dot);
  if(origin){
   if(!accuracy.current)accuracy.current=new google.maps.Circle({map:m,strokeColor:'#61b5ff',strokeWeight:1,fillColor:'#46a2ff',fillOpacity:.12,clickable:false});
   accuracy.current.setCenter(point);accuracy.current.setRadius(origin.accuracy);
   if(!positioned.current&&!latest.current.selected){positioned.current=true;m.setZoom(9);m.panTo(point)}
  }else{accuracy.current?.setMap(null);accuracy.current=null;}
 },[ready,origin]);
 useEffect(()=>{
  const m=map.current;if(!ready||!m||!action.nonce)return;
  positioned.current=true;
  onceSized(()=>{
  if(action.type==='home'){m.setZoom(11);m.panTo(origin?{lat:origin.lat,lng:origin.lng}:latLng(REGION_CENTER))}
  const projection=projector.current?.getProjection(),container=el.current,zoom=m.getZoom();
  if(action.type==='fit'&&spots.length&&projection&&container&&zoom!==undefined){
   const next=fitMarkers(itemsRef.current(),{zoom,width:container.clientWidth,height:container.clientHeight,obstacles:mapObstacles(container,keySymbols(spots,selected,weights,nowMs)),snap:1,minZoom:6,maxZoom:12,selectedId:selected?.id,density});
   const center=projection.fromDivPixelToLatLng(new google.maps.Point(next.x,next.y))!;
   m.setZoom(next.zoom);m.setCenter(center);
  }
  const inspect=()=>{if(!selected||!projection||!container||zoom===undefined)return;
   const pixel=(p:{lat:number;lng:number})=>projection.fromLatLngToDivPixel(new google.maps.LatLng(p.lat,p.lng))!;
   const points=[supportedPin(selected,'parking'),supportedPin(selected,'fishing')].filter(p=>!!p).map(pixel),spot=pixel(selected);
   const next=fitAccess(itemsRef.current(),{id:selected.id,x:spot.x,y:spot.y},points,{zoom,width:container.clientWidth,height:container.clientHeight,obstacles:mapObstacles(container,keySymbols(spots,selected,weights,nowMs)),snap:1,minZoom:6,maxZoom:18,density});
   const center=projection.fromDivPixelToLatLng(new google.maps.Point(next.x,next.y))!;
   if(action.type==='access'){inspected.current={id:selected.id,center,zoom:next.zoom};recordInspectionFit(selected.id,[center.lat(),center.lng()],next.zoom)}
   m.setZoom(next.zoom);m.setCenter(center);
  };
  if(action.type==='access')inspect();
  // Google moves its overlays on its own frames after a resize, so the check waits for them.
  if(action.type==='reveal'&&container)requestAnimationFrame(()=>requestAnimationFrame(()=>{
   const left=inspected.current,now=m.getCenter(),view=projector.current?.getProjection();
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
