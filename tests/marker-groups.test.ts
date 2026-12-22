import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {supportedPin,type Spot} from '../lib/model.ts';
import {groupMarkers,createGrouper,countLabel,countWidth,footprint,fitView,fitMarkers,groupView,placePins,pinsShown,PIN_ZOOM,SPLIT_ZOOM,type Box,type MarkerItem} from '../lib/marker-groups.ts';

const item=(id:string,x:number,y=0,extra:Partial<MarkerItem>={}):MarkerItem=>({id,x,y,flagWidth:0,paid:false,...extra});
const leaders=(groups:{id:string}[])=>groups.map(g=>g.id);
const every=(groups:{id:string;memberIds:string[]}[])=>groups.flatMap(g=>[g.id,...g.memberIds]).sort();

test('the first spot in list order leads and separated spots stay alone',()=>{
 assert.deepEqual(groupMarkers([item('a',0),item('b',20),item('c',300)]),[{id:'a',memberIds:['b']},{id:'c',memberIds:[]}]);
});
test('the selected spot leads its group',()=>{
 assert.deepEqual(groupMarkers([item('a',0),item('b',20)],{selectedId:'b'}),[{id:'b',memberIds:['a']}]);
});
test('a +N tab takes in a leader it would cover',()=>{
 const far=item('far',55);
 assert.equal(groupMarkers([item('a',0),far]).length,2,'55 px apart, two circles stay separate');
 assert.deepEqual(groupMarkers([item('a',0),item('near',10),far]),[{id:'a',memberIds:['near','far']}]);
});
test('chained merges finish with one leader',()=>{
 const items=[item('a',0),item('near',10),...Array.from({length:30},(_,i)=>item('s'+i,55+i*20))];
 const groups=groupMarkers(items);
 assert.ok(groups.length<items.length/2);
 assert.deepEqual(every(groups),items.map(i=>i.id).sort());
});
test('flag and paid badge widths count toward overlap',()=>{
 assert.equal(groupMarkers([item('a',0),item('b',70)]).length,2);
 assert.equal(groupMarkers([item('a',0,0,{flagWidth:40}),item('b',70)]).length,1);
 assert.equal(groupMarkers([item('a',0),item('b',48)]).length,2);
 assert.equal(groupMarkers([item('a',0),item('b',48,0,{paid:true})]).length,1);
});
test('the +N selection area is 44 px tall',()=>{
 const below=item('below',40,45.5);
 assert.equal(groupMarkers([item('a',0),below]).length,2);
 assert.deepEqual(groupMarkers([item('a',0),item('near',5),below]),[{id:'a',memberIds:['near','below']}]);
});
test('every id appears exactly once',()=>{
 const items=Array.from({length:200},(_,i)=>item('s'+i,(i*73)%900,(i*131)%600,{flagWidth:i%3?34:0,paid:i%11===0}));
 assert.deepEqual(every(groupMarkers(items,{selectedId:'s150'})),items.map(i=>i.id).sort());
});
test('identical coordinates group until the closest zoom, then draw ungrouped',()=>{
 const items=[item('a',0),item('b',0)];
 assert.deepEqual(groupMarkers(items,{zoom:SPLIT_ZOOM-1}),[{id:'a',memberIds:['b']}]);
 assert.deepEqual(groupMarkers(items,{zoom:SPLIT_ZOOM}),[{id:'a',memberIds:[]},{id:'b',memberIds:[]}]);
});
test('labels use the singular for one spot',()=>{
 assert.equal(countLabel(1,'Icehouse Lake'),'Zoom in to 1 more spot near Icehouse Lake');
 assert.equal(countLabel(4,'Icehouse Lake'),'Zoom in to 4 more spots near Icehouse Lake');
 assert.ok(countWidth(12)>countWidth(4));
});
test('a road time reorder keeps the same leaders',()=>{
 const group=createGrouper(),view={zoom:9,selectedId:null,sort:'drive',weights:'w',filters:'f'};
 const first=group([item('a',0),item('b',20)],view);
 assert.deepEqual(leaders(first),['a']);
 assert.deepEqual(leaders(group([item('b',20),item('a',0)],view)),['a'],'reorder alone');
 assert.deepEqual(leaders(group([item('b',27),item('a',7)],view)),['a'],'reorder after a pan');
 assert.deepEqual(leaders(group([item('b',20),item('a',0)],{...view,sort:'name'})),['b'],'new sort choice');
 for(const change of [{zoom:10},{selectedId:'a'},{weights:'x'}]){
  const fresh=createGrouper();fresh([item('a',0),item('b',20)],view);
  const next=fresh([item('b',20),item('a',0)],{...view,...change});
  assert.deepEqual(leaders(next),['selectedId' in change?'a':'b'],JSON.stringify(change));
 }
});
test('a changed set of spots or flag width regroups',()=>{
 const group=createGrouper(),view={zoom:9,selectedId:null,sort:'recent',weights:'w',filters:'f'};
 group([item('a',0),item('b',70)],view);
 assert.equal(group([item('a',0,0,{flagWidth:40}),item('b',70)],view).length,1);
 assert.equal(group([item('b',70)],view).length,1);
 assert.deepEqual(leaders(group([item('b',70)],view)),['b']);
});

