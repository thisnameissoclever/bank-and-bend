import React, {useEffect, useMemo, useRef, useState} from 'react';
import {AppState, Linking, StatusBar, Text, View} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import Storage from 'expo-sqlite/kv-store';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {pacificDate} from '@bank-and-bend/core/seasonality';
import type {Spot} from '@bank-and-bend/core/model';
import {ExploreHeader, ExploreList} from './src/ExploreList';
import {ExploreMap} from './src/ExploreMap';
import {exploreResults, initialExploreState} from './src/explore-model';
import {openCatalog} from './src/open-catalog';

type Cache = Awaited<ReturnType<typeof openCatalog>>;
type Snapshot = Cache['snapshot'];
const sorts = [{value:'overall', label:'Best fit'}, {value:'name', label:'Name'}, {value:'drive', label:'Drive time'}] as const;

function Explore() {
 const [state,setState] = useState(initialExploreState);
 const [groupIds,setGroupIds] = useState<string[] | null>(null);
 const [snapshot,setSnapshot] = useState<Snapshot | null>(null);
 const [offline,setOffline] = useState(false);
 const [error,setError] = useState(false);
 const [preferencesLoaded,setPreferencesLoaded] = useState(false);
 const [day,setDay] = useState(pacificDate);
 const cacheRef = useRef<Cache | null>(null);
 const alive = useRef(true);
 const preferenceWrites = useRef<Promise<void>>(Promise.resolve());
 useEffect(()=>{
  alive.current=true;
  let connectionEpoch=0;
  let connection: boolean | null = null;
  const refresh = async () => {
   const epoch=connectionEpoch;
   const cache=cacheRef.current;
   if (!cache) return;
   try {
    const next=await cache.refresh();
    if (!alive.current) return;
    setSnapshot(next);
    if (epoch !== connectionEpoch) return;
    const failure=cache.lastError;
    if (cache.status==='refresh-error' && (failure instanceof TypeError || (failure instanceof Error && failure.message==='Catalog refresh timed out'))) setOffline(true);
    else if (connection !== false && (cache.status==='updated' || cache.status==='unchanged' || cache.status==='storage-error')) setOffline(false);
   } catch {
    if (alive.current) console.warn('Catalog refresh failed unexpectedly.');
   }
  };
  void Storage.getItem('explore-preferences').then(raw=>{ if (!alive.current) return; if(raw) { try { setState(initialExploreState(JSON.parse(raw))); } catch {} } }).catch(()=>{}).finally(()=>{if(alive.current)setPreferencesLoaded(true);});
  void openCatalog().then(cache=>{if (!alive.current) return; cacheRef.current=cache; setSnapshot(cache.snapshot); void refresh();}).catch(()=>{if(alive.current)setError(true);});
  const unsubscribe=NetInfo.addEventListener(net=>{
   const next = net.isConnected===false || net.isInternetReachable===false ? false : net.isConnected===true && net.isInternetReachable===true ? true : null;
   if (next === connection) return;
   connection=next; connectionEpoch++;
   if (next===false) setOffline(true);
   else if (next===true) {setOffline(false); void refresh();}
  });
  const app=AppState.addEventListener('change',next=>{if(next==='active'){setDay(pacificDate()); void refresh();}});
  const timer=setInterval(()=>setDay(pacificDate()),60000);
  return ()=>{alive.current=false;unsubscribe();app.remove();clearInterval(timer);};
 },[]);
 useEffect(()=>{if (!preferencesLoaded) return; const {query, ...filters}=state.filters; const value=JSON.stringify({filters,sort:state.sort}); preferenceWrites.current=preferenceWrites.current.then(()=>Storage.setItem('explore-preferences',value)).catch(()=>{console.warn('Unable to save Explore preferences.');});},[state.filters,state.sort,preferencesLoaded]);
 const results=useMemo(()=>snapshot ? exploreResults(snapshot.effectiveSpots,state.filters,state.sort,snapshot.list.weights) : [],[snapshot,state.filters,state.sort,day]);
 useEffect(()=>{setGroupIds(null);},[state.filters]);
 useEffect(()=>{setGroupIds(current=>{if (!current) return null; const available=new Set(results.map(spot=>spot.id)); const remaining=current.filter(id=>available.has(id)); return remaining.length===current.length ? current : remaining;});},[results]);
 const displayed=useMemo(()=>groupIds === null ? results : results.filter(spot=>groupIds.includes(spot.id)),[results,groupIds]);
 const onSpot=(spot:Spot)=>{if(offline) setState(current=>({...current,view:'list',filters:{...current.filters,query:spot.name}})); else void Linking.openURL(`https://bankandbend.com/#spot=${encodeURIComponent(spot.id)}`).catch(()=>console.warn('Unable to open spot link.'));};
 const sortIndex=sorts.findIndex(item=>item.value===state.sort);
 if (!snapshot || !preferencesLoaded) return <View style={{flex:1,backgroundColor:'#0c1b16',justifyContent:'center',alignItems:'center'}}><Text style={{color:'#f1f6f2'}}>{error?'Unable to load saved spots.':'Loading spots…'}</Text></View>;
 return <View style={{flex:1,backgroundColor:'#0c1b16'}}><ExploreHeader offline={offline} count={displayed.length} query={state.filters.query} onQueryChange={query=>setState(current=>({...current,filters:{...current.filters,query}}))} sortLabel={sorts[sortIndex]?.label ?? 'Best fit'} onSort={()=>setState(current=>({...current,sort:sorts[(sortIndex+1)%sorts.length].value}))} view={state.view} onViewChange={view=>{if(view==='map') setGroupIds(null); setState(current=>({...current,view}));}}/>
 <View style={{flex:1,display:state.view==='map'?'flex':'none'}}><ExploreMap spots={results} weights={snapshot.list.weights} offline={offline} onSpot={onSpot} onGroup={spots=>{setGroupIds(spots.map(spot=>spot.id)); setState(current=>({...current,view:'list'}));}}/></View>
 {state.view==='list' && <ExploreList spots={displayed} weights={snapshot.list.weights} onSpot={onSpot}/>}</View>;
}
export default function App() {return <SafeAreaProvider><SafeAreaView style={{flex:1,backgroundColor:'#0c1b16'}}><StatusBar barStyle="light-content"/><Explore/></SafeAreaView></SafeAreaProvider>;}
