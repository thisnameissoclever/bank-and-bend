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

/** A parking or fishing pin. x and y are its tip: down on its point, or up when it hangs below a marker. */
export type PinPlace={x:number;y:number;below:boolean};
// The selected marker's circle is drawn 1.2 times its size. A pin on its point fills 28 px above it. A hanging
// pin is 32 px square, and its tip goes no higher than 27 px under the marker's center.
const SELECTED_RADIUS=25,PIN_BODY=28,HANG=27,HANGING=32;
const body=(p:Point):Box=>({left:p.x-PIN_BODY/2,top:p.y-PIN_BODY,right:p.x+PIN_BODY/2,bottom:p.y});
const hangBody=(x:number,y:number):Box=>({left:x-HANGING/2,top:y,right:x+HANGING/2,bottom:y+HANGING});
const pinBox=(p:PinPlace)=>p.below?hangBody(p.x,p.y):body(p);

/**
 * Two pins on points close together would overlap. The lower one turns its tip up under its own point, or else
 * one of them steps aside or up, whichever keeps both off the marker.
 */
function separate(places:PinPlace[],own:Box[]){
 const [first,second]=places,lower=first.y>second.y?first:second,upper=lower===first?second:first;
 const fits=(moved:PinPlace,other:PinPlace)=>!overlaps([pinBox(moved)],[pinBox(other),...own],0);
 const apart=PIN_BODY+1;
 const moves:[PinPlace,PinPlace,PinPlace][]=[
  [lower,{x:lower.x,y:lower.y,below:true},upper],
  [lower,{x:upper.x-apart,y:lower.y,below:false},upper],[lower,{x:upper.x+apart,y:lower.y,below:false},upper],
  [upper,{x:upper.x,y:lower.y-apart,below:false},lower],
  [upper,{x:lower.x-apart,y:upper.y,below:false},lower],[upper,{x:lower.x+apart,y:upper.y,below:false},lower],
 ];
 const move=moves.find(([,moved,other])=>fits(moved,other));
 if(move)Object.assign(move[0],move[1]);
}

/**
 * Where the selected spot's pins go. `footprintBoxes` is what that spot's marker draws. A pin that would cover
 * any of it from its point hangs below the marker instead, at its own x with its tip up, and on the point itself
 * when the point is low enough. The two pins never overlap: two hanging pins spread in the order of their points,
 * a hanging pin steps aside from one on its point, and either shifts when that keeps another marker readable.
 */
export function placePins(marker:Point|null,footprintBoxes:Box[],points:Point[],others:Box[]):PinPlace[]{
 // A spot the filters hide has no marker to keep clear of.
 if(!marker){
  const places=points.map(p=>({x:p.x,y:p.y,below:false}));
  if(places.length===2&&overlaps([body(places[0])],[body(places[1])],0))separate(places,[]);
  return places;
 }
 const {x,y}=marker;
 const own=[...footprintBoxes,{left:x-SELECTED_RADIUS,top:y-SELECTED_RADIUS,right:x+SELECTED_RADIUS,bottom:y+SELECTED_RADIUS}];
 const places:PinPlace[]=points.map(p=>overlaps([body(p)],own,0)?{x:p.x,y:Math.max(y+HANG,p.y),below:true}:{x:p.x,y:p.y,below:false});
 const hanging=places.filter(p=>p.below).sort((a,b)=>a.x-b.x),onPoint=places.filter(p=>!p.below);
 if(hanging.length===2){
  const [left,right]=hanging,apart=HANGING+2;
  if(right.x-left.x<apart&&Math.abs(right.y-left.y)<HANGING){const middle=(left.x+right.x)/2;left.x=middle-apart/2;right.x=middle+apart/2;}
 }
 if(onPoint.length===2&&overlaps([body(onPoint[0])],[body(onPoint[1])],0))separate(places,own);
 else{
  const exact=onPoint.map(body);
  // Shifts that clear a pin on its point, then the nearest of them that covers the fewest other markers.
  const aside=hanging.flatMap(p=>exact.flatMap(e=>[e.left-HANGING/2-1-p.x,e.right+HANGING/2+1-p.x]));
  const covered=(shift:number)=>hanging.reduce((sum,p)=>sum+[...others,...exact].filter(b=>overlaps([hangBody(p.x+shift,p.y)],[b],0)).length,0);
  const shifts=[0,-18,18,...aside].filter(shift=>hanging.every(p=>!overlaps([hangBody(p.x+shift,p.y)],exact,0))).sort((a,b)=>Math.abs(a)-Math.abs(b));
  const shift=shifts.reduce((best,next)=>covered(next)<covered(best)?next:best,shifts[0]??0);
  for(const p of hanging)p.x+=shift;
 }
 return places;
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