const size={width:1000,height:800},none={top:0,right:0,bottom:0,left:0};
test('the fit zoom is the same for both projections',()=>{
 // Google div pixels and Leaflet layer points differ by a fixed offset.
 const leaflet=[{x:100,y:100},{x:200,y:150}],google=leaflet.map(p=>({x:p.x-5000,y:p.y+321}));
 const options={zoom:9,...size,padding:none,snap:1,maxZoom:15};
 const a=fitView(leaflet,options),b=fitView(google,options);
 assert.equal(a.zoom,b.zoom);assert.equal(a.zoom,12);
 assert.equal(a.x-leaflet[0].x,b.x-google[0].x);
 assert.equal(a.y-leaflet[0].y,b.y-google[0].y);
});
test('the fit center leaves the asked padding and respects the zoom limit',()=>{
 const view=fitView([{x:0,y:0},{x:100,y:0}],{zoom:10,...size,padding:{top:0,right:0,bottom:0,left:200},snap:.5,maxZoom:15});
 assert.equal(view.zoom,13);
 // At zoom 13 the padded area is centered 100 px right of the map center, which is 12.5 px at zoom 10.
 assert.equal(view.x,50-100/8);
 assert.equal(fitView([{x:5,y:5},{x:5,y:5}],{zoom:9,...size,padding:none,snap:.5,maxZoom:12}).zoom,12);
});
const box=(left:number,top:number,right:number,bottom:number):Box=>({left,top,right,bottom});
/** The footprints a fit draws, in map pixels, and the points they stand on. */
function ownBoxes(items:MarkerItem[],view:{zoom:number;x:number;y:number},from:number,area:{width:number;height:number}){
 const scale=2**(view.zoom-from),screen=items.map(i=>({...i,x:(i.x-view.x)*scale+area.width/2,y:(i.y-view.y)*scale+area.height/2}));
 const groups=groupMarkers(screen,{zoom:view.zoom});
 return {screen,groups,boxes:groups.flatMap(g=>footprint(screen.find(i=>i.id===g.id)!,g.memberIds.length))};
}
function assertClear(items:MarkerItem[],view:{zoom:number;x:number;y:number},from:number,area:{width:number;height:number},obstacles:Box[]){
 const {screen,boxes}=ownBoxes(items,view,from,area);
 for(const p of screen)assert.ok(p.x>=0&&p.x<=area.width&&p.y>=0&&p.y<=area.height,`${p.id} is on the map`);
 for(const b of boxes){
  assert.ok(b.left>=0&&b.top>=0&&b.right<=area.width&&b.bottom<=area.height,'inside the map '+JSON.stringify(b));
  for(const o of obstacles)assert.ok(!(b.left<o.right&&o.left<b.right&&b.top<o.bottom&&o.top<b.bottom),'clear of '+JSON.stringify(o));
 }
}
const fitOptions={zoom:9,...size,snap:.5,minZoom:6,maxZoom:12};
test('a fit centers the spots when nothing is in the way',()=>{
 const items=[item('a',0),item('b',200,100)],view=fitMarkers(items,{...fitOptions,obstacles:[]});
 assert.deepEqual(view,{zoom:11,x:100,y:50});
 assertClear(items,view,9,size,[]);
});
test('a fit uses the room beside a corner obstacle instead of padding a whole side',()=>{
 // Two spots on a diagonal leave the key's corner empty, so the key costs no zoom.
 const items=[item('north',600,0),item('south',0,600,{flagWidth:34})],key=[box(0,600,200,800)];
 const clear=fitMarkers(items,{...fitOptions,obstacles:[]}),view=fitMarkers(items,{...fitOptions,obstacles:key});
 assert.equal(view.zoom,clear.zoom);
 assertClear(items,view,9,size,key);
});
test('a fit shifts off center to clear an obstacle before it zooms out',()=>{
 const items=[item('a',0),item('b',0,100)],bar=[box(0,0,1000,300)];
 const view=fitMarkers(items,{...fitOptions,obstacles:bar});
 assert.equal(view.zoom,11);assert.ok(view.y<50,'the map centers above the spots, so they sit lower');
 assertClear(items,view,9,size,bar);
});
test('a fit counts flags, badges and +N tabs at the zoom it tests',()=>{
 const items=[item('a',0,0,{flagWidth:60,paid:true}),item('b',2),item('c',200)],tools=[box(940,0,1000,800)];
 const view=fitMarkers(items,{...fitOptions,obstacles:tools});
 assertClear(items,view,9,size,tools);
});
test('a fit on whole zooms stays whole',()=>{
 const view=fitMarkers([item('a',0),item('b',300)],{...fitOptions,snap:1,obstacles:[box(0,0,1000,100)]});
 assert.ok(Number.isInteger(view.zoom));
});
test('when no view clears everything, the plain bounds fit is used',()=>{
 const items=[item('a',0),item('b',200)],everything=[box(0,0,1000,800)];
 assert.deepEqual(fitMarkers(items,{...fitOptions,obstacles:everything}),fitView(items,{...fitOptions,padding:{top:65,right:55,bottom:65,left:55}}));
});
test('+N from zoom 15 always raises the zoom, and never past 18',()=>{
 const options={...size,obstacles:[box(0,700,200,800)],snap:.5,minZoom:6};
 for(const zoom of [9,14.5,15,15.5,16,17,17.5]){
  for(const member of [item('m',0),item('m',30),item('m',400,300)]){
   const view=groupView([item('a',0),member],{...options,zoom});
   assert.ok(view.zoom>zoom&&view.zoom<=18,`from ${zoom} to ${view.zoom}`);
  }
 }
 assert.deepEqual(groupView([item('a',0),item('m',30)],{...options,zoom:15}),{zoom:17,x:0,y:0});
});
test('parking and fishing pins show from zoom 12, past where a list selection lands',()=>{
 assert.deepEqual([9,11,11.5,12,12.5,16].map(pinsShown),[false,false,false,true,true,true]);
});
test('“Inspect parking & bank on satellite” keeps both pins on a phone map for every spot that has them',()=>{
 const data=JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[];
 const world=(p:{lat:number;lng:number})=>{const size=256*2**12,sin=Math.sin(p.lat*Math.PI/180);return {x:(p.lng+180)/360*size,y:(.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*size}};
 let checked=0;
 for(const spot of data){
  const parking=supportedPin(spot,'parking'),fishing=supportedPin(spot,'fishing');if(!parking||!fishing)continue;checked++;
  // The same fit both maps make: 95 px of padding, half zoom steps on Leaflet and whole ones on Google.
  for(const snap of [.5,1]){
   const {zoom}=fitView([world(parking),world(fishing)],{zoom:12,width:390,height:780,padding:{top:95,right:95,bottom:95,left:95},snap,maxZoom:18});
   assert.ok(pinsShown(zoom),`${spot.id} fits at ${zoom}`);
  }
 }
 assert.ok(checked>100,`${checked} spots have both pins`);
});

const chosen={x:100,y:100,flagWidth:33};
const leaderBoxes=(members=0,flagWidth=33)=>footprint(item('s',100,100,{flagWidth}),members);
const pins=(points:{x:number;y:number}[],others:Box[]=[],footprintBoxes=leaderBoxes())=>placePins(chosen,footprintBoxes,points,others);
const on=(x:number,y:number)=>({x,y,below:false}),hung=(x:number,y:number)=>({x,y,below:true});
test('a pin clear of the selected marker stays on its point',()=>{
 assert.deepEqual(pins([{x:100,y:180},{x:40,y:100}]),[on(100,180),on(40,100)]);
});
test('a pin whose point is under the marker hangs below it, at its own x',()=>{
 assert.deepEqual(pins([{x:100,y:100}]),[hung(100,127)]);
 assert.deepEqual(pins([{x:118,y:84}]),[hung(118,127)]);
 assert.deepEqual(pins([{x:145,y:100}]),[hung(145,127)]);
 assert.deepEqual(pins([{x:145,y:100}],[],leaderBoxes(0,0)),[on(145,100)]);
});
test('a pin whose body would cover the circle, the flag, or +N hangs too, with its tip on its point where that is clear',()=>{
 assert.deepEqual(pins([{x:100,y:130}]),[hung(100,130)],'30 px straight below the center');
 assert.deepEqual(pins([{x:130,y:120}]),[hung(130,127)],'just below the flag');
 assert.deepEqual(pins([{x:155,y:100}]),[hung(155,127)],'just past the end of the flag');
 assert.deepEqual(pins([{x:185,y:100}]),[on(185,100)],'no +N there without members');
 assert.deepEqual(pins([{x:185,y:100}],[],leaderBoxes(3)),[hung(185,127)],'beside +N');
});
test('two hanging pins that would collide spread in the order of their real positions',()=>{
 assert.deepEqual(pins([{x:90,y:100},{x:100,y:100}]),[hung(78,127),hung(112,127)]);
 assert.deepEqual(pins([{x:100,y:100},{x:90,y:100}]),[hung(112,127),hung(78,127)],'parking east of fishing');
 assert.deepEqual(pins([{x:80,y:100},{x:130,y:100}]),[hung(80,127),hung(130,127)],'far enough apart to keep their places');
});
test('a hanging pin moves aside from another spot and from a pin on its point',()=>{
 const other:Box={left:105,top:130,right:147,bottom:172};
 assert.deepEqual(pins([{x:100,y:100}],[other]),[hung(82,127)]);
 assert.deepEqual(pins([{x:100,y:100}],[{...other,left:40,right:82}]),[hung(100,127)]);
 assert.deepEqual(pins([{x:100,y:100},{x:122,y:160}]),[hung(91,127),on(122,160)]);
});
test('a hanging pin keeps its place when nothing nearby is clear',()=>{
 assert.deepEqual(pins([{x:100,y:100}],[{left:0,top:100,right:200,bottom:200}]),[hung(100,127)]);
});

test('a new flag text of the same width, or new filters or stocking options, regroups; a road time does not',()=>{
 const view={zoom:9,selectedId:null,sort:'drive',weights:'w',filters:'{"state":["WA"]}'};
 const items=[item('a',0,0,{flagWidth:33,flag:'7d'}),item('b',20,0,{flagWidth:33,flag:'9d'})];
 const reordered=[items[1],items[0]];
 const after=(next:MarkerItem[],context=view)=>{const group=createGrouper();group(items,view);return leaders(group(next,context))};
 assert.deepEqual(after(reordered),['a'],'a road time only reorders');
 assert.deepEqual(after([{...items[1],flag:'8d'},items[0]]),['b'],'flag text');
 assert.deepEqual(after(reordered,{...view,filters:'{"state":["OR"]}'}),['b'],'filters or stocking options');
});

// The square each placed pin fills, as app/globals.css draws it.
const filled=(pin:{x:number;y:number;below:boolean}):Box=>pin.below?{left:pin.x-16,top:pin.y,right:pin.x+16,bottom:pin.y+32}:{left:pin.x-14,top:pin.y-28,right:pin.x+14,bottom:pin.y};
const meet=(a:Box,b:Box)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
test('a hanging fishing pin moves off a parking pin that stays on its point below it',()=>{
 for(const gap of [53,60,70]){
  const [parking,fishing]=pins([{x:100,y:100+gap},{x:100,y:100}]);
  assert.deepEqual(parking,on(100,100+gap));
  assert.ok(!meet(filled(parking),filled(fishing)),`parking ${gap} px below: ${JSON.stringify(fishing)}`);
 }
});
test('pins of a spot the map has no marker for stay readable too',()=>{
 assert.deepEqual(placePins(null,[],[{x:100,y:180},{x:40,y:100}],[]),[on(100,180),on(40,100)]);
 const [parking,fishing]=placePins(null,[],[{x:100,y:100},{x:105,y:108}],[]);
 assert.ok(!meet(filled(parking),filled(fishing)),JSON.stringify([parking,fishing]));
});
test('wherever the two points are, the pins never overlap and never cover the selected marker',()=>{
 const spots:{x:number;y:number}[]=[];
 for(let x=16;x<=226;x+=6)for(let y=34;y<=208;y+=6)spots.push({x,y});
 for(const [members,flagWidth] of [[0,0],[0,33],[3,33],[12,0]]){
  const own=leaderBoxes(members,flagWidth),circle={left:75,top:75,right:125,bottom:125},marker=[...own,circle];
  let bad='';
  for(const parking of spots){
   for(const fishing of spots){
    const [p,f]=placePins(chosen,own,[parking,fishing],[]).map(filled);
    if(meet(p,f)||marker.some(box=>meet(p,box)||meet(f,box))){bad=JSON.stringify({members,flagWidth,parking,fishing,p,f});break}
   }
   if(bad)break;
  }
  assert.equal(bad,'');
 }
});
