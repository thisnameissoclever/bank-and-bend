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
 const area=container.getBoundingClientRect(),boxes=(selector:string)=>[...container.querySelectorAll<HTMLElement>(selector)].map(element=>({element,box:element.getBoundingClientRect()}));
 const sidebar=container.closest('.workspace')?.querySelector<HTMLElement>('.sidebar');
 const sidebarBox=sidebar&&getComputedStyle(sidebar).visibility!=='hidden'&&getComputedStyle(sidebar).display!=='none'?sidebar.getBoundingClientRect():null;
 const covered=(box:DOMRect)=>!!sidebarBox&&sidebarBox.width>0&&sidebarBox.height>0&&box.left<sidebarBox.right&&sidebarBox.left<box.right&&box.top<sidebarBox.bottom&&sidebarBox.top<box.bottom;
 // A count hides its whole button, so it takes no tap or Tab. A hidden element still measures, so it returns.
 const cut=new Set<string>(),parts:{id:string;element:HTMLElement}[]=[];
 for(const {element,box} of boxes('[data-spot]>span')){const id=element.parentElement!.dataset.spot!;if(isCut(box,area)||covered(box))cut.add(id)}
 for(const {element,box} of boxes('[data-spot]>.stocking-flag')){const id=element.parentElement!.dataset.spot!;parts.push({id,element});if(isCut(box,area)||covered(box))cut.add(id)}
 for(const {element,box} of boxes('[data-count-for]>span')){const button=element.parentElement!,id=button.dataset.countFor!;parts.push({id,element:button});if(isCut(box,area)||covered(box))cut.add(id)}
 for(const {id,element} of parts)element.style.visibility=cut.has(id)?'hidden':'';
 const inView=(selector:string)=>boxes(selector).some(({box})=>isInView(box,area));
 showKeyRows(container.closest('.map-view'),{pins:inView('.access-pin'),unavailable:inView('.inactive-marker'),noScore:inView('.no-score')});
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
