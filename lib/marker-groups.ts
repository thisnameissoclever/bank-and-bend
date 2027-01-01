import type {DisplayDensity} from './display-density.ts';
// Screen-space grouping for map markers, shared by the Leaflet and Google maps. No DOM here.
// Items arrive in list order, so the spot the list ranks first is the one a group shows.
export type MarkerItem={id:string;x:number;y:number;flagWidth:number;paid:boolean;flag?:string;ring?:number};
export type MarkerGroup={id:string;memberIds:string[]};
export type Point={x:number;y:number};
export type Padding={top:number;right:number;bottom:number;left:number};
export type Box={left:number;top:number;right:number;bottom:number};
export type FitView={zoom:number;x:number;y:number};

/** Whether the map's edge cuts any of a drawn box, so a count or tag in it could read as something else. */
export const isCut=(box:Box,area:Box)=>box.left<area.left-.5||box.right>area.right+.5||box.top<area.top-.5||box.bottom>area.bottom+.5;
/** Whether any of a drawn box is inside the map. */
export const isInView=(box:Box,area:Box)=>box.right>area.left&&box.left<area.right&&box.bottom>area.top&&box.top<area.bottom;
/** Calls run once on the next frame, however many times it is asked for before then. */
export function oncePerFrame(run:()=>void,schedule:(frame:()=>void)=>void):()=>void{
 let waiting=false;
 return ()=>{if(waiting)return;waiting=true;schedule(()=>{waiting=false;run()})};
}
/** From this zoom on, spots that still overlap are drawn ungrouped, so a +N always leads somewhere. */
export const SPLIT_ZOOM=18;
/** The closest zoom a fit of a group's spots chooses. */
export const GROUP_FIT_ZOOM=15;
/** Parking and fishing pins show from this zoom. A list selection keeps a closer zoom or goes to 11, and Inspect parking & bank lands at 12 or closer. */
export const PIN_ZOOM=12;
export const pinsShown=(zoom:number)=>zoom>=PIN_ZOOM;

/**
 * A parking or fishing pin. x and y are the bottom center of its 28 px square. angle is null for a pin on its point.
 * For a moved pin it is the direction, in degrees, from the square's center to its true point.
 */
export type PinPlace={x:number;y:number;angle:number|null};
// The selected marker's circle is drawn 1.2 times its size.
const SELECTED_RADIUS=25,PIN=28,HALF=PIN/2;
// A pin moves at most this far. Covering a neighbor, or crossing the two pins' lines back, costs as much as distance squared.
const REACH=96,NEIGHBOR=576,CROSS=2000;
// Screen pixels are fractions, so a pin against an edge can round to just inside it. That is a touch, not an overlap.
const TOUCH=-1e-6;
const selectedCircle=({x,y}:Point):Box=>({left:x-SELECTED_RADIUS,top:y-SELECTED_RADIUS,right:x+SELECTED_RADIUS,bottom:y+SELECTED_RADIUS});
const body=(p:Point):Box=>({left:p.x-HALF,top:p.y-PIN,right:p.x+HALF,bottom:p.y});
const turn=(a:Point,b:Point,c:Point)=>Math.sign((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x));
const crosses=(a:Point,b:Point,c:Point,d:Point)=>turn(a,b,c)*turn(a,b,d)<0&&turn(c,d,a)*turn(c,d,b)<0;

/**
 * Where the selected spot's pins go. `footprintBoxes` is what that spot's marker draws. No pin covers any of it or
 * its circle, the two pins never overlap, and no pin moves more than 96 px. Among the places that satisfy this, the
 * pins move the least, cover the fewest neighboring markers, and keep the lines to their points from crossing.
 * A marker of null, for a spot the filters hide, leaves only the pins to keep apart.
 */
