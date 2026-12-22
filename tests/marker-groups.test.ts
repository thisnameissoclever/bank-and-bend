import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groupMarkers,createGrouper,countLabel,countWidth,fitView,fitClearOfKey,groupView,SPLIT_ZOOM,type MarkerItem} from '../lib/marker-groups.ts';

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
 const group=createGrouper(),view={zoom:9,selectedId:null,sort:'drive',weights:'w'};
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
 const group=createGrouper(),view={zoom:9,selectedId:null,sort:'recent',weights:'w'};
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
test('fits clear the key on whichever side leaves the closer zoom',()=>{
 const points=[{x:0,y:0},{x:700,y:10}],key={left:22,top:560,right:194,bottom:734};
 const wide=fitClearOfKey(points,{zoom:9,...size,key,topControls:62,phone:false,snap:.5,maxZoom:15});
 assert.equal(wide.padding.left,60);assert.ok(wide.padding.bottom>=800-560,'a wide group clears the key from above');
 const tall=fitClearOfKey([{x:0,y:0},{x:10,y:600}],{zoom:9,...size,key,topControls:62,phone:false,snap:.5,maxZoom:15});
 assert.ok(tall.padding.left>=194,'a tall group clears the key from the side');assert.equal(tall.padding.bottom,70);
 const open=fitClearOfKey(points,{zoom:9,...size,key:null,topControls:62,phone:false,snap:.5,maxZoom:15});
 assert.deepEqual(open.padding,{top:125,right:150,bottom:70,left:60});
 assert.equal(fitClearOfKey(points,{zoom:9,...size,key:null,topControls:117,phone:true,snap:.5,maxZoom:15}).padding.top,147,'the phone filter bar raises the top padding');
});
test('+N from zoom 15 always raises the zoom, and never past 18',()=>{
 const leader={x:0,y:0},options={...size,key:null,topControls:0,phone:false,snap:.5};
 for(const zoom of [9,14.5,15,15.5,16,17,17.5]){
  for(const members of [[{x:0,y:0}],[{x:30,y:0}],[{x:400,y:300}]]){
   const view=groupView(leader,members,{...options,zoom});
   assert.ok(view.zoom>zoom&&view.zoom<=18,`from ${zoom} to ${view.zoom}`);
  }
 }
 assert.deepEqual(groupView(leader,[{x:30,y:0}],{...options,zoom:15}),{zoom:17,x:0,y:0});
});
