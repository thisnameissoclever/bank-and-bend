import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTileRecovery} from '../lib/tile-recovery.ts';

test('one automatic recovery precedes a warning and never loops',()=>{
 const tiles=createTileRecovery<string>();tiles.error('a');
 assert.equal(tiles.snapshot().visible,false);
 assert.equal(tiles.loaded(),true);assert.equal(tiles.snapshot().retrying,true);
 tiles.error('a2');assert.equal(tiles.loaded(),false);
 assert.deepEqual(tiles.snapshot(),{visible:true,retrying:false});
 tiles.error('b');assert.equal(tiles.loaded(),false);
});
test('dismissal persists for the episode and panning away resets it',()=>{
 const tiles=createTileRecovery<string>();tiles.error('a');tiles.loaded();tiles.error('a2');tiles.loaded();tiles.dismiss();
 tiles.error('b');tiles.loaded();assert.equal(tiles.snapshot().visible,false);
 tiles.unload('a2');tiles.unload('b');tiles.error('c');assert.equal(tiles.loaded(),true);
 tiles.error('c2');tiles.loaded();assert.equal(tiles.snapshot().visible,true);
});
test('manual retry is bounded and recovery clears the warning',()=>{
 const tiles=createTileRecovery<string>();tiles.error('a');tiles.loaded();tiles.error('b');tiles.loaded();
 assert.equal(tiles.retry(),true);assert.equal(tiles.retry(),false);
 assert.equal(tiles.snapshot().visible,true);assert.equal(tiles.loaded(),false);
 assert.deepEqual(tiles.snapshot(),{visible:false,retrying:false});
});
test('unloaded errors do not leave a warning after panning',()=>{
 const tiles=createTileRecovery<string>();tiles.error('a');tiles.unload('a');
 assert.equal(tiles.loaded(),false);assert.equal(tiles.snapshot().visible,false);
});
