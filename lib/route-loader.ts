import type {Spot} from './model.ts';
import {destination,readRoutes,routeUrl} from './travel.ts';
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
  routes[spot.id]={destination:JSON.stringify(destination(spot)),estimate:result[spot.id]};
 }
 return {origin,routes};
}

// The scheduler spaces request starts across all runs in this page, including
// runs that have been cancelled while another request is still in flight.
export function createRouteLoader(request:typeof fetch=fetch, interval=1100) {
 let queue=Promise.resolve(),lastRequestAt=0;
 async function fetchBatch(url:string,batch:Spot[],signal:AbortSignal) {
  const controller=new AbortController();
  const abort=()=>controller.abort();
  signal.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,20_000);
  try {
   let response:Response;
   try { response=await request(url,{signal:controller.signal,referrerPolicy:'origin'}) }
   catch { return {retry:!signal.aborted} }
   if(!response.ok)return {retry:!signal.aborted&&(response.status===408||response.status>=500&&response.status<600)};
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
 async function start(url:string,batch:Spot[],signal:AbortSignal) {
  let result:ReturnType<typeof fetchBatch>|undefined;
  const turn=queue.then(async()=>{
   if(signal.aborted)return;
   const delay=Math.max(0,interval-(Date.now()-lastRequestAt));
   if(delay)await new Promise<void>(resolve=>{
    const timer=setTimeout(done,delay);
    function done(){clearTimeout(timer);signal.removeEventListener('abort',done);resolve()}
    signal.addEventListener('abort',done,{once:true});
    if(signal.aborted)done();
   });
   if(signal.aborted)return;
   lastRequestAt=Date.now();
   result=fetchBatch(url,batch,signal);
  });
  queue=turn.catch(()=>{});
  await turn;
  return result;
 }
 return async function load(origin:Origin,spots:Spot[],signal:AbortSignal,onBatch:(batch:Spot[],routes:Record<string,TravelEstimate>)=>void) {
  const retries:Spot[][]=[];
  for(let i=0;i<spots.length&&!signal.aborted;i+=99){
   const batch=spots.slice(i,i+99);
   const result=await start(routeUrl(origin,batch),batch,signal);
   if(result?.retry&&!signal.aborted)retries.push(batch);
   if(result?.routes&&!signal.aborted)onBatch(batch,result.routes);
  }
  for(const batch of retries){
   if(signal.aborted)break;
   const result=await start(routeUrl(origin,batch),batch,signal);
   if(result?.routes&&!signal.aborted)onBatch(batch,result.routes);
  }
 };
}

export const loadRoutes=createRouteLoader();
