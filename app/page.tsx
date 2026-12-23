import FishingFinder from './FishingFinder';
import {spots} from '../lib/corpus';
import {gettingToTheWater} from '../lib/model';
export default function Home(){const directions=Object.fromEntries(spots.map(spot=>[spot.id,gettingToTheWater(spot)]));return <FishingFinder spots={spots} directions={directions}/>}
