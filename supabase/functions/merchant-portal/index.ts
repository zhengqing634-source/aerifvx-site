import { prepareRuntime, runtimeName } from "../_shared/runtime.ts";
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const ALLOWED_ORIGINS = ["https://zhengqing634-source.github.io", "https://aerifvx-site.pages.dev", "https://ax.xavio.icu", "https://localhost"];

const cors = {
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
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: cors });

function isAllowedOrigin(req: Request) {
  const origin = req.headers.get("Origin");
  // Non-browser clients may omit Origin; identity and action authorization remain mandatory.
  return !origin || ALLOWED_ORIGINS.includes(origin);
}

async function readJsonBody(req: Request) {
  const declaredLength = Number(req.headers.get("content-length") || "0");
  if (declaredLength > 65536) throw Object.assign(new Error("请求内容过大"), { status: 413 });
  if (!req.body) throw Object.assign(new Error("请求内容为空"), { status: 400 });
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 65536) {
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

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}


async function bindAccountDevice(supabase: any, req: Request, serviceKey: string, body: Record<string, unknown>, userId: string, accountType: "merchant" | "buyer") {
  const deviceId = String(body.device_id || "");
  if (!/^[a-f0-9-]{32,64}$/i.test(deviceId)) {
    return { allowed: false, error: "无法识别当前设备，请刷新页面后重试。" };
  }
  const deviceModel = String(body.device_model || "").slice(0, 120);
  const userAgent = (req.headers.get("user-agent") || "").slice(0, 512);
  const forwarded = req.headers.get("cf-connecting-ip") || "";
  const [merchantDeviceHash, buyerDeviceHash, userAgentHash, ipHash] = await Promise.all([
    sha256("account-device:" + deviceId + ":" + serviceKey),
    sha256(deviceId + ":" + serviceKey),
    sha256("account-ua:" + userAgent + ":" + serviceKey),
    sha256("account-ip:" + forwarded + ":" + serviceKey),
  ]);
  const { data, error } = await supabase.rpc("bind_store_account_device_multi", {
    p_device_hashes: [merchantDeviceHash, buyerDeviceHash],
    p_user_id: userId,
    p_account_type: accountType,
    p_device_model: deviceModel,
    p_user_agent_hash: userAgentHash,
    p_ip_hash: ipHash,
  });
  if (error) throw error;
  return data?.allowed === true
    ? { allowed: true }
    : { allowed: false, error: "此设备已达到最多绑定 2 个普通用户/商家账号的限制。" };
}

async function consumeCaptchaProof(supabase: any, proof: string) {
  if (!proof || proof.length > 256) return false;
  const { data, error } = await supabase.rpc("consume_aerifvx_captcha_proof", { p_proof_hash: await sha256(proof) });
  if (error) throw error;
  return data === true;
}

async function enforceMerchantRateLimit(supabase: any, req: Request, serviceKey: string, action: string) {
  const forwardedChain = (req.headers.get("x-forwarded-for") || "")
    .split(",").map(value => value.trim()).filter(Boolean);
  const clientIp = req.headers.get("cf-connecting-ip") || forwardedChain[forwardedChain.length - 1] || "";
  if (!clientIp || clientIp.length > 128) {
    return json({ error: "暂时无法验证请求来源，请稍后重试" }, 503);
  }
  const ipFingerprint = await sha256("store-api-ip:" + clientIp + ":" + serviceKey);
  const keyFingerprint = await sha256("store-api-key:merchant-portal:" + action + ":" + clientIp + ":" + serviceKey);
  const { data, error } = await supabase.rpc("consume_activation_rate_limit", {
    p_ip_fingerprint: ipFingerprint,
    p_key_fingerprint: keyFingerprint
  });
  if (error) throw error;
  if (data?.allowed) return null;
  const keyThreshold = Number(data?.key_threshold || 10);
  if (Number(data?.key_count || 0) > keyThreshold) {
    const { error: eventError } = await supabase.rpc("record_store_endpoint_rate_limit_event", {
      p_fingerprint_hash: keyFingerprint, p_endpoint_category: 'merchant_portal',
      p_request_count: Number(data.key_count), p_threshold: keyThreshold
    });
    if (eventError) console.error("endpoint rate-limit event logging failed");
  }
  const retryAfter = Number(data?.retry_after_seconds || 60);
  return new Response(JSON.stringify({ error: "操作过于频繁，请稍后重试", code: "RATE_LIMITED", retry_after_seconds: retryAfter }), {
    status: 429,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": String(retryAfter) }
  });
}

const USERNAME_DOMAIN = "merchant.aerifvx.com";

const MAX_ARCHIVE_BYTES = 50 * 1024 * 1024;
const MAX_ENTRIES = 500;
const MAX_TOTAL_EXPANDED = 25 * 1024 * 1024;
const MAX_TEXT_FILE = 2 * 1024 * 1024;
const TEXT_EXT = /\.(?:js|jsx|ts|tsx|mjs|cjs|java|kt|kts|cs|py|go|rs|php|html|json|xml|ya?ml|md|txt|gradle|properties|swift|dart|vue|svelte|sh|sql|toml|ini|csproj|sln|mod)$/i;


function zipCrc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function readZipTextFiles(bytes: Uint8Array) {
  if (bytes.length < 22 || bytes.length > MAX_ARCHIVE_BYTES) throw new Error("源码压缩包超过安全扫描限制（最大50MB），请压缩精简后重新上传。");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (p: number) => view.getUint16(p, true);
  const u32 = (p: number) => view.getUint32(p, true);
  let eocd = -1;
  for (let p = bytes.length - 22, min = Math.max(0, bytes.length - 65557); p >= min; p--) {
    if (u32(p) === 0x06054b50) { eocd = p; break; }
  }
  if (eocd < 0) throw new Error("ZIP 目录结构无效或文件不完整。");
  if (u16(eocd + 4) !== 0 || u16(eocd + 6) !== 0) throw new Error("暂不支持分卷 ZIP。");
  const count = u16(eocd + 10), centralSize = u32(eocd + 12), centralOffset = u32(eocd + 16);
  if (count === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff) throw new Error("暂不支持 ZIP64；请使用普通 ZIP 格式。");
  if (count > MAX_ENTRIES || centralOffset + centralSize > eocd || centralOffset + centralSize > bytes.length) throw new Error("源码文件数量或 ZIP 目录大小超过安全扫描限制。");
  const decoder = new TextDecoder("utf-8", { fatal: false });
  const seen = new Set<string>();
  const texts: { name: string; text: string }[] = [];
  let p = centralOffset, expanded = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > bytes.length || u32(p) !== 0x02014b50) throw new Error("ZIP 中央目录损坏。");
    const flags = u16(p + 8), method = u16(p + 10), expectedCrc = u32(p + 16), compressed = u32(p + 20), uncompressed = u32(p + 24);
    const nameLen = u16(p + 28), extraLen = u16(p + 30), commentLen = u16(p + 32);
    const disk = u16(p + 34), external = u32(p + 38), localOffset = u32(p + 42);
    const end = p + 46 + nameLen + extraLen + commentLen;
    if (end > bytes.length || disk !== 0) throw new Error("ZIP 目录条目越界或包含分卷内容。");
    const name = decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen)).replace(/\\/g, "/");
    p = end;
    if (!name || name.startsWith("/") || /^[a-zA-Z]:/.test(name) || name.split("/").some(x => x === ".." || x === ".")) throw new Error("源码压缩包包含不安全文件路径。");
    if (seen.has(name)) throw new Error("源码压缩包包含重复文件名，已停止扫描。");
    seen.add(name);
    const unixMode = external >>> 16;
    if ((unixMode & 0xf000) === 0xa000) throw new Error("源码压缩包包含符号链接，已停止扫描。");
    if (flags & 1) throw new Error("源码压缩包包含加密条目，无法安全扫描。");
    if (uncompressed > MAX_TEXT_FILE && TEXT_EXT.test(name)) throw new Error("单个源码文件超过2MB安全扫描上限。");
    expanded += uncompressed;
    if (expanded > MAX_TOTAL_EXPANDED) throw new Error("源码解压总量超过25MB安全扫描上限。");
    if (name.endsWith("/") || !TEXT_EXT.test(name)) continue;
    if (method !== 0 && method !== 8) throw new Error("源码文件使用暂不支持的 ZIP 压缩方式，需转换为普通 ZIP 后重新上传。");
    if (localOffset + 30 > bytes.length || u32(localOffset) !== 0x04034b50) throw new Error("ZIP 本地文件头损坏。");
    const localFlags = u16(localOffset + 6), localMethod = u16(localOffset + 8);
    const localNameLen = u16(localOffset + 26), localExtraLen = u16(localOffset + 28);
    const localName = decoder.decode(bytes.subarray(localOffset + 30, localOffset + 30 + localNameLen)).replace(/\\/g, "/");
    if (localName !== name || localFlags !== flags || localMethod !== method) throw new Error("ZIP 本地文件头与中央目录不一致。");
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressed;
    if (dataEnd > bytes.length || dataStart < 0 || compressed > MAX_ARCHIVE_BYTES) throw new Error("ZIP 文件数据越界。");
    const packed = bytes.subarray(dataStart, dataEnd);
    let plain: Uint8Array;
    if (method === 0) plain = packed.slice();
    else {
      const stream = new Blob([packed.slice()]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      const reader = stream.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > MAX_TEXT_FILE || total > uncompressed || total > MAX_TOTAL_EXPANDED) {
          await reader.cancel();
          throw new Error("源码解压结果超过安全限制，可能存在异常压缩内容。");
        }
        chunks.push(value);
      }
      plain = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) { plain.set(chunk, offset); offset += chunk.length; }
    }
    if (plain.length !== uncompressed) throw new Error("ZIP 文件声明大小与实际解压大小不一致。");
    if (zipCrc32(plain) !== expectedCrc) throw new Error("ZIP 文件校验失败，源码内容可能损坏。");
    texts.push({ name, text: decoder.decode(plain) });
  }
  return texts;
}


