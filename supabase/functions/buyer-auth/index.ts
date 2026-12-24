import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const ORIGIN="https://zhengqing634-source.github.io";
const cors={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Max-Age":"86400","Vary":"Origin","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"strict-origin-when-cross-origin","Cache-Control":"no-store","Content-Type":"application/json"};
const json=(v:unknown,s=200)=>new Response(JSON.stringify(v),{status:s,headers:cors});
const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
const hash=async(v:string)=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v)));
async function body(req:Request){const raw=await req.text();if(raw.length>12000)throw new Error("请求内容过大");const v=JSON.parse(raw);if(!v||typeof v!=="object"||Array.isArray(v))throw new Error("请求格式无效");return v as Record<string,unknown>}
async function verifyCaptcha(token:string,secret:string,ip:string){if(!token||token.length>2048)return false;const form=new URLSearchParams({secret,response:token});if(ip)form.set("remoteip",ip);const r=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:form});if(!r.ok)return false;const d=await r.json();return d.success===true}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"方法不允许"},405);
 if(req.headers.get("origin")&&req.headers.get("origin")!==ORIGIN)return json({error:"来源不允许"},403);
 try{
  const b=await body(req),action=String(b.action||""),url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,secret=Deno.env.get("TURNSTILE_SECRET_KEY")!;
  if(!url||!anon||!service||!secret)return json({error:"账号服务配置不完整"},503);
  const captcha=String(b.captcha_token||""),ip=req.headers.get("cf-connecting-ip")||req.headers.get("x-forwarded-for")?.split(",").pop()?.trim()||"",ua=req.headers.get("user-agent")||"";
  if(!await verifyCaptcha(captcha,secret,ip))return json({error:"人机验证未通过或已过期，请重新验证。",code:"CAPTCHA_FAILED"},400);
  const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const deviceId=String(b.device_id||"");
  if(deviceId.length<16||deviceId.length>200)return json({error:"设备标识无效，请刷新页面重试。"},400);
  const deviceHash=await hash(deviceId+":"+service),uaHash=await hash(ua),ipHash=await hash((ip||"unknown")+":"+service),deviceModel=String(b.device_model||"Browser device").slice(0,120);
  async function bind(userId:string){
   const {data,error}=await admin.rpc("bind_store_account_device",{p_device_hash:deviceHash,p_user_id:userId,p_account_type:"buyer",p_device_model:deviceModel,p_user_agent_hash:uaHash,p_ip_hash:ipHash});
   if(error)throw new Error("设备绑定校验失败，请稍后重试。");
   if(!data?.allowed)throw new Error("该设备已绑定两个账号，无法继续创建或登录新账号。");
  }
  async function finishLogin(data:any){
   if(!data?.user?.id||!data?.session?.access_token)throw new Error("登录验证失败。请检查邮箱和密码。");
   const {data:row,error}=await admin.schema("private").from("store_buyer_accounts").select("id,status,login_mode,email,username").eq("user_id",data.user.id).maybeSingle();
   if(error||!row)throw new Error("买家账号资料不存在，请先完成注册。");
   if(row.status!=="approved")throw new Error(row.status==="pending"?"账号正在自动审核，请稍候。":"账号当前不可用，请联系平台支持。");
   await bind(data.user.id);
   return {session:data.session,account:{login_mode:row.login_mode,email:row.email,username:row.username}};
  }
  if(action==="register_email"){
   const email=String(b.email||"").trim().toLowerCase(),password=String(b.password||"");
   if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)||password.length<8)return json({error:"请输入有效邮箱，密码至少8位。"},400);
   const {data,error}=await auth.auth.signUp({email,password,options:{captchaToken:captcha,data:{account_type:"buyer",login_mode:"email_otp"}}});
   if(error)throw error;
   if(!data.user?.id)return json({error:"注册请求未完成，请重试。"},400);
   const {error:insertError}=await admin.schema("private").from("store_buyer_accounts").upsert({user_id:data.user.id,login_mode:"email_otp",email,status:"pending",updated_at:new Date().toISOString()},{onConflict:"user_id"});
   if(insertError)throw insertError;
   return json({ok:true,needs_otp:true,message:"验证码已发送至邮箱。验证成功后账号将自动通过审核。"});
  }
  if(action==="verify_email"){
   const email=String(b.email||"").trim().toLowerCase(),token=String(b.otp||"").trim();
   if(!email||!/^[0-9]{6,8}$/.test(token))return json({error:"请输入邮箱收到的验证码。"},400);
   const {data,error}=await auth.auth.verifyOtp({email,token,type:"signup"});
   if(error)throw error;
   if(!data.user?.id||!data.session?.access_token)throw new Error("邮箱验证未完成，请重新获取验证码。");
   const {error:updateError}=await admin.schema("private").from("store_buyer_accounts").update({status:"approved",reviewed_at:new Date().toISOString(),review_note:"邮箱验证码验证通过，系统自动审核通过。",updated_at:new Date().toISOString()}).eq("user_id",data.user.id);
   if(updateError)throw updateError;
   await bind(data.user.id);
   return json({ok:true,session:data.session,account:{login_mode:"email_otp",email}});
  }
  if(action==="register_username"){
   const username=String(b.username||"").trim().toLowerCase(),password=String(b.password||"");
   if(!/^[a-z0-9_]{4,24}$/.test(username)||password.length<8)return json({error:"账号需为4–24位小写字母、数字或下划线，密码至少8位。"},400);
   const email=username+"@buyer.aerifvx.invalid";
   const {data:existing}=await admin.schema("private").from("store_buyer_accounts").select("id").eq("username",username).maybeSingle();
   if(existing)return json({error:"该账号名称已被使用。"},409);
   const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{account_type:"buyer",login_mode:"username_password",username}});
   if(error)throw error;
   const {error:insertError}=await admin.schema("private").from("store_buyer_accounts").insert({user_id:data.user.id,login_mode:"username_password",username,status:"approved",reviewed_at:new Date().toISOString(),review_note:"人机验证通过，系统自动审核通过。"});
   if(insertError){await admin.auth.admin.deleteUser(data.user.id);throw insertError;}
   const {data:loginData,error:loginError}=await auth.auth.signInWithPassword({email,password});
   if(loginError)throw loginError;
   const result=await finishLogin(loginData);
   return json({ok:true,...result});
  }
  if(action==="login"){
   const identity=String(b.identity||"").trim().toLowerCase(),password=String(b.password||"");
   if(!identity||!password)return json({error:"请输入账号和密码。"},400);
   let email=identity;
   if(!identity.includes("@")){
    const {data:row,error}=await admin.schema("private").from("store_buyer_accounts").select("email,login_mode").eq("username",identity).maybeSingle();
    if(error||!row||row.login_mode!=="username_password")return json({error:"账号或密码错误。"},401);
    email=identity+"@buyer.aerifvx.invalid";
   }
   const {data,error}=await auth.auth.signInWithPassword({email,password,options:{captchaToken:captcha}});
   if(error)return json({error:"账号或密码错误。",code:"INVALID_CREDENTIALS"},401);
   const result=await finishLogin(data);
   return json({ok:true,...result});
  }
  return json({error:"未知账号操作"},400);
 }catch(e){return json({error:e instanceof Error?e.message:"账号操作失败"},400)}
});