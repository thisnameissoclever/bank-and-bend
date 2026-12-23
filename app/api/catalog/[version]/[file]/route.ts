import {spots} from '../../../../../lib/corpus';
import {env} from '../../../../../lib/runtime';
import {createCatalogVersions} from '../../../../../lib/catalog-server';
import {catalogResponse} from '../../../../../lib/catalog-http';

export const dynamic='force-dynamic';
const versions=createCatalogVersions(spots,()=>env.DB,env.AVAILABILITY_EDITOR_ID);
export async function GET(request:Request,{params}:{params:Promise<{version:string;file:string}>}){
 const {version,file}=await params;
 return catalogResponse(request,version,file,versions);
}
