import {test} from 'node:test';
import {normalizeDisplayDensity,DISPLAY_DENSITY_KEY} from '../lib/display-density.ts';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {supportedPin,type Spot} from '../lib/model.ts';
import {groupMarkers,createGrouper,countLabel,countWidth,footprint,fitView,fitMarkers,fitAccess,groupView,placePins,pinsShown,PIN_ZOOM,SPLIT_ZOOM,NARROW_MAP,isCut,isInView,oncePerFrame,countOffset,ringReach,type Box,type MarkerItem} from '../lib/marker-groups.ts';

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
test('at map widths from 92 to 360 px, Fit all shows every marker clear or one marker with its score on the map',()=>{
 const region=[item('lone',0,0,{flagWidth:33}),item('a',9000,3000,{flagWidth:33,paid:true}),item('b',9001,3000,{flagWidth:33}),item('c',9002,3000)];
 for(let width=92;width<=360;width+=4)for(const selectedId of [null,'lone','a'])for(const items of [region,[item('a',0,0,{flagWidth:33}),item('b',5,0),item('c',9,4)]]){
  // The zoom buttons, the map buttons, and the top row of a narrow map.
  const height=800,obstacles=[box(8,14,width-8,150),box(width-49,596,width-12,672),box(width-52,680,width-12,750)];
  const view=fitMarkers(items,{zoom:9,width,height,obstacles,snap:.5,minZoom:6,maxZoom:12,selectedId}),scale=2**(view.zoom-9);
  const drawn=items.map(i=>({...i,x:(i.x-view.x)*scale+width/2,y:(i.y-view.y)*scale+height/2}));
  const groups=groupMarkers(drawn,{selectedId,zoom:view.zoom});
  const circles=groups.map(g=>{const {x,y}=drawn.find(i=>i.id===g.id)!;return {left:x-21,top:y-21,right:x+21,bottom:y+21}});
  const inside=(b:Box)=>b.left>=0&&b.right<=width&&b.top>=0&&b.bottom<=height;
  const shown=circles.filter((c,n)=>inside(c)&&(selectedId===null||groups[n].id===selectedId||!groups.some(g=>g.id===selectedId)));
  assert.ok(width>=NARROW_MAP||shown.some(c=>!obstacles.some(o=>meet(c,o))),`${width} px, ${selectedId}: ${JSON.stringify(circles)}`);
 }
});
test('a marker too wide for a 92 px map has its score centered',()=>{
 const items=[item('a',0,0,{flagWidth:60}),item('far',9000,3000)];
 const view=fitMarkers(items,{zoom:9,width:92,height:800,obstacles:[],snap:.5,minZoom:6,maxZoom:12,selectedId:'a'});
 assert.deepEqual([view.x,view.y],[0,0]);
 const roomy=fitMarkers(items,{zoom:9,width:200,height:800,obstacles:[],snap:.5,minZoom:6,maxZoom:12,selectedId:'a'});
 assert.ok(roomy.x>0,'a marker that fits is centered whole');
});
test('at map widths from 92 to 360 px, Inspect keeps the pins and marker clear or centers the pins',()=>{
 const here={id:'s',x:1000,y:1000},points=[{x:990,y:1000},{x:1020,y:1010}];
 const items=[item('s',1000,1000,{flagWidth:33}),item('near',1004,1002,{flagWidth:33}),item('next',1060,1000)];
 for(let width=92;width<=360;width+=4){
  const height=800,obstacles=[box(8,14,width-8,150),box(width-49,596,width-12,672)];
  const view=fitAccess(items,here,points,{zoom:12,width,height,obstacles,snap:.5,minZoom:6,maxZoom:18}),scale=2**(view.zoom-12);
  const screen=(p:At)=>({x:(p.x-view.x)*scale+width/2,y:(p.y-view.y)*scale+height/2});
  const drawn=items.map(i=>({...i,...screen(i)})),groups=groupMarkers(drawn,{selectedId:'s',zoom:view.zoom});
  const boxes=(id:string)=>footprint(drawn.find(i=>i.id===id)!,groups.find(g=>g.id===id)!.memberIds.length);
  const own=boxes('s'),pins=placePins(drawn[0],own,points.map(screen),groups.flatMap(g=>g.id==='s'?[]:boxes(g.id))).map(filled);
  const clear=[...own,...pins].every(b=>b.left>=0&&b.right<=width&&b.top>=0&&b.bottom<=height&&!obstacles.some(o=>meet(b,o)));
  const at=points.map(screen),centered=Math.abs((at[0].x+at[1].x)/2-width/2)<1e-6;
  assert.ok(clear||centered,`${width} px at ${view.zoom}: ${JSON.stringify([own,pins])}`);
  assert.ok(width<236||clear,`${width} px holds the whole marker and both pins`);
 }
});
test('Inspect parking & bank leaves both pins and the marker clear of the map controls, for every spot that has them',()=>{
 const data=JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[];
 const world=(p:{lat:number;lng:number})=>{const size=256*2**12,sin=Math.sin(p.lat*Math.PI/180);return {x:(p.lng+180)/360*size,y:(.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*size}};
 const markers=data.map(spot=>({...item(spot.id,0,0,{flagWidth:33}),...world(spot)}));
 // The top row, the open key, the map buttons, and the zoom buttons, about where each map puts them.
 const maps=[
  {width:390,height:716,obstacles:[box(12,14,378,60),box(12,436,170,656),box(341,510,378,588),box(346,620,378,690)]},
  {width:682,height:824,obstacles:[box(22,22,660,60),box(22,540,194,758),box(621,620,660,696),box(630,710,672,780)]},
 ];
 let checked=0;
 for(const spot of data){
  const parking=supportedPin(spot,'parking'),fishing=supportedPin(spot,'fishing');if(!parking||!fishing)continue;checked++;
  const points=[world(parking),world(fishing)],here={id:spot.id,...world(spot)};
  const near=markers.filter(m=>Math.abs(m.x-here.x)<60&&Math.abs(m.y-here.y)<60);
  for(const {width,height,obstacles} of maps)for(const snap of [.5,1]){
   const view=fitAccess(near,here,points,{zoom:12,width,height,obstacles,snap,minZoom:6,maxZoom:18});
   assert.ok(pinsShown(view.zoom),`${spot.id} fits at ${view.zoom}`);
   const scale=2**(view.zoom-12),screen=(p:{x:number;y:number})=>({x:(p.x-view.x)*scale+width/2,y:(p.y-view.y)*scale+height/2});
   const drawn=near.map(m=>({...m,...screen(m)})),marker=drawn.find(m=>m.id===spot.id)!,groups=groupMarkers(drawn,{selectedId:spot.id,zoom:view.zoom});
   const leader=(id:string)=>footprint(drawn.find(m=>m.id===id)!,groups.find(g=>g.id===id)!.memberIds.length);
   const own=leader(spot.id),others=groups.flatMap(g=>g.id===spot.id?[]:leader(g.id));
   const pins=placePins(marker,own,points.map(screen),others).map(filled);
   for(const part of [...own,...pins]){
    assert.ok(part.left>=0&&part.top>=0&&part.right<=width&&part.bottom<=height,`${spot.id} off a ${width} px map`);
    assert.ok(!obstacles.some(o=>meet(part,o)),`${spot.id} under a control on a ${width} px map at ${view.zoom}`);
   }
  }
 }
 assert.ok(checked>100,`${checked} spots have both pins`);
});

const chosen={x:100,y:100,flagWidth:33};
const leaderBoxes=(members=0,flagWidth=33)=>footprint(item('s',100,100,{flagWidth}),members);
const circle:Box={left:75,top:75,right:125,bottom:125};
type At={x:number;y:number};
const filled=(pin:At):Box=>({left:pin.x-14,top:pin.y-28,right:pin.x+14,bottom:pin.y});
const meet=(a:Box,b:Box)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
const moved=(pin:At,point:At)=>Math.hypot(pin.x-point.x,pin.y-point.y);
const spots=(pins:At[])=>pins.map(({x,y})=>[x,y]);
/** What no placement may break: the marker stays clear, the pins stay apart, and neither goes far. */
function broken(marker:Box[],points:At[],placed:At[],reach:number){
 const boxes=placed.map(filled);
 if(boxes.length===2&&meet(boxes[0],boxes[1]))return 'the pins overlap';
 if(boxes.some(pin=>marker.some(box=>meet(pin,box))))return 'a pin covers the marker';
 return placed.some((pin,i)=>moved(pin,points[i])>reach+1e-9)?'a pin moved too far':'';
}
const neighbor:Box={left:44,top:129,right:86,bottom:171};
const neighborSets:Box[][]=[[],[neighbor],[{left:120,top:40,right:162,bottom:82},{left:30,top:40,right:72,bottom:82},{left:79,top:135,right:121,bottom:177},{left:185,top:80,right:227,bottom:122}]];

test('a pin takes the nearest place clear of the marker, a neighbor, and the other pin',()=>{
 assert.deepEqual(spots(placePins(chosen,leaderBoxes(0,0),[{x:62,y:78},{x:250,y:30}],[neighbor])),[[61,78],[250,30]]);
 assert.deepEqual(spots(placePins(chosen,leaderBoxes(0,0),[{x:42,y:30},{x:66,y:45}],[])),[[40,30],[68,45]]);
 for(const gap of [53,60,70])assert.deepEqual(spots(placePins(chosen,leaderBoxes(),[{x:100,y:100+gap},{x:100,y:100}],[])),[[100,100+gap],[100,75]],`parking ${gap} px below`);
});
test('pins stay apart, off the marker, and close, and each stays on its point unless it would cover the marker or the two need room',()=>{
 const grid:At[]=[];
 for(let x=10;x<=230;x+=33)for(let y=20;y<=220;y+=29)grid.push({x,y});
 for(const [members,flagWidth] of [[0,0],[0,33],[3,33]]){
  const own=leaderBoxes(members,flagWidth),marker=[...own,circle];
  for(const others of neighborSets)for(const parking of grid)for(const fishing of grid){
   const points=[parking,fishing],placed=placePins(chosen,own,points,others),name=()=>JSON.stringify({members,flagWidth,others:others.length,points,placed});
   const why=broken(marker,points,placed,64);if(why)assert.fail(`${why}: ${name()}`);
   const clear=!points.some(p=>marker.some(box=>meet(filled(p),box)))&&!meet(filled(parking),filled(fishing));
   if(clear&&placed.some(pin=>pin.angle!==null))assert.fail(`a clear pin moved: ${name()}`);
  }
 }
});
test('the pins move no farther than a search of every pixel finds',()=>{
 let seed=1;const random=(low:number,high:number)=>low+(seed=seed*48271%2147483647)%(high-low+1);
 const own=leaderBoxes(3),marker=[...own,circle],square=(pin:At,point:At)=>(pin.x-point.x)**2+(pin.y-point.y)**2;
 for(let k=0;k<25;k++){
  const points=[{x:random(50,150),y:random(60,150)},{x:random(50,150),y:random(60,150)}];
  const [first,second]=points.map(p=>{
   const free:{x:number;y:number;cost:number}[]=[];
   for(let x=p.x-90;x<=p.x+90;x++)for(let y=p.y-90;y<=p.y+90;y++)if(!marker.some(box=>meet(filled({x,y}),box)))free.push({x,y,cost:square({x,y},p)});
   return free.sort((a,b)=>a.cost-b.cost);
  });
  let best=Infinity;
  for(const a of first){if(a.cost+second[0].cost>=best)break;for(const b of second){if(a.cost+b.cost>=best)break;if(!meet(filled(a),filled(b))){best=a.cost+b.cost;break}}}
  const cost=placePins(chosen,own,points,[]).reduce((sum,pin,i)=>sum+square(pin,points[i]),0);
  assert.ok(cost<=best+1,`${JSON.stringify(points)}: ${cost} against ${best}`);
 }
});
test('a pin against a box edge is not rejected for rounding at fractional screen positions',()=>{
 const marker=item('a',511.7985993208847,482.2301335907201);
 const points=[{x:553.5245147821007,y:456.6329305206271},{x:477.40478490789224,y:534.8226091946906}];
 const others=[{left:532.2696423101861,top:413.9609041647233,right:574.2696423101861,bottom:455.9609041647233}];
 const [,fishing]=placePins(marker,footprint(marker,0),points,others);
 assert.ok(Math.abs(fishing.y-535.23013359072)<1e-6&&fishing.x===points[1].x,`${fishing.x},${fishing.y}`);
});
test('the lines from two moved pins to their points do not cross when another place costs little more',()=>{
 const marker=item('a',248.84335272889615,272.01469099653474,{flagWidth:33});
 const points=[{x:287.22038519380044,y:249.4630242798839},{x:270.29693648963024,y:276.4288977753215}];
 const placed=placePins(marker,footprint(marker,0),points,[]).map(p=>[Math.round(p.x),Math.round(p.y)]);
 assert.deepEqual(placed,[[293,249],[265,247]]);
});
test('markers too far off to reach change nothing, however many there are',()=>{
 const others=Array.from({length:600},(_,i)=>footprint(item('o'+i,(i%30)*97.3-1400,Math.floor(i/30)*89.7-900,{flagWidth:33}),i%4)).flat();
 const points=[{x:120.4,y:130.7},{x:88.2,y:95.1}];
 const near=others.filter(b=>points.some(p=>b.left<p.x+110&&b.right>p.x-110&&b.top<p.y+96&&b.bottom>p.y-124));
 assert.ok(near.length>0&&near.length<others.length/4,`${near.length} of ${others.length}`);
 assert.deepEqual(placePins(chosen,leaderBoxes(),points,others),placePins(chosen,leaderBoxes(),points,near));
});
test('a moved pin knows the direction of its point',()=>{
 const points=[{x:100,y:180},{x:100,y:100}],[parking,fishing]=placePins(chosen,leaderBoxes(),points,[]);
 assert.equal(parking.angle,null);
 assert.equal(fishing.angle,90,'straight down, from the square above the marker');
 for(const other of [[{x:42,y:30},{x:66,y:45}],[{x:70,y:100},{x:150,y:100}]]){
  placePins(chosen,leaderBoxes(),other,[]).forEach((pin,i)=>{
   if(pin.angle===null){assert.deepEqual([pin.x,pin.y],[other[i].x,other[i].y]);return}
   const x=other[i].x-pin.x,y=other[i].y-(pin.y-14);
   assert.ok(Math.abs(pin.angle-Math.atan2(y,x)*180/Math.PI)<1e-9,`${pin.angle}`);
  });
 }
});
test('pins of a spot the map has no marker for stay apart',()=>{
 assert.deepEqual(spots(placePins(null,[],[{x:100,y:180},{x:40,y:100}],[])),[[100,180],[40,100]]);
 const points=[{x:100,y:100},{x:105,y:108}];
 assert.equal(broken([],points,placePins(null,[],points,[]),64),'');
});
test('every spot with both pins keeps the rules from zoom 12 to 18',()=>{
 const data=JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[];
 const world=(p:{lat:number;lng:number},zoom:number)=>{const size=256*2**zoom,sin=Math.sin(p.lat*Math.PI/180);return {x:(p.lng+180)/360*size,y:(.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*size}};
 const both=data.flatMap(spot=>{const parking=supportedPin(spot,'parking'),fishing=supportedPin(spot,'fishing');return parking&&fishing?[{spot,parking,fishing}]:[]});
 assert.ok(both.length>100,`${both.length} spots have both pins`);
 for(let zoom=12;zoom<=18;zoom++){
  const markers=data.map(spot=>({...item(spot.id,0,0,{flagWidth:33}),...world(spot,zoom)}));
  for(const {spot,parking,fishing} of both){
   const center=world(spot,zoom),own=footprint({...item(spot.id,0,0,{flagWidth:33,paid:!!spot.paidFishing}),...center},12);
   const others=markers.filter(m=>m.id!==spot.id&&Math.abs(m.x-center.x)<400&&Math.abs(m.y-center.y)<400).flatMap(m=>footprint(m,0));
   const points=[world(parking,zoom),world(fishing,zoom)];
   const why=broken([...own,{left:center.x-25,top:center.y-25,right:center.x+25,bottom:center.y+25}],points,placePins(center,own,points,others),96);
   if(why)assert.fail(`${spot.id} at zoom ${zoom}: ${why}`);
  }
 }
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
test('the style sheet hides the key and scale bar under the same width the fit treats as narrow',()=>{
 const css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
 assert.ok(css.includes(`@container (max-width:${NARROW_MAP-1}px){.map-legend,.leaflet-control-scale{display:none}`));
});
test('a count the map edge cuts by any side is cut, and one wholly inside is not',()=>{
 const area=box(100,100,400,300);
 assert.equal(isCut(box(100,100,400,300),area),false);
 assert.equal(isCut(box(99.7,150,130,170),area),false,'a fraction of a pixel is rounding');
 for(const cut of [box(98,150,130,170),box(380,150,402,170),box(150,98,170,120),box(150,290,170,302),box(500,150,540,170)])assert.equal(isCut(cut,area),true,JSON.stringify(cut));
 assert.equal(isInView(box(98,150,130,170),area),true);assert.equal(isInView(box(400,150,440,170),area),false);
});
test('checks asked for many times before a frame run once, and can run again on a later frame',()=>{
 const frames:(()=>void)[]=[];let runs=0;
 const ask=oncePerFrame(()=>{runs++},frame=>frames.push(frame));
 ask();ask();ask();assert.equal(frames.length,1);assert.equal(runs,0);
 frames.shift()!();assert.equal(runs,1);
 ask();assert.equal(frames.length,1);frames.shift()!();assert.equal(runs,2);
});

test('a count starts clear of a selected circle and an unavailable ring',()=>{
 assert.equal(countOffset(0),9);
 assert.equal(countOffset(0,ringReach(false,true)),14);
 assert.equal(countOffset(0,ringReach(true,true)),19);
 // A tag already carries the count past the ring.
 assert.equal(countOffset(40,ringReach(true,true)),42);
 const plain=footprint(item('a',0,0),2),ringed=footprint(item('a',0,0,{ring:5}),2);
 assert.equal(ringed[1].left-plain[1].left,5);
});
test('reduced motion leaves map markers without transitions, so a move can be measured at once',()=>{
 const css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
 assert.match(css,/prefers-reduced-motion:reduce\)\{[^{}]*\.map-view \*:not\(\.leaflet-proxy\)\{transition:none!important\}/);
});


test('density derives nested groups and retains all IDs, including flags, rings and paid badges',()=>{
 const items=[item('a',0,0,{flagWidth:24,paid:true,ring:5}),item('b',10),item('c',110),item('d',180),item('e',180)];
 const balanced=groupMarkers(items,{selectedId:'b'}),comfy=groupMarkers(items,{selectedId:'b',density:'comfy'}),dense=groupMarkers(items,{selectedId:'b',density:'dense'});
 const ids=items.map(i=>i.id).sort();
 for(const groups of [balanced,comfy,dense])assert.deepEqual(every(groups),ids);
 const owner=(groups:typeof balanced,id:string)=>groups.find(g=>g.id===id||g.memberIds.includes(id))!.id;
 for(const group of balanced){
  assert.ok(dense.some(g=>g.id===group.id));
  for(const id of group.memberIds)assert.equal(owner(comfy,id),owner(comfy,group.id));
 }
 assert.equal(balanced[0].id,'b');assert.equal(comfy[0].id,'b');assert.equal(dense[0].id,'b');
});
test('dense can expose a hidden member and checks the changed count footprint',()=>{
 const items=[item('a',0),item('near',10),item('edge',69)];
 assert.deepEqual(leaders(groupMarkers(items)),['a']);
 assert.deepEqual(leaders(groupMarkers(items,{density:'dense'})),['a','edge']);
 const crowded=[item('a',0),...Array.from({length:10},(_,i)=>item('n'+i,0)),item('edge',76)];
 const dense=groupMarkers(crowded,{density:'dense'});
 const byId=new Map(crowded.map(i=>[i.id,i]));
 for(let i=0;i<dense.length;i++)for(let j=i+1;j<dense.length;j++){
  for(const a of footprint(byId.get(dense[i].id)!,dense[i].memberIds.length))for(const b of footprint(byId.get(dense[j].id)!,dense[j].memberIds.length))
   assert.ok(!(a.left<b.right+1&&b.left<a.right+1&&a.top<b.bottom+1&&b.top<a.bottom+1));
 }
});
test('density toggles retain the original baseline after reorder and pan',()=>{
 const group=createGrouper(),view={zoom:9,selectedId:null,sort:'drive',weights:'w',filters:'f'};
 const items=[item('a',0),item('near',10),item('edge',69)];
 const baseline=group(items,view);
 const moved=[...items].reverse().map(i=>({...i,x:i.x+200,y:i.y-100}));
 assert.deepEqual(leaders(group(moved,{...view,density:'dense'})),['a','edge']);
 assert.deepEqual(group(moved,{...view,density:'balanced'}),baseline);
 assert.deepEqual(leaders(group(moved,{...view,density:'comfy'})),['a']);
});
test('all densities draw coincident points separately from split zoom',()=>{
 const items=[item('a',0),item('b',0)];
 for(const density of ['comfy','balanced','dense'] as const){
  assert.deepEqual(leaders(groupMarkers(items,{zoom:18,density})),['a','b']);
  assert.deepEqual(leaders(createGrouper()(items,{zoom:18,selectedId:null,sort:'x',weights:'',filters:'',density})),['a','b']);
 }
});


test('display density defaults to balanced and accepts the three settings',()=>{
 assert.ok(DISPLAY_DENSITY_KEY);
 for(const density of ['comfy','balanced','dense'] as const)assert.equal(normalizeDisplayDensity(density),density);
 for(const invalid of [null,undefined,'other',0])assert.equal(normalizeDisplayDensity(invalid),'balanced');
});
test('fit and inspection calculate safely for each density',()=>{
 const items=[item('a',0,0,{flagWidth:40,ring:5,paid:true}),item('b',10),item('c',69),item('d',180,100)];
 const options={zoom:9,width:500,height:400,obstacles:[],snap:1,minZoom:6,maxZoom:12,selectedId:'a'};
 for(const density of ['comfy','balanced','dense'] as const){
  const fit=fitMarkers(items,{...options,density});
  const scale=2**(fit.zoom-options.zoom),screen=items.map(i=>({...i,x:(i.x-fit.x)*scale+250,y:(i.y-fit.y)*scale+200}));
  const byId=new Map(screen.map(i=>[i.id,i]));
  for(const group of groupMarkers(screen,{zoom:fit.zoom,selectedId:'a',density}))for(const box of footprint(byId.get(group.id)!,group.memberIds.length)){
   assert.ok(box.left>=0&&box.right<=500&&box.top>=0&&box.bottom<=400);
  }
  const inspect=fitAccess(items,{id:'a',x:0,y:0},[{x:0,y:0},{x:1,y:1}],{...options,maxZoom:18,density});
  assert.ok(Number.isFinite(inspect.x)&&Number.isFinite(inspect.y)&&Number.isFinite(inspect.zoom));
 }
});

test('grid groupMarkers matches brute-force reference on all catalog spots across zooms',()=>{
 const data=JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8')) as Spot[];
 assert.ok(data.length>500);
 const overlaps=(a:Box[],b:Box[],gap:number)=>a.some(r=>b.some(s=>r.left<s.right+gap&&s.left<r.right+gap&&r.top<s.bottom+gap&&s.top<r.bottom+gap));
 const balancedBox=(item:MarkerItem,members:number)=>{const boxes=footprint(item,members);boxes[0]={left:item.x-21,top:item.y-21,right:item.x+21,bottom:item.y+21};return boxes};
 const brute=(items:MarkerItem[],selectedId:string|null,zoom:number,gap=3)=>{
  const ordered=[...items].sort((a,b)=>Number(b.id===selectedId)-Number(a.id===selectedId));
  if(zoom>=SPLIT_ZOOM)return ordered.map(item=>({id:item.id,memberIds:[]}));
  const leaders:{item:MarkerItem;members:string[];boxes:Box[]}[]=[];
  for(const item of ordered){
   const boxes=balancedBox(item,0),leader=leaders.find(l=>overlaps(l.boxes,boxes,gap));
   if(leader)leader.members.push(item.id);else leaders.push({item,members:[],boxes});
  }
  for(let changed=true;changed;){
   changed=false;
   for(const l of leaders)l.boxes=balancedBox(l.item,l.members.length);
   for(let i=0;i<leaders.length;i++)for(let j=i+1;j<leaders.length;j++){
    if(!overlaps(leaders[i].boxes,leaders[j].boxes,gap))continue;
    leaders[i].members.push(leaders[j].item.id,...leaders[j].members);
    leaders[i].boxes=balancedBox(leaders[i].item,leaders[i].members.length);
    leaders.splice(j--,1);changed=true;
   }
  }
  return leaders.map(l=>({id:l.item.id,memberIds:l.members}));
 };
 const world=(p:{lat:number;lng:number},zoom:number)=>{const s=256*2**zoom,sin=Math.sin(p.lat*Math.PI/180);return {x:(p.lng+180)/360*s,y:(.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*s}};
 const selectedSample=data[Math.floor(data.length/2)].id;
 for(const zoom of [6,8,9,10,11,11.5,12,13,14,15,16,17,18]){
  const items:MarkerItem[]=data.map((spot,idx)=>({
   id:spot.id,
   ...world(spot,zoom),
   flagWidth:idx%3===0?33:idx%5===0?48:0,
   paid:!!spot.paidFishing||idx%11===0,
   ring:idx%7===0?5:0,
  }));
  for(const selectedId of [null,selectedSample]){
   assert.deepEqual(
    groupMarkers(items,{selectedId,zoom}),
    brute(items,selectedId,zoom),
    `zoom=${zoom} selectedId=${selectedId}`,
   );
  }
 }
});

test('density results are cached across pans, reorders, and density toggles',()=>{
 const group=createGrouper(),view={zoom:9,selectedId:null,sort:'drive',weights:'w',filters:'f'};
 const items=[item('a',0),item('near',10),item('edge',69)];
 const comfy=group(items,{...view,density:'comfy'}),dense=group(items,{...view,density:'dense'});
 const moved=[...items].reverse().map(i=>({...i,x:i.x+200,y:i.y-100}));
 assert.strictEqual(group(moved,{...view,density:'comfy'}),comfy);
 assert.strictEqual(group(moved,{...view,density:'dense'}),dense);
 assert.notStrictEqual(group(moved,{...view,density:'dense',filters:'changed'}),dense);
});
