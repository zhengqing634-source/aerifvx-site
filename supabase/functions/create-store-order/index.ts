import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const ALLOWED_ORIGINS = ["https://zhengqing634-source.github.io", "https://aerifvx-site.pages.dev", "https://ax.xavio.icu"];

const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Cache-Control": "no-store",
  "Pragma": "no-cache",
  "Content-Type": "application/json",
};

function isAllowedOrigin(req: Request) {
  const origin = req.headers.get("Origin");
  // Non-browser clients may omit Origin; identity and action authorization remain mandatory.
  return !origin || ALLOWED_ORIGINS.includes(origin);
}

const PRODUCTS: Record<string, { amount: number; game: string }> = {
  // Legacy product IDs remain valid for orders created before this catalog update.
  day: { amount: 500, game: "原神" },
  week: { amount: 2500, game: "三角洲" },
  month: { amount: 4500, game: "原神" },
  delta_day: { amount: 1200, game: "三角洲" },
  delta_week: { amount: 4000, game: "三角洲" },
  delta_month: { amount: 9900, game: "三角洲" },
  pubg_day: { amount: 500, game: "和平精英" },
  pubg_week: { amount: 2200, game: "和平精英" },
  pubg_month: { amount: 6500, game: "和平精英" },
  zzz_season: { amount: 550, game: "绝区零" },
  genshin_season: { amount: 650, game: "原神" },
  yihuan_version: { amount: 1250, game: "异环" },
  silvercity_version: { amount: 1600, game: "白银之城" },
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders });
}