export function placePins(marker:Point|null,footprintBoxes:Box[],points:Point[],others:Box[]):PinPlace[]{
 const own=marker?[...footprintBoxes,selectedCircle(marker)]:[];
 const near=(b:Box)=>points.some(p=>b.left<p.x+REACH+HALF&&b.right>p.x-REACH-HALF&&b.top<p.y+REACH&&b.bottom>p.y-REACH-PIN);
 const nearby=others.filter(near),boxes=[...own,...nearby];
 // The candidates are complete: the nearest free place along each axis is the point itself, against a box's edge,
 // or one pin width from either, and two pins that push each other apart sit around their midpoint.
 const spread=(values:number[])=>[...new Set(values.flatMap(v=>[v,v-PIN,v+PIN]))];
 const middle=(axis:'x'|'y')=>points.length===2?[(points[0][axis]+points[1][axis])/2-HALF,(points[0][axis]+points[1][axis])/2+HALF]:[];
 const xs=spread([...points.map(p=>p.x),...boxes.flatMap(b=>[b.left-HALF,b.right+HALF]),...middle('x')]);
 const ys=spread([...points.map(p=>p.y),...boxes.flatMap(b=>[b.top,b.bottom+PIN]),...middle('y')]);
 // Each column of candidates is checked against only the boxes beside it.
 const beside=(list:Box[],x:number)=>list.filter(b=>x-HALF<b.right+TOUCH&&b.left<x+HALF+TOUCH);
 const lists=points.map(p=>{
  const list:{x:number;y:number;cost:number}[]=[];
  for(const x of xs){
   const across=(x-p.x)**2;if(across>REACH**2)continue;
   const mine=beside(own,x),theirs=beside(nearby,x);
   for(const y of ys){
    const distance=across+(y-p.y)**2;if(distance>REACH**2)continue;
    const pin=body({x,y});if(overlaps([pin],mine,TOUCH))continue;
    let cost=distance;
    if(x!==p.x||y!==p.y)for(const box of theirs)if(pin.top<box.bottom+TOUCH&&box.top<pin.bottom+TOUCH)cost+=NEIGHBOR;
    list.push({x,y,cost});
   }
  }
  return list.sort((a,b)=>a.cost-b.cost||a.y-b.y||a.x-b.x);
 });
 let best:Point[]=lists.map((list,i)=>list[0]??points[i]);
 if(points.length===2){
  const [first,second]=lists;let total=Infinity;
  for(const a of first){
   if(!second.length||a.cost+second[0].cost>=total)break;
   for(const b of second){
    const sum=a.cost+b.cost;if(sum>=total)break;
    if(overlaps([body(a)],[body(b)],TOUCH))continue;
    const full=sum+(crosses({x:a.x,y:a.y-HALF},points[0],{x:b.x,y:b.y-HALF},points[1])?CROSS:0);
    if(full<total){total=full;best=[a,b];}
   }
  }
 }
 return best.map(({x,y},i)=>{const p=points[i];return {x,y,angle:x===p.x&&y===p.y?null:Math.atan2(p.y-(y-HALF),p.x-x)*180/Math.PI};});
}

export const countWidth=(count:number)=>30+7.5*String(count).length;
/** Where the +N tab starts, right of the marker's center. It is tucked 12 px under the flag, or under the circle. */
export const countOffset=(flagWidth:number,ring=0)=>flagWidth?flagWidth+2:9+ring;
/** How much farther than a plain circle a marker reaches: a selected circle is larger, and an unavailable one has a ring. */
export const ringReach=(selected:boolean,unavailable:boolean)=>(selected?5:0)+(unavailable?5:0);
export const countLabel=(count:number,name:string)=>`Zoom in to ${count} more ${count===1?'spot':'spots'} near ${name}`;

/** The boxes a leader draws: its circle, its flag, its badge, and its +N when it has members. */
export function footprint(item:MarkerItem,members:number):Box[]{
 const {x,y,flagWidth,paid,ring}=item;
 const boxes:Box[]=[{left:x-21-(ring??0),top:y-21-(ring??0),right:x+21+(ring??0),bottom:y+21+(ring??0)}];
 if(flagWidth)boxes.push({left:x+14,top:y-12,right:x+14+flagWidth,bottom:y+12});
 // The +N selection area is 44 px tall, so it never takes a neighbor's tap.
 if(members){const left=x+countOffset(flagWidth,ring);boxes.push({left,top:y-22,right:left+countWidth(members),bottom:y+22});}
 if(paid)boxes.push({left:x-26,top:y-26,right:x-7,bottom:y-7});
 return boxes;
}
// Balanced keeps its established grouping clearance; other modes use the complete visible ring.
const balancedFootprint=(item:MarkerItem,members:number)=>{const boxes=footprint(item,members);boxes[0]={left:item.x-21,top:item.y-21,right:item.x+21,bottom:item.y+21};return boxes};
const overlaps=(a:Box[],b:Box[],gap:number)=>a.some(r=>b.some(s=>r.left<s.right+gap&&s.left<r.right+gap&&r.top<s.bottom+gap&&s.top<r.bottom+gap));

