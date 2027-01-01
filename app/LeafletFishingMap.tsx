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
import {createGrouper,countLabel,countOffset,countWidth,ringReach,fitAccess,fitMarkers,footprint,groupView,oncePerFrame,placePins,pinsShown,type MarkerGroup,type MarkerItem} from '../lib/marker-groups';
import {createFlagMeasure,keySymbols} from './FishingMap';
import {mapObstacles,selectedCovered,settleMarkers} from '../lib/map-overlay';

const VIEW_BUFFER=256;
const RECULL_DISTANCE=128;

type LeaderRecord={marker:Leaflet.Marker;sig:string;lat:number;lng:number;zIndexOffset:number};
type CountRecord={marker:Leaflet.Marker;button:HTMLButtonElement;span:HTMLSpanElement;sig:string;lat:number;lng:number;zIndexOffset:number;activate:(event:MouseEvent)=>void};
type DrawState={
 entries:Map<string,{
  s:Spot;
  v:number|null;
  visited:boolean;
  active:boolean;
  stock:ReturnType<typeof stockingMarker>|null;
  flagWidth:number;
  ring:number;
  x:number;
  y:number;
 }>;
 groups:MarkerGroup[];
 memberCount:Map<string,number>;
 zoom:number;
};

export default function FishingMap({origin,spots,selected,onSelect,layer,action,journal,weights,initialView,inspectionFit,stocking,stockingDay,nowMs,availabilityKey,sortChoice,filterChoice,density}:{origin:LocationFix|null;spots:Spot[];selected:Spot|null;onSelect:(id:string)=>void;layer:'map'|'satellite';action:{type:string;nonce:number};journal:Journal;weights:ScoreWeights;initialView?:MapState;inspectionFit?:InspectionCheckpoint|null;stocking?:StockingOptions;stockingDay?:string;nowMs?:number;availabilityKey?:string;sortChoice:string;filterChoice:string;density?:DisplayDensity}){
 const el=useRef<HTMLDivElement>(null),map=useRef<Leaflet.Map|null>(null),lib=useRef<typeof Leaflet|null>(null),markers=useRef<Leaflet.LayerGroup|null>(null),pins=useRef<Leaflet.LayerGroup|null>(null),tiles=useRef<Leaflet.GridLayer|null>(null),callback=useRef(onSelect),originMarker=useRef<Leaflet.Marker|null>(null),accuracyCircle=useRef<Leaflet.Circle|null>(null),initialLocationCentered=useRef(false);
 const savedView=useRef<MapState>({}),lastSelection=useRef<string|null|undefined>(undefined),selectedRef=useRef(selected);selectedRef.current=selected;
 const inspected=useRef<{id:string;center:Leaflet.LatLng;zoom:number}|null>(null);
 const latest=useRef({spots,selected,weights,nowMs,density});
 useEffect(()=>{latest.current={spots,selected,weights,nowMs,density}});
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false),[initFailed,setInitFailed]=useState(false),[retrying,setRetrying]=useState(false),[fallback,setFallback]=useState(false),[loading,setLoading]=useState(false);const retry=useRef(()=>{}),dismiss=useRef(()=>{});callback.current=onSelect;
 useEffect(()=>{if(inspectionFit?.center&&inspectionFit.zoom!==undefined&&inspectionFit.id===selected?.id&&lib.current)inspected.current={id:inspectionFit.id,center:lib.current.latLng(inspectionFit.center),zoom:inspectionFit.zoom}},[inspectionFit,selected?.id,ready]);
 const grouper=useRef(createGrouper()),flags=useRef(createFlagMeasure()),zooming=useRef(false),counting=useRef(false),focusAfterZoom=useRef<string|null>(null),draw=useRef(()=>{}),syncVisible=useRef((_force?:boolean)=>{});
 const lastCullCenter=useRef<{x:number;y:number;zoom:number}|null>(null);
 const leaderPool=useRef(new Map<string,LeaderRecord>()),countPool=useRef(new Map<string,CountRecord>());
 const drawState=useRef<DrawState>({entries:new Map(),groups:[],memberCount:new Map(),zoom:0});
 // World pixels at a zoom, unrounded, so the grouping a fit predicts is the grouping drawn.
 const itemsRef=useRef<(ids?:string[])=>MarkerItem[]>(()=>[]);
 const accessPins=useRef<{kind:'P'|'F';marker:Leaflet.Marker;point:[number,number];placed:string}[]>([]),groups=useRef<MarkerGroup[]>([]);
 const [settleSoon]=useState(()=>oncePerFrame(()=>{const m=map.current;if(m)settleMarkers(m.getContainer());},frame=>requestAnimationFrame(frame)));
 const [checkPanSoon]=useState(()=>oncePerFrame(()=>{syncVisible.current(false);},frame=>requestAnimationFrame(frame)));

 const showPins=()=>{
  const m=map.current,L=lib.current,pinLayer=pins.current,spot=selectedRef.current;if(!m||!L||!pinLayer)return;
  if(!pinsShown(m.getZoom())){pinLayer.remove();return;}
  pinLayer.addTo(m);if(!spot)return;
  const zoom=m.getZoom(),points=accessPins.current.map(p=>m.project(p.point,zoom));
  const state=drawState.current;
  const scale=state.zoom===zoom?1:2**(zoom-state.zoom);
  const spotEntry=state.entries.get(spot.id);
  const item:MarkerItem|null=spotEntry?{id:spot.id,x:spotEntry.x*scale,y:spotEntry.y*scale,flagWidth:spotEntry.flagWidth,paid:!!spotEntry.s.paidFishing,ring:spotEntry.ring}:null;
  const ownFootprint=item?footprint(item,state.memberCount.get(spot.id)??0):[];
  const reach=196;
  const others:ReturnType<typeof footprint>=[];
  for(let i=0;i<groups.current.length;i++){
   const g=groups.current[i];
   if(g.id===spot.id)continue;
   const other=state.entries.get(g.id);
   if(!other)continue;
   const ox=other.x*scale,oy=other.y*scale;
   if(!points.some(pt=>Math.abs(ox-pt.x)<reach+other.flagWidth+40&&Math.abs(oy-pt.y)<reach+60))continue;
   others.push(...footprint({id:g.id,x:ox,y:oy,flagWidth:other.flagWidth,paid:!!other.s.paidFishing,ring:other.ring},g.memberIds.length));
  }
  const places=placePins(item,ownFootprint,points,others),base=item??m.project([spot.lat,spot.lng],zoom);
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

 useEffect(()=>{
  let cancelled=false;let observer:ResizeObserver|undefined;
  try{savedView.current=initialView??readMapState(localStorage.getItem(MAP_STATE_KEY))}catch{}
  import('leaflet').then(L=>{
   if(cancelled||!el.current)return;
   lib.current=L;
   initialLocationCentered.current=!!savedView.current.center||!!selectedRef.current;
   const m=L.map(el.current,{zoomControl:false,minZoom:6,maxZoom:19,zoomSnap:.5}).setView(savedView.current.center||REGION_CENTER,savedView.current.zoom??9);
   map.current=m;
   const persist=()=>{const point=m.getCenter();const center:[number,number]=[Number(point.lat.toFixed(6)),Number((((point.lng+180)%360+360)%360-180).toFixed(6))];try{localStorage.setItem(MAP_STATE_KEY,JSON.stringify(mergeMapState(localStorage.getItem(MAP_STATE_KEY),{center,zoom:m.getZoom()})))}catch{}};
   m.on('move',()=>{if(!zooming.current)checkPanSoon();});
   m.on('moveend',()=>{persist();if(!zooming.current){syncVisible.current(true);settleSoon();}});
   m.on('dragstart zoomstart',()=>{initialLocationCentered.current=true});
   m.on('zoomstart',()=>{zooming.current=true});
   const settled=()=>{zooming.current=false;counting.current=false;draw.current();showPins();settleSoon();};
   m.on('zoomend',()=>{settled();const id=focusAfterZoom.current;focusAfterZoom.current=null;if(id)(m.getContainer().querySelector<HTMLElement>(`[data-spot="${id}"]`)??m.getContainer()).focus({preventScroll:true});});
   // Dragging stops a flight without a zoomend. A resize or an arrow key fires moveend while the flight goes on,
   // so wait two frames and settle only when the flight has drawn none and no zoom animation is running.
   let frames=0;m.on('move',event=>{if((event as {flyTo?:boolean}).flyTo)frames++});
   const interrupted=()=>{if(!zooming.current)return;const seen=frames;requestAnimationFrame(()=>requestAnimationFrame(()=>{if(cancelled||!zooming.current||frames!==seen||m.getPane('mapPane')!.classList.contains('leaflet-zoom-anim'))return;focusAfterZoom.current=null;settled()}))};
   m.on('dragstart moveend',interrupted);
   L.DomEvent.on(m.getContainer(),'touchend touchcancel',interrupted);
   L.control.zoom({position:'bottomright'}).addTo(m);
   L.control.scale({position:'bottomleft',imperial:true,metric:false}).addTo(m);
   markers.current=L.layerGroup().addTo(m);
   m.on('resize',settleSoon);
   pins.current=L.layerGroup();
   observer=new ResizeObserver(()=>m.invalidateSize());observer.observe(el.current);
   setReady(true);
  }).catch(()=>setInitFailed(true));
  return()=>{
   cancelled=true;observer?.disconnect();
   leaderPool.current.clear();countPool.current.clear();
   map.current?.remove();map.current=null;
  };
 },[settleSoon]);

 useEffect(()=>{
  if(!ready||!map.current||!lib.current)return;const L=lib.current,m=map.current;
  if(!origin){originMarker.current?.remove();originMarker.current=null;accuracyCircle.current?.remove();accuracyCircle.current=null;return;}
  const point:[number,number]=[origin.lat,origin.lng];
  const title=origin?'Your location · accuracy about '+Math.round(origin.accuracy*3.28084)+' ft':'Regional overview';
  const icon=L.divIcon({className:origin?'current-location-pin':'home-pin',html:origin?'<span></span>':'<span>\u2302</span>',iconSize:[26,26],iconAnchor:[13,13]});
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

 syncVisible.current=(force=false)=>{
  const m=map.current,L=lib.current,groupLayer=markers.current;
  if(!ready||!m||!L||!groupLayer)return;
  const state=drawState.current;
  const zoom=m.getZoom();
  const size=m.getSize();
  const centerPx=m.project(m.getCenter(),zoom);
  if(!force&&lastCullCenter.current&&lastCullCenter.current.zoom===zoom&&Math.hypot(centerPx.x-lastCullCenter.current.x,centerPx.y-lastCullCenter.current.y)<RECULL_DISTANCE)return;
  lastCullCenter.current={x:centerPx.x,y:centerPx.y,zoom};
  const scale=state.zoom===zoom?1:2**(zoom-state.zoom);
  const minX=centerPx.x-size.x/2-VIEW_BUFFER;
  const maxX=centerPx.x+size.x/2+VIEW_BUFFER;
  const minY=centerPx.y-size.y/2-VIEW_BUFFER;
  const maxY=centerPx.y+size.y/2+VIEW_BUFFER;
  const selectedId=selectedRef.current?.id??null;
  const focused=document.activeElement;
  const wantedLeaders=new Set<string>();
  const wantedCounts=new Set<string>();

  for(let i=0;i<state.groups.length;i++){
   const g=state.groups[i];
   const info=state.entries.get(g.id);
   if(!info)continue;
   const x=info.x*scale,y=info.y*scale;
   const count=g.memberIds.length;
   const left=x-(info.s.paidFishing?26:21);
   const right=x+(count?countOffset(info.flagWidth,info.ring)+countWidth(count):info.flagWidth?14+info.flagWidth:21);
   const top=y-(info.s.paidFishing?26:21);
   const bottom=y+(count?22:21);
   const keep=g.id===selectedId||g.id===focusAfterZoom.current||(right>=minX&&left<=maxX&&bottom>=minY&&top<=maxY);
   const existingLeader=leaderPool.current.get(g.id);
   const existingCount=countPool.current.get(g.id);
   const leaderFocused=!!existingLeader&&existingLeader.marker.getElement()===focused;
   const countFocused=!!existingCount&&existingCount.button===focused;
   if(keep||leaderFocused||countFocused){
    wantedLeaders.add(g.id);
    if(count)wantedCounts.add(g.id);
   }
  }

  for(const [id,rec] of leaderPool.current){
   if(!state.entries.has(id)){if(groupLayer.hasLayer(rec.marker))groupLayer.removeLayer(rec.marker);leaderPool.current.delete(id);}
   else if(!wantedLeaders.has(id)&&groupLayer.hasLayer(rec.marker))groupLayer.removeLayer(rec.marker);
  }
  for(const [id,rec] of countPool.current){
   if(!state.entries.has(id)||!state.memberCount.get(id)){if(groupLayer.hasLayer(rec.marker))groupLayer.removeLayer(rec.marker);countPool.current.delete(id);}
   else if(!wantedCounts.has(id)&&groupLayer.hasLayer(rec.marker))groupLayer.removeLayer(rec.marker);
  }

  for(let i=0;i<state.groups.length;i++){
   const {id,memberIds}=state.groups[i];
   if(!wantedLeaders.has(id))continue;
   const info=state.entries.get(id)!;
   const {s,v,visited,active,stock,flagWidth,ring}=info;
   const isSelected=s.id===selectedId;
   const className='fit-marker '+(stocking?'has-stocking ':'')+(isSelected?'is-selected':'')+(!active?' inactive-marker':'')+(v===null?' no-score':'');
   const html=`<span style="--score:${color(v)};color:${scoreInk(v)}">${formatScore(v)}${visited?'\u200b<i>\u2713</i>':''}</span>${s.paidFishing?'<b class="paid-marker" aria-hidden="true">$</b>':''}${stock?'<b class="stocking-flag'+(stock.assumed?' assumed':'')+'">'+stock.flag+'</b>':''}`;
   const title=s.name+(s.paidFishing?', paid fishing':'')+(!active?' (unavailable)':'')+', fit '+(v??'unknown')+' out of 10'+(stock?', '+stock.label:'');
   const zIndexOffset=isSelected?1000:0;
   const sig=`${className}|${html}|${title}|${zIndexOffset}`;

   let rec=leaderPool.current.get(id);
   if(!rec){
    const icon=L.divIcon({className,html,iconSize:[42,42],iconAnchor:[21,21]});
    const marker=L.marker([s.lat,s.lng],{icon,title,alt:s.name,zIndexOffset});
    const tip=document.createElement('span');tip.textContent=s.name;
    marker.bindTooltip(tip,{direction:'top',offset:[0,-18]}).on('click',()=>{if(!counting.current)callback.current(id);});
    marker.addTo(groupLayer);
    marker.getElement()!.dataset.spot=id;
    rec={marker,sig,lat:s.lat,lng:s.lng,zIndexOffset};
    leaderPool.current.set(id,rec);
   }else{
    if(!groupLayer.hasLayer(rec.marker)){
     rec.marker.addTo(groupLayer);
     const elNode=rec.marker.getElement();
     if(elNode){elNode.dataset.spot=id;elNode.title=title;elNode.setAttribute('aria-label',s.name);}
    }
    if(rec.lat!==s.lat||rec.lng!==s.lng){rec.lat=s.lat;rec.lng=s.lng;rec.marker.setLatLng([s.lat,s.lng]);}
    if(rec.zIndexOffset!==zIndexOffset){rec.zIndexOffset=zIndexOffset;rec.marker.setZIndexOffset(zIndexOffset);}
    if(rec.sig!==sig){
     rec.sig=sig;
     rec.marker.options.title=title;
     rec.marker.options.alt=s.name;
     rec.marker.setIcon(L.divIcon({className,html,iconSize:[42,42],iconAnchor:[21,21]}));
     const elNode=rec.marker.getElement();
     if(elNode){elNode.dataset.spot=id;elNode.title=title;elNode.setAttribute('aria-label',s.name);}
    }
   }

   const count=memberIds.length;
   if(!count||!wantedCounts.has(id))continue;
   const activate=(event:MouseEvent)=>{
    event.stopPropagation();if(zooming.current)return;
    const mapSize=m.getSize();
    const next=groupView(itemsRef.current([id,...memberIds]),{zoom:m.getZoom(),width:mapSize.x,height:mapSize.y,obstacles:mapObstacles(m.getContainer(),keySymbols(latest.current.spots,latest.current.selected,latest.current.weights,latest.current.nowMs)),snap:.5,minZoom:m.getMinZoom(),density:latest.current.density});
    focusAfterZoom.current=event.detail===0?id:null;zooming.current=true;
    counting.current=true;
    m.setView(m.unproject([next.x,next.y],m.getZoom()),next.zoom);
   };
   const countZ=zIndexOffset-1;
   const countSig=`${count}|${s.name}|${flagWidth}|${ring}|${countZ}`;
   let crec=countPool.current.get(id);
   if(!crec){
    const button=document.createElement('button');
    button.type='button';button.className='group-count';button.dataset.countFor=id;
    button.setAttribute('aria-label',countLabel(count,s.name));
    const span=document.createElement('span');span.textContent='+'+count;button.appendChild(span);
    const created={activate} as CountRecord;
    button.addEventListener('click',event=>created.activate(event));
    button.addEventListener('dblclick',event=>{event.stopPropagation();event.preventDefault();});
    const marker=L.marker([s.lat,s.lng],{icon:L.divIcon({className:'group-count-marker',html:button,iconSize:[countWidth(count),44],iconAnchor:[-countOffset(flagWidth,ring),22]}),keyboard:false,zIndexOffset:countZ}).addTo(groupLayer);
    created.marker=marker;created.button=button;created.span=span;created.sig=countSig;created.lat=s.lat;created.lng=s.lng;created.zIndexOffset=countZ;
    countPool.current.set(id,crec=created);
   }else{
    crec.activate=activate;
    if(!groupLayer.hasLayer(crec.marker))crec.marker.addTo(groupLayer);
    if(crec.lat!==s.lat||crec.lng!==s.lng){crec.lat=s.lat;crec.lng=s.lng;crec.marker.setLatLng([s.lat,s.lng]);}
    if(crec.zIndexOffset!==countZ){crec.zIndexOffset=countZ;crec.marker.setZIndexOffset(countZ);}
    if(crec.sig!==countSig){
     crec.sig=countSig;
     crec.span.textContent='+'+count;
     crec.button.setAttribute('aria-label',countLabel(count,s.name));
     crec.marker.setIcon(L.divIcon({className:'group-count-marker',html:crec.button,iconSize:[countWidth(count),44],iconAnchor:[-countOffset(flagWidth,ring),22]}));
    }
   }
  }
 };

 // Computes full-catalog groups and updates only the buffered viewport markers in place.
 draw.current=()=>{
  const m=map.current,L=lib.current,group=markers.current;if(!ready||!m||!L||!group)return;
  const zoom=m.getZoom();
  const entries=new Map<string,DrawState['entries'] extends Map<string,infer V>?V:never>();
  const items:MarkerItem[]=new Array(spots.length);
  const selectedId=selected?.id??null;
  const container=m.getContainer();
  for(let i=0;i<spots.length;i++){
   const s=spots[i];
   const v=overall(s,weights,stockingDay);
   const visited=recordFor(s,journal).visited;
   const active=availabilityFor(s,nowMs).active;
   const stock=stocking&&stockingDay?stockingMarker(s.stocking,stocking,stockingDay):null;
   const flagWidth=stock?flags.current.width(container,stock,s.id===selectedId):0;
   const ring=ringReach(s.id===selectedId,!active);
   const p=m.project([s.lat,s.lng],zoom);
   entries.set(s.id,{s,v,visited,active,stock,flagWidth,ring,x:p.x,y:p.y});
   items[i]={id:s.id,x:p.x,y:p.y,flag:stock?.flag,flagWidth,paid:!!s.paidFishing,ring};
  }
  itemsRef.current=ids=>{
   const z=m.getZoom();
   const scale=z===zoom?1:2**(z-zoom);
   if(!ids)return [...entries.values()].map(({s,stock,flagWidth,ring,x,y})=>({id:s.id,x:x*scale,y:y*scale,flag:stock?.flag,flagWidth,paid:!!s.paidFishing,ring}));
   return ids.map(id=>{const e=entries.get(id)!;return {id:e.s.id,x:e.x*scale,y:e.y*scale,flag:e.stock?.flag,flagWidth:e.flagWidth,paid:!!e.s.paidFishing,ring:e.ring};});
  };
  groups.current=grouper.current(items,{zoom,selectedId,sort:sortChoice,weights:JSON.stringify(weights),filters:filterChoice,density});
  const memberCount=new Map<string,number>();
  for(let i=0;i<groups.current.length;i++)memberCount.set(groups.current[i].id,groups.current[i].memberIds.length);
  drawState.current={entries,groups:groups.current,memberCount,zoom};
  syncVisible.current(true);
 };

 useEffect(()=>{draw.current();showPins();settleSoon()},[spots,selected?.id,ready,journal,weights,stocking,stockingDay,availabilityKey,sortChoice,filterChoice,fontsLoaded,density,settleSoon]);
 useEffect(()=>{if(!ready||!map.current||!lib.current||!pins.current)return;pins.current.clearLayers();accessPins.current=[];if(!selected){lastSelection.current=null;settleSoon();return;}const L=lib.current;for(const [kind,p] of [['P',supportedPin(selected,'parking')],['F',supportedPin(selected,'fishing')]] as const){if(!p)continue;const title=(kind==='P'?'Parking: ':'Fishing access: ')+p.label;const marker=L.marker([p.lat,p.lng],{icon:L.divIcon({className:'access-pin '+(kind==='P'?'parking':'fishing'),html:`<b>${kind}</b>`,iconSize:[28,28],iconAnchor:[14,28]}),title,zIndexOffset:1200}).bindTooltip(title).addTo(pins.current);accessPins.current.push({kind,marker,point:[p.lat,p.lng],placed:''})}if(shouldCenterSelection(selected.id,lastSelection.current,savedView.current)){initialLocationCentered.current=true;map.current.invalidateSize({animate:false});map.current.flyTo([selected.lat,selected.lng],Math.max(map.current.getZoom(),11),{duration:.45});}lastSelection.current=selected.id;showPins();settleSoon();},[selected,ready,settleSoon]);
 useEffect(()=>{if(!ready||!map.current||!lib.current)return;const m=map.current;m.invalidateSize({animate:false});if(action.type==='home')m.flyTo(origin?[origin.lat,origin.lng]:REGION_CENTER,11);if(action.type==='fit'&&spots.length){const size=m.getSize(),next=fitMarkers(itemsRef.current(),{zoom:m.getZoom(),width:size.x,height:size.y,obstacles:mapObstacles(m.getContainer(),keySymbols(spots,selected,weights,nowMs)),snap:.5,minZoom:m.getMinZoom(),maxZoom:12,selectedId:selected?.id,density});m.setView(m.unproject([next.x,next.y],m.getZoom()),next.zoom)}const left=inspected.current,untouched=!!left&&left.id===selected?.id&&left.zoom===m.getZoom()&&m.project(left.center,left.zoom).distanceTo(m.project(m.getCenter(),left.zoom))<=3;if((action.type==='access'||action.type==='reveal'&&untouched&&selectedCovered(m.getContainer()))&&selected){const zoom=m.getZoom(),size=m.getSize(),pts=[supportedPin(selected,'parking'),supportedPin(selected,'fishing')].filter(p=>!!p).map(p=>m.project([p.lat,p.lng],zoom));const next=fitAccess(itemsRef.current(),{id:selected.id,...m.project([selected.lat,selected.lng],zoom)},pts,{zoom,width:size.x,height:size.y,obstacles:mapObstacles(m.getContainer(),keySymbols(spots,selected,weights,nowMs)),snap:.5,minZoom:m.getMinZoom(),maxZoom:18,density});const center=m.unproject([next.x,next.y],zoom);if(action.type==='access'){inspected.current={id:selected.id,center,zoom:next.zoom};recordInspectionFit(selected.id,[center.lat,center.lng],next.zoom)}m.setView(center,next.zoom)}},[action.nonce,ready]);
 return <><div ref={el} className="map-canvas" aria-label="Interactive map of filtered fishing locations"/>{!ready&&!initFailed&&<div className="map-loading">Opening the map…</div>}{initFailed?<div className="map-error" role="status">Some map tiles are unavailable. Try the other map layer.</div>:failed?<div className="map-tile-status"><span role="status">Missing map imagery</span><button type="button" disabled={retrying} onClick={()=>retry.current()}>{retrying?'Retrying…':'Retry'}</button><button type="button" aria-label="Dismiss" onClick={()=>dismiss.current()}><X size={16}/></button></div>:fallback?<div className="map-error" role="status">Detailed imagery unavailable here. Showing overview imagery.</div>:loading&&<div className="map-error" role="status">Loading {layer==='satellite'?'imagery':'map'}…</div>}</>;
}
