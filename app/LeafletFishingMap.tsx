'use client';
import type {DisplayDensity} from '../lib/display-density';
import {stockingMarker,type StockingOptions} from '../lib/stocking-view';
import {useEffect,useRef,useState} from 'react';
import {X} from 'lucide-react';
import {createTileRecovery} from '../lib/tile-recovery';
import type * as Leaflet from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {Spot,Journal,REGION_CENTER,overall,color,scoreInk,recordFor,availabilityFor,supportedPin,ScoreWeights,formatScore} from '../lib/model';
import type {LocationFix} from '../lib/location-watch';
import {satelliteLayer} from '../lib/satellite-layer';
import {MAP_STATE_KEY,readMapState,mergeMapState,shouldCenterSelection,recordInspectionFit,type MapState,type InspectionCheckpoint} from '../lib/map-state';
import {createGrouper,countLabel,countOffset,countWidth,ringReach,fitAccess,fitMarkers,footprint,groupView,placePins,pinsShown,type MarkerGroup,type MarkerItem} from '../lib/marker-groups';
import {createFlagMeasure,keySymbols} from './FishingMap';
import {mapObstacles,selectedCovered,settleMarkers} from '../lib/map-overlay';
export default function FishingMap({origin,spots,selected,onSelect,layer,action,journal,weights,initialView,inspectionFit,stocking,stockingDay,nowMs,availabilityKey,sortChoice,filterChoice,density}:{origin:LocationFix|null;spots:Spot[];selected:Spot|null;onSelect:(id:string)=>void;layer:'map'|'satellite';action:{type:string;nonce:number};journal:Journal;weights:ScoreWeights;initialView?:MapState;inspectionFit?:InspectionCheckpoint|null;stocking?:StockingOptions;stockingDay?:string;nowMs?:number;availabilityKey?:string;sortChoice:string;filterChoice:string;density?:DisplayDensity}){
 const el=useRef<HTMLDivElement>(null),map=useRef<Leaflet.Map|null>(null),lib=useRef<typeof Leaflet|null>(null),markers=useRef<Leaflet.LayerGroup|null>(null),pins=useRef<Leaflet.LayerGroup|null>(null),tiles=useRef<Leaflet.GridLayer|null>(null),callback=useRef(onSelect),originMarker=useRef<Leaflet.Marker|null>(null),accuracyCircle=useRef<Leaflet.Circle|null>(null),initialLocationCentered=useRef(false);
 const savedView=useRef<MapState>({}),lastSelection=useRef<string|null|undefined>(undefined),selectedRef=useRef(selected);selectedRef.current=selected;
 const inspected=useRef<{id:string;center:Leaflet.LatLng;zoom:number}|null>(null);
 const latest=useRef({spots,selected,weights,nowMs,density});
 useEffect(()=>{latest.current={spots,selected,weights,nowMs,density}});
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false),[initFailed,setInitFailed]=useState(false),[retrying,setRetrying]=useState(false),[fallback,setFallback]=useState(false),[loading,setLoading]=useState(false);const retry=useRef(()=>{}),dismiss=useRef(()=>{});callback.current=onSelect;
 useEffect(()=>{if(inspectionFit?.center&&inspectionFit.zoom!==undefined&&inspectionFit.id===selected?.id&&lib.current)inspected.current={id:inspectionFit.id,center:lib.current.latLng(inspectionFit.center),zoom:inspectionFit.zoom}},[inspectionFit,selected?.id,ready]);
 const grouper=useRef(createGrouper()),flags=useRef(createFlagMeasure()),drawn=useRef(''),zooming=useRef(false),counting=useRef(false),focusAfterZoom=useRef<string|null>(null),draw=useRef(()=>{});
 // World pixels at a zoom, unrounded, so the grouping a fit predicts is the grouping drawn.
 const itemsRef=useRef<(ids?:string[])=>MarkerItem[]>(()=>[]);
 // The selected spot's pins, and what else is drawn, so a pin under the marker can hang clear of it.
 const accessPins=useRef<{kind:'P'|'F';marker:Leaflet.Marker;point:[number,number];placed:string}[]>([]),groups=useRef<MarkerGroup[]>([]);
 const showPins=()=>{
  const m=map.current,L=lib.current,layer=pins.current,spot=selectedRef.current;if(!m||!L||!layer)return;
  if(!pinsShown(m.getZoom())){layer.remove();return;}
  layer.addTo(m);if(!spot)return;
  const zoom=m.getZoom(),points=accessPins.current.map(p=>m.project(p.point,zoom));
  const items=new Map(itemsRef.current().map(i=>[i.id,i])),item=items.get(spot.id);
  const members=(id:string)=>groups.current.find(g=>g.id===id)?.memberIds.length??0;
  const others=groups.current.flatMap(g=>{const other=items.get(g.id);return g.id!==spot.id&&other?footprint(other,g.memberIds.length):[]});
  const places=placePins(item??null,item?footprint(item,members(spot.id)):[],points,others),base=item??m.project([spot.lat,spot.lng],zoom);
  accessPins.current.forEach((pin,i)=>{
   const {x,y,angle}=places[i],turn=angle===null?null:Math.round(angle);
   // A moved pin stays anchored to the spot, so it moves with the marker while the map zooms.
   const dx=turn===null?0:Math.round(x-base.x),dy=turn===null?0:Math.round(y-base.y),placed=turn===null?'':`${turn},${dx},${dy}`;
   if(placed===pin.placed)return;pin.placed=placed;
   const {kind}=pin;
   pin.marker.setLatLng(turn===null?pin.point:[spot.lat,spot.lng]);
   pin.marker.setIcon(L.divIcon({className:'access-pin '+(kind==='P'?'parking':'fishing')+(turn===null?'':' moved'),html:turn===null?`<b>${kind}</b>`:`<b style="--pin-angle:${turn}deg">${kind}</b>`,iconSize:[28,28],iconAnchor:[14-dx,28-dy],tooltipAnchor:turn===null?[0,0]:[dx,dy-14]}));
  });
 };
 const [fontsLoaded,setFontsLoaded]=useState(false);
 useEffect(()=>{let cancelled=false;void document.fonts.ready.then(()=>{if(!cancelled){flags.current.clear();setFontsLoaded(true)}});return()=>{cancelled=true}},[]);
 useEffect(()=>{let cancelled=false;let observer:ResizeObserver|undefined;try{savedView.current=initialView??readMapState(localStorage.getItem(MAP_STATE_KEY))}catch{}import('leaflet').then(L=>{if(cancelled||!el.current)return;lib.current=L;initialLocationCentered.current=!!savedView.current.center||!!selectedRef.current;const m=L.map(el.current,{zoomControl:false,minZoom:6,maxZoom:19,zoomSnap:.5}).setView(savedView.current.center||REGION_CENTER,savedView.current.zoom??9);map.current=m;const persist=()=>{const point=m.getCenter();const center:[number,number]=[Number(point.lat.toFixed(6)),Number((((point.lng+180)%360+360)%360-180).toFixed(6))];try{localStorage.setItem(MAP_STATE_KEY,JSON.stringify(mergeMapState(localStorage.getItem(MAP_STATE_KEY),{center,zoom:m.getZoom()})))}catch{}};m.on('moveend zoomend',persist);m.on('dragstart zoomstart',()=>{initialLocationCentered.current=true});m.on('zoomstart',()=>{zooming.current=true});const settled=()=>{zooming.current=false;counting.current=false;draw.current();showPins();settleMarkers(m.getContainer())};m.on('zoomend',()=>{settled();const id=focusAfterZoom.current;focusAfterZoom.current=null;if(id)(m.getContainer().querySelector<HTMLElement>(`[data-spot="${id}"]`)??m.getContainer()).focus({preventScroll:true})});// Dragging stops a flight without a zoomend. A resize or an arrow key fires moveend while the flight goes on,
// so wait two frames and settle only when the flight has drawn none and no zoom animation is running.
let frames=0;m.on('move',event=>{if((event as {flyTo?:boolean}).flyTo)frames++});
const interrupted=()=>{if(!zooming.current)return;const seen=frames;requestAnimationFrame(()=>requestAnimationFrame(()=>{if(cancelled||!zooming.current||frames!==seen||m.getPane('mapPane')!.classList.contains('leaflet-zoom-anim'))return;focusAfterZoom.current=null;settled()}))};m.on('dragstart moveend',interrupted);
// A two-finger tap stops a flight without firing either.
L.DomEvent.on(m.getContainer(),'touchend touchcancel',interrupted);L.control.zoom({position:'bottomright'}).addTo(m);L.control.scale({position:'bottomleft',imperial:true,metric:false}).addTo(m);markers.current=L.layerGroup().addTo(m);m.on('moveend zoomend resize',()=>requestAnimationFrame(()=>{if(!cancelled)settleMarkers(m.getContainer())}));pins.current=L.layerGroup();observer=new ResizeObserver(()=>m.invalidateSize());observer.observe(el.current);setReady(true)}).catch(()=>setInitFailed(true));return()=>{cancelled=true;observer?.disconnect();map.current?.remove();map.current=null}} ,[]);
 useEffect(()=>{
  if(!ready||!map.current||!lib.current)return;const L=lib.current,m=map.current;
  if(!origin){originMarker.current?.remove();originMarker.current=null;accuracyCircle.current?.remove();accuracyCircle.current=null;return;}
  const point:[number,number]=[origin.lat,origin.lng];
  const title=origin?'Your location · accuracy about '+Math.round(origin.accuracy*3.28084)+' ft':'Regional overview';
  const icon=L.divIcon({className:origin?'current-location-pin':'home-pin',html:origin?'<span></span>':'<span>⌂</span>',iconSize:[26,26],iconAnchor:[13,13]});
  if(originMarker.current){originMarker.current.setLatLng(point).setIcon(icon).setTooltipContent(title);const element=originMarker.current.getElement();if(element){element.title=title;element.setAttribute('aria-label',title)}}
  else originMarker.current=L.marker(point,{icon,title,alt:title,zIndexOffset:1600}).bindTooltip(title).addTo(m);
  if(origin){if(accuracyCircle.current)accuracyCircle.current.setLatLng(point).setRadius(origin.accuracy);else accuracyCircle.current=L.circle(point,{radius:origin.accuracy,color:'#61b5ff',weight:1,fillColor:'#46a2ff',fillOpacity:.12,interactive:false}).addTo(m);
   if(!initialLocationCentered.current&&!selectedRef.current){initialLocationCentered.current=true;m.flyTo(point,9)}
  }else{accuracyCircle.current?.remove();accuracyCircle.current=null}
 },[ready,origin]);
 useEffect(()=>{
  if(!ready||!map.current||!lib.current)return;
  tiles.current?.remove();setFailed(false);setRetrying(false);setFallback(false);setLoading(false);const recovery=createTileRecovery<HTMLElement>();let disposed=false;
  const update=()=>{if(disposed)return;const state=recovery.snapshot();if(!state.visible&&document.activeElement?.closest('.map-tile-status'))document.querySelector<HTMLElement>('.map-layer-control button.active')?.focus({preventScroll:true});setFailed(state.visible);setRetrying(state.retrying)};
  const satellite=layer==='satellite';
  // Keep React from replacing the interaction classes Leaflet adds to its root.
  el.current?.classList.toggle('map-topographic',!satellite);
  el.current?.classList.toggle('map-satellite',satellite);
  const next=satellite?satelliteLayer(lib.current,setFallback):lib.current.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',{
   maxZoom:19,maxNativeZoom:16,tileSize:256,updateWhenIdle:true,keepBuffer:1,
   attribution:'<a href="https://www.usgs.gov/programs/national-geospatial-program/national-map" target="_blank">USGS The National Map</a>'
  });
  tiles.current=next;
  retry.current=()=>{if(recovery.retry()){update();next.redraw()}};
  dismiss.current=()=>{recovery.dismiss();update()};
  next.on('loading',()=>{if(!disposed)setLoading(true)}).on('load',()=>{if(disposed)return;setLoading(false);const redraw=recovery.loaded();update();if(redraw)next.redraw()}).on('tileerror',event=>{if(!disposed){recovery.error(event.tile);update()}}).on('tileunload',event=>{if(!disposed){recovery.unload(event.tile);update()}}).addTo(map.current);
  return()=>{disposed=true;retry.current=()=>{};dismiss.current=()=>{};next.remove();next.off();if(tiles.current===next)tiles.current=null};
 },[ready,layer]);
 // Draws one marker for each group's leader, with +N beside it for the spots folded into it.
 draw.current=()=>{
  const m=map.current,L=lib.current,group=markers.current;if(!ready||!m||!L||!group)return;
  const entries=new Map(spots.map(s=>[s.id,{s,v:overall(s,weights),visited:recordFor(s,journal).visited,stock:stocking&&stockingDay?stockingMarker(s.stocking,stocking,stockingDay):null}] as const));
  itemsRef.current=ids=>(ids?ids.map(id=>entries.get(id)!):[...entries.values()]).map(({s,stock})=>{const p=m.project([s.lat,s.lng],m.getZoom());return {id:s.id,x:p.x,y:p.y,flag:stock?.flag,flagWidth:stock?flags.current.width(m.getContainer(),stock,s.id===selected?.id):0,paid:!!s.paidFishing,ring:ringReach(s.id===selected?.id,!availabilityFor(s,nowMs).active)}});
  const items=itemsRef.current();
  groups.current=grouper.current(items,{zoom:m.getZoom(),selectedId:selected?.id??null,sort:sortChoice,weights:JSON.stringify(weights),filters:filterChoice,density});
  const itemById=new Map(items.map(i=>[i.id,i]));
  const views=groups.current.map(({id,memberIds})=>{const {s,v,visited,stock}=entries.get(id)!;return {id,memberIds,name:s.name,point:[s.lat,s.lng] as [number,number],flagWidth:itemById.get(id)!.flagWidth,ring:itemById.get(id)!.ring,selected:s.id===selected?.id,
   className:'fit-marker '+(stocking?'has-stocking ':'')+(s.id===selected?.id?'is-selected':'')+(!availabilityFor(s,nowMs).active?' inactive-marker':'')+(v===null?' no-score':''),
   html:`<span style="--score:${color(v)};color:${scoreInk(v)}">${formatScore(v)}${visited?'<i>✓</i>':''}</span>${s.paidFishing?'<b class="paid-marker" aria-hidden="true">$</b>':''}${stock?'<b class="stocking-flag'+(stock.assumed?' assumed':'')+'">'+stock.flag+'</b>':''}`,
   title:s.name+(s.paidFishing?", paid fishing":"")+(!availabilityFor(s,nowMs).active?' (unavailable)':'')+', fit '+(v??'unknown')+' out of 10'+(stock?', '+stock.label:'')}});
  // Unchanged markers stay in the page, so keyboard focus stays on them.
  const signature=JSON.stringify(views);if(signature===drawn.current)return;drawn.current=signature;
  group.clearLayers();
  for(const view of views){
   const zIndexOffset=view.selected?1000:0;
   const marker=L.marker(view.point,{icon:L.divIcon({className:view.className,html:view.html,iconSize:[42,42],iconAnchor:[21,21]}),title:view.title,alt:view.name,zIndexOffset});
   const tip=document.createElement('span');tip.textContent=view.name;marker.bindTooltip(tip,{direction:'top',offset:[0,-18]}).on('click',()=>{if(!counting.current)callback.current(view.id)}).addTo(group);
   marker.getElement()!.dataset.spot=view.id;
   const count=view.memberIds.length;if(!count)continue;
   // A separate marker, because a button cannot sit inside the leader's button.
   const button=document.createElement('button');button.type='button';button.className='group-count';button.dataset.countFor=view.id;button.setAttribute('aria-label',countLabel(count,view.name));
   const tab=document.createElement('span');tab.textContent='+'+count;button.appendChild(tab);
   button.addEventListener('click',event=>{
    event.stopPropagation();if(zooming.current)return;
    const size=m.getSize();
    const next=groupView(itemsRef.current([view.id,...view.memberIds]),{zoom:m.getZoom(),width:size.x,height:size.y,obstacles:mapObstacles(m.getContainer(),keySymbols(latest.current.spots,latest.current.selected,latest.current.weights,latest.current.nowMs)),snap:.5,minZoom:m.getMinZoom(),density:latest.current.density});
    // detail is 0 when a keyboard or a screen reader activated the button.
    focusAfterZoom.current=event.detail===0?view.id:null;zooming.current=true;
    // The second tap of a double tap lands on a marker sliding past, so markers wait for the zoom to end.
    counting.current=true;
    m.setView(m.unproject([next.x,next.y],m.getZoom()),next.zoom);
   });
   button.addEventListener('dblclick',event=>{event.stopPropagation();event.preventDefault()});
   L.marker(view.point,{icon:L.divIcon({className:'group-count-marker',html:button,iconSize:[countWidth(count),44],iconAnchor:[-countOffset(view.flagWidth,view.ring),22]}),keyboard:false,zIndexOffset:zIndexOffset-1}).addTo(group);
  }
 };
 useEffect(()=>{draw.current();showPins();if(map.current)settleMarkers(map.current.getContainer())},[spots,selected?.id,ready,journal,weights,stocking,stockingDay,availabilityKey,sortChoice,filterChoice,fontsLoaded,density]);
 useEffect(()=>{if(!ready||!map.current||!lib.current||!pins.current)return;pins.current.clearLayers();accessPins.current=[];if(!selected){lastSelection.current=null;settleMarkers(map.current!.getContainer());return;}const L=lib.current;for(const [kind,p] of [['P',supportedPin(selected,'parking')],['F',supportedPin(selected,'fishing')]] as const){if(!p)continue;const title=(kind==='P'?'Parking: ':'Fishing access: ')+p.label;const marker=L.marker([p.lat,p.lng],{icon:L.divIcon({className:'access-pin '+(kind==='P'?'parking':'fishing'),html:`<b>${kind}</b>`,iconSize:[28,28],iconAnchor:[14,28]}),title,zIndexOffset:1200}).bindTooltip(title).addTo(pins.current);accessPins.current.push({kind,marker,point:[p.lat,p.lng],placed:''})}if(shouldCenterSelection(selected.id,lastSelection.current,savedView.current)){initialLocationCentered.current=true;map.current.invalidateSize({animate:false});map.current.flyTo([selected.lat,selected.lng],Math.max(map.current.getZoom(),11),{duration:.45});}lastSelection.current=selected.id;showPins();settleMarkers(map.current.getContainer());},[selected,ready]);
 useEffect(()=>{if(!ready||!map.current||!lib.current)return;const m=map.current;m.invalidateSize({animate:false});if(action.type==='home')m.flyTo(origin?[origin.lat,origin.lng]:REGION_CENTER,11);if(action.type==='fit'&&spots.length){const size=m.getSize(),next=fitMarkers(itemsRef.current(),{zoom:m.getZoom(),width:size.x,height:size.y,obstacles:mapObstacles(m.getContainer(),keySymbols(spots,selected,weights,nowMs)),snap:.5,minZoom:m.getMinZoom(),maxZoom:12,selectedId:selected?.id,density});m.setView(m.unproject([next.x,next.y],m.getZoom()),next.zoom)}const left=inspected.current,untouched=!!left&&left.id===selected?.id&&left.zoom===m.getZoom()&&m.project(left.center,left.zoom).distanceTo(m.project(m.getCenter(),left.zoom))<=3;if((action.type==='access'||action.type==='reveal'&&untouched&&selectedCovered(m.getContainer()))&&selected){const zoom=m.getZoom(),size=m.getSize(),pts=[supportedPin(selected,'parking'),supportedPin(selected,'fishing')].filter(p=>!!p).map(p=>m.project([p.lat,p.lng],zoom));const next=fitAccess(itemsRef.current(),{id:selected.id,...m.project([selected.lat,selected.lng],zoom)},pts,{zoom,width:size.x,height:size.y,obstacles:mapObstacles(m.getContainer(),keySymbols(spots,selected,weights,nowMs)),snap:.5,minZoom:m.getMinZoom(),maxZoom:18,density});const center=m.unproject([next.x,next.y],zoom);if(action.type==='access'){inspected.current={id:selected.id,center,zoom:next.zoom};recordInspectionFit(selected.id,[center.lat,center.lng],next.zoom)}m.setView(center,next.zoom)}},[action.nonce,ready]);
 return <><div ref={el} className="map-canvas" aria-label="Interactive map of filtered fishing locations"/>{!ready&&!initFailed&&<div className="map-loading">Opening the map…</div>}{initFailed?<div className="map-error" role="status">Some map tiles are unavailable. Try the other map layer.</div>:failed?<div className="map-tile-status"><span role="status">Missing map imagery</span><button type="button" disabled={retrying} onClick={()=>retry.current()}>{retrying?'Retrying…':'Retry'}</button><button type="button" aria-label="Dismiss" onClick={()=>dismiss.current()}><X size={16}/></button></div>:fallback?<div className="map-error" role="status">Detailed imagery unavailable here. Showing overview imagery.</div>:loading&&<div className="map-error" role="status">Loading {layer==='satellite'?'imagery':'map'}…</div>}</>;
}
