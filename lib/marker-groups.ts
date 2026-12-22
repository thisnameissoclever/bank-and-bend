// Screen-space grouping for map markers, shared by the Leaflet and Google maps. No DOM here.
// Items arrive in list order, so the spot the list ranks first is the one a group shows.
export type MarkerItem={id:string;x:number;y:number;flagWidth:number;paid:boolean;flag?:string};
export type MarkerGroup={id:string;memberIds:string[]};
export type Point={x:number;y:number};
export type Padding={top:number;right:number;bottom:number;left:number};
export type Box={left:number;top:number;right:number;bottom:number};
export type FitView={zoom:number;x:number;y:number};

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
 const own=marker?[...footprintBoxes,{left:marker.x-SELECTED_RADIUS,top:marker.y-SELECTED_RADIUS,right:marker.x+SELECTED_RADIUS,bottom:marker.y+SELECTED_RADIUS}]:[];
 const near=(b:Box)=>points.some(p=>b.left<p.x+REACH+HALF&&b.right>p.x-REACH-HALF&&b.top<p.y+REACH&&b.bottom>p.y-REACH-PIN);
 const boxes=[...own,...others.filter(near)];
 // The candidates are complete: the nearest free place along each axis is the point itself, against a box's edge,
 // or one pin width from either, and two pins that push each other apart sit around their midpoint.
 const spread=(values:number[])=>[...new Set(values.flatMap(v=>[v,v-PIN,v+PIN]))];
 const middle=(axis:'x'|'y')=>points.length===2?[(points[0][axis]+points[1][axis])/2-HALF,(points[0][axis]+points[1][axis])/2+HALF]:[];
 const xs=spread([...points.map(p=>p.x),...boxes.flatMap(b=>[b.left-HALF,b.right+HALF]),...middle('x')]);
 const ys=spread([...points.map(p=>p.y),...boxes.flatMap(b=>[b.top,b.bottom+PIN]),...middle('y')]);
 const lists=points.map(p=>{
  const list:{x:number;y:number;cost:number}[]=[];
  for(const x of xs)for(const y of ys){
   const distance=(x-p.x)**2+(y-p.y)**2;if(distance>REACH**2)continue;
   const pin=body({x,y});if(overlaps([pin],own,0))continue;
   const moved=x!==p.x||y!==p.y;
   list.push({x,y,cost:distance+(moved?NEIGHBOR*others.filter(o=>overlaps([pin],[o],0)).length:0)});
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
    if(overlaps([body(a)],[body(b)],0))continue;
    const full=sum+(crosses({x:a.x,y:a.y-HALF},points[0],{x:b.x,y:b.y-HALF},points[1])?CROSS:0);
    if(full<total){total=full;best=[a,b];}
   }
  }
 }
 return best.map(({x,y},i)=>{const p=points[i];return {x,y,angle:x===p.x&&y===p.y?null:Math.atan2(p.y-(y-HALF),p.x-x)*180/Math.PI};});
}

export const countWidth=(count:number)=>30+7.5*String(count).length;
/** Where the +N tab starts, right of the marker's center. It is tucked 12 px under the flag, or under the circle. */
export const countOffset=(flagWidth:number)=>flagWidth?flagWidth+2:9;
export const countLabel=(count:number,name:string)=>`Zoom in to ${count} more ${count===1?'spot':'spots'} near ${name}`;

/** The boxes a leader draws: its circle, its flag, its badge, and its +N when it has members. */
export function footprint(item:MarkerItem,members:number):Box[]{
 const {x,y,flagWidth,paid}=item;
 const boxes:Box[]=[{left:x-21,top:y-21,right:x+21,bottom:y+21}];
 if(flagWidth)boxes.push({left:x+14,top:y-12,right:x+14+flagWidth,bottom:y+12});
 // The +N selection area is 44 px tall, so it never takes a neighbor's tap.
 if(members){const left=x+countOffset(flagWidth);boxes.push({left,top:y-22,right:left+countWidth(members),bottom:y+22});}
 if(paid)boxes.push({left:x-26,top:y-26,right:x-7,bottom:y-7});
 return boxes;
}
const overlaps=(a:Box[],b:Box[],gap:number)=>a.some(r=>b.some(s=>r.left<s.right+gap&&s.left<r.right+gap&&r.top<s.bottom+gap&&s.top<r.bottom+gap));

