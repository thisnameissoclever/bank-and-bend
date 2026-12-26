import type {Database} from './database.ts';
import type {JournalRecord} from './model';

/** Change one favorite without replacing comments, ratings or visit history. */
export async function saveFavorite(db:Database|undefined,user:string,spotId:string,favorite:boolean,visited=false,expectedRevision?:number) {
 if(!user)throw new Error('Sign in to sync favorites.');
 if(typeof favorite!=='boolean')throw new Error('Invalid favorite.');
 if(!db)throw new Error('Storage is unavailable');
 const initial={visited,rating:null,notes:'',lastVisited:'',favorite};
 const now=new Date().toISOString();
 // The update casts $3 through text because the production driver JSON-encodes values bound to a jsonb parameter.
 const write=expectedRevision!==undefined&&expectedRevision>0
  ?db.prepare("UPDATE personal_records SET payload=jsonb_set(payload::jsonb,'{favorite}',$3::text::jsonb)::text,revision=revision+1,updated_at=$4 WHERE user_id=$1 AND spot_id=$2 AND revision=$5 AND (payload::jsonb->'favorite') IS DISTINCT FROM $3::text::jsonb")
   .bind(user,spotId,JSON.stringify(favorite),now,expectedRevision)
  :db.prepare(`INSERT INTO personal_records(user_id,spot_id,payload,revision,updated_at) VALUES($1,$2,$3,1,$4) ON CONFLICT(user_id,spot_id) ${expectedRevision===0?'DO NOTHING':"DO UPDATE SET payload=jsonb_set(personal_records.payload::jsonb,'{favorite}',excluded.payload::jsonb->'favorite')::text,revision=personal_records.revision+1,updated_at=excluded.updated_at WHERE (personal_records.payload::jsonb->'favorite') IS DISTINCT FROM (excluded.payload::jsonb->'favorite')"}`)
   .bind(user,spotId,JSON.stringify(initial),now);
 const results=await db.batch([
  write,
  db.prepare('SELECT payload,revision FROM personal_records WHERE user_id=$1 AND spot_id=$2').bind(user,spotId),
 ]);
 const saved=results[1].results[0] as {payload:string;revision:number}|undefined;
 if(!saved){const error=new Error('Favorite revision conflict');error.name='FavoriteRevisionConflict';throw error;}
 return {record:{...JSON.parse(saved.payload),revision:saved.revision} as JournalRecord};
}
