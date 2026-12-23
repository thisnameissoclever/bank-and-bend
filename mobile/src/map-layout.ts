export type Region = { latitude:number; longitude:number; latitudeDelta:number; longitudeDelta:number };
export type Point = { id:string; lat:number; lng:number };
export const INITIAL_REGION:Region = {latitude:45.86,longitude:-122.65,latitudeDelta:1.2,longitudeDelta:1.2};
export function project(point:Point, region:Region, width:number, height:number) {
 return {x:width*(0.5+(point.lng-region.longitude)/region.longitudeDelta),y:height*(0.5-(point.lat-region.latitude)/region.latitudeDelta)};
}
export function groupPoints<T extends Point>(points:T[], region:Region, width:number, height:number):T[][] {
 const groups:T[][]=[];
 // Choose on-screen anchors first so an off-screen point cannot hide a visible one.
 const ordered=points.map(point=>({point,p:project(point,region,width,height)})).sort((a,b)=>{
  const visible=({x,y}:{x:number;y:number})=>x>=0 && x<=width && y>=0 && y<=height;
  return Number(visible(b.p))-Number(visible(a.p));
 });
 for (const {point,p} of ordered) {
  const group=groups.find(g=>{const q=project(g[0],region,width,height); return Math.abs(p.x-q.x)<150 && Math.abs(p.y-q.y)<84});
  if(group) group.push(point); else groups.push([point]);
 }
 return groups;
}
export function zoomRegion(region:Region, factor:number):Region {
 const delta=Math.min(30,Math.max(0.0001,region.latitudeDelta*factor));
 return {...region,latitudeDelta:delta,longitudeDelta:Math.min(60,Math.max(0.0001,region.longitudeDelta*factor))};
}