const GROUP_GRID_THRESHOLD=48;
const GROUP_CELL=96;
const GRID_SHIFT=33554432;
const GRID_STRIDE=67108864;

function groupKey(cx:number,cy:number,ox:number,oy:number):number|string{
 const dx=cx-ox,dy=cy-oy;
 if(dx>-GRID_SHIFT&&dx<GRID_SHIFT&&dy>-GRID_SHIFT&&dy<GRID_SHIFT){
  return (dx+GRID_SHIFT)*GRID_STRIDE+(dy+GRID_SHIFT);
 }
 return `${cx},${cy}`;
}

function registerLeaderCells(grid:Map<number|string,number[]>,leaderIndex:number,boxes:Box[],ox:number,oy:number,added?:Set<number|string>){
 for(let bi=0;bi<boxes.length;bi++){
  const b=boxes[bi];
  const minX=Math.floor(b.left/GROUP_CELL),maxX=Math.floor(b.right/GROUP_CELL);
  const minY=Math.floor(b.top/GROUP_CELL),maxY=Math.floor(b.bottom/GROUP_CELL);
  for(let cx=minX;cx<=maxX;cx++){
   for(let cy=minY;cy<=maxY;cy++){
    const key=groupKey(cx,cy,ox,oy);
    if(added){
     if(added.has(key))continue;
     added.add(key);
    }
    let bucket=grid.get(key);
    if(!bucket){bucket=[];grid.set(key,bucket);}
    if(!added&&bucket.length&&bucket[bucket.length-1]===leaderIndex)continue;
    bucket.push(leaderIndex);
   }
  }
 }
}

function groupMarkersDirect(ordered:MarkerItem[],gap:number):MarkerGroup[]{
 const leaders:{item:MarkerItem;members:string[];boxes:Box[]}[]=[];
 for(const item of ordered){
  const boxes=balancedFootprint(item,0),leader=leaders.find(l=>overlaps(l.boxes,boxes,gap));
  if(leader)leader.members.push(item.id);else leaders.push({item,members:[],boxes});
 }
 // A new +N tab can cover a later leader, so merge until nothing changes.
 for(let changed=true;changed;){
  changed=false;
  for(const l of leaders)l.boxes=balancedFootprint(l.item,l.members.length);
  for(let i=0;i<leaders.length;i++)for(let j=i+1;j<leaders.length;j++){
   if(!overlaps(leaders[i].boxes,leaders[j].boxes,gap))continue;
   leaders[i].members.push(leaders[j].item.id,...leaders[j].members);
   leaders[i].boxes=balancedFootprint(leaders[i].item,leaders[i].members.length);
   leaders.splice(j--,1);changed=true;
  }
 }
 return leaders.map(l=>({id:l.item.id,memberIds:l.members}));
}

