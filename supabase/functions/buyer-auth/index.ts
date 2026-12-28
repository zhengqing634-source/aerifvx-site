import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { enforceRateLimit } from "../_shared/rateLimit.ts";
const ALLOWED_ORIGINS=["https://zhengqing634-source.github.io","https://aerifvx-site.pages.dev", "https://ax.xavio.icu"];
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Max-Age":"86400","Vary":"Origin","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"strict-origin-when-cross-origin","Cache-Control":"no-store","Content-Type":"application/json"};
const json=(v:unknown,s=200)=>new Response(JSON.stringify(v),{status:s,headers:cors});
const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
const hash=async(v:string)=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v)));
async function verifyTurnstileToken(token:string,req:Request){
 const secret=Deno.env.get("TURNSTILE_SECRET_KEY");
 if(!secret)throw Object.assign(new Error("原有人机验证服务未配置，请联系平台管理员。"),{status:503,code:"CAPTCHA_CONFIG"});
 if(!token||token.length>2048)throw Object.assign(new Error("原有人机验证凭证无效，请重新验证。"),{status:400,code:"CAPTCHA_FAILED"});
 const ip=req.headers.get("cf-connecting-ip")||req.headers.get("x-real-ip")||"";
 const form=new URLSearchParams({secret,response:token,remoteip:ip,idempotency_key:crypto.randomUUID()});
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
 let response:Response;
 try{response=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:form,signal:controller.signal})}
 catch(error){if(error instanceof Error&&error.name==="AbortError")throw Object.assign(new Error("人机验证服务响应超时，请重试。"),{status:503,code:"CAPTCHA_TIMEOUT"});throw Object.assign(new Error("人机验证服务暂时无法连接，请重试。"),{status:503,code:"CAPTCHA_UNAVAILABLE"})}
 finally{clearTimeout(timer)}
 const result=await response.json().catch(()=>({}));
 const allowedHostnames=new Set(ALLOWED_ORIGINS.map(value=>new URL(value).hostname));
 const origin=req.headers.get("origin"),expectedHostname=origin?new URL(origin).hostname:null;
 if(!response.ok||result.success!==true||!allowedHostnames.has(String(result.hostname||"").toLowerCase())||(expectedHostname&&String(result.hostname||"").toLowerCase()!==expectedHostname)||result.action!=="aerifvx_auth"){
  console.warn("buyer-auth Turnstile rejected",{codes:result["error-codes"]||[],hostname:result.hostname||null,action:result.action||null});
  throw Object.assign(new Error("原有人机验证未通过，请重新验证。"),{status:400,code:"CAPTCHA_FAILED"});
 }
}
async function body(req:Request){const raw=await req.text();if(raw.length>12000)throw new Error("请求内容过大");const v=JSON.parse(raw);if(!v||typeof v!=="object"||Array.isArray(v))throw new Error("请求格式无效");return v as Record<string,unknown>}
Deno.serve(async(req)=>{
  const origin = req.headers.get("Origin");
  const response = await (async () => {
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"方法不允许"},405);
 if(req.headers.get("origin")&&!ALLOWED_ORIGINS.includes(req.headers.get("origin")||""))return json({error:"来源不允许"},403);
 try{
  const b=await body(req),action=String(b.action||""),url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if(!url||!anon||!service)return json({error:"账号服务配置不完整"},503);
  const credential=String(b.captcha_proof||"");
  const proof=credential.startsWith("proof:")?credential.slice("proof:".length):"";
  const captchaToken=credential.startsWith("turnstile:")?credential.slice("turnstile:".length):"";
  const ip=req.headers.get("cf-connecting-ip")||req.headers.get("x-forwarded-for")?.split(",").pop()?.trim()||"",ua=req.headers.get("user-agent")||"";
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const captchaActions=["register_email","register_username","login","verify_email","create_recovery_codes","reset_password"];
  if(captchaActions.includes(action)){
   const identity=String(b.identity||b.email||b.username||"unknown");
   const category=["reset_password","create_recovery_codes"].includes(action)?"auth_recovery":(["register_email","register_username","verify_email"].includes(action)?"auth_registration":"auth_login");
   const limited=await enforceRateLimit(admin,req,service,"buyer-auth:"+action,identity,category);
   if(limited)return limited;
  }
  if(captchaActions.includes(action)){
   if(["register_email","login"].includes(action)){
    if(!captchaToken||captchaToken.length>2048)return json({error:"登录和邮箱注册必须完成人机验证。请重新加载原有验证后再试。",code:"CAPTCHA_TURNSTILE_REQUIRED"},400);
   }else if(proof){
    const {data:consumed,error:consumeError}=await admin.rpc("consume_aerifvx_captcha_proof",{p_proof_hash:await hash(proof)});
    if(consumeError)throw consumeError;
    if(consumed!==true)return json({error:"验证码凭证无效、过期或已使用，请重新验证。",code:"CAPTCHA_FAILED"},400);
   }else if(captchaToken){
    await verifyTurnstileToken(captchaToken,req);
   }else{
    return json({error:"请先完成人机验证。",code:"CAPTCHA_FAILED"},400);
   }
  }
  const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  // 设备绑定只用于注册、登录和邮箱验证；密码恢复由 CAPTCHA + 一次性恢复码验证，
  // 不应依赖当前浏览器的设备标识（用户可能在新设备上找回密码）。
  const requiresDeviceBinding=["register_email","register_username","login","verify_email"].includes(action);
  const deviceId=String(b.device_id||"");
  if(requiresDeviceBinding&&(deviceId.length<16||deviceId.length>200))
   return json({error:"设备标识无效，请刷新页面重试。"},400);
  const deviceHash=await hash(deviceId+":"+service),merchantDeviceHash=await hash("account-device:"+deviceId+":"+service),uaHash=await hash(ua),ipHash=await hash((ip||"unknown")+":"+service),deviceModel=String(b.device_model||"Browser device").slice(0,120);
  async function bind(userId:string){
   const {data,error}=await admin.rpc("bind_store_account_device_multi",{p_device_hashes:[deviceHash,merchantDeviceHash],p_user_id:userId,p_account_type:"buyer",p_device_model:deviceModel,p_user_agent_hash:uaHash,p_ip_hash:ipHash});
   if(error)throw new Error("设备绑定校验失败，请稍后重试。");
   if(!data?.allowed)throw Object.assign(new Error("该设备已达到2个账号上限，无法继续创建或登录新账号。"),{status:429,code:"DEVICE_ACCOUNT_LIMIT"});
  }
  async function finishLogin(data:any){
   if(!data?.user?.id||!data?.session?.access_token)throw new Error("登录验证失败。请检查邮箱和密码。");
   const {data:row,error}=await admin.rpc("get_store_buyer_account",{p_user_id:data.user.id});
   if(error||!row)throw new Error("买家账号资料不存在，请先完成注册。");
   if(row.status!=="approved")throw new Error(row.status==="pending"?"账号正在自动审核，请稍候。":"账号当前不可用，请联系平台支持。");
   await bind(data.user.id);
   return {session:data.session,account:{login_mode:row.login_mode,email:row.email,username:row.username}};
  }
  if(action==="register_email"){
   const email=String(b.email||"").trim().toLowerCase(),password=String(b.password||"");
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<8||password.length>128)return json({error:"请输入有效邮箱，密码需为8–128位（恰好8位也可以）。"},400);
   const {data,error}=await auth.auth.signUp({email,password,options:{captchaToken,data:{account_type:"buyer",login_mode:"email_otp"}}});
   if(error)throw error;
   if(!data.user?.id)return json({error:"注册请求未完成，请重试。"},400);
   if(data.user.identities&&data.user.identities.length===0)return json({error:"该邮箱已注册，请直接登录或使用找回密码功能。"},409);
   const {error:insertError}=await admin.rpc("create_store_buyer_account",{p_user_id:data.user.id,p_login_mode:"email_otp",p_email:email,p_username:"",p_status:"pending",p_review_note:"等待邮箱验证码验证，验证通过后自动审核。"});
   if(insertError){await admin.auth.admin.deleteUser(data.user.id);throw insertError;}
   try{await bind(data.user.id)}catch(bindingError){
    const {error:cleanupError}=await admin.auth.admin.deleteUser(data.user.id);
    if(cleanupError)console.error("buyer email registration cleanup failed",cleanupError);
    throw bindingError;
   }
   return json({ok:true,needs_otp:true,message:"验证码已发送至邮箱。验证成功后账号将自动通过审核。"});
  }
  if(action==="verify_email"){
   const email=String(b.email||"").trim().toLowerCase(),token=String(b.otp||"").trim();
   if(!email||!/^[0-9]{6,8}$/.test(token))return json({error:"请输入邮箱收到的验证码。"},400);
   const {data,error}=await auth.auth.verifyOtp({email,token,type:"signup"});
   if(error)throw error;
   if(!data.user?.id||!data.session?.access_token)throw new Error("邮箱验证未完成，请重新获取验证码。");
   await bind(data.user.id);
   const {data:approved,error:updateError}=await admin.rpc("approve_store_buyer_account",{p_user_id:data.user.id});
   if(updateError||!approved)throw updateError||new Error("账号自动审核失败");
   return json({ok:true,session:data.session,account:{login_mode:"email_otp",email}});
  }
  if(action==="register_username"){
   const username=String(b.username||"").trim().toLowerCase(),password=String(b.password||"");
   if(!/^[a-z0-9_]{4,24}$/.test(username)||password.length<8||password.length>128)return json({error:"账号需为4–24位小写字母、数字或下划线，密码需为8–128位（恰好8位也可以）。"},400);
   const email=username+"@buyer.aerifvx.invalid";
   const {data:existing}=await admin.rpc("find_store_buyer_username",{p_username:username});
   if(existing)return json({error:"该账号名称已被使用。"},409);
   const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{account_type:"buyer",login_mode:"username_password",username}});
   if(error)throw error;
   const {error:insertError}=await admin.rpc("create_store_buyer_account",{p_user_id:data.user.id,p_login_mode:"username_password",p_email:"",p_username:username,p_status:"approved",p_review_note:"人机验证通过，系统自动审核通过。"});
   if(insertError){await admin.auth.admin.deleteUser(data.user.id);throw insertError;}
   try{await bind(data.user.id)}catch(bindingError){
    const {error:cleanupError}=await admin.auth.admin.deleteUser(data.user.id);
    if(cleanupError)console.error("buyer username registration cleanup failed",cleanupError);
    throw bindingError;
   }
   return json({ok:true,registered:true,message:"账号已自动审核通过，请使用刚创建的账号登录。"});
  }
  if(action==="login"){
   const identity=String(b.identity||"").trim().toLowerCase(),password=String(b.password||"");
   if(!identity||!password)return json({error:"请输入账号和密码。"},400);
   let email=identity;
   if(!identity.includes("@")){
    const {data:row,error}=await admin.rpc("find_store_buyer_username",{p_username:identity});
    if(error||!row||row.login_mode!=="username_password")return json({error:"账号或密码错误。"},401);
    email=identity+"@buyer.aerifvx.invalid";
   }
   const {data,error}=await auth.auth.signInWithPassword({email,password,options:{captchaToken}});
   if(error)return json({error:"账号或密码错误。",code:"INVALID_CREDENTIALS"},401);
   const result=await finishLogin(data);
   return json({ok:true,...result});
  }

  if(action==="create_recovery_codes"){
   const authHeader=req.headers.get("authorization")||"";
   const accessToken=authHeader.replace(/^Bearer\s+/i,"").trim();
   if(!accessToken)return json({error:"请先登录后再生成恢复码。"},401);
   const {data:authData,error:authError}=await auth.auth.getUser(accessToken);
   if(authError||!authData.user?.id)return json({error:"登录状态已失效，请重新登录。"},401);
   const {data:account,error:accountError}=await admin.rpc("get_store_buyer_account",{p_user_id:authData.user.id});
   if(accountError||!account||account.status!=="approved")return json({error:"普通用户账号状态不可用。"},403);
   const bytes=crypto.getRandomValues(new Uint8Array(8));
   const raw=Array.from(bytes,x=>x.toString(16).padStart(2,"0")).join("");
   const code=(BigInt("0x"+raw)%10000000000000000n).toString().padStart(16,"0");
   const codeHash=await hash(authData.user.id+":"+code+":"+service);
   const {data:stored,error:storeError}=await admin.rpc("replace_store_buyer_recovery_codes",{p_user_id:authData.user.id,p_code_hashes:[codeHash]});
   if(storeError||stored!==1)throw new Error("恢复码生成失败，请稍后重试。");
   return json({ok:true,codes:[code],message:"请立即保存这组16位数字恢复码。它只显示这一次，重新生成会使旧恢复码失效。"});
  }
  if(action==="reset_password"){
   const identity=String(b.identity||"").trim().toLowerCase();
   const recoveryCode=String(b.recovery_code||"").trim().toUpperCase();
   const newPassword=String(b.new_password||"");
   if(!identity||(!/^[0-9]{16}$/.test(recoveryCode)&&!/^ARX-[0-9A-F]{4}(?:-[0-9A-F]{4}){3}$/.test(recoveryCode))||newPassword.length<8||newPassword.length>128)
    return json({error:"请检查账号、16位数字恢复码和新密码（8–128位，恰好8位也可以）。"},400);
   const ipKey=await hash("ip:"+((ip||"unknown")+":"+service));
   const identityKey=await hash("identity:"+identity+":"+service);
   const {data:ipAllowed,error:ipRateError}=await admin.rpc("check_store_buyer_recovery_rate",{p_bucket_hash:ipKey,p_max_attempts:12,p_window_seconds:900});
   const {data:identityAllowed,error:identityRateError}=await admin.rpc("check_store_buyer_recovery_rate",{p_bucket_hash:identityKey,p_max_attempts:5,p_window_seconds:900});
   if(ipRateError||identityRateError)throw new Error("账号恢复服务暂不可用，请稍后重试。");
   if(ipAllowed!==true||identityAllowed!==true)return json({error:"尝试次数过多，请15分钟后再试。"},429);
   const {data:account,error:lookupError}=await admin.rpc("lookup_store_buyer_recovery_account",{p_identity:identity});
   if(lookupError)throw lookupError;
   if(!account||account.status!=="approved")return json({error:"账号或恢复码不正确，或账号当前不可用。"},400);
   const normalized=/^[0-9]{16}$/.test(recoveryCode)?recoveryCode:recoveryCode.replace(/-/g,"");
   const codeHash=await hash(account.user_id+":"+normalized+":"+service);
   const {data:consumed,error:consumeError}=await admin.rpc("consume_store_buyer_recovery_code",{p_user_id:account.user_id,p_code_hash:codeHash});
   if(consumeError)throw consumeError;
   if(consumed!==true)return json({error:"账号或恢复码不正确，或账号当前不可用。"},400);
   const {error:updateError}=await admin.auth.admin.updateUserById(account.user_id,{password:newPassword});
   if(updateError)throw new Error("恢复码已核销，但密码更新暂未完成。请联系平台支持处理。");
   return json({ok:true,message:"密码已重置。请使用新密码重新登录。"});
  }
  return json({error:"未知账号操作"},400);
 }catch(e){
  const status=Number((e as any)?.status||400);
  const code=String((e as any)?.code||"");
  return json({error:e instanceof Error?e.message:"账号操作失败",...(code?{code}:{})},status>=400&&status<=599?status:400);
 }
  })();
  const responseHeaders = new Headers(response.headers);
  responseHeaders.delete("Access-Control-Allow-Origin");
  if (origin && ALLOWED_ORIGINS.includes(origin)) responseHeaders.set("Access-Control-Allow-Origin", origin);
  responseHeaders.set("Vary", "Origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
});