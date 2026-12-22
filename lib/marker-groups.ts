// Screen-space grouping for map markers, shared by the Leaflet and Google maps. No DOM here.
// Items arrive in list order, so the spot the list ranks first is the one a group shows.
export type MarkerItem={id:string;x:number;y:number;flagWidth:number;paid:boolean};
export type MarkerGroup={id:string;memberIds:string[]};
export type Point={x:number;y:number};
export type Padding={top:number;right:number;bottom:number;left:number};
export type Box={left:number;top:number;right:number;bottom:number};
export type FitView={zoom:number;x:number;y:number};

/** From this zoom on, spots that still overlap are drawn ungrouped, so a +N always leads somewhere. */
export const SPLIT_ZOOM=18;
/** The closest zoom a fit of a group's spots chooses. */
export const GROUP_FIT_ZOOM=15;

export const countWidth=(count:number)=>35+7.5*String(count).length;
/** Where the +N tab starts, right of the marker's center. It is tucked 12 px under the flag, or under the circle. */
export const countOffset=(flagWidth:number)=>flagWidth?flagWidth+2:9;
export const countLabel=(count:number,name:string)=>`Zoom in to ${count} more ${count===1?'spot':'spots'} near ${name}`;

function footprint(item:MarkerItem,members:number):Box[]{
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

export type GroupContext={zoom:number;selectedId:string|null;sort:string;weights:string};
/**
 * Keeps the last grouping until the zoom, the set of spots, a flag or badge width, the selection,
 * the sort choice, or the weights change. A reorder alone, such as an arriving road time, and a pan keep the same leaders.
 */
export function createGrouper(){
 let last='',groups:MarkerGroup[]=[];
 return (items:MarkerItem[],context:GroupContext):MarkerGroup[]=>{
  const next=JSON.stringify([context.zoom,context.selectedId,context.sort,context.weights,items.map(i=>`${i.id}:${i.flagWidth}:${Number(i.paid)}`).sort()]);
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

export type ClearOptions={zoom:number;width:number;height:number;key:Box|null;topControls:number;phone:boolean;snap:number;maxZoom:number};
/** Keeps a fit below the top controls, left of the map tools, and clear of the map key on whichever side leaves the closer zoom. */
export function fitClearOfKey(points:Point[],{key,topControls,phone,...options}:ClearOptions):FitView&{padding:Padding}{
 // The top controls grow when the active-filter bar shows, so their measured bottom edge can raise the top padding.
 const base:Padding={top:Math.max(phone?130:125,topControls+30),right:phone?110:150,bottom:70,left:phone?40:60};
 const paddings:Padding[]=key?[
  {...base,left:Math.max(base.left,key.right+38)},
  {...base,bottom:Math.max(base.bottom,options.height-key.top+38)},
 ]:[base];
 return paddings.map(padding=>({...fitView(points,{...options,padding}),padding})).sort((a,b)=>b.zoom-a.zoom)[0];
}

/** Selecting +N fits the group. When that would not zoom in, it zooms in two levels around the leader. */
export function groupView(leader:Point,members:Point[],options:Omit<ClearOptions,'maxZoom'>):FitView{
 const fit=fitClearOfKey([leader,...members],{...options,maxZoom:GROUP_FIT_ZOOM});
 return fit.zoom>options.zoom?{zoom:fit.zoom,x:fit.x,y:fit.y}:{zoom:Math.min(SPLIT_ZOOM,options.zoom+2),x:leader.x,y:leader.y};
}
