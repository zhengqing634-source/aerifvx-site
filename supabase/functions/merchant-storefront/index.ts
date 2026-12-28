import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const ALLOWED_ORIGINS=["https://zhengqing634-source.github.io","https://aerifvx-site.pages.dev", "https://ax.xavio.icu"];
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Max-Age":"86400","Vary":"Origin","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"strict-origin-when-cross-origin","Cache-Control":"no-store","Content-Type":"application/json"};
const isAllowedOrigin=(req:Request)=>{const origin=req.headers.get("origin");return !origin||ALLOWED_ORIGINS.includes(origin);};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:cors});
const DEV_QR={wechat:"https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/wechat-qr.png",alipay:"https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/alipay-qr.jpg"};
const randomToken=(bytes=32)=>{const a=new Uint8Array(bytes);crypto.getRandomValues(a);return Array.from(a,b=>b.toString(16).padStart(2,"0")).join("")};
async function sha256(v:string){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("")}
async function readJsonBody(req: Request) {
  const declaredLength = Number(req.headers.get("content-length") || "0");
  if (declaredLength > 16384) throw Object.assign(new Error("请求内容过大"), { status: 413 });
  if (!req.body) throw Object.assign(new Error("请求内容为空"), { status: 400 });
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 16384) {
        await reader.cancel();
        throw Object.assign(new Error("请求内容过大"), { status: 413 });
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try {
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid JSON object");
    return parsed;
  } catch {
    throw Object.assign(new Error("请求 JSON 格式无效"), { status: 400 });
  }
}

async function enforceStoreRateLimit(supabase: any, req: Request, serviceKey: string, scope: string) {
  const forwardedChain = (req.headers.get("x-forwarded-for") || "")
    .split(",").map(value => value.trim()).filter(Boolean);
  const clientIp = req.headers.get("cf-connecting-ip") || forwardedChain[forwardedChain.length - 1] || "";
  if (!clientIp || clientIp.length > 128) {
    return json({ error: "暂时无法验证请求来源，请稍后重试" }, 503);
  }
  const ipFingerprint = await sha256("store-api-ip:" + clientIp + ":" + serviceKey);
  const keyFingerprint = await sha256("store-api-key:" + scope + ":" + clientIp + ":" + serviceKey);
  const { data, error } = await supabase.rpc("consume_activation_rate_limit", {
    p_ip_fingerprint: ipFingerprint,
    p_key_fingerprint: keyFingerprint
  });
  if (error) throw error;
  if (data?.allowed) return null;
  const keyThreshold = Number(data?.key_threshold || 10);
  if (Number(data?.key_count || 0) > keyThreshold) {
    const { error: eventError } = await supabase.rpc("record_store_endpoint_rate_limit_event", {
      p_fingerprint_hash: keyFingerprint, p_endpoint_category: 'merchant_storefront',
      p_request_count: Number(data.key_count), p_threshold: keyThreshold
    });
    if (eventError) console.error("endpoint rate-limit event logging failed");
  }
  const retryAfter = Number(data?.retry_after_seconds || 60);
  return new Response(JSON.stringify({ error: "请求过于频繁，请稍后重试", code: "RATE_LIMITED", retry_after_seconds: retryAfter }), {
    status: 429,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": String(retryAfter) }
  });
}

