import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { enforceRateLimit } from "../_shared/rateLimit.ts";
const ALLOWED_ORIGINS=["https://zhengqing634-source.github.io","https://aerifvx-site.pages.dev", "https://ax.xavio.icu","https://localhost"] as const;
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Max-Age":"86400","Vary":"Origin","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"strict-origin-when-cross-origin","Content-Type":"application/json"};
const json=(v:unknown,s=200)=>new Response(JSON.stringify(v),{status:s,headers:cors});
const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
const sha256=async(v:string)=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v)));
Deno.serve(async(req)=>{
  const origin = req.headers.get("Origin");
  const response = await (async () => {
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"仅支持 POST 请求"},405);
 const origin=req.headers.get("origin");
 if(origin&&!ALLOWED_ORIGINS.includes(origin as typeof ALLOWED_ORIGINS[number]))return json({error:"请求来源不允许"},403);
 try{
  const raw=await req.text();if(raw.length>4096)return json({error:"请求内容过大"},413);
  const b=JSON.parse(raw),action=String(b.action||""),identity=String(b.identity||"").trim();
  const password=String(b.password||""),credential=String(b.captcha_proof||"");
  const captchaToken=credential.startsWith("turnstile:")?credential.slice("turnstile:".length):"";
  if(!["login","signup"].includes(action))return json({error:"未知管理员操作"},400);
  if(identity!=="202636915fuip"||password.length<8||password.length>128)return json({error:"管理员账号或密码格式无效"},400);
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if(!url||!anon||!service)return json({error:"管理员认证服务配置不完整"},503);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const limited=await enforceRateLimit(admin,req,service,"developer-auth:"+action,"202636915fuip",action==="signup"?"auth_registration":"auth_login");
  if(limited)return limited;
  if(!captchaToken||captchaToken.length>2048)return json({error:"此登录操作必须通过原有 Cloudflare 人机验证。备用图形验证不能替代 Supabase Auth 验证，请切换回原有验证方式后重试。",code:"CAPTCHA_TURNSTILE_REQUIRED"},400);
  const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  if(action==="signup"){
   const {data,error}=await auth.auth.signUp({email:"zhengqing634@gmail.com",password,options:{captchaToken,data:{account_type:"developer_admin"}}});
   if(error)throw error;
   if(data.user?.identities&&data.user.identities.length===0)return json({error:"管理员账号已存在，请直接登录。",code:"ACCOUNT_EXISTS"},409);
   return json({ok:true,needs_email_confirmation:!data.session,message:data.session?"管理员账号注册成功。":"注册申请已提交，请完成管理员邮箱验证。"});
  }
  const {data,error}=await auth.auth.signInWithPassword({email:"zhengqing634@gmail.com",password,options:{captchaToken}});
  if(error){
   const detail=String(error.message||"");
   if(/captcha|bot protection|request disallowed/i.test(detail)){
    console.error("developer-auth blocked by Supabase built-in CAPTCHA", {code:error.code||null});
    return json({error:"原有人机验证凭证已过期或未被 Supabase Auth 接受，请重新完成验证。",code:"CAPTCHA_FAILED"},400);
   }
   if(/invalid login credentials|invalid_credentials/i.test(detail))
    return json({error:"管理员账号尚未注册，或密码不正确。",code:"INVALID_CREDENTIALS"},401);
   console.error("developer-auth sign-in failed", {code:error.code||null,status:error.status||null});
   return json({error:"管理员认证服务暂时不可用，请稍后重试。",code:"AUTH_ERROR"},503);
  }
  if(data.user?.email?.toLowerCase()!=="zhengqing634@gmail.com"||!data.user.email_confirmed_at)return json({error:"管理员身份验证失败。"},403);
  return json({session:data.session,user:data.user});
 }catch(error){console.error("developer-auth error",error);return json({error:error instanceof Error?error.message:"管理员认证暂时不可用"},500)}
  })();
  const responseHeaders = new Headers(response.headers);
  responseHeaders.delete("Access-Control-Allow-Origin");
  if (origin && ALLOWED_ORIGINS.includes(origin)) responseHeaders.set("Access-Control-Allow-Origin", origin);
  responseHeaders.set("Vary", "Origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
});