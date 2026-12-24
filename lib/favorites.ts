import type {Journal, JournalRecord, Spot} from './model';

export const DEVICE_FAVORITES_KEY = 'bank-bend-device-favorites-v1';
export type FavoriteOverrides = Record<string, boolean>;

export function favoriteActionsDisabled(hydrated:boolean, refreshing:boolean, owner:string, invalid:boolean):boolean {
 return !hydrated || refreshing || owner==='unconfirmed' || owner==='invalid' || invalid;
}

/** Read only known spot IDs and boolean choices from device storage. */
export function readDeviceFavorites(raw:string|null, spots:Spot[]):FavoriteOverrides {
 try {
  const value:unknown=JSON.parse(raw??'{}');
  if(!value||typeof value!=='object'||Array.isArray(value))return {};
  return Object.fromEntries(spots.flatMap(s=>typeof (value as FavoriteOverrides)[s.id]==='boolean'?[[s.id,(value as FavoriteOverrides)[s.id]]]:[]));
 } catch { return {}; }
}

/** Apply local favorite choices while preserving the rest of each journal entry. */
export function applyDeviceFavorites(journal:Journal, spots:Spot[], favorites:FavoriteOverrides):Journal {
 const next={...journal};
 for(const spot of spots)if(typeof favorites[spot.id]==='boolean') {
  const record=next[spot.id]??{visited:spot.history.visited,rating:null,notes:'',lastVisited:'',favorite:false,revision:0};
  next[spot.id]={...record,favorite:favorites[spot.id]};
 }
 return next;
}

/** Keep unsaved comments when a favorite changes; preserve conflicts with other edits. */
export function refreshJournalDraft(draft:JournalRecord, previous:JournalRecord, current:JournalRecord):JournalRecord {
 const fields=['visited','rating','notes','lastVisited'] as const;
 if(fields.every(key=>draft[key]===previous[key]))return current;
 if(fields.every(key=>current[key]===previous[key]))return {...draft,favorite:current.favorite,revision:current.revision};
 return draft;
}


/** Keep a pending choice when a concurrent journal edit prevents the favorite save. */
export async function attemptFavoriteMigration(current:JournalRecord|undefined,save:()=>Promise<JournalRecord>):Promise<{record:JournalRecord;saved:boolean}> {
 const record=current?.favorite?current:await save();
 return {record,saved:record.favorite};
}

export const FAVORITE_MIGRATION_KEY = 'bank-bend-favorite-migration-v1';
type Migration = {owner:string; pending:string[]};
type FavoriteStorage = Pick<Storage,'getItem'|'setItem'|'removeItem'>;

function readMigration(storage:Pick<Storage,'getItem'>):Migration|null {
 const raw=storage.getItem(FAVORITE_MIGRATION_KEY);
 if(!raw)return null;
 const value:unknown=JSON.parse(raw);
 if(!value||typeof value!=='object'||typeof (value as Migration).owner!=='string'||!Array.isArray((value as Migration).pending)||(value as Migration).pending.some(id=>typeof id!=='string'))throw new Error('Could not read saved favorites.');
 return value as Migration;
}

/** Remove only the deleted account's pending migration. */
export function clearFavoriteMigration(storage:Pick<Storage,'getItem'|'removeItem'>,owner:string):void {
 if(readMigration(storage)?.owner===owner)storage.removeItem(FAVORITE_MIGRATION_KEY);
}

/** Serialize a short synchronous browser-storage operation without storing personal data in IndexedDB. */
export async function withFavoriteMigrationLock<T>(operation:()=>T,locks?:Pick<LockManager,'request'>,database?:IDBFactory):Promise<T> {
 if(locks)return locks.request('bank-bend-favorite-migration',operation);
 if(!database)throw new Error('Could not safely recover saved favorites on this browser.');
 const db=await new Promise<IDBDatabase>((resolve,reject)=>{
  const request=database.open('bank-bend-coordination',1);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('locks'))request.result.createObjectStore('locks')};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error??new Error('Could not open browser coordination.'));
  request.onblocked=()=>reject(new Error('Could not open browser coordination.'));
 });
 try{return await new Promise<T>((resolve,reject)=>{
  const tx=db.transaction('locks','readwrite');
  const request=tx.objectStore('locks').get('favorites');
  let result:T;
  request.onsuccess=()=>{try{result=operation()}catch(error){try{tx.abort()}finally{reject(error)}}};
  tx.oncomplete=()=>resolve(result);
  tx.onerror=()=>reject(tx.error??new Error('Could not coordinate saved favorites.'));
  tx.onabort=()=>reject(tx.error??new Error('Could not coordinate saved favorites.'));
 })}finally{db.close()}
}

/** Claim pre-account positive choices for the first verified owner, and retain failed saves. */
export async function claimFavoriteMigration(storage:FavoriteStorage,owner:string,spots:Spot[],locks?:Pick<LockManager,'request'>,database?:IDBFactory):Promise<string[]> {
 if(storage.getItem(DEVICE_FAVORITES_KEY)===null&&storage.getItem(FAVORITE_MIGRATION_KEY)===null)return [];
 return withFavoriteMigrationLock(()=>{
  let migration=readMigration(storage);
  if(!migration){
   const raw=storage.getItem(DEVICE_FAVORITES_KEY);
   if(raw===null)return [];
   const choices=readDeviceFavorites(raw,spots);
   migration={owner,pending:Object.keys(choices).filter(id=>choices[id])};
   storage.setItem(FAVORITE_MIGRATION_KEY,JSON.stringify(migration));
  }
  if(migration.owner!==owner)return [];
  // The claim is durable before the old, unowned copy is removed.
  storage.removeItem(DEVICE_FAVORITES_KEY);
  const known=new Set(spots.map(spot=>spot.id));
  return migration.pending.filter(id=>known.has(id));
 },locks,database);
}

export async function finishFavoriteMigration(storage:FavoriteStorage,owner:string,spotId:string,locks?:Pick<LockManager,'request'>,database?:IDBFactory):Promise<void> {
 if(storage.getItem(FAVORITE_MIGRATION_KEY)===null)return;
 await withFavoriteMigrationLock(()=>{
  const migration=readMigration(storage);
  if(migration?.owner===owner&&migration.pending.includes(spotId))storage.setItem(FAVORITE_MIGRATION_KEY,JSON.stringify({...migration,pending:migration.pending.filter(id=>id!==spotId)}));
 },locks,database);
}
