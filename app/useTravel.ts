'use client';
import {useCallback,useEffect,useMemo,useState,useRef} from 'react';
import type {Spot} from '../lib/model';
import {comparisonMinutes,directMiles,destination,travelMinutes} from '../lib/travel';
import type {Origin,TravelEstimate} from '../lib/travel';
import {loadRoutes} from '../lib/route-loader';
import {watchForegroundLocation,shouldRefreshRoutes} from '../lib/location-watch';
import type {LocationFix} from '../lib/location-watch';

// Precise location and routing results live in this page's memory only.
type SavedRoute={destination:string;estimate:TravelEstimate};
export default function useTravel(spots:Spot[]){
 const [origin,setOrigin]=useState<LocationFix|null>(null),[routeOrigin,setRouteOrigin]=useState<Origin|null>(null),[locationState,setLocationState]=useState<'locating'|'current'|'fallback'>('locating'),[reason,setReason]=useState('Finding your location…'),[saved,setSaved]=useState<{origin:string;routes:Record<string,SavedRoute>}>({origin:'',routes:{}}),[routingBusy,setRoutingBusy]=useState(false),[attempt,setAttempt]=useState(0),[watchAttempt,setWatchAttempt]=useState(0),[watching,setWatching]=useState(false),[routeTime,setRouteTime]=useState<number|null>(null);
 const originKey=routeOrigin?JSON.stringify(routeOrigin):'';
 const routes=useMemo(()=>{
  const current:Record<string,TravelEstimate>={};
  if(saved.origin===originKey){
   for(const spot of spots){
    const route=saved.routes[spot.id];
    if(route?.destination===JSON.stringify(destination(spot)))current[spot.id]=route.estimate;
   }
  }
  return current;
 },[spots,saved,originKey]);
 const lastRouting=useRef<{origin:Origin|null;at:number}>({origin:null,at:0}),forceRefresh=useRef(false);
 const locateNow=useCallback(async()=>{forceRefresh.current=true;setLocationState('locating');setReason('Finding your location…');setWatchAttempt(n=>n+1)},[]);
 useEffect(()=>watchForegroundLocation(navigator.geolocation,document,fix=>{
  setOrigin(fix);setLocationState('current');setReason('');const now=Date.now();
  if(forceRefresh.current||shouldRefreshRoutes(lastRouting.current.origin,fix,lastRouting.current.at,now)){
   forceRefresh.current=false;const point={lat:fix.lat,lng:fix.lng};lastRouting.current={origin:point,at:now};setRouteOrigin(point);setRouteTime(now);
  }
 },code=>{setOrigin(null);setRouteOrigin(null);setSaved({origin:'',routes:{}});lastRouting.current={origin:null,at:0};setLocationState('fallback');setReason(code===1?'Location permission is off. Enable it to calculate drive times.':'Current location unavailable. Drive times will appear when it is available.');},setWatching),[watchAttempt]);
 useEffect(()=>{
  if(!routeOrigin){setRoutingBusy(false);return}
  const controller=new AbortController();
  setSaved(previous=>previous.origin===originKey?previous:{origin:originKey,routes:{}});
  setRoutingBusy(true);
  void loadRoutes(routeOrigin,spots,controller.signal,(batch,result)=>{
   setSaved(previous=>{
    if(controller.signal.aborted||previous.origin!==originKey)return previous;
    const next={...previous.routes};
    for(const spot of batch){
     next[spot.id]={destination:JSON.stringify(destination(spot)),estimate:result[spot.id]};
    }
    return {origin:originKey,routes:next};
   });
  }).then(()=>{if(!controller.signal.aborted)setRoutingBusy(false)});
  return ()=>controller.abort();
 },[routeOrigin,originKey,spots,attempt]);
 const minutes=useCallback((spot:Spot)=>travelMinutes(spot,routeOrigin,routes),[routeOrigin,routes]);
 const comparison=useCallback((spot:Spot)=>comparisonMinutes(spot,origin,routes),[origin,routes]);
 const label='your location';
 const unknown=origin?spots.filter(s=>routes[s.id]?.minutes==null).length:0;
 const hint=origin?(unknown?'Where a road time is unavailable, the limit uses straight-line distance.':'Road estimates from your location, without live traffic.'):'Enable location to calculate road times. Spots remain visible while travel time is unknown.';
 const description=useCallback((spot:Spot)=>{const min=minutes(spot);if(!origin)return 'Drive time unavailable';const route=routes[spot.id];if(min!==null&&route)return `${min} min · ${route.miles!.toFixed(1)} mi${route.approximate?' · area est.':''}`;return `${directMiles(origin,destination(spot)).toFixed(1)} mi direct · ${routingBusy?'calculating drive':'drive unavailable'}`},[minutes,origin,routes,routingBusy]);
 return useMemo(()=>({origin,label,locationState,reason,hint,minutes,comparison,description,routingBusy,unknown,watching,routeTime,locateNow,retry:()=>{if(origin){const point={lat:origin.lat,lng:origin.lng},now=Date.now();lastRouting.current={origin:point,at:now};setRouteOrigin(point);setRouteTime(now)}setAttempt(n=>n+1)}}),[origin,label,locationState,reason,hint,minutes,comparison,description,routingBusy,unknown,watching,routeTime,locateNow]);
}
