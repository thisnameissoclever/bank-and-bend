type VerificationResult={data:{user:{id:string}|null};error:{name:string;status?:number}|null};

/** An explicit Authorization header always takes precedence over cookies. */
export async function requestVerification(
 request:Request|undefined,
 verifyCookie:()=>Promise<VerificationResult>,
 verifyToken:(token:string)=>Promise<VerificationResult>,
):Promise<VerificationResult>{
 const authorization=request?.headers.get('authorization');
 if(authorization==null)return verifyCookie();
 const match=/^Bearer +([A-Za-z0-9\-._~+/]+=*)$/i.exec(authorization);
 if(!match)return {data:{user:null},error:null};
 return verifyToken(match[1]);
}