function balancedGroups(items:MarkerItem[],{gap=3,selectedId=null,zoom=0}:{gap?:number;selectedId?:string|null;zoom?:number}={}):MarkerGroup[]{
 const ordered=[...items].sort((a,b)=>Number(b.id===selectedId)-Number(a.id===selectedId));
 if(zoom>=SPLIT_ZOOM)return ordered.map(item=>({id:item.id,memberIds:[]}));
 if(ordered.length<=GROUP_GRID_THRESHOLD)return groupMarkersDirect(ordered,gap);
 const ox=Math.floor(ordered[0].x/GROUP_CELL),oy=Math.floor(ordered[0].y/GROUP_CELL);
 const phase1Grid=new Map<number|string,number[]>();
 let leaders:{item:MarkerItem;members:string[];boxes:Box[]}[]=[];
 for(const item of ordered){
  const boxes=balancedFootprint(item,0);
  let best=Infinity;
  for(let bi=0;bi<boxes.length;bi++){
   const b=boxes[bi];
   const minX=Math.floor((b.left-gap)/GROUP_CELL),maxX=Math.floor((b.right+gap)/GROUP_CELL);
   const minY=Math.floor((b.top-gap)/GROUP_CELL),maxY=Math.floor((b.bottom+gap)/GROUP_CELL);
   for(let cx=minX;cx<=maxX;cx++){
    for(let cy=minY;cy<=maxY;cy++){
     const bucket=phase1Grid.get(groupKey(cx,cy,ox,oy));
     if(!bucket)continue;
     for(let k=0;k<bucket.length;k++){
      const idx=bucket[k];
      if(idx<best&&overlaps(leaders[idx].boxes,boxes,gap))best=idx;
     }
    }
   }
  }
  if(best<Infinity)leaders[best].members.push(item.id);
  else{
   const idx=leaders.length;
   leaders.push({item,members:[],boxes});
   registerLeaderCells(phase1Grid,idx,boxes,ox,oy,new Set());
  }
 }
 // A new +N tab can cover a later leader, so merge until nothing changes while preserving exact pass order.
 for(let changed=true;changed;){
  changed=false;
  const grid=new Map<number|string,number[]>();
  const addedSets:Set<number|string>[]=new Array(leaders.length);
  const alive=new Uint8Array(leaders.length);
  for(let i=0;i<leaders.length;i++){
   leaders[i].boxes=balancedFootprint(leaders[i].item,leaders[i].members.length);
   alive[i]=1;
   const added=new Set<number|string>();
   addedSets[i]=added;
   registerLeaderCells(grid,i,leaders[i].boxes,ox,oy,added);
  }
  for(let i=0;i<leaders.length;i++){
   if(!alive[i])continue;
   let scanFrom=i+1;
   while(true){
    const boxes=leaders[i].boxes;
    let nextJ=Infinity;
    for(let bi=0;bi<boxes.length;bi++){
     const b=boxes[bi];
     const minX=Math.floor((b.left-gap)/GROUP_CELL),maxX=Math.floor((b.right+gap)/GROUP_CELL);
     const minY=Math.floor((b.top-gap)/GROUP_CELL),maxY=Math.floor((b.bottom+gap)/GROUP_CELL);
     for(let cx=minX;cx<=maxX;cx++){
      for(let cy=minY;cy<=maxY;cy++){
       const bucket=grid.get(groupKey(cx,cy,ox,oy));
       if(!bucket)continue;
       for(let k=0;k<bucket.length;k++){
        const j=bucket[k];
        if(j>=scanFrom&&j<nextJ&&alive[j]&&overlaps(boxes,leaders[j].boxes,gap))nextJ=j;
       }
      }
     }
    }
    if(nextJ===Infinity)break;
    leaders[i].members.push(leaders[nextJ].item.id,...leaders[nextJ].members);
    leaders[i].boxes=balancedFootprint(leaders[i].item,leaders[i].members.length);
    registerLeaderCells(grid,i,leaders[i].boxes,ox,oy,addedSets[i]);
    alive[nextJ]=0;
    changed=true;
    scanFrom=nextJ+1;
   }
  }
  if(changed){
   const nextLeaders:{item:MarkerItem;members:string[];boxes:Box[]}[]=[];
   for(let i=0;i<leaders.length;i++)if(alive[i])nextLeaders.push(leaders[i]);
   leaders=nextLeaders;
  }
 }
 return leaders.map(l=>({id:l.item.id,memberIds:l.members}));
}

