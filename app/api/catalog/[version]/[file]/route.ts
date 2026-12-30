import {getResearch} from '../../../../../lib/corpus';
import type {PublicResearchSnapshot} from '../../../../../lib/corpus';
import {env} from '../../../../../lib/runtime';
import {createCatalogVersions} from '../../../../../lib/catalog-server';
import {catalogResponse} from '../../../../../lib/catalog-http';

export const dynamic='force-dynamic';
const versionsBySnapshot=new WeakMap<PublicResearchSnapshot,ReturnType<typeof createCatalogVersions>>();
export async function GET(request:Request,{params}:{params:Promise<{version:string;file:string}>}){
 const {version,file}=await params;
 try{
  const snapshot=await getResearch();
  let versions=versionsBySnapshot.get(snapshot);
  if(!versions){versions=createCatalogVersions(snapshot.spots,()=>env.DB,env.AVAILABILITY_EDITOR_ID,snapshot.checkedAt);versionsBySnapshot.set(snapshot,versions);}
  const response=await catalogResponse(request,version,file,versions);
  if(version==='v1'&&file==='list'&&(response.status===200||response.status===304)){
   response.headers.set('X-Research-Digest',snapshot.digest);
   response.headers.set('X-Research-Revision',String(snapshot.revision));
  }
  return response;
 }catch{return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});}
}
