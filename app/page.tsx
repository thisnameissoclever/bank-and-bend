import FishingFinder from './FishingFinder';
import {getResearch} from '../lib/corpus';
import {gettingToTheWater} from '../lib/model';
import {publicVisitorSpot} from '../lib/public-research';
export const dynamic='force-dynamic';
export default async function Home(){const {spots}=await getResearch();const visitorSpots=spots.map(publicVisitorSpot);const directions=Object.fromEntries(visitorSpots.map(spot=>[spot.id,gettingToTheWater(spot)]));return <FishingFinder spots={visitorSpots} directions={directions}/>}
