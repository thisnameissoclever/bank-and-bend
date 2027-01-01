// What is drawn over the map, measured from the page. Shared by the Leaflet and Google maps.
import {isCut,isInView} from './marker-groups.ts';

/** What a fit keeps markers clear of, measured in map pixels: everything drawn over the map. */
const OBSTACLES='.map-top > *, .map-legend, .map-tools, .leaflet-control-zoom, .google-map-zoom, .leaflet-control-scale, .leaflet-control-attribution, .gm-style-cc, .imagery-note';
/** Which of the key's conditional symbols are on the map. */
export type KeySymbols={pins?:boolean;unavailable?:boolean;noScore?:boolean};
function showKeyRows(view:Element|null,{pins,unavailable,noScore}:KeySymbols){
 view?.toggleAttribute('data-pins',!!pins);view?.toggleAttribute('data-unavailable',!!unavailable);view?.toggleAttribute('data-no-score',!!noScore);
}
/**
 * Hides a marker's count and stocking tag when the map edge or list cuts the score, count, or tag, so neither reads as a smaller number or
 * stands alone, and shows the key rows for the symbols in view. It runs after each move and redraw.
 */
export function settleMarkers(container:HTMLElement){
 const area=container.getBoundingClientRect();
 const sidebar=container.closest('.workspace')?.querySelector<HTMLElement>('.sidebar');
 const sidebarStyle=sidebar?getComputedStyle(sidebar):null;
 const sidebarBox=sidebar&&sidebarStyle&&sidebarStyle.visibility!=='hidden'&&sidebarStyle.display!=='none'?sidebar.getBoundingClientRect():null;
 const covered=(box:DOMRect)=>!!sidebarBox&&sidebarBox.width>0&&sidebarBox.height>0&&box.left<sidebarBox.right&&sidebarBox.left<box.right&&box.top<sidebarBox.bottom&&sidebarBox.top<box.bottom;
 const measure=(selector:string)=>{
  const nodes=container.querySelectorAll<HTMLElement>(selector);
  const measured=new Array<{element:HTMLElement;box:DOMRect}>(nodes.length);
  for(let i=0;i<nodes.length;i++){const element=nodes[i];measured[i]={element,box:element.getBoundingClientRect()};}
  return measured;
 };
 const anyInView=(selector:string)=>{
  const nodes=container.querySelectorAll<HTMLElement>(selector);
  for(let i=0;i<nodes.length;i++){
   if(isInView(nodes[i].getBoundingClientRect(),area))return true;
  }
  return false;
 };
 // Batch every layout read before mutating visibility or key attributes so Chromium resolves layout once.
 const scores=measure('[data-spot]>span');
 const flags=measure('[data-spot]>.stocking-flag');
 const counts=measure('[data-count-for]>span');
 const pinsInView=anyInView('.access-pin');
 const unavailableInView=anyInView('.inactive-marker');
 const noScoreInView=anyInView('.no-score');
 const cut=new Set<string>(),parts:{id:string;element:HTMLElement}[]=[];
 for(let i=0;i<scores.length;i++){const {element,box}=scores[i];const id=element.parentElement!.dataset.spot!;if(isCut(box,area)||covered(box))cut.add(id);}
 for(let i=0;i<flags.length;i++){const {element,box}=flags[i];const id=element.parentElement!.dataset.spot!;parts.push({id,element});if(isCut(box,area)||covered(box))cut.add(id);}
 for(let i=0;i<counts.length;i++){const {element,box}=counts[i];const button=element.parentElement!,id=button.dataset.countFor!;parts.push({id,element:button});if(isCut(box,area)||covered(box))cut.add(id);}
 for(let i=0;i<parts.length;i++){
  const {id,element}=parts[i];
  const next=cut.has(id)?'hidden':'';
  if(element.style.visibility!==next)element.style.visibility=next;
 }
 showKeyRows(container.closest('.map-view'),{pins:pinsInView,unavailable:unavailableInView,noScore:noScoreInView});
}
/**
 * The boxes drawn over the map. `expected` opens the key rows the next view may need before the key is measured, so the
 * fit clears the whole key. It closes no row, and the check after the move sets them from what is in view.
 */
export function mapObstacles(container:HTMLElement,expected?:KeySymbols){
 const view=container.closest('.map-view');
 for(const [name,open] of [['data-pins',expected?.pins],['data-unavailable',expected?.unavailable],['data-no-score',expected?.noScore]] as const)if(open)view?.toggleAttribute(name,true);
 const area=container.getBoundingClientRect();
 return [...container.closest('.map-area')?.querySelectorAll(OBSTACLES)??[]].map(element=>element.getBoundingClientRect()).filter(box=>box.width&&box.height)
  .map(box=>({left:box.left-area.left,top:box.top-area.top,right:box.right-area.left,bottom:box.bottom-area.top}));
}
/** Whether the selected spot's score or one of its pins is past the map's edge or under something drawn on the map. */
export function selectedCovered(container:HTMLElement){
 const area=container.getBoundingClientRect(),over=mapObstacles(container),map={left:0,top:0,right:area.width,bottom:area.height};
 return [...container.querySelectorAll('.fit-marker.is-selected>span, .access-pin')].some(element=>{
  const {left,top,right,bottom}=element.getBoundingClientRect(),box={left:left-area.left,top:top-area.top,right:right-area.left,bottom:bottom-area.top};
  return isCut(box,map)||over.some(other=>box.left<other.right&&other.left<box.right&&box.top<other.bottom&&other.top<box.bottom);
 });
}
