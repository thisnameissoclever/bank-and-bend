import {env} from '../../../lib/runtime';
import {getUserId} from '../../../lib/auth/server';
import {createScoringStore} from '../../../lib/scoring-settings';
import {corpus,getResearch} from '../../../lib/corpus';
import {availabilityFor,navigationFor,mapsArea} from '../../../lib/model';
import {createAvailabilityStore} from '../../../lib/availability-store';
import {publicVisitorAvailability,publicVisitorSpot} from '../../../lib/public-research';
export async function GET(){
 try{
  const scoring=await createScoringStore(env.DB,env.AVAILABILITY_EDITOR_ID).get();
  const snapshot=await getResearch();
  const c=corpus(snapshot,scoring.weights);
  const data=await createAvailabilityStore(env.DB,env.AVAILABILITY_EDITOR_ID).get();
  const {spots,...metadata}=c;
  const prefix=JSON.stringify({...metadata,scoringRevision:scoring.revision,availabilityRevision:data.revision}).slice(0,-1)+',"spots":[';
  const encoder=new TextEncoder();
  let index=-1;
  const body=new ReadableStream<Uint8Array>({
   pull(controller){
    if(index===-1){controller.enqueue(encoder.encode(prefix));index=0;return;}
    if(index<spots.length){
     const spot=spots[index];
     const merged=data.records[spot.id]?{...spot,availability:data.records[spot.id]}:spot;
     const visible={...publicVisitorSpot(merged),availability:publicVisitorAvailability(availabilityFor(merged)),navigation:{parking:navigationFor(merged,'parking'),fishing:navigationFor(merged,'fishing'),generalArea:mapsArea(merged)}};
     controller.enqueue(encoder.encode((index?',':'')+JSON.stringify(visible)));index++;return;
    }
    controller.enqueue(encoder.encode(']}'));controller.close();
   },
  });
  return new Response(body,{headers:{'Cache-Control':'no-store','Content-Type':'application/json','X-Research-Digest':snapshot.digest,'X-Research-Revision':String(snapshot.revision)}});
 }catch{return Response.json({error:'Current location availability could not be loaded.',availabilityStatus:'unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
