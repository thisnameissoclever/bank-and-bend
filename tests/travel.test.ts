import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {comparisonMinutes,destination,directMiles,DIRECT_MILES_PER_MINUTE,readRoutes,routeUrl,travelMinutes} from '../lib/travel.ts';
import {clearedFilters,filterSpots,sortSpots,WEIGHTS} from '../lib/model.ts';
import type {Spot} from '../lib/model.ts';
const spots=JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[];
const pair=spots.slice(0,2),origin={lat:45.7098,lng:-122.7073};
test('routing requests use longitude first and road metrics without speed fallback',()=>{
 const url=new URL(routeUrl(origin,pair));assert.ok(url.pathname.includes('-122.70730,45.70980;'));assert.equal(url.searchParams.get('annotations'),'duration,distance');assert.equal(url.searchParams.get('sources'),'0');assert.equal(url.searchParams.get('destinations'),'1;2');assert.equal(url.searchParams.has('fallback_speed'),false);
});
test('road times convert once and inaccessible or badly snapped results stay unknown',()=>{
 const table={code:'Ok',durations:[[2535.3,null]],distances:[[46605.5,null]],sources:[{distance:10}],destinations:[{distance:15},{distance:20}]};
 const result=readRoutes(table,pair);assert.equal(result[pair[0].id].minutes,42);assert.ok(Math.abs(result[pair[0].id].miles!-28.959)<.01);assert.equal(result[pair[1].id].minutes,null);
 assert.equal(readRoutes({...table,sources:[{distance:2001}]},pair)[pair[0].id].minutes,null);
 assert.equal(readRoutes({...table,destinations:[{distance:1501},{distance:20}]},pair)[pair[0].id].minutes,null);
 assert.equal(readRoutes({...table,durations:[[NaN,Infinity]]},pair)[pair[0].id].minutes,null);
 assert.throws(()=>readRoutes({...table,code:'Error'},pair));
});
test('current-location filtering and sorting never borrow another person’s travel times',()=>{
 const routes={[pair[0].id]:{minutes:95,miles:50,approximate:false},[pair[1].id]:{minutes:20,miles:10,approximate:false}};
 const drive=(spot:Spot)=>travelMinutes(spot,origin,routes);
 assert.deepEqual(filterSpots(pair,{...clearedFilters(),drive:90},{},WEIGHTS,drive).map(s=>s.id),[pair[1].id]);
 assert.equal(sortSpots(pair,'drive',{},WEIGHTS,drive)[0].id,pair[1].id);
 assert.equal(travelMinutes(pair[0],origin,{}),null);
 assert.equal(travelMinutes(pair[0],null,{}),null);
 const partial=(spot:Spot)=>travelMinutes(spot,origin,{[pair[1].id]:routes[pair[1].id]});
 assert.equal(filterSpots(pair,{...clearedFilters(),drive:30},{},WEIGHTS,partial).length,2);
 assert.equal(sortSpots(pair,'drive',{},WEIGHTS,partial)[0].id,pair[1].id);
});
test('unsupported parking uses a labeled area destination without enabling directions',()=>{
 const spot={...pair[0],accessAudit:undefined};assert.deepEqual(destination(spot),{lat:spot.lat,lng:spot.lng,approximate:true});assert.equal(directMiles(origin,origin),0);assert.ok(directMiles(origin,{lat:46.7098,lng:origin.lng})>69);
});
test('comparison uses current routes or unrounded direct distance for filtering and sorting',()=>{
 const near={...pair[0],id:'near',lat:origin.lat+0.1,lng:origin.lng,accessAudit:undefined};
 const far={...pair[1],id:'far',lat:origin.lat+0.5,lng:origin.lng,accessAudit:undefined};
 const candidates=[far,near],filter={...clearedFilters(),drive:30};
 const lookup=(routes:Parameters<typeof comparisonMinutes>[2],point:typeof origin|null=origin)=>(spot:Spot)=>comparisonMinutes(spot,point,routes);
 const pending=lookup({});
 assert.equal(pending(near),directMiles(origin,destination(near))/DIRECT_MILES_PER_MINUTE);
 assert.deepEqual(filterSpots(candidates,filter,{},WEIGHTS,pending).map(s=>s.id),['near']);
 assert.deepEqual(sortSpots(candidates,'drive',{},WEIGHTS,pending).map(s=>s.id),['near','far']);
 const partial=lookup({near:{minutes:50,miles:20,approximate:false},far:{minutes:null,miles:null,approximate:false}});
 assert.deepEqual(filterSpots(candidates,filter,{},WEIGHTS,partial).map(s=>s.id),[]);
 assert.deepEqual(sortSpots(candidates,'drive',{},WEIGHTS,partial).map(s=>s.id),['near','far']);
 const routed=lookup({near:{minutes:50,miles:20,approximate:false},far:{minutes:20,miles:10,approximate:false}});
 assert.deepEqual(filterSpots(candidates,filter,{},WEIGHTS,routed).map(s=>s.id),['far']);
 assert.deepEqual(sortSpots(candidates,'drive',{},WEIGHTS,routed).map(s=>s.id),['far','near']);
 const noLocation=lookup({near:{minutes:50,miles:20,approximate:false}},null);
 assert.equal(noLocation(near),null);
 assert.equal(filterSpots(candidates,filter,{},WEIGHTS,noLocation).length,2);
});
test('comparison measures to supported parking rather than the waterbody center',()=>{
 const base=spots.find(s=>s.parking&&s.accessAudit?.status==='supported'&&s.accessAudit.routeVerified&&s.accessAudit.parkingVerified)!;
 assert.ok(base);
 const spot={...base,lat:origin.lat+1,lng:origin.lng,parking:{...base.parking!,lat:origin.lat+0.1,lng:origin.lng}};
 assert.equal(comparisonMinutes(spot,origin,{}),directMiles(origin,spot.parking)/DIRECT_MILES_PER_MINUTE);
 assert.ok(comparisonMinutes(spot,origin,{})!<30);
});
