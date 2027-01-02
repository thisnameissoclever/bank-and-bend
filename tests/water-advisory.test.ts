import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validDetail} from '../lib/catalog-validation.ts';
import type {Spot, WaterQuality} from '../lib/model.ts';
import {WEIGHTS} from '../lib/model.ts';
import {notificationSnapshot} from '../lib/notification-snapshot.ts';
import {advisoryEndLabel, advisoryExpired, pacificDate, seasonAssessment, validAdvisoryEnd, waterQualityCardVisible, waterQualityLabel} from '../lib/seasonality.ts';
import {waterQualityLabel as mobileLabel} from '../mobile/src/spot-presentation.ts';

const review:WaterQuality={status:'active',category:'combined',summary:'A review',checkedAt:'2026-10-01',nextReviewAt:'2026-11-01',nextReviewAction:'Check',sourceIds:['source']};
const end={through:'2026-10-31',basis:'estimated' as const,reason:'Seasonal estimate'};

test('card visibility preserves contact alerts and suppresses meal-only and informational reviews',()=>{
 assert.equal(waterQualityCardVisible({...review,advisoryKind:'fish-consumption'},'2026-10-31'),false);
 assert.equal(waterQualityCardVisible({...review,category:'fish-consumption'},'2026-10-31'),false);
 for(const kind of ['cyanobacteria','bacteria'] as const)
  assert.equal(waterQualityCardVisible({...review,advisoryKind:kind},'2026-10-31'),true);
 assert.equal(waterQualityCardVisible({...review,advisoryKind:'general'},'2026-10-31'),false);
 assert.equal(waterQualityCardVisible(review,'2026-10-31'),true);
 assert.equal(waterQualityCardVisible({...review,status:'none-found'},'2026-10-31'),false);
 assert.equal(waterQualityCardVisible({...review,status:'unavailable'},'2026-11-01'),true);
});

test('end dates are inclusive in Pacific time and appear as neutral history afterwards',()=>{
 const dated={...review,advisoryEnd:end};
 const before=pacificDate(new Date('2026-11-01T06:59:59Z'));
 const after=pacificDate(new Date('2026-11-01T07:00:00Z'));
 assert.equal(advisoryExpired(dated,before),false);
 assert.equal(advisoryExpired(dated,after),true);
 assert.equal(waterQualityCardVisible(dated,before),true);
 assert.equal(waterQualityCardVisible(dated,after),false);
 assert.equal(waterQualityLabel(dated,after),'Previous water advisory');
 assert.equal(mobileLabel(dated,after),waterQualityLabel(dated,after));
 assert.match(advisoryEndLabel(dated,after)!,/^Expected through /);
 assert.match(advisoryEndLabel({...dated,advisoryEnd:{...end,basis:'published'}},after)!,/^Through /);
});

test('date labels identify a hazard or a published meal advice end',()=>{
 const after=pacificDate(new Date('2026-11-01T07:00:00Z'));
 const mixed={...review,mealAdvice:'catch-and-release' as const,advisoryEnd:end};
 for(const kind of ['fish-consumption','general'] as const)
  assert.equal(advisoryEndLabel({...mixed,advisoryKind:kind},after),null);
 assert.equal(advisoryEndLabel(mixed,after),null);
 assert.equal(advisoryEndLabel({...mixed,category:undefined},after),null);
 for(const kind of ['bacteria','cyanobacteria'] as const)
  assert.match(advisoryEndLabel({...mixed,advisoryKind:kind},after)!,/^Expected through /);
 assert.match(advisoryEndLabel({...mixed,advisoryKind:'fish-consumption',advisoryEnd:{...end,basis:'published'}},after)!,/^Through /);
 assert.match(advisoryEndLabel({...mixed,advisoryKind:'general',advisoryEnd:{...end,basis:'published',includesMealAdvice:true}},after)!,/^Through /);
 assert.match(advisoryEndLabel({...review,advisoryEnd:end},after)!,/^Expected through /);
});

test('expired labels identify the warning while ongoing meal advice remains current',()=>{
 const day='2026-11-01';
 const mixed={...review,advisoryKind:'bacteria' as const,mealAdvice:'catch-and-release' as const,advisoryEnd:end};
 const cases:[WaterQuality,string][]=[
  [mixed,'Previous bacteria warning'],
  [{...mixed,advisoryKind:'cyanobacteria'},'Previous algae warning'],
  [{...mixed,advisoryKind:'fish-consumption'},'Fish consumption limits'],
  [{...mixed,advisoryKind:'fish-consumption',advisoryEnd:{...end,basis:'published'}},'Previous fish consumption limits'],
  [{...mixed,advisoryKind:'general'},'Catch-and-release advice'],
  [{...mixed,advisoryKind:'general',advisoryEnd:{...end,basis:'published',includesMealAdvice:true}},'Previous water advisory'],
 ];
 for(const [waterQuality,label] of cases){
  assert.equal(waterQualityLabel(waterQuality,day),label);
  assert.equal(mobileLabel(waterQuality,day),label);
  assert.equal(waterQualityCardVisible(waterQuality,day),false);
 }
});