function randomToken(bytes = 32) {
  const value = new Uint8Array(bytes);
  crypto.getRandomValues(value);
  return Array.from(value, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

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
      p_fingerprint_hash: keyFingerprint, p_endpoint_category: 'store_order',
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

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  const response = await (async () => {
  if (!isAllowedOrigin(req)) return json({ error: "不允许的请求来源" }, 403);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "仅支持 POST 请求" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return json({ error: "服务器配置不完整" }, 500);

    const supabase = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    if (!(req.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
      return json({ error: "仅支持 application/json 请求" }, 415);
    }
    const body = await readJsonBody(req);
    const action = String(body.action || "");
    if (action === "submit_payment_reference" || !action) {
      const rateLimited = await enforceStoreRateLimit(supabase, req, serviceKey, action === "submit_payment_reference" ? "store-order:payment-reference" : "store-order:create");
      if (rateLimited) return rateLimited;
    }

    if (body.action === "list_products") {
      const [{ data: catalog, error: catalogError }, { data: developerProducts, error: developerError }] = await Promise.all([
        supabase.from("store_product_catalog").select("product_id,game,product_name,duration,expiry_type,developer_price_cents,active").eq("active", true).order("game"),
        supabase.from("store_developer_custom_products").select("product_id,game,product_name,description,duration,price_cents,active").eq("active", true).order("created_at", { ascending: false })
      ]);
      if (catalogError) throw catalogError;
      if (developerError) throw developerError;
      return json({ catalog: catalog || [], developer_products: developerProducts || [] });
    }

    if (body.action === "cancel_order") {
      const orderId = String(body.order_id || "");
      const guestToken = String(body.guest_token || "");
      if (!/^[0-9a-f-]{36}$/i.test(orderId) || !/^[0-9a-f]{64}$/i.test(guestToken)) return json({ error: "订单凭证无效" }, 400);
      const tokenHash = await sha256(guestToken);
      const { data: cancelled, error: cancelError } = await supabase.from("store_orders")
        .update({ payment_status: "cancelled", delivery_note: "买家已取消尚未提交付款审核的订单。" })
        .eq("id", orderId).eq("guest_token_hash", tokenHash)
        .eq("payment_status", "pending").eq("payment_review_status", "not_submitted")
        .select("id, payment_status, payment_review_status").maybeSingle();
      if (cancelError) throw cancelError;
      if (cancelled) return json({ success: true, order: cancelled });
      const { data: existing, error: lookupError } = await supabase.from("store_orders")
        .select("payment_status, payment_review_status").eq("id", orderId).eq("guest_token_hash", tokenHash).maybeSingle();
      if (lookupError) throw lookupError;
      if (!existing) return json({ error: "订单不存在或查询凭证不正确" }, 404);
      return json({ error: existing.payment_status === "paid" ? "订单已付款，不能取消。" : existing.payment_review_status === "pending" || existing.payment_review_status === "approved" ? "订单已提交付款审核，不能取消。" : existing.payment_status === "cancelled" ? "该订单已经取消。" : "订单当前状态不允许取消。" }, 409);
    }

    if (body.action === "submit_payment_reference") {
      const orderId = String(body.order_id || "");
      const guestToken = String(body.guest_token || "");
      const reference = String(body.payment_reference || "").trim();
      if (!/^[0-9a-f-]{36}$/i.test(orderId) || !/^[0-9a-f]{64}$/i.test(guestToken)) {
        return json({ error: "订单凭证无效" }, 400);
      }
      if (reference.length < 4 || reference.length > 100 || !/^[A-Za-z0-9-]+$/.test(reference)) {
        return json({ error: "请输入有效的微信或支付宝支付订单号（4–100位字母、数字或连字符）" }, 400);
      }
      const tokenHash = await sha256(guestToken);
      const { data: order, error: orderError } = await supabase
        .from("store_orders")
        .select("id, payment_status, payment_review_status")
        .eq("id", orderId)
        .eq("guest_token_hash", tokenHash)
        .maybeSingle();
      if (orderError) throw orderError;
      if (!order) return json({ error: "订单不存在或查询凭证不正确" }, 404);
      if (order.payment_status !== "pending") return json({ error: "此订单已处理，不能重复提交" }, 409);
      if (order.payment_review_status === "pending" || order.payment_review_status === "approved") return json({ error: "该订单已提交审核，请勿重复提交" }, 409);
      if (order.payment_review_status === "rejected") return json({ error: "该订单审核已拒绝，请重新创建订单后提交" }, 409);

      const { data: updated, error: updateError } = await supabase
        .from("store_orders")
        .update({
          payment_reference: reference,
          payment_review_status: "pending",
          payment_proof_status: "not_submitted",
          payment_reviewed_at: null,
          payment_rejection_reason: null
        })
        .eq("id", orderId)
        .eq("guest_token_hash", tokenHash)
        .eq("payment_status", "pending")
        .eq("payment_review_status", "not_submitted")
        .select("id")
        .maybeSingle();
      if (updateError?.code === "23505") return json({ error: "该支付订单号已被其他订单使用，请核对后提交。" }, 409);
      if (updateError) throw updateError;
      if (!updated) return json({ error: "订单状态已变化，请刷新后重试。" }, 409);
      return json({ success: true, payment_review_status: "pending" });
    }

    if (body.action === "lookup") {
      const orderId = String(body.order_id || "");
      const guestToken = String(body.guest_token || "");
      if (!/^[0-9a-f-]{36}$/i.test(orderId) || !/^[0-9a-f]{64}$/i.test(guestToken)) {
        return json({ error: "订单凭证无效" }, 400);
      }
      const tokenHash = await sha256(guestToken);
      const { data: order, error } = await supabase
        .from("store_orders")
        .select("id, customer_email, product_id, selected_game, merchant_id, payment_method, amount_cents, payment_status, created_at, paid_at, payment_reference, payment_review_status, payment_reviewed_at, payment_rejection_reason, delivery_status")
        .eq("id", orderId)
        .eq("guest_token_hash", tokenHash)
        .maybeSingle();
      if (error) throw error;
      if (!order) return json({ error: "订单不存在或查询凭证不正确" }, 404);

      const { data: licenseRecord, error: licenseError } = await supabase
        .from("store_licenses")
        .select("id, game, status, starts_at, expires_at")
        .eq("order_id", orderId)
        .maybeSingle();
      if (licenseError) throw licenseError;
      let license: any = licenseRecord || null;
      const licenseStartsAt = license?.starts_at ? new Date(license.starts_at).getTime() : Number.NaN;
      const licenseExpiry = license?.expires_at ? new Date(license.expires_at).getTime() : Number.NaN;
      const licenseStarted = Number.isFinite(licenseStartsAt) && licenseStartsAt <= Date.now();
      if (license?.status === "active" && Number.isFinite(licenseExpiry) && licenseExpiry <= Date.now()) {
        license = { ...license, status: "expired" };
      } else if (license?.status === "active" && Number.isFinite(licenseStartsAt) && licenseStartsAt > Date.now()) {
        license = { ...license, status: "not_started" };
      }
      if (license?.id && license.status === "active" && licenseStarted && licenseExpiry > Date.now() && order.payment_status === "paid" && order.payment_review_status === "approved" && order.delivery_status === "delivered") {
        const { data: keyRows, error: keyError } = await supabase.rpc("get_store_license_keys", {
          p_license_ids: [license.id]
        });
        if (keyError) throw keyError;
        license = { ...license, license_key: keyRows?.[0]?.license_key || null };
      }
      let files: any[] = [];
      const licenseAllowsFiles = !license || (license.status === "active" && licenseStarted && licenseExpiry > Date.now());
      if (order.payment_status === "paid" && order.payment_review_status === "approved" && order.delivery_status === "delivered" && licenseAllowsFiles) {
        const { data: rows, error: filesError } = await supabase.from("store_product_files")
          .select("id,owner_type,merchant_id,file_name,file_size,mime_type,description,created_at,storage_path")
          .eq("product_id", order.product_id).eq("status", "active")
          .order("created_at", { ascending: false });
        if (filesError) throw filesError;
        const availableFiles = (rows || []).filter((file: any) =>
          file.owner_type === "developer" ||
          (file.owner_type === "merchant" && order.merchant_id && file.merchant_id === order.merchant_id)
        );
        files = await Promise.all(availableFiles.map(async (file: any) => {
          const { data: signed, error: signedError } = await supabase.storage.from("store-project-files").createSignedUrl(file.storage_path, 600, { download: true });
          if (signedError) { console.error("developer file signed URL failed", signedError); return null; }
          const { storage_path, ...safe } = file;
          return { ...safe, download_url: signed.signedUrl, expires_in: 600 };
        }));
        files = files.filter(Boolean);
      }
      return json({ order, license: license || null, files });
    }

    if (body.action === "list_my_orders" || body.action === "lookup_my_order") {
      const historyBearer = req.headers.get("authorization") || "";
      const historyToken = historyBearer.startsWith("Bearer ") ? historyBearer.slice(7) : "";
      if (!historyToken) return json({ error: "请先登录用户账号后查看订单历史。", code: "BUYER_AUTH_REQUIRED" }, 401);
      const { data: historyAuth, error: historyAuthError } = await supabase.auth.getUser(historyToken);
      if (historyAuthError || !historyAuth.user) return json({ error: "用户登录状态已失效，请重新登录。", code: "BUYER_AUTH_REQUIRED" }, 401);
      const { data: historyBuyer, error: historyBuyerError } = await supabase.rpc("get_store_buyer_account", { p_user_id: historyAuth.user.id });
      if (historyBuyerError) throw historyBuyerError;
      if (!historyBuyer || historyBuyer.status !== "approved") return json({ error: "当前账号尚未开通买家权限，暂不能查看账号订单历史。", code: "BUYER_ACCOUNT_NOT_APPROVED" }, 403);

      if (body.action === "list_my_orders") {
        const { data: orders, error: ordersError } = await supabase.from("store_orders")
          .select("id,customer_email,product_id,selected_game,merchant_id,merchant_store_name,merchant_store_slug,payment_method,amount_cents,payment_status,created_at,paid_at,payment_review_status,payment_reviewed_at,payment_rejection_reason,delivery_status,delivery_note")
          .eq("user_id", historyAuth.user.id)
          .order("created_at", { ascending: false })
          .limit(100);
        if (ordersError) throw ordersError;
        return json({ orders: orders || [] });
      }

      const orderId = String(body.order_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(orderId)) return json({ error: "订单编号无效。" }, 400);
      const { data: order, error: orderError } = await supabase.from("store_orders")
        .select("id,customer_email,product_id,selected_game,merchant_id,merchant_store_name,merchant_store_slug,payment_method,amount_cents,payment_status,created_at,paid_at,payment_reference,payment_review_status,payment_reviewed_at,payment_rejection_reason,delivery_status,delivery_note")
        .eq("id", orderId)
        .eq("user_id", historyAuth.user.id)
        .maybeSingle();
      if (orderError) throw orderError;
      if (!order) return json({ error: "订单不存在，或该订单不属于当前登录账号。" }, 404);

      const { data: licenseRecord, error: licenseError } = await supabase.from("store_licenses")
        .select("id,game,status,starts_at,expires_at")
        .eq("order_id", orderId)
        .maybeSingle();
      if (licenseError) throw licenseError;
      let license: any = licenseRecord || null;
      const licenseExpiry = license?.expires_at ? new Date(license.expires_at).getTime() : 0;
      const licenseStartsAt = license?.starts_at ? new Date(license.starts_at).getTime() : Number.NaN;
      const licenseStarted = Number.isFinite(licenseStartsAt) && licenseStartsAt <= Date.now();
      const historyDeliveryReady = order.delivery_status === "delivered" || (!!order.merchant_store_slug && order.delivery_status === "merchant_managed");
      if (license?.status === "active" && licenseExpiry > 0 && licenseExpiry <= Date.now()) {
        license = { ...license, status: "expired" };
      } else if (license?.status === "active" && Number.isFinite(licenseStartsAt) && licenseStartsAt > Date.now()) {
        license = { ...license, status: "not_started" };
      }
      if (license?.status === "active" && licenseStarted && licenseExpiry > Date.now() && order.payment_status === "paid" && order.payment_review_status === "approved" && historyDeliveryReady) {
        const { data: keyRows, error: keyError } = await supabase.rpc("get_store_license_keys", { p_license_ids: [license.id] });
        if (keyError) throw keyError;
        license = { ...license, license_key: keyRows?.[0]?.license_key || null };
      }

      let files: any[] = [];
      const deliveryReady = historyDeliveryReady;
      const licenseAllowsFiles = !license || (license.status === "active" && licenseStarted && licenseExpiry > Date.now());
      if (order.payment_status === "paid" && order.payment_review_status === "approved" && deliveryReady && licenseAllowsFiles) {
        const { data: rows, error: filesError } = await supabase.from("store_product_files")
          .select("id,owner_type,merchant_id,file_name,file_size,mime_type,description,created_at,storage_path")
          .eq("product_id", order.product_id)
          .eq("status", "active")
          .order("created_at", { ascending: false });
        if (filesError) throw filesError;
        const availableFiles = (rows || []).filter((file: any) =>
          file.owner_type === "developer" ||
          (file.owner_type === "merchant" && order.merchant_id && file.merchant_id === order.merchant_id)
        );
        files = await Promise.all(availableFiles.map(async (file: any) => {
          const { data: signed, error: signedError } = await supabase.storage.from("store-project-files").createSignedUrl(file.storage_path, 600, { download: true });
          if (signedError) { console.error("account order file signed URL failed", signedError); return null; }
          const { storage_path, ...safe } = file;
          return { ...safe, download_url: signed.signedUrl, expires_in: 600 };
        }));
        files = files.filter(Boolean);
      }
      return json({ order, license, files });
    }

    const bearer = req.headers.get("authorization") || "";
    const accessToken = bearer.startsWith("Bearer ") ? bearer.slice(7) : "";
    if (!accessToken) return json({ error: "购买前必须先登录用户账号并完成人机验证。", code: "BUYER_AUTH_REQUIRED" }, 401);
    const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
    if (authError || !authData.user) return json({ error: "用户登录状态已失效，请重新登录。", code: "BUYER_AUTH_REQUIRED" }, 401);
    const { data: buyerAccount, error: buyerError } = await supabase.rpc("get_store_buyer_account", { p_user_id: authData.user.id });
    if (buyerError || !buyerAccount || buyerAccount.status !== "approved") return json({ error: "用户账号尚未完成自动审核，请先完成注册和邮箱验证。", code: "BUYER_ACCOUNT_NOT_APPROVED" }, 403);
    const email = String(body.email || "").trim().toLowerCase();
    const productId = String(body.product_id || "");
    const selectedGame = String(body.selected_game || "");
    const paymentMethod = String(body.payment_method || "wechat");
    if (!["wechat", "alipay"].includes(paymentMethod)) return json({ error: "无效支付方式" }, 400);
    let product: { amount: number; game: string } | null = null;
    if (productId.startsWith("d_")) {
      const { data: developerProduct, error: developerProductError } = await supabase.from("store_developer_custom_products")
        .select("product_id,game,price_cents,active").eq("product_id", productId).eq("active", true).maybeSingle();
      if (developerProductError) throw developerProductError;
      if (!developerProduct) return json({ error: "该开发商商品已下架或不存在。" }, 404);
      product = { amount: developerProduct.price_cents, game: developerProduct.game };
    } else {
      const { data: catalogProduct, error: catalogProductError } = await supabase.from("store_product_catalog")
        .select("product_id,game,developer_price_cents,active").eq("product_id", productId).eq("active", true).maybeSingle();
      if (catalogProductError) throw catalogProductError;
      if (catalogProduct) product = { amount: catalogProduct.developer_price_cents, game: catalogProduct.game };
      else if (["day", "week", "month"].includes(productId)) product = PRODUCTS[productId] || null;
    }
    if (!product) return json({ error: "商品不存在或已下架，请刷新商城后重试。" }, 404);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return json({ error: "请填写有效邮箱" }, 400);
    }
    if (product.game !== selectedGame) return json({ error: "所选游戏与套餐不匹配" }, 400);

    const guestToken = randomToken(32);
    const tokenHash = await sha256(guestToken);
    const { data: order, error } = await supabase
      .from("store_orders")
      .insert({
        customer_email: email,
        user_id: authData.user.id,
        product_id: productId,
        selected_game: selectedGame,
        payment_method: paymentMethod,
        amount_cents: product.amount,
        payment_status: "pending",
        guest_token_hash: tokenHash,
      })
      .select("id, customer_email, product_id, selected_game, payment_method, amount_cents, payment_status, created_at")
      .single();
    if (error) throw error;

    return json({
      order_id: order.id,
      guest_token: guestToken,
      amount_cents: order.amount_cents,
      order,
    }, 201);
  } catch (error) {
    const status = Number((error as any)?.status || 500);
    if (status === 400 || status === 413) return json({ error: (error as Error).message }, status);
    console.error("create-store-order error", error);
    return json({ error: "订单服务暂时不可用，请稍后重试" }, 500);
  }
  })();
  const responseHeaders = new Headers(response.headers);
  responseHeaders.delete("Access-Control-Allow-Origin");
  if (origin && ALLOWED_ORIGINS.includes(origin)) responseHeaders.set("Access-Control-Allow-Origin", origin);
  responseHeaders.set("Vary", "Origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
});