export function groupMarkers(items:MarkerItem[],{gap=3,selectedId=null,zoom=0}:{gap?:number;selectedId?:string|null;zoom?:number}={}):MarkerGroup[]{
 const ordered=[...items].sort((a,b)=>Number(b.id===selectedId)-Number(a.id===selectedId));
 if(zoom>=SPLIT_ZOOM)return ordered.map(item=>({id:item.id,memberIds:[]}));
 const leaders:{item:MarkerItem;members:string[];boxes:Box[]}[]=[];
 for(const item of ordered){
  const boxes=footprint(item,0),leader=leaders.find(l=>overlaps(l.boxes,boxes,gap));
  if(leader)leader.members.push(item.id);else leaders.push({item,members:[],boxes});
 }
 // A new +N tab can cover a later leader, so merge until nothing changes.
 for(let changed=true;changed;){
  changed=false;
  for(const l of leaders)l.boxes=footprint(l.item,l.members.length);
  for(let i=0;i<leaders.length;i++)for(let j=i+1;j<leaders.length;j++){
   if(!overlaps(leaders[i].boxes,leaders[j].boxes,gap))continue;
   leaders[i].members.push(leaders[j].item.id,...leaders[j].members);
   leaders[i].boxes=footprint(leaders[i].item,leaders[i].members.length);
   leaders.splice(j--,1);changed=true;
  }
 }
 return leaders.map(l=>({id:l.item.id,memberIds:l.members}));
}

export type GroupContext={zoom:number;selectedId:string|null;sort:string;weights:string;filters:string};
/**
 * Keeps the last grouping until the zoom, the set of spots, a flag or badge, the selection, the sort choice,
 * the filters or stocking options, or the weights change. A reorder alone, such as an arriving road time, and a pan keep the same leaders.
 */
export function createGrouper(){
 let last='',groups:MarkerGroup[]=[];
 return (items:MarkerItem[],context:GroupContext):MarkerGroup[]=>{
  const next=JSON.stringify([context.zoom,context.selectedId,context.sort,context.weights,context.filters,items.map(i=>`${i.id}:${i.flag??''}:${i.flagWidth}:${Number(i.paid)}`).sort()]);
  if(next!==last){last=next;groups=groupMarkers(items,{selectedId:context.selectedId,zoom:context.zoom});}
  return groups;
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
export type ClearOptions={zoom:number;width:number;height:number;obstacles:Box[];snap:number;minZoom:number;maxZoom:number;selectedId?:string|null};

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
 * The closest view in which every spot is on the map and every drawn footprint is inside it and clear of each obstacle.
 * It tries each zoom step from close to far, centered first and then shifted just enough to clear the obstacles.
 * Items are pixels at the current zoom from either map, and the returned center is in those same pixels.
 * Obstacles are in map pixels. When no view qualifies, the plain bounds fit is returned.
 */
export function fitMarkers(items:MarkerItem[],{zoom,width,height,obstacles,snap,minZoom,maxZoom,selectedId=null}:ClearOptions):FitView{
 for(let next=Math.floor(maxZoom/snap)*snap;next>=minZoom;next-=snap){
  const scale=2**(next-zoom),scaled=items.map(i=>({...i,x:i.x*scale,y:i.y*scale}));
  const xs=scaled.map(p=>p.x),ys=scaled.map(p=>p.y);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  if(maxX-minX>width||maxY-minY>height)continue;
  const byId=new Map(scaled.map(i=>[i.id,i]));
  const boxes=groupMarkers(scaled,{selectedId,zoom:next}).flatMap(g=>footprint(byId.get(g.id)!,g.memberIds.length));
  // How far the scaled points can move onto the map with every spot and footprint still inside it.
  const range:Box={
   left:Math.max(MARGIN-Math.min(...boxes.map(b=>b.left)),-minX),right:Math.min(width-MARGIN-Math.max(...boxes.map(b=>b.right)),width-maxX),
   top:Math.max(MARGIN-Math.min(...boxes.map(b=>b.top)),-minY),bottom:Math.min(height-MARGIN-Math.max(...boxes.map(b=>b.bottom)),height-maxY),
  };
  if(range.left>range.right||range.top>range.bottom)continue;
  // The moves that would put a footprint on an obstacle.
  const blocked=obstacles.flatMap(o=>boxes.map(b=>({left:o.left-CLEARANCE-b.right,right:o.right+CLEARANCE-b.left,top:o.top-CLEARANCE-b.bottom,bottom:o.bottom+CLEARANCE-b.top})));
  const clamp=(value:number,low:number,high:number)=>Math.min(high,Math.max(low,value));
  const move=freePoint(range,blocked,clamp((width-minX-maxX)/2,range.left,range.right),clamp((height-minY-maxY)/2,range.top,range.bottom));
  if(move)return {zoom:next,x:(width/2-move.x)/scale,y:(height/2-move.y)/scale};
 }
 const plain=fitView(items,{zoom,width,height,padding:{top:65,right:55,bottom:65,left:55},snap,maxZoom});
 return {...plain,zoom:Math.max(minZoom,plain.zoom)};
}

/** Selecting +N fits the group, whose leader comes first. When that would not zoom in, it zooms in two levels around the leader. */
export function groupView(group:MarkerItem[],options:Omit<ClearOptions,'maxZoom'|'selectedId'>):FitView{
 const leader=group[0],fit=fitMarkers(group,{...options,maxZoom:GROUP_FIT_ZOOM,selectedId:leader.id});
 return fit.zoom>options.zoom?fit:{zoom:Math.min(SPLIT_ZOOM,options.zoom+2),x:leader.x,y:leader.y};
}
