import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groupPoints,project,zoomRegion,INITIAL_REGION} from '../mobile/src/map-layout.ts';
test('projection places the region center in the center of the viewport',()=>{assert.deepEqual(project({id:'a',lat:45.86,lng:-122.65},INITIAL_REGION,400,600),{x:200,y:300})});
test('grouping retains every point at all zoom levels',()=>{const points=Array.from({length:50},(_,i)=>({id:String(i),lat:45.86+i/1000,lng:-122.65+i/1000}));for(const factor of [0.001,1,10]){const groups=groupPoints(points,zoomRegion(INITIAL_REGION,factor),400,600);assert.deepEqual(groups.flat().map(p=>p.id).sort(),points.map(p=>p.id).sort())}});

test('a visible point anchors a group even when an earlier point is off screen',()=>{
 const region={latitude:0,longitude:0,latitudeDelta:10,longitudeDelta:10};
 const outside={id:'outside',lat:0,lng:-5.1},inside={id:'inside',lat:0,lng:-4.9};
 const groups=groupPoints([outside,inside],region,400,400);
 assert.equal(groups.length,1);assert.equal(groups[0][0].id,'inside');
 assert.deepEqual(groups[0].map(p=>p.id).sort(),['inside','outside']);
});
test('independent group anchors leave room for labels',()=>{
 const region={latitude:0,longitude:0,latitudeDelta:10,longitudeDelta:10};
 const points=Array.from({length:20},(_,i)=>({id:String(i),lat:(i%4)-2,lng:Math.floor(i/4)-2}));
 const groups=groupPoints(points,region,400,400);
 for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
  const a=project(groups[i][0],region,400,400),b=project(groups[j][0],region,400,400);
  assert.ok(Math.abs(a.x-b.x)>=150 || Math.abs(a.y-b.y)>=84);
 }
});
