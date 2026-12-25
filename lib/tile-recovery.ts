export function createTileRecovery<T>(){
 const errors=new Set<T>();
 let attempted=false,dismissed=false,warning=false,retrying=false;
 const reset=()=>{attempted=false;dismissed=false;warning=false;retrying=false};
 const snapshot=()=>({visible:warning&&!dismissed,retrying});
 const start=()=>{if(retrying)return false;retrying=true;errors.clear();return true};
 return {
  snapshot,
  error(tile:T){errors.add(tile)},
  unload(tile:T){errors.delete(tile);if(!retrying&&errors.size===0)reset()},
  loaded(){
   retrying=false;
   if(errors.size===0){reset();return false}
   if(!attempted){attempted=true;start();return true}
   warning=true;return false;
  },
  dismiss(){dismissed=true},
  retry(){return warning&&start()}
 };
}
