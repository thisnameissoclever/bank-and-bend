import FishingFinder from './FishingFinder';
import {spots} from '../lib/corpus';
import {gettingToTheWater} from '../lib/model';
import {publicVisitorSpot} from '../lib/public-research';
export default function Home(){const visitorSpots=spots.map(publicVisitorSpot);const directions=Object.fromEntries(visitorSpots.map(spot=>[spot.id,gettingToTheWater(spot)]));return <FishingFinder spots={visitorSpots} directions={directions}/>}
