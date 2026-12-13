import type {Spot} from './model.ts';
import {destination,directMiles,readRoutes,routeUrl} from './travel.ts';
import type {Origin,TravelEstimate} from './travel.ts';

export type SavedRoutes = {
 origin:string;
 routes:Record<string,{destination:string;estimate:TravelEstimate}>;
};

export function estimatesFor(saved:SavedRoutes,origin:string,spots:Spot[]) {
 const estimates:Record<string,TravelEstimate>={};
 if(saved.origin!==origin)return estimates;
 for(const spot of spots){
  const route=saved.routes[spot.id];
  if(route?.destination===JSON.stringify(destination(spot)))estimates[spot.id]=route.estimate;
 }
 return estimates;
}

export function applyRouteBatch(saved:SavedRoutes,origin:string,batch:Spot[],result:Record<string,TravelEstimate>):SavedRoutes {
 if(saved.origin!==origin)return saved;
 const routes={...saved.routes};
 for(const spot of batch){
  const key=JSON.stringify(destination(spot)),previous=routes[spot.id],estimate=result[spot.id];
  if(estimate.minutes===null&&previous?.destination===key&&previous.estimate.minutes!==null)continue;
  routes[spot.id]={destination:key,estimate};
 }
 return {origin,routes};
}

// The scheduler spaces request starts across all runs in this page, including
// runs that have been cancelled while another request is still in flight.
export function createRouteLoader(request:typeof fetch=fetch, interval=1100) {
 let queue=Promise.resolve(),lastRequestAt=0,resumeAt=0;
 async function fetchBatch(url:string,batch:Spot[],signal:AbortSignal) {
  const controller=new AbortController();
  const abort=()=>controller.abort();
  signal.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,20_000);
  try {
   let response:Response;
   try { response=await request(url,{signal:controller.signal,referrerPolicy:'origin'}) }
   catch { return {retry:!signal.aborted} }
   if(!response.ok){
    if(response.status===429||response.status===503){
     const header=response.headers.get('Retry-After')?.trim(),now=Date.now();
     const requested=header&&/^\d+$/.test(header)?now+Number(header)*1000:Date.parse(header??'');
     const fallback=response.status===429?now+5000:now;
     resumeAt=Math.max(resumeAt,Number.isFinite(requested)?requested:fallback);
    }
    return {retry:!signal.aborted&&(response.status===408||response.status===429||response.status>=500&&response.status<600)};
   }
   let table;
   try { table=await response.json() }
   catch(error) { return {retry:!signal.aborted&&!(error instanceof SyntaxError)} }
   try { return {routes:readRoutes(table,batch),retry:false} }
   catch { return {retry:false} }
  } finally {
   clearTimeout(timer);
   signal.removeEventListener('abort',abort);
  }
 }
 async function start(next:()=>Spot[],origin:Origin,signal:AbortSignal) {
  let result:Promise<Awaited<ReturnType<typeof fetchBatch>>&{batch:Spot[]}>|undefined;
  const turn=queue.then(async()=>{
   if(signal.aborted)return;
   let delay:number;
   while(!signal.aborted&&(delay=Math.max(lastRequestAt+interval,resumeAt)-Date.now())>0)await new Promise<void>(resolve=>{
    const timer=setTimeout(done,Math.min(delay,2_147_483_647));
    function done(){clearTimeout(timer);signal.removeEventListener('abort',done);resolve()}
    signal.addEventListener('abort',done,{once:true});
    if(signal.aborted)done();
   });
   if(signal.aborted)return;
   const batch=next();
   if(!batch.length)return;
   lastRequestAt=Date.now();
   result=fetchBatch(routeUrl(origin,batch),batch,signal).then(value=>({batch,...value}));
  });
  queue=turn.catch(()=>{});
  await turn;
  return result;
 }
 return async function load(origin:Origin,spots:Spot[],signal:AbortSignal,onBatch:(batch:Spot[],routes:Record<string,TravelEstimate>)=>void,priority:()=>readonly string[]=()=>[]) {
  const retries:Spot[][]=[];
  const nearest=spots.map(spot=>({spot,miles:directMiles(origin,destination(spot))})).sort((a,b)=>a.miles-b.miles);
  const remaining=new Map(nearest.map(({spot})=>[spot.id,spot]));
  const remainder=spots.length%99;
  let size=spots.length<=24?spots.length:remainder>=12&&remainder<=24?remainder:12;
  const next=()=>{
   const ranked:Spot[]=[],seen=new Set<string>();
   for(const id of priority()){const spot=remaining.get(id);if(spot&&!seen.has(id)){ranked.push(spot);seen.add(id)}}
   const rest=[...remaining.values()].filter(spot=>!seen.has(spot.id));
   const batch=ranked.concat(rest).slice(0,size);size=99;
   for(const spot of batch)remaining.delete(spot.id);
   return batch;
  };
  async function worker(){
   while(!signal.aborted&&remaining.size){
    const result=await start(next,origin,signal);
    if(!result)break;
    if(result.retry&&!signal.aborted)retries.push(result.batch);
    if(result.routes&&!signal.aborted)onBatch(result.batch,result.routes);
   }
  }
  if(spots.length<=size)await worker();
  else await Promise.all([worker(),worker()]);
  for(const batch of retries){
   if(signal.aborted)break;
   const result=await start(()=>batch,origin,signal);
   if(result?.routes&&!signal.aborted)onBatch(batch,result.routes);
  }
 };
}

export const loadRoutes=createRouteLoader();