function qrUrl(url:string,path:string|null){return path?url+"/storage/v1/object/public/merchant-payment-qrs/"+path:null}
Deno.serve(async(req:Request)=>{
  const origin = req.headers.get("Origin");
  const response = await (async () => {
 if(!isAllowedOrigin(req))return json({error:"请求来源不被允许"},403);
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"仅支持 POST 请求"},405);
 try{
  const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!key)return json({error:"服务器配置不完整"},500);
  const db=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
  if(!(req.headers.get("content-type")||"").toLowerCase().includes("application/json"))return json({error:"仅支持 application/json 请求"},415);
  const b=await readJsonBody(req),action=String(b.action||"");
  if(action==="create_order"||action==="submit_payment_reference"){
   const limited=await enforceStoreRateLimit(db,req,key,action==="create_order"?"merchant-storefront:create":"merchant-storefront:payment-reference");
   if(limited)return limited;
  }
  if(action==="create_order"){
   const slug=String(b.slug||"").toLowerCase(),productId=String(b.product_id||""),email=String(b.email||"").trim().toLowerCase(),method=String(b.payment_method||"");
   if(!/^[a-z0-9][a-z0-9-]{2,63}$/.test(slug))return json({error:"店铺地址无效"},400);
   const bearer=req.headers.get("authorization")||"",accessToken=bearer.startsWith("Bearer ")?bearer.slice(7):"";
   if(!accessToken)return json({error:"购买前必须先登录用户账号并完成人机验证。",code:"BUYER_AUTH_REQUIRED"},401);
   const {data:authData,error:authError}=await db.auth.getUser(accessToken);
   if(authError||!authData.user)return json({error:"用户登录状态已失效，请重新登录。",code:"BUYER_AUTH_REQUIRED"},401);
   const {data:buyer,error:buyerError}=await db.rpc("get_store_buyer_account",{p_user_id:authData.user.id});
   if(buyerError||!buyer||buyer.status!=="approved")return json({error:"用户账号尚未完成自动审核，请先完成注册和邮箱验证。",code:"BUYER_ACCOUNT_NOT_APPROVED"},403);
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return json({error:"请填写有效联系邮箱"},400);
   if(!["wechat","alipay"].includes(method))return json({error:"付款方式无效"},400);
   const {data:m,error:me}=await db.from("store_merchants").select("id,slug,store_name,status,wechat_qr_path,alipay_qr_path,server_enabled,server_expires_at,server_suspended_at").eq("slug",slug).maybeSingle();
   if(me)throw me;if(!m)return json({error:"该商家平台不存在"},404);
   if(m.status!=="approved")return json({error:"该商家平台尚未通过审核，暂不可访问"},404);
   if(!m.server_enabled||!m.server_expires_at||new Date(m.server_expires_at).getTime()<=Date.now())return json({error:"商家服务器维护欠费，已被开发商暂停服务。请联系商家完成维护费续缴。",code:"SERVER_OVERDUE"},402);
    const [{data:configuredOffers,error:configuredOfferError},{data:configuredCustom,error:configuredCustomError}]=await Promise.all([
    db.from("store_merchant_products").select("product_id,merchant_price_cents,active").eq("merchant_id",m.id),
    db.from("store_merchant_custom_products").select("product_id").eq("merchant_id",m.id)
   ]);
   if(configuredOfferError)throw configuredOfferError;if(configuredCustomError)throw configuredCustomError;
   const hasMerchantCatalog=(configuredOffers||[]).length>0||(configuredCustom||[]).length>0;
   let p:any=null,salePrice=0;
   if(productId.startsWith("m_")){
    const {data:custom,error:ce}=await db.from("store_merchant_custom_products").select("product_id,game,product_name,duration,price_cents,active,authorization_mode,source_build_status,source_adapter_status").eq("merchant_id",m.id).eq("product_id",productId).eq("active",true).maybeSingle();
    if(ce)throw ce;if(!custom)return json({error:"该自定义商品已下架或不存在"},404);
    const authReady=custom.authorization_mode==="merchant" ||
      (custom.authorization_mode==="needs_central_integration" && custom.source_build_status==="success" && custom.source_adapter_status==="integrated");
    if(!authReady)return json({error:"该商品仍在进行授权适配准备，当前暂不可下单；完成授权验证后会自动开放购买。",code:"AUTHORIZATION_NOT_READY"},409);
    p=custom;salePrice=custom.price_cents;
   }else{
    const offer=(configuredOffers||[]).find((x:any)=>x.product_id===productId&&x.active)||null;
    if(hasMerchantCatalog&&!offer)return json({error:"该商品未在本店上架或已下架"},404);
    const {data:base,error:pe}=await db.from("store_product_catalog").select("game,product_name,duration,expiry_type,developer_price_cents").eq("product_id",productId).eq("active",true).maybeSingle();
    if(pe)throw pe;if(!base)return json({error:"商品目录不存在"},404);
    p=base;salePrice=offer?offer.merchant_price_cents:base.developer_price_cents;
    if(salePrice<base.developer_price_cents)return json({error:"商品价格低于开发商最低价，无法下单"},409);
   }
   const token=randomToken(),hash=await sha256(token);
   const {data:o,error:oe2}=await db.from("store_orders").insert({
    customer_email:email,user_id:authData.user.id,product_id:productId,selected_game:p.game,amount_cents:salePrice,
    guest_token_hash:hash,payment_status:"pending",payment_review_status:"not_submitted",payment_method:method,
    merchant_id:m.id,merchant_store_slug:m.slug,merchant_store_name:m.store_name
   }).select("id,customer_email,product_id,selected_game,amount_cents,payment_status,payment_review_status,payment_method,created_at").single();
   if(oe2)throw oe2;
   const own=qrUrl(url,method==="wechat"?m.wechat_qr_path:m.alipay_qr_path);
   return json({order_id:o.id,guest_token:token,amount_cents:o.amount_cents,order:o,merchant:{store_name:m.store_name,slug:m.slug},payment_qr:own||DEV_QR[method],payment_qr_source:own?"merchant":"developer"},201);
  }
  if(action==="cancel_order"){
   const id=String(b.order_id||""),token=String(b.guest_token||"");
   if(!/^[0-9a-f-]{36}$/i.test(id)||!/^[0-9a-f]{64}$/i.test(token))return json({error:"订单凭证无效"},400);
   const tokenHash=await sha256(token);
   const {data:cancelled,error:ce}=await db.from("store_orders").update({payment_status:"cancelled",delivery_note:"买家已取消尚未提交付款审核的订单。"})
    .eq("id",id).eq("guest_token_hash",tokenHash).not("merchant_id","is",null).eq("payment_status","pending").eq("payment_review_status","not_submitted")
    .select("id,payment_status,payment_review_status").maybeSingle();
   if(ce)throw ce;if(cancelled)return json({success:true,order:cancelled});
   const {data:existing,error:le}=await db.from("store_orders").select("payment_status,payment_review_status").eq("id",id).eq("guest_token_hash",tokenHash).not("merchant_id","is",null).maybeSingle();
   if(le)throw le;if(!existing)return json({error:"订单不存在或查询凭证不正确"},404);
   return json({error:existing.payment_status==="paid"?"订单已付款，不能取消。":existing.payment_review_status==="pending"||existing.payment_review_status==="approved"?"订单已提交付款审核，不能取消。":existing.payment_status==="cancelled"?"该订单已经取消。":"订单当前状态不允许取消。"},409);
  }
  if(action==="submit_payment_reference"){
   const id=String(b.order_id||""),token=String(b.guest_token||""),ref=String(b.payment_reference||"").trim();
   if(!/^[0-9a-f-]{36}$/i.test(id)||!/^[0-9a-f]{64}$/i.test(token))return json({error:"订单凭证无效"},400);
   if(ref.length<4||ref.length>100||!/^[A-Za-z0-9-]+$/.test(ref))return json({error:"请输入有效支付订单号"},400);
   const {data:o,error}=await db.from("store_orders").select("id,payment_status,payment_review_status").eq("id",id).eq("guest_token_hash",await sha256(token)).not("merchant_id","is",null).maybeSingle();
   if(error)throw error;if(!o)return json({error:"订单不存在或查询凭证不正确"},404);
   if(o.payment_status!=="pending"||["pending","approved","rejected"].includes(o.payment_review_status))return json({error:"该订单已处理或已提交审核"},409);
   const {data:updated,error:ue}=await db.from("store_orders").update({payment_reference:ref,payment_review_status:"pending",payment_reviewed_at:null,payment_rejection_reason:null})
    .eq("id",id).eq("guest_token_hash",await sha256(token)).eq("payment_status","pending").eq("payment_review_status","not_submitted").select("id").maybeSingle();
   if(ue?.code==="23505")return json({error:"该支付订单号已被其他订单使用，请核对后提交。"},409);if(ue)throw ue;if(!updated)return json({error:"订单状态已变化，请刷新后重试。"},409);return json({success:true,payment_review_status:"pending"});
  }
  if(action==="lookup"){
   const id=String(b.order_id||""),token=String(b.guest_token||"");
   if(!/^[0-9a-f-]{36}$/i.test(id)||!/^[0-9a-f]{64}$/i.test(token))return json({error:"订单凭证无效"},400);
   const {data:o,error}=await db.from("store_orders").select("id,customer_email,product_id,selected_game,amount_cents,payment_status,payment_method,payment_review_status,payment_reference,payment_reviewed_at,payment_rejection_reason,delivery_status,delivery_note,created_at,paid_at,merchant_id,merchant_store_name,merchant_store_slug").eq("id",id).eq("guest_token_hash",await sha256(token)).not("merchant_id","is",null).maybeSingle();
   if(error)throw error;if(!o)return json({error:"订单不存在或查询凭证不正确"},404);
   const [{data:licenseRecord,error:le},{data:m,error:me}]=await Promise.all([
    db.from("store_licenses").select("id,game,status,starts_at,expires_at").eq("order_id",id).maybeSingle(),
    db.from("store_merchants").select("wechat_qr_path,alipay_qr_path,status").eq("id",o.merchant_id).maybeSingle()
   ]);
   if(le)throw le;if(me)throw me;
   let license:any=licenseRecord||null;
   const licenseStartsAt=license?.starts_at?new Date(license.starts_at).getTime():Number.NaN;
   const licenseExpiry=license?.expires_at?new Date(license.expires_at).getTime():Number.NaN;
   const licenseStarted=Number.isFinite(licenseStartsAt)&&licenseStartsAt<=Date.now();
   if(license?.status==="active"&&Number.isFinite(licenseExpiry)&&licenseExpiry<=Date.now())license={...license,status:"expired"};
   else if(license?.status==="active"&&Number.isFinite(licenseStartsAt)&&licenseStartsAt>Date.now())license={...license,status:"not_started"};
   if(license?.id&&license.status==="active"&&licenseStarted&&licenseExpiry>Date.now()&&o.payment_status==="paid"&&o.payment_review_status==="approved"&&o.delivery_status==="delivered"){
    const {data:keyRows,error:keyError}=await db.rpc("get_store_license_keys",{p_license_ids:[license.id]});
    if(keyError)throw keyError;
    license={...license,license_key:keyRows?.[0]?.license_key||null};
   }
   const custom=m&&m.status==="approved"?qrUrl(url,o.payment_method==="wechat"?m.wechat_qr_path:m.alipay_qr_path):null;
   let files:any[]=[];
   const licenseAllowsFiles=!license||(license.status==="active"&&licenseStarted&&licenseExpiry>Date.now());
   if(o.payment_status==="paid"&&o.payment_review_status==="approved"&&["delivered","merchant_managed"].includes(o.delivery_status)&&licenseAllowsFiles){
    const {data:fileRows,error:fileError}=await db.from("store_product_files").select("id,owner_type,merchant_id,file_name,file_size,mime_type,description,created_at,storage_path").eq("product_id",o.product_id).eq("status","active").order("created_at",{ascending:false});
    if(fileError)throw fileError;
    const availableFiles=(fileRows||[]).filter((file:any)=>file.owner_type==="developer"||(file.owner_type==="merchant"&&file.merchant_id===o.merchant_id));
    files=await Promise.all(availableFiles.map(async(file:any)=>{
      const {data:signed,error:signedError}=await db.storage.from("store-project-files").createSignedUrl(file.storage_path,600,{download:true});
      if(signedError){console.error("file signed URL failed",signedError);return null;}
      const {storage_path,...safe}=file;
      return {...safe,download_url:signed.signedUrl,expires_in:600};
    }));
    files=files.filter(Boolean);
   }
   return json({order:o,license,payment_qr:custom||DEV_QR[o.payment_method],payment_qr_source:custom?"merchant":"developer",files});
  }
  return json({error:"不支持的操作"},400);
 }catch(e){const status=Number((e as any)?.status||500);if(status===400||status===413)return json({error:(e as Error).message},status);console.error("merchant-storefront error",e);return json({error:"商家平台服务暂时不可用，请稍后重试"},500)}
  })();
  const responseHeaders = new Headers(response.headers);
  responseHeaders.delete("Access-Control-Allow-Origin");
  if (origin && ALLOWED_ORIGINS.includes(origin)) responseHeaders.set("Access-Control-Allow-Origin", origin);
  responseHeaders.set("Vary", "Origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
});