import FishingFinder from './FishingFinder';
import {getResearch,type PublicResearchSnapshot} from '../lib/corpus';
import {gettingToTheWater,type Spot} from '../lib/model';
import {publicVisitorSpot} from '../lib/public-research';
export const dynamic='force-dynamic';
type PagePayload={spots:Spot[];directions:Record<string,ReturnType<typeof gettingToTheWater>>;sourceCount:number};
const pagePayloadCache=new WeakMap<PublicResearchSnapshot,PagePayload>();
function payloadFor(snapshot:PublicResearchSnapshot):PagePayload{
 const cached=pagePayloadCache.get(snapshot);
 if(cached)return cached;
 const urls=new Set<string>();
 const visitorSpots:Spot[]=[];
 const directions:Record<string,ReturnType<typeof gettingToTheWater>>={};
 for(const raw of snapshot.spots){
  const spot=publicVisitorSpot(raw);
  for(const src of spot.sources)urls.add(src.url);
  // The research log ships in /api/corpus and stays unused in the interactive map client.
  visitorSpots.push(spot.researchLog.length?{...spot,researchLog:[]}:spot);
  directions[spot.id]=gettingToTheWater(spot);
 }
 const payload:PagePayload={spots:visitorSpots,directions,sourceCount:urls.size};
 pagePayloadCache.set(snapshot,payload);
 return payload;
}
export default async function Home(){
 const snapshot=await getResearch();
 const {spots,directions,sourceCount}=payloadFor(snapshot);
 return <FishingFinder spots={spots} directions={directions} sourceCount={sourceCount}/>;
}
