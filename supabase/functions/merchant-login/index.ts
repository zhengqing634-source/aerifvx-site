import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const origin = "https://zhengqing634-source.github.io";
const headers = {
  "Access-Control-Allow-Origin": origin,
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
async function verifyTurnstile(req:Request,token:string,secret:string) {
 if(!token||token.length>2048)return false;
 const form=new FormData();form.set("secret",secret);form.set("response",token);
 const ip=req.headers.get("cf-connecting-ip");if(ip&&ip.length<128)form.set("remoteip",ip);
 const response=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",body:form,signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw new Error("人机验证服务暂时不可用，请稍后重试。");
 return (await response.json())?.success===true;
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 if(req.headers.get("Origin")&&req.headers.get("Origin")!==origin)return reply({error:"Origin not allowed"},403);
 try{
  const body=await req.json();
  const rawIdentity=String(body.identity||"").trim().toLowerCase();
  const password=String(body.password||"");
  const captchaToken=String(body.captcha_token||"");
  if(rawIdentity.length<3||rawIdentity.length>254||password.length<1||password.length>128)return reply({error:"请输入有效账号和密码。"},400);
  const supabaseUrl=Deno.env.get("SUPABASE_URL")!;
  const anonKey=Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const turnstileSecret=Deno.env.get("TURNSTILE_SECRET_KEY")!;
  if(!supabaseUrl||!anonKey||!serviceKey||!turnstileSecret)return reply({error:"登录服务配置不完整，请联系管理员。"},503);
  if(!await verifyTurnstile(req,captchaToken,turnstileSecret))return reply({error:"人机验证未通过或已过期，请重新验证。",code:"CAPTCHA_FAILED"},400);
  const email=rawIdentity.includes("@")?rawIdentity:rawIdentity+"@merchant.aerifvx.com";
  const identityHash=await sha256("merchant-login-lock:"+email+":"+serviceKey);
  const admin=createClient(supabaseUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:lock,error:lockError}=await admin.rpc("check_store_merchant_login_lock",{p_identity_hash:identityHash});
  if(lockError)throw lockError;
  if(lock?.allowed===false)return reply({error:"密码错误次数过多，账号已锁定10分钟，请稍后再试。",code:"ACCOUNT_LOCKED",retry_after_seconds:Number(lock.retry_after_seconds||600),failed_attempts:Number(lock.failed_attempts||5)},429);
  const authClient=createClient(supabaseUrl,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await authClient.auth.signInWithPassword({email,password});
  if(error){
   if(/invalid login credentials|invalid_credentials/i.test(error.message)){
    const {data:failure,error:failureError}=await admin.rpc("record_store_merchant_login_result",{p_identity_hash:identityHash,p_success:false});
    if(failureError)throw failureError;
    if(failure?.locked)return reply({error:"密码连续错误5次，账号已锁定10分钟。",code:"ACCOUNT_LOCKED",retry_after_seconds:Number(failure.retry_after_seconds||600),failed_attempts:5},429);
    const attempts=Number(failure?.failed_attempts||1);
    return reply({error:"账号或密码不正确，请重新输入。",code:"INVALID_CREDENTIALS",failed_attempts:attempts,attempts_remaining:Math.max(0,5-attempts)},401);
   }
   return reply({error:error.message||"登录失败，请稍后重试。",code:"AUTH_ERROR"},400);
  }
  const {error:clearError}=await admin.rpc("record_store_merchant_login_result",{p_identity_hash:identityHash,p_success:true});
  if(clearError)console.error("login failure counter clear failed");
  return reply({session:data.session,user:data.user});
 }catch(error){
  console.error("merchant-login error",error);
  return reply({error:error instanceof Error?error.message:"登录服务暂时不可用。"},500);
 }
});