test('mobile labels match shared labels for current and expired dated advisories',()=>{
 for(const basis of ['estimated','published'] as const){
  for(const day of ['2026-10-31','2026-11-01']){
   for(const waterQuality of [
    {...review,advisoryEnd:{...end,basis}},
    {...review,advisoryKind:'bacteria' as const,mealAdvice:'catch-and-release' as const,advisoryEnd:{...end,basis}},
   ]) assert.equal(mobileLabel(waterQuality,day),waterQualityLabel(waterQuality,day));
  }
 }
});

test('malformed ends never clear warnings and catalog validation rejects them',()=>{
 const spot=JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8'))[0] as Spot;
 for(const invalid of [null,{}, {...end,through:'2026-02-30'}, {...end,basis:'unknown'}, {...end,reason:' '}, {...end,includesMealAdvice:'true'}]){
  assert.equal(validAdvisoryEnd(invalid),false);
  const waterQuality={...review,advisoryEnd:invalid} as unknown as WaterQuality;
  assert.equal(advisoryExpired(waterQuality,'2027-01-01'),false);
  assert.equal(waterQualityCardVisible(waterQuality,'2027-01-01'),true);
  assert.equal(validDetail({...spot,waterQuality}),false);
 }
 assert.equal(validDetail({...spot,waterQuality:{...review,advisoryKind:'unknown'}}),false);
 assert.equal(validDetail({...spot,waterQuality:{...review,checkedAt:'2026-11-03',advisoryEnd:end}}),true);
});

test('only a published end to consumption advice lifts catch-and-release scoring',()=>{
 const advice={...review,advisoryKind:'fish-consumption' as const,mealAdvice:'catch-and-release' as const,advisoryEnd:end};
 const spot={waterQuality:advice,sources:[{id:'source',title:'Source',url:'https://example.org'}]};
 assert.equal(seasonAssessment(spot,'2026-11-01').basis,'advisory');
 const published={...advice,advisoryEnd:{...end,basis:'published' as const}};
 assert.equal(seasonAssessment({...spot,waterQuality:published},'2026-10-31').basis,'advisory');
 assert.notEqual(seasonAssessment({...spot,waterQuality:published},'2026-11-01').basis,'advisory');
 assert.equal(seasonAssessment({...spot,waterQuality:{...published,advisoryKind:'bacteria'}},'2026-11-01').basis,'advisory');
 for(const classification of [
  {category:'bacteria' as const,advisoryKind:undefined},
  {category:'combined' as const,advisoryKind:undefined},
  {category:'cyanobacteria' as const,advisoryKind:'cyanobacteria' as const},
  {category:undefined,advisoryKind:undefined},
  {category:'fish-consumption' as const,advisoryKind:'general' as const},
 ]){
  for(const basis of ['published','estimated'] as const){
   for(const includesMealAdvice of [undefined,false,true]){
    const waterQuality={...published,...classification,advisoryEnd:{...end,basis,includesMealAdvice}};
    assert.equal(seasonAssessment({...spot,waterQuality},'2026-11-01').basis==='advisory',basis!=='published'||includesMealAdvice!==true);
   }
  }
 }
 const invalid={...published,advisoryEnd:{...published.advisoryEnd,includesMealAdvice:'true'}} as unknown as WaterQuality;
 assert.equal(seasonAssessment({...spot,waterQuality:invalid},'2026-11-01').basis,'advisory');
});

test('notification identity is unchanged by classification and retained after expiry',()=>{
 const spot=JSON.parse(readFileSync(new URL('../data/spots.json',import.meta.url),'utf8'))[0] as Spot;
 const base={...spot,waterQuality:review};
 const identity=notificationSnapshot([base],'2026-10-31',WEIGHTS)[spot.id].waterQualityAdvisoryId;
 assert.equal(notificationSnapshot([{...base,waterQuality:{...review,advisoryKind:'fish-consumption'}}],'2026-10-31',WEIGHTS)[spot.id].waterQualityAdvisoryId,identity);
 assert.equal(notificationSnapshot([{...base,waterQuality:{...review,advisoryEnd:end}}],'2026-10-31',WEIGHTS)[spot.id].waterQualityAdvisoryId,identity);
 const expired=notificationSnapshot([{...base,waterQuality:{...review,advisoryEnd:end}}],'2026-11-01',WEIGHTS)[spot.id];
 assert.equal(expired.waterQualityAdvisoryId,identity);
 assert.equal(expired.waterQualityAdvisoryExpired,true);
});