function detectSourceProject(files: { name: string; text: string }[]) {
  const names = files.map(f => f.name.toLowerCase());
  const find = (name: string) => files.find(f => f.name.toLowerCase().endsWith(name.toLowerCase()));
  const evidence: string[] = [];
  if (names.some(n => /(^|\/)build\.gradle(?:\.kts)?$/.test(n)) || names.some(n => /(^|\/)settings\.gradle(?:\.kts)?$/.test(n))) {
    evidence.push("Gradle 构建配置");
    return { type: "android_gradle", adapter: "manual_review", evidence };
  }
  if (names.some(n => /\.csproj$|\.sln$/.test(n))) {
    evidence.push(".NET 项目/解决方案文件");
    return { type: "dotnet", adapter: "manual_review", evidence };
  }
  if (find("package.json")) {
    try {
      const pkg = JSON.parse(find("package.json")!.text);
      evidence.push("package.json");
      if (pkg && typeof pkg === "object" && (pkg.scripts?.build || pkg.scripts?.test)) {
        evidence.push("检测到 package scripts");
        return { type: "javascript_node", adapter: "candidate", evidence };
      }
      return { type: "javascript_node", adapter: "needs_review", evidence };
    } catch {
      return { type: "javascript_node", adapter: "needs_review", evidence: ["package.json 格式无法解析"] };
    }
  }
  if (names.some(n => /(^|\/)(pyproject\.toml|requirements\.txt|setup\.py)$/.test(n))) {
    evidence.push("Python 项目依赖/构建文件");
    return { type: "python", adapter: "manual_review", evidence };
  }
  if (names.some(n => /(^|\/)(cargo\.toml|go\.mod)$/.test(n))) {
    evidence.push("Rust/Go 项目构建文件");
    return { type: "native_other", adapter: "unsupported", evidence };
  }
  return { type: "unknown", adapter: "unsupported", evidence: ["未识别到受支持的构建配置"] };
}

function classifyAuthorization(files: { name: string; text: string }[]) {
  const nameEvidence: string[] = [];
  const codeEvidence: string[] = [];
  const patterns = [
    /(?:validate|verify|check|confirm)[A-Za-z_$]*(?:license|licence|activation|serial|key|entitlement)/i,
    /(?:license|licence|activation|serial|entitlement)[A-Za-z_$]*(?:validate|verify|check|confirm)/i,
    /(?:注册码|卡密|授权码|激活码).{0,80}(?:验证|校验|激活)/i,
    /(?:验证|校验|激活).{0,80}(?:注册码|卡密|授权码|激活码)/i,
    /(?:license_key|activation_key|serial_key|product_key)/i,
  ];
  for (const f of files) {
    if (/(?:license|licen[cs]e|activation|activate|serial|entitlement|卡密|授权|激活)/i.test(f.name)) nameEvidence.push(f.name);
    const hits = patterns.filter(r => r.test(f.text)).length;
    if (hits) codeEvidence.push(f.name + "（匹配" + hits + "类授权校验特征）");
  }
  const uniqueCode = [...new Set(codeEvidence)];
  if (uniqueCode.length >= 2 && (nameEvidence.length > 0 || uniqueCode.length >= 3)) {
    return { mode: "merchant", note: "检测到多个源码文件含有授权/卡密校验特征；为避免覆盖商家现有机制，保留原验证逻辑。证据文件：" + uniqueCode.slice(0, 4).join("、"), evidence: uniqueCode.slice(0, 8) };
  }
  if (uniqueCode.length === 1) {
    return { mode: "needs_review", note: "发现疑似授权校验代码，但证据不足以确认其已启用；暂不改写程序，需人工确认。证据文件：" + uniqueCode[0], evidence: uniqueCode };
  }
  return { mode: "needs_central_integration", note: "未发现可确认的商家授权校验逻辑；已完成源码结构扫描，下一步需匹配受支持的构建工程并接入 AeRifvX 中央授权。当前尚未修改源码或生成新运行文件。", evidence: [] };
}