type GroupOptions={gap?:number;selectedId?:string|null;zoom?:number;density?:DisplayDensity};
/** Derive each density from the same balanced groups, preserving their leaders. */
function densityGroups(items:MarkerItem[],baseline:MarkerGroup[],density:DisplayDensity,order:string[]):MarkerGroup[]{
 if(density==='balanced')return baseline;
 const byId=new Map(items.map(item=>[item.id,item]));
 const groups=baseline.map(group=>({id:group.id,memberIds:[...group.memberIds]}));
 if(density==='comfy'){
  for(let changed=true;changed;){
   changed=false;
   for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
    if(!overlaps(footprint(byId.get(groups[i].id)!,groups[i].memberIds.length),footprint(byId.get(groups[j].id)!,groups[j].memberIds.length),22))continue;
    groups[i].memberIds.push(groups[j].id,...groups[j].memberIds);groups.splice(j--,1);changed=true;
   }
  }
  return groups;
 }
 // A promoted marker must clear every existing leader, including the parent's changed count.
 for(const parent of [...groups]){
  for(const id of [...parent.memberIds]){
   const remaining=parent.memberIds.filter(member=>member!==id),candidate=footprint(byId.get(id)!,0);
   if(groups.some(group=>overlaps(candidate,footprint(byId.get(group.id)!,group===parent?remaining.length:group.memberIds.length),1)))continue;
   parent.memberIds=remaining;groups.push({id,memberIds:[]});
  }
 }
 const rank=new Map(order.map((id,index)=>[id,index]));
 groups.sort((a,b)=>rank.get(a.id)!-rank.get(b.id)!);
 return groups;
}
export function groupMarkers(items:MarkerItem[],options:GroupOptions={}):MarkerGroup[]{
 const baseline=balancedGroups(items,options);
 return (options.zoom??0)>=SPLIT_ZOOM?baseline:densityGroups(items,baseline,options.density??'balanced',[...items].sort((a,b)=>Number(b.id===options.selectedId)-Number(a.id===options.selectedId)).map(item=>item.id));
}
export type GroupContext={zoom:number;selectedId:string|null;sort:string;weights:string;filters:string;density?:DisplayDensity};
/** Keep each density through a pan or road-time reorder until grouping inputs change. */
export function createGrouper(){
 let lastContext='',lastItems=new Map<string,string>(),baseline:MarkerGroup[]=[],order:string[]=[],source:MarkerItem[]=[];
 let cached:Partial<Record<DisplayDensity,MarkerGroup[]>>={};
 const itemSig=(i:MarkerItem)=>`${i.flag??''}:${i.flagWidth}:${Number(i.paid)}:${i.ring??0}`;
 return (items:MarkerItem[],context:GroupContext):MarkerGroup[]=>{
  const nextContext=`${context.zoom}\0${context.selectedId??''}\0${context.sort}\0${context.weights}\0${context.filters}`;
  let same=nextContext===lastContext&&items.length===lastItems.size;
  if(same){
   for(let i=0;i<items.length;i++){
    const item=items[i];
    if(lastItems.get(item.id)!==itemSig(item)){same=false;break;}
   }
  }
  if(!same){
   lastContext=nextContext;
   lastItems=new Map(items.map(i=>[i.id,itemSig(i)]));
   source=items.map(i=>({...i}));
   baseline=balancedGroups(source,{selectedId:context.selectedId,zoom:context.zoom});
   order=[...source].sort((a,b)=>Number(b.id===context.selectedId)-Number(a.id===context.selectedId)).map(item=>item.id);
   cached={balanced:baseline};
  }
  if(context.zoom>=SPLIT_ZOOM)return baseline;
  const density=context.density??'balanced';
  return cached[density]??(cached[density]=densityGroups(source,baseline,density,order));
 };
}

type FitOptions={zoom:number;width:number;height:number;padding:Padding;snap:number;maxZoom:number};
/**
 * The zoom that fits the points inside the padded map, and the point to center on. Points are screen
 * pixels at the current zoom from either map, and the center comes back in those same pixels.
 */
export function fitView(points:Point[],{zoom,width,height,padding,snap,maxZoom}:FitOptions):FitView{
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const room=(size:number,span:number)=>span>0?Math.max(40,size)/span:Infinity;
 const scale=Math.min(room(width-padding.left-padding.right,maxX-minX),room(height-padding.top-padding.bottom,maxY-minY));
 const fitted=Math.min(maxZoom,Math.floor((zoom+Math.log2(scale))/snap+1e-9)*snap);
 const shrink=2**(fitted-zoom);
 return {zoom:fitted,x:(minX+maxX)/2+(padding.right-padding.left)/2/shrink,y:(minY+maxY)/2+(padding.bottom-padding.top)/2/shrink};
}

// Room kept between a footprint and the map's edge, and between a footprint and a control.
const MARGIN=8,CLEARANCE=4;
/** Under this width the map hides its key and scale bar, and a fit that cannot hold every spot shows one marker. */
export const NARROW_MAP=260;
export type ClearOptions={zoom:number;width:number;height:number;obstacles:Box[];snap:number;minZoom:number;maxZoom:number;selectedId?:string|null;density?:DisplayDensity};

