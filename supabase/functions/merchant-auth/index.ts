import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { enforceRateLimit } from "../_shared/rateLimit.ts";
const ALLOWED_ORIGINS=["https://zhengqing634-source.github.io","https://aerifvx-site.pages.dev", "https://ax.xavio.icu","https://localhost"];
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Max-Age":"86400","Vary":"Origin","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"strict-origin-when-cross-origin","Content-Type":"application/json"};
const json=(v:unknown,s=200)=>new Response(JSON.stringify(v),{status:s,headers:cors});
const sha256=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),x=>x.toString(16).padStart(2,"0")).join("");
Deno.serve(async(req)=>{
  const origin = req.headers.get("Origin");
  const response = await (async () => {
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"仅支持 POST 请求"},405);
 if(req.headers.get("origin")&&!ALLOWED_ORIGINS.includes(req.headers.get("origin")||""))return json({error:"请求来源不允许"},403);
 try{
  const raw=await req.text();if(raw.length>4096)return json({error:"请求内容过大"},413);
  const b=JSON.parse(raw),action=String(b.action||""),email=String(b.email||"").trim().toLowerCase(),credential=String(b.captcha_proof||"");
  const captchaToken=credential.startsWith("turnstile:")?credential.slice("turnstile:".length):"";
  if(!["otp","recover"].includes(action))return json({error:"未知邮箱认证操作"},400);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json({error:"请输入有效邮箱地址"},400);
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if(!url||!anon||!service)return json({error:"邮箱认证服务配置不完整"},503);
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const limited=await enforceRateLimit(admin,req,service,"merchant-auth:"+action,email,action==="recover"?"auth_recovery":"auth_registration");
  if(limited)return limited;
  if(!captchaToken||captchaToken.length>2048)return json({error:"此邮箱认证必须通过原有 Cloudflare 人机验证。备用图形验证不能替代 Supabase Auth 验证，请切换回原有验证方式后重试。",code:"CAPTCHA_TURNSTILE_REQUIRED"},400);
  const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  if(action==="otp"){
   const {data,error}=await auth.auth.signInWithOtp({email,options:{shouldCreateUser:b.create_user===true,captchaToken}});
   if(error)throw error;
   return json({ok:true,message:"验证码已发送，请检查邮箱（包括垃圾邮件）"});
  }
  const {data,error}=await auth.auth.resetPasswordForEmail(email,{captchaToken});
  if(error)throw error;
  return json({ok:true,message:"如该邮箱已注册，系统将发送密码重置验证码。"});
 }catch(error){console.error("merchant-auth error",error);return json({error:error instanceof Error?error.message:"邮箱认证暂时不可用"},400)}
  })();
  const responseHeaders = new Headers(response.headers);
  responseHeaders.delete("Access-Control-Allow-Origin");
  if (origin && ALLOWED_ORIGINS.includes(origin)) responseHeaders.set("Access-Control-Allow-Origin", origin);
  responseHeaders.set("Vary", "Origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
});