async function writeSecurityAudit(supabase: any, actorType: "admin" | "merchant", actorUserId: string, action: string, body: Record<string, unknown>) {
  const targetFields = ["order_id", "license_id", "merchant_id", "payment_id", "project_id", "product_id", "file_id"];
  let targetType: string | null = null;
  let targetId: string | null = null;
  for (const field of targetFields) {
    const value = body[field];
    if (typeof value === "string" && value.length > 0 && value.length <= 128) {
      targetType = field.replace(/_id$/, "");
      targetId = value;
      break;
    }
  }
  const { error } = await supabase.rpc("write_store_security_audit_event", {
    p_actor_type: actorType,
    p_actor_user_id: actorUserId,
    p_action: action,
    p_target_type: targetType,
    p_target_id: targetId,
    p_details: { source: actorType === "admin" ? "store-admin" : "merchant-portal" }
  });
  if (error) throw error;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  const response = await (async () => {
  if (!isAllowedOrigin(req)) return json({ error: "不允许的请求来源" }, 403);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "仅支持 POST 请求" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return json({ error: "服务器配置不完整" }, 500);
    const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    if (!(req.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
      return json({ error: "仅支持 application/json 请求" }, 415);
    }
    const body = await readJsonBody(req);
    const action = String(body.action || "");
    const rateLimitedActions = new Set([
      "register_username",
      "request_username_password_reset",
      "complete_username_password_reset",
      "complete_email_registration",
      "submit_maintenance_payment",
      "queue_source_build",
      "analyze_custom_product_source",
      "publish_custom_product_with_file",
      "register_merchant_file"
    ]);
    if (rateLimitedActions.has(action)) {
      const limited = await enforceMerchantRateLimit(supabase, req, serviceKey, action);
      if (limited) return limited;
    }

    if (action === "public_storefront") {
      const slug = String(body.slug || "").toLowerCase();
      if (!/^[a-z0-9][a-z0-9-]{2,63}$/.test(slug)) return json({ error: "店铺地址无效。" }, 400);
      // One SQL RPC returns the approved merchant profile and its three catalog
      // relations in a single database round-trip instead of four sequential/parallel
      // PostgREST requests. The RPC is executable only by service_role.
      const { data: storefrontData, error: storefrontError } = await supabase
        .rpc("storefront_public_data", { p_slug: slug });
      if (storefrontError) throw storefrontError;
      if (!storefrontData?.merchant) return json({ error: "该商家平台不存在。" }, 404);
      const merchant = storefrontData.merchant;
      if (merchant.status !== "approved") return json({ error: "该商家平台尚未通过审核，暂不可访问。" }, 404);
      if (!merchant.server_enabled || !merchant.server_expires_at || new Date(merchant.server_expires_at).getTime() <= Date.now()) return json({ error: "商家服务器维护欠费，已被开发商暂停服务。请联系商家完成维护费续缴。", code: "SERVER_OVERDUE", server_expires_at: merchant.server_expires_at }, 402);
      const offers = storefrontData.offers || [];
      const catalog = storefrontData.catalog || [];
      const customProducts = storefrontData.custom_products || [];
      const activeOffers = (offers || []).filter((x: any) => x.active);
      const customOffers = (customProducts || []).filter((p: any) => p.active).map((p: any) => ({
        product_id: p.product_id, game: p.game, product_name: p.product_name,
        description: p.description, contact: p.contact,
        image_url: p.image_path ? url + "/storage/v1/object/public/merchant-product-images/" + p.image_path : null,
        duration: p.duration, price_cents: p.price_cents, price_source: "merchant",
        listing_status: "approved", review_required: false,
        purchase_enabled: p.authorization_mode === "merchant" ||
          (p.authorization_mode === "needs_central_integration" && p.source_build_status === "success" && p.source_adapter_status === "integrated"),
        purchase_note: p.authorization_mode === "merchant" ? "保留商家原有授权" :
          (p.authorization_mode === "needs_central_integration" && p.source_build_status === "success" && p.source_adapter_status === "integrated" ? "AeRifvX 中央授权已就绪" :
          (p.authorization_mode === "needs_review" ? "商品已自动上架；授权安全核验中，暂不可购买" : "商品已自动上架；授权适配准备中，暂不可购买"))
      }));
      const hasMerchantCatalog = (offers || []).length > 0 || (customProducts || []).length > 0;
      const catalogMap = new Map((catalog || []).map((p: any) => [p.product_id, p]));
      const merchantCatalogProducts = activeOffers.map((offer: any) => {
        const p: any = catalogMap.get(offer.product_id);
        if (!p || !Number.isInteger(offer.merchant_price_cents)) return null;
        return {
          product_id: p.product_id, game: p.game, product_name: p.product_name,
          duration: p.duration, expiry_type: p.expiry_type,
          price_cents: offer.merchant_price_cents, price_source: "merchant"
        };
      }).filter(Boolean);
      const developerCatalogProducts = (catalog || []).map((p: any) => ({
        product_id: p.product_id, game: p.game, product_name: p.product_name,
        duration: p.duration, expiry_type: p.expiry_type,
        price_cents: p.developer_price_cents, price_source: "developer"
      })).filter((p: any) => Number.isInteger(p.price_cents));
      const products = hasMerchantCatalog
        ? [...merchantCatalogProducts, ...customOffers]
        : developerCatalogProducts;
      const publicUrl = (path: string | null) => path ? url + "/storage/v1/object/public/merchant-payment-qrs/" + path : null;
      return json({
        merchant: { slug: merchant.slug, store_name: merchant.store_name, description: merchant.description, contact: merchant.contact },
        products,
        catalog_mode: hasMerchantCatalog ? "merchant" : "developer_fallback",
        payment_qr: {
          wechat: publicUrl(merchant.wechat_qr_path) || "https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/wechat-qr.png",
          alipay: publicUrl(merchant.alipay_qr_path) || "https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/alipay-qr.jpg",
          wechat_custom: !!merchant.wechat_qr_path,
          alipay_custom: !!merchant.alipay_qr_path
        }
      });
    }

    if (action === "register_username") {
      const captchaValid = await consumeCaptchaProof(supabase, String(body.captcha_proof || ""));
      if (!captchaValid) return json({ error: "人机验证未通过或已过期，请重新验证。" }, 400);
      const username = String(body.username || "").trim().toLowerCase();
      const password = String(body.password || "");
      const storeName = String(body.store_name || "").trim();
      const contact = String(body.contact || "").trim();
      const description = String(body.description || "").trim();
      if (!/^[a-z0-9_]{4,24}$/.test(username)) return json({ error: "商家账号需为4–24位英文字母、数字或下划线。" }, 400);
      if (password.length < 10 || password.length > 72) return json({ error: "密码长度须为10–72位。" }, 400);
      if (storeName.length < 2 || storeName.length > 60) return json({ error: "店铺名称须为2–60个字符。" }, 400);
      if (contact.length > 120 || description.length > 500) return json({ error: "联系方式或店铺简介过长。" }, 400);
      const internalEmail = username + "@" + USERNAME_DOMAIN;
      const { data: created, error: createError } = await supabase.auth.admin.createUser({
        email: internalEmail, password, email_confirm: true,
        user_metadata: { account_type: "merchant", merchant_username: username },
      });
      if (createError) {
        if (/already|registered|exists/i.test(createError.message)) return json({ error: "该商家账号已被注册，请更换账号。" }, 409);
        throw createError;
      }
      const { error: profileError } = await supabase.from("store_merchants").insert({
        user_id: created.user.id, login_mode: "username_password", username,
        store_name: storeName, contact, description, status: "pending", slug: username,
        server_enabled: true, server_expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), server_suspended_at: null,
      });
      if (profileError) {
        await supabase.auth.admin.deleteUser(created.user.id);
        if (profileError.code === "23505") return json({ error: "该商家账号已被注册，请更换账号。" }, 409);
        throw profileError;
      }
      try {
        const deviceBinding = await bindAccountDevice(supabase, req, serviceKey, body, created.user.id, "merchant");
        if (!deviceBinding.allowed) {
          await supabase.auth.admin.deleteUser(created.user.id);
          return json({ error: deviceBinding.error, code: "DEVICE_ACCOUNT_LIMIT" }, 429);
        }
      } catch (bindingError) {
        await supabase.auth.admin.deleteUser(created.user.id);
        throw bindingError;
      }
      await writeSecurityAudit(supabase, "merchant", created.user.id, "register_username", {});
      return json({ success: true, status: "pending", login_email: internalEmail }, 201);
    }


    if (action === "request_username_password_reset") {
      const captchaValid = await consumeCaptchaProof(supabase, String(body.captcha_proof || ""));
      if (!captchaValid) return json({ error: "人机验证未通过或已过期，请重新验证。" }, 400);
      const username = String(body.username || "").trim().toLowerCase();
      const deviceId = String(body.device_id || "");
      if (!/^[a-z0-9_]{4,24}$/.test(username) || !/^[a-f0-9-]{32,64}$/i.test(deviceId)) {
        return json({ success: true, message: "若账号存在且此设备为原注册设备，系统将生成临时授权码。" });
      }
      const { data: merchant, error: merchantError } = await supabase.from("store_merchants")
        .select("user_id").eq("username", username).maybeSingle();
      if (merchantError) throw merchantError;
      if (!merchant?.user_id) return json({ success: true, message: "若账号存在且此设备为原注册设备，系统将生成临时授权码。" });
      const deviceHash = await sha256("account-device:" + deviceId + ":" + serviceKey);
      const { data: isBound, error: bindingError } = await supabase.rpc("check_store_account_device_binding", {
        p_device_hash: deviceHash, p_user_id: merchant.user_id, p_account_type: "merchant"
      });
      if (bindingError) throw bindingError;
      if (isBound !== true) return json({ success: true, message: "若账号存在且此设备为原注册设备，系统将生成临时授权码。" });
      const random = crypto.getRandomValues(new Uint8Array(8));
      const code = Array.from(random, x => x.toString(16).padStart(2, "0")).join("").toUpperCase();
      const codeHash = await sha256("merchant-password-reset:" + code + ":" + serviceKey);
      const { error: issueError } = await supabase.rpc("issue_store_account_password_reset_code", {
        p_user_id: merchant.user_id, p_device_hash: deviceHash, p_code_hash: codeHash,
        p_expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString()
      });
      if (issueError) throw issueError;
      return json({ success: true, code, expires_in_seconds: 600, message: "已在原注册设备上生成一次性临时授权码，请在10分钟内完成密码重置。" });
    }

    if (action === "complete_username_password_reset") {
      const captchaValid = await consumeCaptchaProof(supabase, String(body.captcha_proof || ""));
      if (!captchaValid) return json({ error: "人机验证未通过或已过期，请重新验证。" }, 400);
      const username = String(body.username || "").trim().toLowerCase();
      const code = String(body.code || "").trim().toUpperCase();
      const newPassword = String(body.new_password || "");
      const deviceId = String(body.device_id || "");
      if (!/^[a-z0-9_]{4,24}$/.test(username) || !/^[A-F0-9]{16}$/.test(code)
        || newPassword.length < 10 || newPassword.length > 72
        || !/^[a-f0-9-]{32,64}$/i.test(deviceId)) {
        return json({ error: "账号、临时授权码、设备或新密码格式无效。" }, 400);
      }
      const { data: merchant, error: merchantError } = await supabase.from("store_merchants")
        .select("user_id").eq("username", username).maybeSingle();
      if (merchantError) throw merchantError;
      if (!merchant?.user_id) return json({ error: "临时授权码无效、已使用或已过期。" }, 400);
      const deviceHash = await sha256("account-device:" + deviceId + ":" + serviceKey);
      const codeHash = await sha256("merchant-password-reset:" + code + ":" + serviceKey);
      const { data: consumed, error: consumeError } = await supabase.rpc("consume_store_account_password_reset_code", {
        p_user_id: merchant.user_id, p_device_hash: deviceHash, p_code_hash: codeHash
      });
      if (consumeError) throw consumeError;
      if (consumed !== true) return json({ error: "临时授权码无效、已使用、设备不匹配或已过期。" }, 400);
      const { error: updateError } = await supabase.auth.admin.updateUserById(merchant.user_id, { password: newPassword });
      if (updateError) throw updateError;
      await writeSecurityAudit(supabase, "merchant", merchant.user_id, "merchant_password_reset", {});
      return json({ success: true, message: "密码已重置，请使用新密码登录。" });
    }

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "请先登录商家账号。" }, 401);
    const { data: authData, error: authError } = await supabase.auth.getUser(token);
    const user = authData?.user;
    if (authError || !user) return json({ error: "登录状态无效，请重新登录。" }, 401);
    const { data: accountBan, error: accountBanError } = await supabase.from("store_merchants").select("banned_at,ban_reason").eq("user_id", user.id).maybeSingle();
    if (accountBanError) throw accountBanError;
    if (accountBan?.banned_at && action !== "profile" && action !== "maintenance_status") return json({ error: "商家店铺账号已被开发商封禁：" + (accountBan.ban_reason || "请联系 AeRifvX 管理员处理。"), code: "MERCHANT_BANNED" }, 403);

    const auditedMerchantActions = new Set([
      "complete_email_registration", "submit_maintenance_payment", "queue_source_build",
      "set_merchant_product", "remove_merchant_product", "save_payment_qr",
      "merchant_archive_all_pending_orders", "merchant_restore_license", "merchant_revoke_license",
      "merchant_archive_order", "analyze_custom_product_source", "publish_custom_product_with_file",
      "set_custom_product", "set_custom_product_price", "remove_custom_product", "register_merchant_file",
      "delete_merchant_file", "update_profile"
    ]);
    if (auditedMerchantActions.has(action)) {
      await writeSecurityAudit(supabase, "merchant", user.id, action, body);
    }

    if (action === "complete_email_registration") {
      if (!user.email || !user.email_confirmed_at) return json({ error: "请先完成邮箱验证码验证。" }, 400);
      const storeName = String(body.store_name || "").trim();
      const contact = String(body.contact || "").trim();
      const description = String(body.description || "").trim();
      if (storeName.length < 2 || storeName.length > 60) return json({ error: "店铺名称须为2–60个字符。" }, 400);
      if (contact.length > 120 || description.length > 500) return json({ error: "联系方式或店铺简介过长。" }, 400);
      const { data: existing } = await supabase.from("store_merchants").select("id,status").eq("user_id", user.id).maybeSingle();
      if (existing) return json({ error: "该账号已提交商家入驻申请。" }, 409);
      const { data, error } = await supabase.from("store_merchants").insert({
        user_id: user.id, login_mode: "email_otp", email: user.email.toLowerCase(),
        store_name: storeName, contact, description, status: "pending",
        slug: "merchant-" + user.id.replace(/-/g, "").slice(0, 10),
        server_enabled: true, server_expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), server_suspended_at: null,
      }).select("id,store_name,status,created_at,slug").single();
      if (error) throw error;
      try {
        const deviceBinding = await bindAccountDevice(supabase, req, serviceKey, body, user.id, "merchant");
        if (!deviceBinding.allowed) {
          await supabase.auth.admin.deleteUser(user.id);
          return json({ error: deviceBinding.error, code: "DEVICE_ACCOUNT_LIMIT" }, 429);
        }
      } catch (bindingError) {
        await supabase.auth.admin.deleteUser(user.id);
        throw bindingError;
      }
      return json({ merchant: data }, 201);
    }

    if (action === "profile") {
      const { data, error } = await supabase.from("store_merchants")
        .select("id,login_mode,username,email,store_name,description,contact,status,review_note,reviewed_at,created_at,updated_at,slug,wechat_qr_path,alipay_qr_path,server_enabled,server_expires_at,server_suspended_at,server_fee_cents,banned_at,ban_reason")
        .eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "尚未找到商家资料，请先完成入驻申请。" }, 404);
      // Device/account quota applies to new merchant registration only, never to an existing merchant profile/login.
      return json({ merchant: data });
    }


    if (action === "maintenance_status") {
      const { data: merchant, error: me } = await supabase.from("store_merchants").select("id,status,server_enabled,server_expires_at,server_suspended_at,server_fee_cents").eq("user_id", user.id).maybeSingle();
      if (me) throw me;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      const { data: latest, error: pe } = await supabase.from("store_maintenance_payments").select("id,amount_cents,requested_days,payment_method,payment_reference,status,created_at,reviewed_at,review_note").eq("merchant_id", merchant.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (pe) throw pe;
      const { data: credits, error: creditError } = await supabase.rpc("get_merchant_maintenance_breakdown", { p_merchant_id: merchant.id });
      if (creditError) throw creditError;
      const active = merchant.status === "approved" && merchant.server_enabled && merchant.server_expires_at && new Date(merchant.server_expires_at).getTime() > Date.now();
      return json({ maintenance: { ...merchant, active: !!active, latest_payment: latest || null, credits: credits || {}, fee_cents: 645 } });
    }
    if (action === "submit_maintenance_payment") {
      const method = String(body.payment_method || ""), reference = String(body.payment_reference || "").trim();
      const requestedHours = Number(body.requested_hours);
      if (!Number.isInteger(requestedHours) || requestedHours < 1 || requestedHours > 87600) return json({ error: "购买时长须为1–87,600小时（最高10年）。" }, 400);
      if (!["wechat","alipay"].includes(method)) return json({ error: "请选择微信或支付宝付款方式。" }, 400);
      if (reference.length < 4 || reference.length > 100 || !/^[A-Za-z0-9-]+$/.test(reference)) return json({ error: "请输入有效的支付工具订单号。" }, 400);
      const { data: merchant, error: me } = await supabase.from("store_merchants").select("id,status").eq("user_id", user.id).maybeSingle();
      if (me) throw me;
      if (!merchant || merchant.status !== "approved") return json({ error: "当前入驻状态尚未开通维护费缴纳，请先完成开发商审核。" }, 409);
      const { data: pending, error: pe } = await supabase.from("store_maintenance_payments").select("id").eq("merchant_id", merchant.id).eq("status", "pending").limit(1).maybeSingle();
      if (pe) throw pe;
      if (pending) return json({ error: "已有维护费申请正在审核，请勿重复提交。" }, 409);
      const amountCents = Math.floor((requestedHours * 645 + 12) / 24);
      const requestedDays = Math.ceil(requestedHours / 24);
      const { data, error } = await supabase.from("store_maintenance_payments").insert({ merchant_id: merchant.id, user_id: user.id, amount_cents: amountCents, requested_days: requestedDays, requested_hours: requestedHours, payment_method: method, payment_reference: reference }).select("id,amount_cents,requested_days,requested_hours,payment_method,payment_reference,status,created_at").single();
      if (error?.code === "23505") return json({ error: "该支付订单号已被其他付款记录使用，请核对后提交。" }, 409);
      if (error) throw error;
      return json({ payment: data, message: "已提交" + requestedHours + "小时服务器维护费申请（¥" + (amountCents / 100).toFixed(2) + "），等待开发商核验到账。" }, 201);
    }

    if (action === "merchant_catalog") {
      const { data: merchant, error: merchantError } = await supabase.from("store_merchants").select("id,status,slug,server_enabled,server_expires_at").eq("user_id", user.id).maybeSingle();
      if (merchantError) throw merchantError;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      const serviceActive = merchant.status === "approved" && merchant.server_enabled && !!merchant.server_expires_at && new Date(merchant.server_expires_at).getTime() > Date.now();
      const [{ data: catalog, error: catalogError }, { data: offers, error: offerError }, { data: custom, error: customError }] = await Promise.all([
        supabase.from("store_product_catalog").select("product_id,game,product_name,duration,expiry_type,developer_price_cents").eq("active", true).order("game"),
        supabase.from("store_merchant_products").select("product_id,merchant_price_cents,active").eq("merchant_id", merchant.id),
        supabase.from("store_merchant_custom_products").select("product_id,game,product_name,description,contact,image_path,duration,price_cents,active,source_analysis_status,authorization_mode,source_analysis_note,source_project_type,source_build_status,source_adapter_status,source_analysis_evidence").eq("merchant_id", merchant.id)
      ]);
      if (catalogError) throw catalogError;
      if (offerError) throw offerError;
      if (customError) throw customError;
      return json({ catalog: catalog || [], products: offers || [], custom_products: custom || [], slug: merchant.slug, merchant_status: merchant.status, service_active: !!serviceActive });
    }

    if (action === "queue_source_build") {
      const { data: merchant, error: merchantError } = await supabase.from("store_merchants")
        .select("id,status,server_enabled,server_expires_at").eq("user_id", user.id).maybeSingle();
      if (merchantError) throw merchantError;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      if (merchant.status !== "approved") return json({ error: "商家入驻审核通过后才能提交隔离构建任务。" }, 409);
      if (!merchant.server_enabled || !merchant.server_expires_at || new Date(merchant.server_expires_at).getTime() <= Date.now()) {
        return json({ error: "商家服务器维护服务已暂停，请续缴后再提交构建任务。" }, 402);
      }
      const productId = String(body.product_id || "");
      if (!/^m_[a-f0-9]{32}$/.test(productId)) return json({ error: "商品编号无效。" }, 400);
      const { data: product, error: productError } = await supabase.from("store_merchant_custom_products")
        .select("product_id,source_storage_path,source_file_name,source_file_size,source_analysis_status,authorization_mode,source_project_type,source_adapter_status,source_build_status,source_analysis_note")
        .eq("merchant_id", merchant.id).eq("product_id", productId).maybeSingle();
      if (productError) throw productError;
      if (!product || !product.source_storage_path) return json({ error: "未找到该商品的私有源码文件。" }, 404);
      if (product.source_analysis_status !== "completed" || product.source_project_type !== "javascript_node" ||
          product.authorization_mode !== "needs_central_integration" || product.source_adapter_status !== "candidate") {
        return json({ error: "当前仅支持已扫描完成、识别为 Node.js 候选工程且需要中央授权适配的商品。商家自有授权商品不会被强制改造。", code: "BUILD_NOT_ELIGIBLE" }, 409);
      }
      const { error: expireError } = await supabase.from("store_merchant_build_tasks")
        .update({ status: "expired", error_code: "CLAIM_TIMEOUT", updated_at: new Date().toISOString() })
        .eq("merchant_id", merchant.id).eq("product_id", productId).eq("status", "claimed")
        .lte("claim_expires_at", new Date().toISOString());
      if (expireError) throw expireError;
      const { data: existing, error: existingError } = await supabase.from("store_merchant_build_tasks")
        .select("id,status,expires_at").eq("merchant_id", merchant.id).eq("product_id", productId)
        .in("status", ["queued", "claimed"]).gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (existingError) throw existingError;
      if (existing) return json({ task: existing, already_queued: true, message: "该商品已有未完成的隔离构建任务。" });
      const { data: task, error: taskError } = await supabase.from("store_merchant_build_tasks").insert({
        merchant_id: merchant.id, product_id: productId, requested_by: user.id,
        source_storage_path: product.source_storage_path, source_file_name: product.source_file_name || "source.zip",
        project_type: product.source_project_type, status: "queued"
      }).select("id,status,expires_at,created_at").single();
      if (taskError) throw taskError;
      const { error: updateError } = await supabase.from("store_merchant_custom_products")
        .update({ source_build_status: "queued", source_analysis_note: (product.source_analysis_note || "源码扫描已完成。") + " 已创建私有隔离构建任务，等待受信工作流领取；构建产物不会自动发布。" })
        .eq("merchant_id", merchant.id).eq("product_id", productId);
      if (updateError) throw updateError;
      return json({ task, message: "私有隔离构建任务已创建。请在受信 GitHub Actions 工作流中提交任务编号；源码不会上传到公开仓库。" }, 201);
    }

    if (action === "merchant_build_tasks") {
      const { data: merchant, error: merchantError } = await supabase.from("store_merchants")
        .select("id").eq("user_id", user.id).maybeSingle();
      if (merchantError) throw merchantError;
      if (!merchant) return json({ tasks: [] });
      const { data, error } = await supabase.from("store_merchant_build_tasks")
        .select("id,product_id,project_type,status,artifact_sha256,artifact_size_bytes,build_log_summary,error_code,created_at,completed_at,expires_at")
        .eq("merchant_id", merchant.id).order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return json({ tasks: data || [] });
    }

    if (action === "set_merchant_product") {
      const { data: merchant, error: merchantError } = await supabase.from("store_merchants").select("id,status").eq("user_id", user.id).maybeSingle();
      if (merchantError) throw merchantError;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      const productId = String(body.product_id || "");
      const price = Number(body.price_cents);
      if (!Number.isSafeInteger(price) || price <= 0) return json({ error: "商品价格无效。" }, 400);
      const { data: base, error: baseError } = await supabase.from("store_product_catalog").select("developer_price_cents").eq("product_id", productId).eq("active", true).maybeSingle();
      if (baseError) throw baseError;
      if (!base) return json({ error: "该商品不在开发商商品目录中。" }, 404);
      if (price < base.developer_price_cents) return json({ error: "售价不得低于开发商最低价格 ¥" + (base.developer_price_cents / 100).toFixed(2) + "。" }, 400);
      const { data, error } = await supabase.from("store_merchant_products").upsert({
        merchant_id: merchant.id, product_id: productId, merchant_price_cents: price, active: true, updated_at: new Date().toISOString()
      }, { onConflict: "merchant_id,product_id" }).select("product_id,merchant_price_cents,active").single();
      if (error) throw error;
      return json({ product: data });
    }

    if (action === "remove_merchant_product") {
      const { data: merchant, error: merchantError } = await supabase.from("store_merchants").select("id,status").eq("user_id", user.id).maybeSingle();
      if (merchantError) throw merchantError;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      const productId = String(body.product_id || "");
      if (!productId) return json({ error: "商品编号无效。" }, 400);
      const { data: base, error: baseError } = await supabase.from("store_product_catalog").select("developer_price_cents").eq("product_id", productId).eq("active", true).maybeSingle();
      if (baseError) throw baseError;
      if (!base) return json({ error: "该商品不在开发商商品目录中。" }, 404);
      const { data, error } = await supabase.from("store_merchant_products").upsert({
        merchant_id: merchant.id, product_id: productId,
        merchant_price_cents: base.developer_price_cents, active: false,
        updated_at: new Date().toISOString()
      }, { onConflict: "merchant_id,product_id" }).select("product_id,merchant_price_cents,active").single();
      if (error) throw error;
      return json({ success: true, product: data, removed_from_storefront: true });
    }

    if (action === "save_payment_qr") {
      const method = String(body.method || ""), path = String(body.path || "");
      if (!["wechat", "alipay"].includes(method) || !path.startsWith(user.id + "/") || !/^[a-zA-Z0-9_./-]+$/.test(path)) return json({ error: "收款码文件路径无效。" }, 400);
      const { data: merchant, error: merchantError } = await supabase.from("store_merchants").select("id,wechat_qr_path,alipay_qr_path").eq("user_id", user.id).maybeSingle();
      if (merchantError) throw merchantError;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      const column = method === "wechat" ? "wechat_qr_path" : "alipay_qr_path";
      const oldPath = merchant[column];
      const parts = path.split("/"), folder = parts.slice(0, -1).join("/"), baseName = parts[parts.length - 1];
      const { data: storedObjects, error: storageCheckError } = await supabase.storage.from("merchant-payment-qrs").list(folder, { search: baseName, limit: 5 });
      if (storageCheckError) throw storageCheckError;
      if (!(storedObjects || []).some((item: any) => item.name === baseName)) return json({ error: "服务器未找到收款码图片，请重新上传。" }, 404);
      const { error } = await supabase.from("store_merchants").update({ [column]: path, updated_at: new Date().toISOString() }).eq("id", merchant.id);
      if (error) throw error;
      if (oldPath && oldPath !== path) await supabase.storage.from("merchant-payment-qrs").remove([oldPath]);
      return json({ success: true, method, path });
    }

    if (action === "merchant_orders") {
      const { data: merchant, error: merchantError } = await supabase.from("store_merchants").select("id,status,server_enabled,server_expires_at").eq("user_id", user.id).maybeSingle();
      if (merchantError) throw merchantError;
      if (!merchant) return json({ orders: [], merchant_status: null, service_active: false });
      const serviceActive = merchant.status === "approved" && merchant.server_enabled && !!merchant.server_expires_at && new Date(merchant.server_expires_at).getTime() > Date.now();
      const { data, error } = await supabase.from("store_orders").select("id,customer_email,product_id,selected_game,amount_cents,payment_status,payment_method,payment_review_status,payment_reference,created_at,paid_at,delivery_status,delivery_note").eq("merchant_id", merchant.id).is("archived_at", null).order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return json({ orders: data || [], merchant_status: merchant.status, service_active: !!serviceActive });
    }

    if (action === "merchant_archive_all_pending_orders") {
      const { data: merchant, error: merchantError } = await supabase.from("store_merchants")
        .select("id").eq("user_id", user.id).maybeSingle();
      if (merchantError) throw merchantError;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      const archivedAt = new Date().toISOString();
      let archive = supabase.from("store_orders")
        .update({ archived_at: archivedAt, archived_by: user.id })
        .eq("merchant_id", merchant.id)
        .eq("payment_status", "pending")
        .eq("payment_review_status", "not_submitted")
        .is("archived_at", null);
      // Old clients omit order_ids. New clients only archive the confirmed snapshot.
      if (body.order_ids !== undefined) {
        const ids = body.order_ids;
        if (!Array.isArray(ids) || !ids.length || ids.length > 100 ||
            ids.some(id => typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id))) {
          return json({ error: "归档订单范围无效。" }, 400);
        }
        archive = archive.in("id", ids);
      }
      const { data, error } = await archive.select("id");
      if (error) throw error;
      return json({ success: true, archived_count: (data || []).length, archived_ids: (data || []).map(row => row.id), archived_at: archivedAt });
    }

    if (action === "merchant_licenses") {
      const { data: merchant, error: merchantError } = await supabase.from("store_merchants").select("id").eq("user_id", user.id).maybeSingle();
      if (merchantError) throw merchantError;
      if (!merchant) return json({ licenses: [] });
      const { data: orders, error: orderError } = await supabase.from("store_orders").select("id").eq("merchant_id", merchant.id).limit(500);
      if (orderError) throw orderError;
      const orderIds = (orders || []).map((row: any) => row.id);
      if (!orderIds.length) return json({ licenses: [] });
      const { data: rows, error } = await supabase.from("store_licenses").select("id,order_id,customer_email,game,product_id,status,starts_at,expires_at,created_at,revoked_at,revocation_reason").in("order_id", orderIds).order("created_at", { ascending: false }).limit(500);
      if (error) throw error;
      // Merchant license listings contain metadata only; never disclose keys in bulk.
      return json({ licenses: rows || [] });
    }

    if (action === "merchant_restore_license") {
      const licenseId = String(body.license_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(licenseId)) return json({ error: "授权编号无效。" }, 400);
      const { data: merchant, error: merchantError } = await supabase.from("store_merchants").select("id").eq("user_id", user.id).maybeSingle();
      if (merchantError) throw merchantError;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      const { data: license, error: licenseError } = await supabase.from("store_licenses").select("id,order_id,status,expires_at").eq("id", licenseId).maybeSingle();
      if (licenseError) throw licenseError;
      if (!license || license.status !== "revoked") return json({ error: "该卡密不存在或当前并未封禁。" }, 409);
      const { data: ownedOrder, error: ownedError } = await supabase.from("store_orders").select("id").eq("id", license.order_id).eq("merchant_id", merchant.id).maybeSingle();
      if (ownedError) throw ownedError;
      if (!ownedOrder) return json({ error: "无权操作其他店铺的授权。" }, 403);
      if (!license.expires_at || new Date(license.expires_at).getTime() <= Date.now()) return json({ error: "该卡密已过期，不能解除封禁。" }, 409);
      const { data, error } = await supabase.from("store_licenses").update({ status: "active", revoked_at: null, revoked_by: null, revocation_reason: null, revoked_by_type: null }).eq("id", licenseId).eq("status", "revoked").select("id,status").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "卡密状态已变化，请刷新后重试。" }, 409);
      return json({ license: data, success: true });
    }

    if (action === "merchant_revoke_license") {
      const licenseId = String(body.license_id || "");
      const reason = String(body.reason || "").trim().slice(0, 500);
      if (!/^[0-9a-f-]{36}$/i.test(licenseId)) return json({ error: "授权编号无效。" }, 400);
      if (reason.length < 3) return json({ error: "请填写至少3个字符的封禁原因。" }, 400);
      const { data: merchant, error: merchantError } = await supabase.from("store_merchants").select("id").eq("user_id", user.id).maybeSingle();
      if (merchantError) throw merchantError;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      const { data: license, error: licenseError } = await supabase.from("store_licenses").select("id,order_id,status").eq("id", licenseId).maybeSingle();
      if (licenseError) throw licenseError;
      if (!license) return json({ error: "授权记录不存在。" }, 404);
      const { data: ownedOrder, error: ownedError } = await supabase.from("store_orders").select("id").eq("id", license.order_id).eq("merchant_id", merchant.id).maybeSingle();
      if (ownedError) throw ownedError;
      if (!ownedOrder) return json({ error: "无权操作其他店铺的授权。" }, 403);
      const { data, error } = await supabase.from("store_licenses").update({ status: "revoked", revoked_at: new Date().toISOString(), revoked_by: user.id, revocation_reason: reason, revoked_by_type: "merchant" }).eq("id", licenseId).eq("status", "active").select("id,status,revoked_at,revocation_reason").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "该授权不存在或已被封禁。" }, 409);
      return json({ license: data, success: true });
    }

    if (action === "merchant_archive_order") {
      const orderId = String(body.order_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(orderId)) return json({ error: "订单编号无效。" }, 400);
      const { data: merchant, error: merchantError } = await supabase.from("store_merchants").select("id").eq("user_id", user.id).maybeSingle();
      if (merchantError) throw merchantError;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      const { data: current, error: currentError } = await supabase.from("store_orders")
        .select("id,payment_status,payment_review_status,delivery_status,archived_at")
        .eq("id", orderId).eq("merchant_id", merchant.id).maybeSingle();
      if (currentError) throw currentError;
      if (!current || current.archived_at) return json({ error: "本店订单不存在或已归档。" }, 404);
      const terminal = current.payment_status === "cancelled" || current.payment_review_status === "rejected" ||
        (current.payment_review_status === "approved" && !["awaiting_integration","awaiting_review","failed"].includes(current.delivery_status));
      if (!terminal) return json({ error: "仅可归档本店已取消、已拒绝或已完成交付的历史订单。" }, 409);
      const { data, error } = await supabase.from("store_orders")
        .update({ archived_at: new Date().toISOString(), archived_by: user.id })
        .eq("id", orderId).eq("merchant_id", merchant.id).is("archived_at", null)
        .select("id,archived_at").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "订单状态已变化，请刷新后重试。" }, 409);
      return json({ success: true, order: data });
    }


    if (action === "analyze_custom_product_source") {
      const { data: merchant, error: me } = await supabase.from("store_merchants")
        .select("id,status,server_enabled,server_expires_at").eq("user_id", user.id).maybeSingle();
      if (me) throw me;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      if (!merchant.server_enabled || !merchant.server_expires_at || new Date(merchant.server_expires_at).getTime() <= Date.now()) return json({ error: "商家服务器已暂停，请续缴维护费。" }, 402);
      const productId = String(body.product_id || "");
      if (!/^m_[a-f0-9]{32}$/.test(productId)) return json({ error: "商品编号无效。" }, 400);
      const { data: product, error: pe } = await supabase.from("store_merchant_custom_products")
        .select("product_id,source_storage_path,source_file_size,source_file_name,source_analysis_status")
        .eq("merchant_id", merchant.id).eq("product_id", productId).maybeSingle();
      if (pe) throw pe;
      if (!product || !product.source_storage_path) return json({ error: "未找到该商品的私有源码文件。" }, 404);
      if (product.source_analysis_status === "completed") {
        const { data: existing, error: existingError } = await supabase.from("store_merchant_custom_products")
          .select("product_id,source_analysis_status,authorization_mode,source_analysis_note,source_project_type,source_build_status,source_adapter_status,source_analysis_evidence")
          .eq("merchant_id", merchant.id).eq("product_id", productId).single();
        if (existingError) throw existingError;
        return json({ success: true, already_scanned: true, product: existing });
      }
      if (product.source_analysis_status === "scanning") return json({ success: false, status: "scanning", note: "该商品源码正在扫描，请稍后刷新商家工作台。" }, 409);
      const ownerPrefix = user.id + "/merchant/" + merchant.id + "/";
      if (!product.source_storage_path.startsWith(ownerPrefix) || !/^[a-zA-Z0-9_./-]+$/.test(product.source_storage_path) || product.source_storage_path.split("/").some((part: string) => !part || part === "." || part === "..")) return json({ error: "未找到该商家对应的源码文件。" }, 404);
      if (Number(product.source_file_size) > MAX_ARCHIVE_BYTES) {
        const note = "源码压缩包超过50MB扫描上限；文件仍保存在私有存储，未修改程序。请压缩精简后重新上传。";
        const { error } = await supabase.from("store_merchant_custom_products").update({ source_analysis_status: "failed", authorization_mode: "needs_review", source_analysis_note: note }).eq("merchant_id", merchant.id).eq("product_id", productId);
        if (error) throw error;
        return json({ success: false, status: "failed", authorization_mode: "needs_review", note });
      }
      const { data: scanClaim, error: scanningError } = await supabase.from("store_merchant_custom_products")
        .update({ source_analysis_status: "scanning", authorization_mode: "pending", source_analysis_note: "正在执行 ZIP 结构检查与授权特征识别。" })
        .eq("merchant_id", merchant.id).eq("product_id", productId).in("source_analysis_status", ["pending", "failed"])
        .select("product_id").maybeSingle();
      if (scanningError) throw scanningError;
      if (!scanClaim) return json({ success: false, status: "scanning", note: "源码扫描任务已被其他请求领取，请稍后刷新。" }, 409);
      try {
        const { data: archive, error: downloadError } = await supabase.storage.from("store-project-files").download(product.source_storage_path);
        if (downloadError || !archive) throw new Error("无法读取私有源码文件，请检查上传完整性。");
        if (archive.size !== Number(product.source_file_size)) throw new Error("源码文件实际大小与登记信息不一致，已停止扫描。");
        if (archive.size > MAX_ARCHIVE_BYTES) throw new Error("源码压缩包超过50MB安全扫描限制。");
        const bytes = new Uint8Array(await archive.arrayBuffer());
        const files = await readZipTextFiles(bytes);
        if (files.length === 0) throw new Error("未找到可读取的源码文本文件；暂不判断授权模式，请检查 ZIP 是否包含完整源码工程。");
        const result = classifyAuthorization(files);
        const project = detectSourceProject(files);
        let ready=false;
        if(result.mode==="needs_central_integration"){
          const {data:file,error:fileError}=await supabase.from("store_product_files").select("id,storage_path,file_name,file_size")
            .eq("merchant_id",merchant.id).eq("product_id",productId).eq("owner_type","merchant").eq("status","pending_sdk")
            .order("created_at").limit(1).maybeSingle();
          if(fileError) throw fileError;
          if(file){
            const runtime=await prepareRuntime(supabase,productId,file.storage_path,file.file_name,Number(file.file_size),files);
            if(runtime.status==="active"){
              const {data:activated,error}=await supabase.from("store_product_files").update(runtime)
                .eq("id",file.id).eq("merchant_id",merchant.id).eq("status","pending_sdk").select("id").single();
              if(error||!activated) throw new Error("授权文件登记失败");
              ready=true;
            }
          }
        }
        const adapterNote=ready?"已匹配源码并生成卡密验证入口，启动前设置 AERIFVX_LICENSE_KEY。":"原文件已私有保存，授权待适配或复核，暂不开放下载。";
        const { data: updated, error: updateError } = await supabase.from("store_merchant_custom_products")
          .update({ source_analysis_status: "completed", authorization_mode: result.mode==="merchant"?"needs_review":result.mode, source_analysis_note: adapterNote, source_project_type: project.type, source_build_status: ready?"success":"not_started", source_adapter_status: ready?"integrated":project.adapter, source_analysis_evidence: [...result.evidence, ...project.evidence] })
          .eq("merchant_id", merchant.id).eq("product_id", productId)
          .select("product_id,source_analysis_status,authorization_mode,source_analysis_note,source_build_status,source_adapter_status").single();
        if (updateError) throw updateError;
        return json({ success: true, product: updated, scanned_text_files: files.length, evidence: result.evidence });
      } catch (scanError) {
        const note = (scanError instanceof Error ? scanError.message : "源码扫描失败") + " 原始源码已保留，未执行自动修改或发布改造版。";
        const { error: updateError } = await supabase.from("store_merchant_custom_products")
          .update({ source_analysis_status: "failed", authorization_mode: "needs_review", source_analysis_note: note })
          .eq("merchant_id", merchant.id).eq("product_id", productId);
        if (updateError) throw updateError;
        return json({ success: false, status: "failed", authorization_mode: "needs_review", note });
      }
    }

    if (action === "publish_custom_product_with_file") {
      const { data: merchant, error: me } = await supabase.from("store_merchants").select("id,status,server_enabled,server_expires_at").eq("user_id", user.id).maybeSingle();
      if (me) throw me;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      if (!merchant.server_enabled || !merchant.server_expires_at || new Date(merchant.server_expires_at).getTime() <= Date.now()) return json({ error: "商家服务器已暂停，请续缴维护费。" }, 402);
      const game = String(body.game || "").trim(), suppliedName = String(body.product_name || "").trim();
      const description = String(body.description || "").trim(), contact = String(body.contact || "").trim(), duration = String(body.duration || "数字商品").trim() || "数字商品";
      const name = suppliedName;
      const price = Number(body.price_cents), path = String(body.storage_path || "");
      const fileName = String(body.file_name || "").trim(), size = Number(body.file_size || 0);
      const mime = String(body.mime_type || "application/octet-stream");
      const imagePath = String(body.image_path || ""), imageName = String(body.image_file_name || "").trim(), imageSize = Number(body.image_file_size || 0), imageMime = String(body.image_mime_type || "");
      const sourcePath = String(body.source_storage_path || ""), sourceName = String(body.source_file_name || "").trim();
      const sourceSize = Number(body.source_file_size || 0), sourceMime = String(body.source_mime_type || "application/octet-stream");
      if (!game || game.length > 80) return json({ error: "请填写有效商品分类（最多80个字符）。", code: "PRODUCT_CATEGORY_REQUIRED" }, 400);
      if (!suppliedName || suppliedName.length > 80) return json({ error: "请填写有效商品名称（最多80个字符）。", code: "PRODUCT_NAME_REQUIRED" }, 400);
      if (!contact || contact.length > 120) return json({ error: "请填写商品联系方式（最多120个字符）。", code: "PRODUCT_CONTACT_REQUIRED" }, 400);
      if (description.length > 2000 || duration.length > 40) return json({ error: "商品详情或规格超出长度限制。", code: "PRODUCT_DETAILS_TOO_LONG" }, 400);
      if (!Number.isSafeInteger(price) || price <= 0) return json({ error: "请填写大于0且有效的商品售价。", code: "PRODUCT_PRICE_INVALID" }, 400);
      const ownerPrefix = user.id + "/merchant/" + merchant.id + "/";
      const validPath = (value: string) => value.startsWith(ownerPrefix) && /^[a-zA-Z0-9_./-]+$/.test(value) && value.split("/").every((part: string) => part.length > 0 && part !== "." && part !== "..");
      const hasRuntime = !!(path || fileName || size);
      const hasSource = !!(sourcePath || sourceName || sourceSize);
      if (!hasRuntime) return json({ error: "发布商品必须上传原始运行文件。", code: "RUNTIME_FILE_REQUIRED" }, 400);
      if (!hasSource) return json({ error: "发布商品必须上传完整源码 ZIP。", code: "SOURCE_FILE_REQUIRED" }, 400);
      const hasImage = !!(imagePath || imageName || imageSize || imageMime);
      if (hasRuntime && (!fileName || fileName.length > 180 || !Number.isSafeInteger(size) || size < 1 || size > 209715200 || mime.length > 120 || !validPath(path))) return json({ error: "商品运行文件信息无效，文件最大200MB。" }, 400);
      if (hasSource && (!sourceName || sourceName.length > 180 || !/\.zip$/i.test(sourceName) || !Number.isSafeInteger(sourceSize) || sourceSize < 1 || sourceSize > MAX_ARCHIVE_BYTES || sourceMime.length > 120 || !validPath(sourcePath) || sourcePath === path)) return json({ error: "源码文件信息无效，必须为 ZIP 格式且最大50MB。" }, 400);
      if (hasImage && (!imageName || imageName.length > 180 || !Number.isSafeInteger(imageSize) || imageSize < 1 || imageSize > 5 * 1024 * 1024 || !["image/png","image/jpeg","image/webp"].includes(imageMime) || !validPath(imagePath))) return json({ error: "商品图片无效，仅支持 PNG/JPG/WEBP，最大5MB。" }, 400);
      const existsInStorage = async (bucket: string, filePath: string, expectedSize: number) => {
        const parts = filePath.split("/"), folder = parts.slice(0, -1).join("/"), baseName = parts[parts.length - 1];
        const { data: objects, error } = await supabase.storage.from(bucket).list(folder, { search: baseName, limit: 5 });
        if (error) throw error;
        const stored = (objects || []).find((x: any) => x.name === baseName);
        return !!stored && Number(stored.metadata?.size) === expectedSize;
      };
      if (hasImage && !(await existsInStorage("merchant-product-images", imagePath, imageSize))) return json({ error: "商品图片不存在或实际大小不一致，请重新上传。" }, 409);
      if (hasRuntime && !(await existsInStorage("store-project-files", path, size))) return json({ error: "商品运行文件不存在或实际大小与登记信息不一致，请重新上传。" }, 409);
      if (hasSource && !(await existsInStorage("store-project-files", sourcePath, sourceSize))) return json({ error: "源码文件不存在或实际大小与登记信息不一致，请重新上传。" }, 409);
      const productId = "m_" + crypto.randomUUID().replace(/-/g, "");
      const { data: product, error: productError } = await supabase.from("store_merchant_custom_products").insert({
        product_id: productId, merchant_id: merchant.id, game, product_name: name, description, contact, image_path: hasImage ? imagePath : null, duration, price_cents: price, active: true,
        source_storage_path: hasSource ? sourcePath : null, source_file_name: hasSource ? sourceName : null, source_file_size: hasSource ? sourceSize : null, source_mime_type: hasSource ? sourceMime : null,
        source_analysis_status: hasSource ? "pending" : "not_provided", authorization_mode: hasSource ? "pending" : "needs_review",
        source_analysis_note: hasSource ? "商品已自动审核通过并上架；源码已接收，正在进行安全扫描与授权机制识别。" : "商品已自动审核通过并上架，无需开发商审核商品。商家未上传源码，授权安全状态尚无法自动判定；这不影响商品展示，购买交付将在授权方式确认安全后开放。",
        source_build_status: "not_started", source_adapter_status: "not_assessed"
      }).select("product_id,game,product_name,description,contact,image_path,duration,price_cents,active,source_analysis_status,authorization_mode,source_analysis_note,source_project_type,source_adapter_status").single();
      if (productError) {
        const cleanupPaths = [path, sourcePath].filter(Boolean);
        if (cleanupPaths.length) await supabase.storage.from("store-project-files").remove(cleanupPaths);
        if (imagePath) await supabase.storage.from("merchant-product-images").remove([imagePath]);
        throw productError;
      }
      let file = null;
      if (hasRuntime) {
        const { data: fileRow, error: fileError } = await supabase.from("store_product_files").insert({
          owner_type: "merchant", merchant_id: merchant.id, product_id: productId, uploaded_by: user.id,
          file_name: fileName, storage_path: path, file_size: size, mime_type: mime, description, status: "pending_sdk"
        }).select("id,product_id,file_name,file_size,mime_type,description,status,created_at").single();
        if (fileError) {
          await supabase.from("store_merchant_custom_products").delete().eq("merchant_id", merchant.id).eq("product_id", productId);
          const cleanupPaths = [path, sourcePath].filter(Boolean);
          if (cleanupPaths.length) await supabase.storage.from("store-project-files").remove(cleanupPaths);
          if (imagePath) await supabase.storage.from("merchant-product-images").remove([imagePath]);
          throw fileError;
        }
        file = fileRow;
      }
      return json({ product: { ...product, listing_status: "approved", review_required: false }, file, published: true, publication_status: "approved", review_required: false, source_required: true, runtime_file_uploaded: hasRuntime, source_uploaded: hasSource }, 201);
    }

    if (action === "set_custom_product") {
      return json({ error: "自有商品必须通过一次性发布流程提交商品名称、价格和商品文件。请重新上传商品文件后发布。" }, 410);
    }

    if (action === "set_custom_product_price") {
      const { data: merchant, error: me } = await supabase.from("store_merchants").select("id,status").eq("user_id", user.id).maybeSingle();
      if (me) throw me;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      const productId = String(body.product_id || "");
      const price = Number(body.price_cents);
      if (!/^m_[a-f0-9]{32}$/.test(productId) || !Number.isSafeInteger(price) || price <= 0 || price > 100000000) return json({ error: "商品编号或售价无效，请填写大于0且不超过1000000元的价格。" }, 400);
      const { data, error } = await supabase.from("store_merchant_custom_products").update({ price_cents: price, updated_at: new Date().toISOString() }).eq("merchant_id", merchant.id).eq("product_id", productId).select("product_id,price_cents,updated_at").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "商品不存在或不属于当前商家。" }, 404);
      return json({ success: true, product: data, storefront_synced: true });
    }

    if (action === "set_custom_product_active") {
      const { data: merchant, error: me } = await supabase.from("store_merchants").select("id,status").eq("user_id", user.id).maybeSingle();
      if (me) throw me;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      const productId = String(body.product_id || "");
      if (!/^m_[a-f0-9]{32}$/.test(productId) || typeof body.active !== "boolean") return json({ error: "商品编号或上下架状态无效。" }, 400);
      const { data, error } = await supabase.from("store_merchant_custom_products")
        .update({ active: body.active, updated_at: new Date().toISOString() })
        .eq("merchant_id", merchant.id).eq("product_id", productId)
        .select("product_id,active").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "商品不存在或不属于当前商家。" }, 404);
      return json({ success: true, product: data, storefront_synced: true });
    }

    if (action === "set_custom_product_active") {
      const { data: merchant, error: me } = await supabase.from("store_merchants").select("id,status").eq("user_id", user.id).maybeSingle();
      if (me) throw me;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      const productId = String(body.product_id || "");
      if (!/^m_[a-f0-9]{32}$/.test(productId) || typeof body.active !== "boolean") return json({ error: "商品编号或上下架状态无效。" }, 400);
      const { data, error } = await supabase.from("store_merchant_custom_products")
        .update({ active: body.active, updated_at: new Date().toISOString() })
        .eq("merchant_id", merchant.id).eq("product_id", productId)
        .select("product_id,active").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "商品不存在或不属于当前商家。" }, 404);
      return json({ success: true, product: data, storefront_synced: true });
    }

    if (action === "remove_custom_product") {
      const { data: merchant, error: me } = await supabase.from("store_merchants").select("id,status").eq("user_id", user.id).maybeSingle();
      if (me) throw me;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      const { error } = await supabase.from("store_merchant_custom_products").update({ active: false, updated_at: new Date().toISOString() }).eq("merchant_id", merchant.id).eq("product_id", String(body.product_id || ""));
      if (error) throw error;
      return json({ success: true });
    }

    if (action === "merchant_files") {
      const { data: merchant, error: me } = await supabase.from("store_merchants").select("id,status").eq("user_id", user.id).maybeSingle();
      if (me) throw me;
      if (!merchant) return json({ files: [], merchant_status: null });
      const { data, error } = await supabase.from("store_product_files").select("id,product_id,file_name,file_size,mime_type,description,status,created_at").eq("owner_type", "merchant").eq("merchant_id", merchant.id).in("status", ["active","pending_sdk"]).order("created_at", { ascending: false });
      if (error) throw error;
      return json({ files: data || [], merchant_status: merchant.status });
    }

    if (action === "register_merchant_file") {
      const { data: merchant, error: me } = await supabase.from("store_merchants").select("id,status,server_enabled,server_expires_at").eq("user_id", user.id).maybeSingle();
      if (me) throw me;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      if (!merchant.server_enabled || !merchant.server_expires_at || new Date(merchant.server_expires_at).getTime() <= Date.now()) return json({ error: "商家服务器已暂停，请续缴维护费。" }, 402);
      const productId = String(body.product_id || ""), path = String(body.storage_path || "");
      const fileName = String(body.file_name || "").trim(), size = Number(body.file_size), mime = String(body.mime_type || "application/octet-stream"), description = String(body.description || "").trim();
      if (!productId || !fileName || fileName.length > 180 || !Number.isSafeInteger(size) || size < 1 || size > 209715200 || mime.length > 120 || description.length > 300 || !path.startsWith(user.id + "/merchant/" + merchant.id + "/") || !/^[a-zA-Z0-9_./-]+$/.test(path) || path.split("/").some((part: string) => !part || part === "." || part === "..")) return json({ error: "文件信息或存储路径无效（最大200MB）。" }, 400);
      const [{ data: custom, error: ce }, { data: offer, error: oe }] = await Promise.all([
        supabase.from("store_merchant_custom_products").select("product_id,authorization_mode,source_adapter_status,source_analysis_status,source_storage_path").eq("merchant_id", merchant.id).eq("product_id", productId).eq("active", true).maybeSingle(),
        supabase.from("store_merchant_products").select("product_id").eq("merchant_id", merchant.id).eq("product_id", productId).eq("active", true).maybeSingle()
      ]);
      if (ce) throw ce; if (oe) throw oe;
      if (!custom && !offer) return json({ error: "只能为本店已上架的商品添加文件。" }, 400);
      const parts = path.split("/"), folder = parts.slice(0, -1).join("/"), baseName = parts[parts.length - 1];
      const { data: objects, error: storageError } = await supabase.storage.from("store-project-files").list(folder, { search: baseName, limit: 5 });
      if (storageError) throw storageError;
      const storedObject = (objects || []).find((x: any) => x.name === baseName);
      if (!storedObject) return json({ error: "服务器未找到已上传文件，请重新上传。" }, 404);
      if (Number(storedObject.metadata?.size) !== size) return json({ error: "文件实际大小与登记信息不一致，请重新上传。" }, 409);
      let sources;
      if(custom){
        sources=[];
        if(custom.authorization_mode==="needs_central_integration" && custom.source_analysis_status==="completed" && runtimeName.test(fileName)){
          const {data:archive,error:readError}=await supabase.storage.from("store-project-files").download(custom.source_storage_path);
          if(readError||!archive||archive.size>MAX_ARCHIVE_BYTES) throw new Error("无法核对已扫描源码");
          sources=await readZipTextFiles(new Uint8Array(await archive.arrayBuffer()));
        }
      }
      const runtime=await prepareRuntime(supabase,productId,path,fileName,size,sources);
      const { data, error } = await supabase.from("store_product_files").insert({ owner_type: "merchant", merchant_id: merchant.id, product_id: productId, uploaded_by: user.id, file_name: fileName, ...runtime, mime_type: mime, description }).select("id,product_id,file_name,file_size,mime_type,description,status,created_at").single();
      if (error) throw error;
      if(custom && runtime.status==="active" && custom.source_adapter_status!=="integrated"){
        const {error:syncError,data:updated}=await supabase.from("store_merchant_custom_products")
          .update({source_adapter_status:"integrated",source_build_status:"success",source_analysis_note:"已核对补传文件并生成卡密验证入口。"})
          .eq("merchant_id",merchant.id).eq("product_id",productId).eq("source_storage_path",custom.source_storage_path)
          .eq("authorization_mode","needs_central_integration").eq("source_analysis_status","completed").select("product_id").single();
        if(syncError||!updated){
          await supabase.from("store_product_files").update({status:"pending_sdk",storage_path:path,file_size:size}).eq("id",data.id).eq("status","active");
          throw new Error("商品授权状态同步失败，请刷新后重试");
        }
      }
      return json({ file: data }, 201);
    }

    if (action === "delete_merchant_file") {
      const { data: merchant, error: me } = await supabase.from("store_merchants").select("id,status").eq("user_id", user.id).maybeSingle();
      if (me) throw me;
      if (!merchant) return json({ error: "商家资料不存在。" }, 404);
      const fileId = String(body.file_id || "");
      const { data: file, error: fe } = await supabase.from("store_product_files").select("id,storage_path,status").eq("id", fileId).eq("owner_type", "merchant").eq("merchant_id", merchant.id).in("status", ["active","pending_sdk"]).maybeSingle();
      if (fe) throw fe;
      if (!file) return json({ error: "文件不存在或已删除。" }, 404);
      const { data: deleted, error } = await supabase.from("store_product_files")
        .update({ status: "deleted", deleted_at: new Date().toISOString(), deleted_by: user.id })
        .eq("id", file.id).eq("merchant_id", merchant.id).in("status", ["active","pending_sdk"])
        .select("id").maybeSingle();
      if (error) throw error;
      if (!deleted) return json({ error: "文件已被其他操作删除，请刷新列表。" }, 409);
      const { error: removeError } = await supabase.storage.from("store-project-files").remove([file.storage_path]);
      if (removeError) {
        console.error("merchant file cleanup pending", file.id, removeError);
        return json({ success: true, cleanup_pending: true, message: "文件已从商品列表移除，但存储清理未完成，需要管理员后续清理。" });
      }
      return json({ success: true, cleanup_pending: false });
    }

    if (action === "update_profile") {
      const storeName = String(body.store_name || "").trim();
      const contact = String(body.contact || "").trim();
      const description = String(body.description || "").trim();
      if (storeName.length < 2 || storeName.length > 60) return json({ error: "店铺名称须为2–60个字符。" }, 400);
      if (contact.length > 120 || description.length > 500) return json({ error: "联系方式或店铺简介过长。" }, 400);
      const { data, error } = await supabase.from("store_merchants")
        .update({ store_name: storeName, contact, description, updated_at: new Date().toISOString() })
        .eq("user_id", user.id)
        .select("id,store_name,description,contact,status,review_note,updated_at").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "商家资料不存在。" }, 404);
      return json({ merchant: data });
    }

    return json({ error: "不支持的操作。" }, 400);
  } catch (error) {
    const status = Number((error as any)?.status || 500);
    if (status === 400 || status === 413) return json({ error: (error as Error).message }, status);
    console.error("merchant-portal error", error);
    return json({ error: "商家服务暂时不可用，请稍后重试。" }, 500);
  }
  })();
  const responseHeaders = new Headers(response.headers);
  responseHeaders.delete("Access-Control-Allow-Origin");
  if (origin && ALLOWED_ORIGINS.includes(origin)) responseHeaders.set("Access-Control-Allow-Origin", origin);
  responseHeaders.set("Vary", "Origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
});
