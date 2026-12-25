import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Database} from '../lib/database.ts';
import {createAccountProfileStore,generateUsername,normalizeUsername} from '../lib/account-profile.ts';

test('usernames normalize spacing and reject unsafe or invalid names',()=>{
 assert.equal(normalizeUsername('  River   Walker  '),'River Walker');
 for(const value of ['', 'ab', 'a'.repeat(33), 'person@example.com', 'bad\nname', '-bad', 'bad_', 42, null]){
  assert.throws(()=>normalizeUsername(value),/Invalid username/);
 }
 for(let i=0;i<20;i++)assert.match(generateUsername(),/^[a-z]+ [a-z]+ [a-z]+$/);
});

test('profile creation retries collisions, reads simultaneous creation, and stops at its limit',async()=>{
 let reads=0,inserts=0;
 const db={prepare(sql:string){return {bind(){return this;},async first(){
  if(sql.startsWith('SELECT'))return ++reads===3?{username:'Existing Name'}:null;
  inserts++;return null;
 }};}} as unknown as Database;
 assert.deepEqual(await createAccountProfileStore(db,()=> 'amber river pine').getOrCreate('user'),{username:'Existing Name'});
 assert.equal(inserts,2);
 const exhausted={prepare(sql:string){return {bind(){return this;},async first(){if(sql.startsWith('INSERT'))inserts++;return null;}};}} as unknown as Database;
 inserts=0;
 await assert.rejects(createAccountProfileStore(exhausted,()=> 'amber river pine').getOrCreate('user'),/Could not generate/);
 assert.equal(inserts,32);
 await assert.rejects(createAccountProfileStore(exhausted).getOrCreate(''),/Sign in/);
});

test('update reports only username conflicts and propagates other database failures',async()=>{
 let failure:unknown={code:'23505',constraint_name:'account_profiles_username_unique'};
 const db={prepare(){return {bind(){return this;},async first(){throw failure;}};}} as unknown as Database;
 const store=createAccountProfileStore(db);
 assert.deepEqual(await store.update('user','River Walker'),{conflict:true});
 failure={code:'23505',constraint_name:'another_constraint'};
 await assert.rejects(store.update('user','River Walker'),error=>error===failure);
 failure=new Error('Storage unavailable');
 await assert.rejects(store.update('user','River Walker'),/Storage unavailable/);
});
