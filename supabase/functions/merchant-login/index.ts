import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { enforceRateLimit } from "../_shared/rateLimit.ts";

const allowedOrigins = ["https://zhengqing634-source.github.io","https://aerifvx-site.pages.dev","https://localhost"];
const headers = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Cache-Control": "no-store",
  "Pragma": "no-cache",
  "X-Content-Type-Options": "nosniff",
  "Content-Type": "application/json",
};
const reply = (data: unknown, status=200) => new Response(JSON.stringify(data), {status,headers});
async function sha256(value:string) {
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
}
async function readJsonBody(req:Request) {
 const declaredLength=Number(req.headers.get("content-length")||"0");
 if(declaredLength>8192)throw Object.assign(new Error("请求内容过大"),{status:413});
 if(!req.body)throw Object.assign(new Error("请求内容为空"),{status:400});
 const reader=req.body.getReader(),chunks:Uint8Array[]=[];
 let total=0;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   total+=value.byteLength;
   if(total>8192){await reader.cancel();throw Object.assign(new Error("请求内容过大"),{status:413})}
   chunks.push(value);
  }
 }finally{reader.releaseLock()}
 const bytes=new Uint8Array(total);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
 try{
  const parsed=JSON.parse(new TextDecoder().decode(bytes));
  if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw new Error("invalid JSON object");
  return parsed as Record<string,unknown>;
 }catch{throw Object.assign(new Error("请求 JSON 格式无效"),{status:400})}
}
Deno.serve(async(req:Request)=>{
  const origin = req.headers.get("Origin");
  const response = await (async () => {
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 if(req.headers.get("Origin")&&!allowedOrigins.includes(req.headers.get("Origin")||""))return reply({error:"Origin not allowed"},403);
 try{
  if(!(req.headers.get("content-type")||"").toLowerCase().includes("application/json"))return reply({error:"仅支持 application/json 请求。"},415);
  const body=await readJsonBody(req);
  const rawIdentity=String(body.identity||"").trim().toLowerCase();
  const password=String(body.password||"");
  const captchaCredential=String(body.captcha_proof||"");
  const captchaToken=captchaCredential.startsWith("turnstile:")?captchaCredential.slice("turnstile:".length):"";
  const deviceId=String(body.device_id||"");
  const deviceModel=String(body.device_model||"Browser device").slice(0,120);
  if(rawIdentity.length<3||rawIdentity.length>254||password.length<1||password.length>128)return reply({error:"请输入有效账号和密码。"},400);
  if(!/^[a-f0-9-]{32,64}$/i.test(deviceId))return reply({error:"无法识别当前设备，请刷新页面后重试。",code:"DEVICE_ID_REQUIRED"},400);
  const supabaseUrl=Deno.env.get("SUPABASE_URL")!;
  const anonKey=Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if(!supabaseUrl||!anonKey||!serviceKey)return reply({error:"登录服务配置不完整，请联系管理员。"},503);
  const admin=createClient(supabaseUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const limited=await enforceRateLimit(admin,req,serviceKey,"merchant-login",email,email,"auth_login");
  if(limited)return limited;
  if(!captchaToken||captchaToken.length>2048)return reply({error:"此登录操作必须通过原有 Cloudflare 人机验证。备用图形验证不能替代 Supabase Auth 验证，请切换回原有验证方式后重试。",code:"CAPTCHA_TURNSTILE_REQUIRED"},400);
  const email=rawIdentity.includes("@")?rawIdentity:rawIdentity+"@merchant.aerifvx.com";
  const identityHash=await sha256("merchant-login-lock:"+email+":"+serviceKey);
  const {data:lock,error:lockError}=await admin.rpc("check_store_merchant_login_lock",{p_identity_hash:identityHash});
  if(lockError)throw lockError;
  if(lock?.allowed===false)return reply({error:"密码错误次数过多，账号已锁定10分钟，请稍后再试。",code:"ACCOUNT_LOCKED",retry_after_seconds:Number(lock.retry_after_seconds||600),failed_attempts:Number(lock.failed_attempts||5)},429);
  const authClient=createClient(supabaseUrl,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await authClient.auth.signInWithPassword({email,password,options:{captchaToken}});
  if(error){
   if(/invalid login credentials|invalid_credentials/i.test(error.message)){
    const {data:failure,error:failureError}=await admin.rpc("record_store_merchant_login_result",{p_identity_hash:identityHash,p_success:false});
    if(failureError)throw failureError;
    if(failure?.locked)return reply({error:"密码连续错误5次，账号已锁定10分钟。",code:"ACCOUNT_LOCKED",retry_after_seconds:Number(failure.retry_after_seconds||600),failed_attempts:5},429);
    const attempts=Number(failure?.failed_attempts||1);
    return reply({error:"账号或密码不正确，请重新输入。",code:"INVALID_CREDENTIALS",failed_attempts:attempts,attempts_remaining:Math.max(0,5-attempts)},401);
   }
   if(/captcha|bot protection|request disallowed/i.test(String(error.message||"")))return reply({error:"原有人机验证凭证已过期或未被 Supabase Auth 接受，请重新完成验证。",code:"CAPTCHA_FAILED"},400);
   return reply({error:error.message||"登录失败，请稍后重试。",code:"AUTH_ERROR"},400);
  }
  const {data:merchantAccount,error:merchantAccountError}=await admin.from("store_merchants").select("id").eq("user_id",data.user.id).maybeSingle();
  if(merchantAccountError)throw merchantAccountError;
  if(!merchantAccount)return reply({error:"该账号尚未绑定商家店铺，无法使用商家登录入口。",code:"MERCHANT_ACCOUNT_REQUIRED"},403);
  const {error:clearError}=await admin.rpc("record_store_merchant_login_result",{p_identity_hash:identityHash,p_success:true});
  if(clearError)console.error("login failure counter clear failed");
  const userAgent=(req.headers.get("user-agent")||"").slice(0,512);
  const forwarded=(req.headers.get("x-forwarded-for")||"").split(",").map(value=>value.trim()).filter(Boolean);
  const ip=req.headers.get("cf-connecting-ip")||forwarded[forwarded.length-1]||"";
  const [merchantDeviceHash,buyerDeviceHash,userAgentHash,ipHash]=await Promise.all([
   sha256("account-device:"+deviceId+":"+serviceKey),
   sha256(deviceId+":"+serviceKey),
   sha256(userAgent),
   sha256((ip||"unknown")+":"+serviceKey)
  ]);
  const {data:binding,error:bindingError}=await admin.rpc("bind_store_account_device_multi",{
   p_device_hashes:[merchantDeviceHash,buyerDeviceHash],
   p_user_id:data.user.id,
   p_account_type:"merchant",
   p_device_model:deviceModel,
   p_user_agent_hash:userAgentHash,
   p_ip_hash:ipHash
  });
  if(bindingError)throw bindingError;
  if(!binding?.allowed)return reply({error:"该设备已达到2个账号上限，无法继续登录新的商家账号。",code:"DEVICE_ACCOUNT_LIMIT",account_count:Number(binding.account_count||2)},429);
  return reply({session:data.session,user:data.user});
 }catch(error){
  const status=Number((error as any)?.status||500);
  if(status===400||status===413)return reply({error:(error as Error).message},status);
  console.error("merchant-login error",error);
  return reply({error:error instanceof Error?error.message:"登录服务暂时不可用。"},500);
 }
  })();
  const responseHeaders = new Headers(response.headers);
  responseHeaders.delete("Access-Control-Allow-Origin");
  if (origin && allowedOrigins.includes(origin)) responseHeaders.set("Access-Control-Allow-Origin", origin);
  responseHeaders.set("Vary", "Origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
});