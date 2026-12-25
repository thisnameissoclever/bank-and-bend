import {randomInt} from 'node:crypto';
import type {Database} from './database.ts';

const words = [
 'amber','apple','aspen','autumn','birch','blue','bright','brook',
 'cedar','clear','cloud','coral','cosmic','creek','dawn','delta',
 'drift','eagle','earth','ember','fern','field','finch','forest',
 'fresh','glade','gold','green','grove','harbor','hazel','hill',
 'island','jade','juniper','lake','leaf','lily','maple','marsh',
 'meadow','mist','moon','moss','north','oak','ocean','olive',
 'otter','pine','rain','reed','river','rock','sage','shore',
 'silver','sky','stone','sun','swift','trail','willow','wood',
];

export function generateUsername():string {
 return Array.from({length:3},()=>words[randomInt(words.length)]).join(' ');
}

export function normalizeUsername(value:unknown):string {
 if(typeof value!=='string')throw new Error('Invalid username.');
 const username=value.trim().replace(/ +/g,' ');
 if(username.length<3||username.length>32||!/^[A-Za-z0-9](?:[A-Za-z0-9_ -]*[A-Za-z0-9])$/.test(username))throw new Error('Invalid username.');
 return username;
}

function requireUser(userId:string):void {
 if(typeof userId!=='string'||!userId.trim())throw new Error('Sign in required.');
}

export function usernameConflict(error:unknown):boolean {
 if(typeof error!=='object'||error===null)return false;
 const detail=error as {code?:unknown;constraint?:unknown;constraint_name?:unknown};
 return detail.code==='23505'&&(detail.constraint==='account_profiles_username_unique'||detail.constraint_name==='account_profiles_username_unique');
}

/** The caller supplies an ID resolved from a verified server-side session. */
export function createAccountProfileStore(db:Database,generate:()=>string=generateUsername) {
 const read=(userId:string)=>db.prepare('SELECT username FROM account_profiles WHERE user_id=$1').bind(userId).first<{username:string}>();
 return {
  async getOrCreate(userId:string):Promise<{username:string}> {
   requireUser(userId);
   const existing=await read(userId);
   if(existing)return existing;
   for(let attempt=0;attempt<32;attempt++){
    const username=normalizeUsername(generate());
    const inserted=await db.prepare('INSERT INTO account_profiles(user_id,username) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING username').bind(userId,username).first<{username:string}>();
    if(inserted)return inserted;
    const concurrent=await read(userId);
    if(concurrent)return concurrent;
   }
   throw new Error('Could not generate a unique username.');
  },
  async update(userId:string,value:unknown):Promise<{username:string}|{conflict:true}> {
   requireUser(userId);
   const username=normalizeUsername(value);
   try{
    const saved=await db.prepare('INSERT INTO account_profiles(user_id,username) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET username=excluded.username RETURNING username').bind(userId,username).first<{username:string}>();
    if(!saved)throw new Error('Username was not saved.');
    return saved;
   }catch(error){
    if(usernameConflict(error))return {conflict:true};
    throw error;
   }
  },
 };
}