/** The point nearest (x,y) that lies inside the range and strictly inside none of the blocked boxes. */
function freePoint(range:Box,blocked:Box[],x:number,y:number):Point|null{
 const within=(value:number,low:number,high:number)=>value>=low&&value<=high;
 let best:Point|null=null,distance=Infinity;
 // A free area's nearest point is at the wanted position, a range end, or a blocked box's edge.
 const columns=[x,range.left,range.right,...blocked.flatMap(b=>[b.left,b.right])].filter(v=>within(v,range.left,range.right)).sort((a,b)=>Math.abs(a-x)-Math.abs(b-x));
 for(const column of columns){
  if((column-x)**2>=distance)break;
  const here=blocked.filter(b=>column>b.left&&column<b.right);
  for(const row of [y,range.top,range.bottom,...here.flatMap(b=>[b.top,b.bottom])]){
   const next=(column-x)**2+(row-y)**2;
   if(next<distance&&within(row,range.top,range.bottom)&&!here.some(b=>row>b.top&&row<b.bottom)){best={x:column,y:row};distance=next;}
  }
 }
 return best;
}

/**
 * How far to move everything so that each box is inside the map and clear of each obstacle, as close to the wanted
 * move as possible. `keep` limits the move. Returns null when no move does it.
 */
function clearMove(boxes:Box[],keep:Box,width:number,height:number,obstacles:Box[],wanted:Point):Point|null{
 const range:Box={
  left:Math.max(MARGIN-Math.min(...boxes.map(b=>b.left)),keep.left),right:Math.min(width-MARGIN-Math.max(...boxes.map(b=>b.right)),keep.right),
  top:Math.max(MARGIN-Math.min(...boxes.map(b=>b.top)),keep.top),bottom:Math.min(height-MARGIN-Math.max(...boxes.map(b=>b.bottom)),keep.bottom),
 };
 if(range.left>range.right||range.top>range.bottom)return null;
 // The moves that would put a box on an obstacle.
 const blocked=obstacles.flatMap(o=>boxes.map(b=>({left:o.left-CLEARANCE-b.right,right:o.right+CLEARANCE-b.left,top:o.top-CLEARANCE-b.bottom,bottom:o.bottom+CLEARANCE-b.top})));
 const clamp=(value:number,low:number,high:number)=>Math.min(high,Math.max(low,value));
 return freePoint(range,blocked,clamp(wanted.x,range.left,range.right),clamp(wanted.y,range.top,range.bottom));
}

/**
 * The closest view in which every spot is on the map and every drawn footprint is inside it and clear of each obstacle.
 * It tries each zoom step from close to far, centered first and then shifted just enough to clear the obstacles.
 * Items are pixels at the current zoom from either map, and the returned center is in those same pixels.
 * Obstacles are in map pixels. When no view qualifies, the plain bounds fit of the map is returned.
 */
export function fitMarkers(items:MarkerItem[],{zoom,width,height,obstacles,snap,minZoom,maxZoom,selectedId=null,density}:ClearOptions):FitView{
 for(let next=Math.floor(maxZoom/snap)*snap;next>=minZoom;next-=snap){
  const scale=2**(next-zoom),scaled=items.map(i=>({...i,x:i.x*scale,y:i.y*scale}));
  const xs=scaled.map(p=>p.x),ys=scaled.map(p=>p.y);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  if(maxX-minX>width||maxY-minY>height)continue;
  const byId=new Map(scaled.map(i=>[i.id,i]));
  const boxes=groupMarkers(scaled,{selectedId,zoom:next,density}).flatMap(g=>footprint(byId.get(g.id)!,g.memberIds.length));
  // Every spot and every footprint stays inside the map.
  const move=clearMove(boxes,{left:-minX,right:width-maxX,top:-minY,bottom:height-maxY},width,height,obstacles,{x:(width-minX-maxX)/2,y:(height-minY-maxY)/2});
  if(move)return {zoom:next,x:(width/2-move.x)/scale,y:(height/2-move.y)/scale};
 }
 const plain=fitView(items,{zoom,width,height,padding:{top:65,right:55,bottom:65,left:55},snap,maxZoom});
 const fitted=Math.max(minZoom,plain.zoom);
 if(width>=NARROW_MAP)return {...plain,zoom:fitted};
 // A narrow map cannot hold the whole region, so it shows one marker: the selected one, or else the marker that stands
 // for the most spots. A marker too wide for the map has its score centered.
 const scale=2**(fitted-zoom),scaled=items.map(i=>({...i,x:i.x*scale,y:i.y*scale}));
 const groups=groupMarkers(scaled,{selectedId,zoom:fitted,density});
 const shown=groups.find(g=>g.id===selectedId)??groups.reduce((a,b)=>b.memberIds.length>a.memberIds.length?b:a);
 const leader=scaled.find(i=>i.id===shown.id)!,boxes=footprint(leader,shown.memberIds.length);
 const left=Math.min(...boxes.map(b=>b.left)),right=Math.max(...boxes.map(b=>b.right));
 return {zoom:fitted,x:(right-left<=width-2*MARGIN?(left+right)/2:leader.x)/scale,y:leader.y/scale};
}

