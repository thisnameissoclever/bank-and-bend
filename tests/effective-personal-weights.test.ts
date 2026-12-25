import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WEIGHTS} from '../lib/model.ts';
import {effectiveWeights,verifiedPersonalWeights} from '../lib/effective-personal-weights.ts';

const defaults={...WEIGHTS};
const custom={...WEIGHTS,seclusion:77};
test('default and restored settings follow current shared defaults',()=>{
 assert.equal(verifiedPersonalWeights('a',false,custom),null);
 assert.equal(effectiveWeights(defaults,'a',null),defaults);
 const newer={...defaults,scenery:44};
 assert.equal(effectiveWeights(newer,'a',verifiedPersonalWeights('a',false,custom)),newer);
});
test('a verified custom selection applies only to its account',()=>{
 const personal=verifiedPersonalWeights('a',true,custom);
 assert.deepEqual(effectiveWeights(defaults,'a',personal),custom);
 assert.equal(effectiveWeights(defaults,'b',personal),defaults);
 assert.equal(effectiveWeights(defaults,null,personal),defaults);
 assert.equal(effectiveWeights(defaults,undefined,personal),defaults);
});
test('malformed or incomplete values use defaults; historical zero values survive',()=>{
 for(const value of [null,{}, {...custom,seclusion:101}, {...custom,seclusion:1.5}, {...custom,seclusion:'12'}]) assert.equal(verifiedPersonalWeights('a',true,value),null);
 const zero=Object.fromEntries(Object.keys(defaults).map(key=>[key,0]));
 assert.deepEqual(verifiedPersonalWeights('a',true,zero)?.weights,zero);
});
