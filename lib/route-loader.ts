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
 async function start(url:string,signal:AbortSignal) {
  let response:Promise<Response>|undefined;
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
   response=request(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(20000)]),referrerPolicy:'origin'});
  });
  queue=turn.catch(()=>{});
  await turn;
  return response;
 }
 return async function load(origin:Origin,spots:Spot[],signal:AbortSignal,onBatch:(batch:Spot[],routes:Record<string,TravelEstimate>)=>void) {
  for(let i=0;i<spots.length&&!signal.aborted;i+=99){
   const batch=spots.slice(i,i+99);
   try {
    const response=await start(routeUrl(origin,batch),signal);
    if(!response?.ok)continue;
    const routes=readRoutes(await response.json(),batch);
    if(!signal.aborted)onBatch(batch,routes);
   } catch { /* Leave this batch on its direct-distance fallback. */ }
  }
 };
}

export const loadRoutes=createRouteLoader();