/** The closest zoom for a spot with no pins to inspect. */
export const INSPECT_SPOT_ZOOM=16;
/**
 * The view for Inspect parking & bank: both pins, and the spot's marker with its tag and +N, on the map and clear of
 * each obstacle. It starts from the plain fit of the pins and zooms out until the pins, placed as they will be drawn,
 * qualify. Items are the filtered spots. The spot has no marker when the filters hide it.
 */
export function fitAccess(items:MarkerItem[],spot:{id:string}&Point,points:Point[],{zoom,width,height,obstacles,snap,minZoom,maxZoom,density}:ClearOptions):FitView{
 const targets:Point[]=points.length?points:[spot];
 const closest=points.length?Math.max(PIN_ZOOM,fitView(points,{zoom,width,height,padding:{top:95,right:95,bottom:95,left:95},snap,maxZoom}).zoom):INSPECT_SPOT_ZOOM;
 const lowest=points.length?Math.max(minZoom,PIN_ZOOM):minZoom;
 const middle=(values:number[])=>(Math.min(...values)+Math.max(...values))/2;
 const center={x:middle(targets.map(p=>p.x)),y:middle(targets.map(p=>p.y))};
 for(let next=closest;next>=lowest;next-=snap){
  const scale=2**(next-zoom),scaled=items.map(i=>({...i,x:i.x*scale,y:i.y*scale}));
  const byId=new Map(scaled.map(i=>[i.id,i])),marker=byId.get(spot.id);
  const groups=groupMarkers(scaled,{selectedId:spot.id,zoom:next,density});
  const memberCount=new Map(groups.map(g=>[g.id,g.memberIds.length]));
  const drawn=(id:string)=>footprint(byId.get(id)!,memberCount.get(id)!);
  const own=marker?drawn(spot.id):[],others=groups.flatMap(g=>g.id===spot.id?[]:drawn(g.id));
  const scaledPoints=targets.map(p=>({x:p.x*scale,y:p.y*scale}));
  const places=points.length?placePins(marker??null,own,scaledPoints,others):[];
  const boxes=[
   ...own,...marker?[selectedCircle(marker)]:[],...places.map(body),
   ...scaledPoints.map(p=>({left:p.x,right:p.x,top:p.y,bottom:p.y})),
  ];
  const move=clearMove(boxes,{left:-Infinity,right:Infinity,top:-Infinity,bottom:Infinity},width,height,obstacles,{x:width/2-center.x*scale,y:height/2-center.y*scale});
  if(move)return {zoom:next,x:(width/2-move.x)/scale,y:(height/2-move.y)/scale};
 }
 // No view qualifies, so the pins go in the middle of the map.
 return {zoom:closest,x:center.x,y:center.y};
}

/** Selecting +N fits the group, whose leader comes first. When that would not zoom in, it zooms in two levels around the leader. */
export function groupView(group:MarkerItem[],options:Omit<ClearOptions,'maxZoom'|'selectedId'>):FitView{
 const leader=group[0],fit=fitMarkers(group,{...options,maxZoom:GROUP_FIT_ZOOM,selectedId:leader.id});
 if(fit.zoom>options.zoom)return fit;
 const zoom=Math.min(SPLIT_ZOOM,options.zoom+2);
 return {zoom,x:leader.x,y:leader.y};
}
