import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mapObstacles,selectedCovered,settleMarkers} from '../lib/map-overlay.ts';

// Just enough of the page for the overlay measurements: boxes, a marker's tag and count, and what is drawn over the map.
type Box=[left:number,top:number,right:number,bottom:number];
const rect=([left,top,right,bottom]:Box)=>({left,top,right,bottom,width:right-left,height:bottom-top});
const node=(box:Box,extra:object={})=>({getBoundingClientRect:()=>rect(box),style:{visibility:''},dataset:{} as Record<string,string>,...extra});
const page=(found:Record<string,unknown[]>,over:Record<string,Box>={},sidebar?:Box)=>{
 const view={toggleAttribute(){}};
 const workspace={querySelector:()=>sidebar?node(sidebar):null};
 const area={querySelectorAll:(selector:string)=>selector.split(', ').flatMap(part=>{const box=over[part.split(' ')[0]];return box?[node(box)]:[]})};
 return {...node([0,0,400,400]),closest:(selector:string)=>selector==='.map-view'?view:selector==='.workspace'?workspace:area,querySelectorAll:(selector:string)=>found[selector]??[]} as unknown as HTMLElement;
};
const marker=(id:string,tagBox:Box,countBox:Box)=>{
 const tag=node(tagBox,{parentElement:{dataset:{spot:id}}}),button={style:{visibility:''},dataset:{countFor:id}},count=node(countBox,{parentElement:button});
 return {tag,count,button};
};

test('a marker’s tag and count hide together when the map’s edge cuts either',()=>{
 const tagCut=marker('a',[-10,50,20,70],[22,45,60,75]),countCut=marker('b',[350,150,380,170],[382,145,420,175]),whole=marker('c',[100,250,130,270],[132,245,170,275]);
 const all=[tagCut,countCut,whole];
 settleMarkers(page({'[data-spot]>.stocking-flag':all.map(m=>m.tag),'[data-count-for]>span':all.map(m=>m.count)}));
 assert.deepEqual(all.map(m=>[m.tag.style.visibility,m.button.style.visibility]),[['hidden','hidden'],['hidden','hidden'],['','']]);
});

test('a score crossing the left edge hides its tag and count until it returns',()=>{
 const item=marker('a',[28,50,60,70],[62,45,100,75]);
 const score=node([-6,45,28,79],{parentElement:{dataset:{spot:'a'}}});
 const map=page({'[data-spot]>span':[score],'[data-spot]>.stocking-flag':[item.tag],'[data-count-for]>span':[item.count]});
 settleMarkers(map);
 assert.deepEqual([item.tag.style.visibility,item.button.style.visibility],['hidden','hidden']);
 score.getBoundingClientRect=()=>rect([0,45,34,79]);
 settleMarkers(map);
 assert.deepEqual([item.tag.style.visibility,item.button.style.visibility],['','']);
});

test('a sidebar covering the score hides its tag and count until the sidebar closes',()=>{
 const original=globalThis.getComputedStyle;
 globalThis.getComputedStyle=()=>({visibility:'visible',display:'block'} as CSSStyleDeclaration);
 try{
  const item=marker('a',[95,50,130,70],[132,45,170,75]);
  const score=node([70,45,104,79],{parentElement:{dataset:{spot:'a'}}});
  const found={'[data-spot]>span':[score],'[data-spot]>.stocking-flag':[item.tag],'[data-count-for]>span':[item.count]};
  settleMarkers(page(found,{},[0,0,90,400]));
  assert.equal(item.tag.style.visibility,'hidden');assert.equal(item.button.style.visibility,'hidden');
  settleMarkers(page(found));
  assert.equal(item.tag.style.visibility,'');assert.equal(item.button.style.visibility,'');
 }finally{globalThis.getComputedStyle=original}
});

test('a selected spot under a control counts as covered, and one in the open does not',()=>{
 const found={'.fit-marker.is-selected>span, .access-pin':[node([100,100,150,150])]};
 assert.equal(selectedCovered(page(found)),false);
 for(const control of ['.map-tools','.map-legend','.leaflet-control-zoom','.google-map-zoom'])assert.equal(selectedCovered(page(found,{[control]:[140,140,180,220]})),true,control);
 assert.equal(selectedCovered(page({'.fit-marker.is-selected>span, .access-pin':[node([380,100,430,150])]})),true,'past the edge');
});

test('the imagery note is something a fit keeps clear of',()=>{
 assert.deepEqual(mapObstacles(page({},{'.imagery-note':[10,300,200,330]})),[{left:10,top:300,right:200,bottom:330}]);
});
