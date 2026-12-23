export type CatalogResponseFile={body:string;tag:string};
export type CatalogVersionHandler={list:()=>Promise<CatalogResponseFile>;shards:readonly CatalogResponseFile[]};

// Weak comparison is required for If-None-Match on GET requests.
function matches(header:string|null,tag:string):boolean{
 if(!header)return false;
 return header.split(',').some(value=>{
  const token=value.trim();
  return token==='*'||token===`"${tag}"`||token===`W/"${tag}"`;
 });
}

export async function catalogResponse(request:Request,version:string,file:string,versions:ReadonlyMap<string,CatalogVersionHandler>):Promise<Response>{
 const handler=versions.get(version);
 if(!handler)return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
 const shard=/^(?:0|[1-9]\d*)$/.test(file)?Number(file):-1;
 if(file!=='list'&&(!Number.isSafeInteger(shard)||shard<0||shard>=handler.shards.length))return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
 try{
  const result=file==='list'?await handler.list():handler.shards[shard];
  const headers={'ETag':`"${result.tag}"`,'Cache-Control':'no-cache','Content-Type':'application/json; charset=utf-8'};
  return matches(request.headers.get('if-none-match'),result.tag)
   ?new Response(null,{status:304,headers})
   :new Response(result.body,{status:200,headers});
 }catch{return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});}
}
