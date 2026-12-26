const timestamp = `to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
const nextTimestamp = `to_char(GREATEST(clock_timestamp(), preferences.updated_at::timestamptz + interval '1 microsecond') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
/** Replace supplied top-level preference values atomically. */
export function preferenceWriteSql(_keys:string[]):string {
 return `INSERT INTO preferences(user_id,payload,updated_at) VALUES($1,$2,${timestamp}) ON CONFLICT(user_id) DO UPDATE SET payload=(preferences.payload::jsonb || excluded.payload::jsonb)::text,updated_at=${nextTimestamp}`;
}
/** A null version inserts only; a string version updates only the matching row. */
export function guardedPreferenceWriteSql(version:string|null,removeScoring=false):string {
 // The update casts $2 through text because the production driver JSON-encodes values bound to a jsonb parameter.
 return version === null
  ? `INSERT INTO preferences(user_id,payload,updated_at) VALUES($1,$2,${timestamp}) ON CONFLICT(user_id) DO NOTHING`
  : `UPDATE preferences SET payload=(${removeScoring ? "preferences.payload::jsonb - 'weights' - 'weightsRevision'" : 'preferences.payload::jsonb'} || $2::text::jsonb)::text,updated_at=${nextTimestamp} WHERE user_id=$1 AND updated_at=$3`;
}
