import { apkMime, isApk, verifyApk, deleteProjectFile, flushFileCleanup } from "../_shared/projectFiles.ts";
import { prepareRuntime, runtimeName } from "../_shared/runtime.ts";
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const ALLOWED_ORIGINS = ["https://zhengqing634-source.github.io", "https://aerifvx-site.pages.dev", "https://ax.xavio.icu", "https://localhost"];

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
const ADMIN_EMAIL = "zhengqing634@gmail.com";

function isAllowedOrigin(req: Request) {
  const origin = req.headers.get("Origin");
  // Non-browser clients may omit Origin; identity and action authorization remain mandatory.
  return !origin || ALLOWED_ORIGINS.includes(origin);
}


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


function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders });
}


async function readAdminJsonBody(req: Request) {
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
    return parsed as Record<string, unknown>;
  } catch {
    throw Object.assign(new Error("请求 JSON 格式无效"), { status: 400 });
  }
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

function randomProjectKey() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return "aer_" + Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
}
async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
}

async function enforceAdminIpFirewall(supabase: any, req: Request, serviceKey: string) {
  const forwardedChain = (req.headers.get("x-forwarded-for") || "")
    .split(",").map(value => value.trim()).filter(Boolean);
  const clientIp = req.headers.get("cf-connecting-ip") || forwardedChain[forwardedChain.length - 1] || "";
  if (!clientIp || clientIp.length > 128) {
    return new Response(JSON.stringify({ error: "暂时无法验证请求来源，请稍后重试。" }), {
      status: 503, headers: { ...corsHeaders, "Retry-After": "30" }
    });
  }
  const ipFingerprint = await sha256Hex("activation-ip:" + clientIp + ":" + serviceKey);
  const requestFingerprint = await sha256Hex("store-admin-request:" + crypto.randomUUID() + ":" + serviceKey);
  const { data, error } = await supabase.rpc("consume_activation_rate_limit", {
    p_ip_fingerprint: ipFingerprint,
    p_key_fingerprint: requestFingerprint
  });
  if (error) {
    console.error("admin IP firewall check failed");
    return new Response(JSON.stringify({ error: "安全防护暂时不可用，请稍后重试。" }), {
      status: 503, headers: { ...corsHeaders, "Retry-After": "30" }
    });
  }
  if (data?.allowed) return null;
  const retryAfter = Math.max(1, Number(data?.retry_after_seconds) || 60);
  return new Response(JSON.stringify({ error: "管理员接口请求过于频繁，安全防护已暂时拦截。", retry_after_seconds: retryAfter }), {
    status: 429, headers: { ...corsHeaders, "Retry-After": String(retryAfter) }
  });
}

// Retry only committed, server-authorized cleanup work once per new worker.
let cleanupStarted = false;
Deno.serve(async (req: Request) => {
  if (!cleanupStarted) {
    const env = (globalThis as any).EdgeRuntime;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), endpoint = Deno.env.get("SUPABASE_URL");
    if (env?.waitUntil && service && endpoint) {
      cleanupStarted = true;
      env.waitUntil(flushFileCleanup(createClient(endpoint, service, {auth:{persistSession:false,autoRefreshToken:false}})));
    }
  }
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
    const firewallResponse = await enforceAdminIpFirewall(supabase, req, serviceKey);
    if (firewallResponse) return firewallResponse;

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "需要管理员登录" }, 401);

    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    const user = userData?.user;
    if (userError || !user) {
      if (userError && (userError.status === 429 || !userError.status || userError.status >= 500))
        return json({error:"身份服务繁忙，请稍后重试。"},503);
      return json({error:"管理员凭证无效或已过期。"},401);
    }
    if (user.email?.toLowerCase() !== ADMIN_EMAIL || !user.email_confirmed_at) {
      return json({ error: "管理员身份验证失败" }, 403);
    }

    if (!(req.headers.get("content-type") || "").toLowerCase().includes("application/json")) return json({ error: "仅支持 application/json 请求" }, 415);
    const body = await readAdminJsonBody(req);
    const auditedAdminActions = new Set([
      "archive_order", "archive_all_pending_orders", "reject_payment", "confirm_paid",
      "restore_license", "revoke_license", "create_activation_project", "set_activation_project",
      "rotate_activation_project_key", "confirm_maintenance_payment", "reject_maintenance_payment", "gift_merchant_maintenance",
      "register_developer_source", "analyze_developer_source", "register_developer_file",
      "delete_product_file", "set_merchant_ban", "review_merchant", "release_security_ip_block", "blacklist_security_ip", "set_security_emergency_mode", "set_security_event_review"
    ]);
    if (auditedAdminActions.has(String(body.action || ""))) {
      await writeSecurityAudit(supabase, "admin", user.id, String(body.action), body);
    }
    if (body.action === "get_security_overview") {
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      try {
        const rpcResult = await Promise.race([
          supabase.rpc("get_store_security_overview", {
            p_limit: Math.min(50, Math.max(1, Number(body.limit) || 30))
          }),
          new Promise<never>((_, reject) => {
            timeoutId = setTimeout(() => reject(new Error("安全概览读取超时，请稍后重试。")), 10000);
          })
        ]);
        if (rpcResult.error) throw rpcResult.error;
        if (!rpcResult.data || typeof rpcResult.data !== "object") {
          throw new Error("安全概览暂时没有返回有效数据。");
        }
        return json({ security: rpcResult.data });
      } catch (error) {
        console.error("security overview read failed", error);
        return json({ error: error instanceof Error ? error.message : "安全概览读取失败，请稍后重试。" }, 503);
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    }

    if (body.action === "set_security_event_review") {
      const sourceType = String(body.source_type || "");
      const sourceEventId = String(body.source_event_id || "");
      const status = String(body.status || "");
      if (!["threat", "endpoint"].includes(sourceType) || !["open", "acknowledged", "resolved"].includes(status)) {
        return json({ error: "安全事件处理参数无效。" }, 400);
      }
      const { data, error } = await supabase.rpc("set_store_security_event_review", {
        p_source_type: sourceType,
        p_source_event_id: sourceEventId,
        p_status: status,
        p_note: String(body.note || ""),
        p_admin_user_id: user.id
      });
      if (error) throw error;
      return json({ result: data });
    }

    if (body.action === "set_security_emergency_mode") {
      if (typeof body.enabled !== "boolean") return json({ error: "紧急保护模式参数无效。" }, 400);
      const { data, error } = await supabase.rpc("set_store_security_emergency_mode", {
        p_enabled: body.enabled,
        p_admin_user_id: user.id
      });
      if (error) throw error;
      return json({ result: data });
    }

    if (body.action === "blacklist_security_ip") {
      const fingerprint = String(body.fingerprint_hash || "").toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(fingerprint)) return json({ error: "来源指纹格式无效。" }, 400);
      const { data, error } = await supabase.rpc("blacklist_store_security_ip", { p_fingerprint_hash: fingerprint });
      if (error) throw error;
      return json({ result: data });
    }

    if (body.action === "release_security_ip_block") {
      const fingerprint = String(body.fingerprint_hash || "").toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(fingerprint)) return json({ error: "来源指纹格式无效。" }, 400);
      const { data, error } = await supabase.rpc("release_store_security_ip_block", {
        p_fingerprint_hash: fingerprint
      });
      if (error) throw error;
      return json({ result: data });
    }

    if (body.action === "process_admin_batch") {
      const operation = String(body.operation || "");
      const items = body.items;
      const reason = String(body.reason || "").trim().slice(0, 500);
      if (!["acknowledge", "approve", "revoke"].includes(operation) ||
          !Array.isArray(items) || !items.length || items.length > 50 ||
          items.some(item => !item || typeof item.id !== "string" ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.id)) ||
          new Set(items.map(item => item.id.toLowerCase())).size !== items.length ||
          (operation === "revoke" && reason.length < 3)) {
        return json({ error: "批量操作参数无效，请刷新后重新选择。" }, 400);
      }
      // The RPC audits each target and never returns plaintext licenses.
      const { data, error } = await supabase.rpc("admin_process_store_batch", {
        p_actor: user.id, p_operation: operation, p_items: items, p_reason: reason || null
      });
      if (error) throw error;
      return json(data);
    }

    if (body.action === "list_pending") {
      const offset = Number(body.offset ?? 0);
      if (!Number.isSafeInteger(offset) || offset < 0) return json({ error: "无效的分页位置。" }, 400);
      const { data, error } = await supabase
        .from("store_orders")
        .select("id, product_id, selected_game, amount_cents, customer_email, created_at, payment_status, payment_method, payment_reference, payment_review_status, payment_reviewed_at, payment_rejection_reason, merchant_id, merchant_store_name, merchant_store_slug, delivery_status")
        .eq("payment_status", "pending")
        .neq("payment_review_status", "rejected")
        .is("archived_at", null)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(offset, offset + 200);
      if (error) throw error;
      return json({ orders: (data || []).slice(0, 200), has_more: (data || []).length > 200 });
    }

    if (body.action === "list_order_history") {
      const { data, error } = await supabase
        .from("store_orders")
        .select("id, product_id, selected_game, amount_cents, customer_email, created_at, paid_at, payment_status, payment_method, payment_reference, payment_review_status, payment_reviewed_at, payment_rejection_reason, merchant_id, merchant_store_name, merchant_store_slug, delivery_status, delivery_note")
        .is("archived_at", null)
        .or("payment_status.eq.cancelled,payment_review_status.in.(approved,rejected)")
        .not("delivery_status", "in", '("awaiting_integration","awaiting_review","failed")')
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return json({ orders: data || [] });
    }

    if (body.action === "archive_order") {
      const orderId = String(body.order_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(orderId)) return json({ error: "订单编号无效" }, 400);
      const { data: current, error: currentError } = await supabase.from("store_orders")
        .select("id,payment_status,payment_review_status,delivery_status,archived_at").eq("id", orderId).maybeSingle();
      if (currentError) throw currentError;
      if (!current || current.archived_at) return json({ error: "订单不存在或已归档。" }, 404);
      const terminal = current.payment_status === "cancelled" || current.payment_review_status === "rejected" ||
        (current.payment_review_status === "approved" && !["awaiting_integration","awaiting_review","failed"].includes(current.delivery_status));
      if (!terminal) return json({ error: "仅可归档已取消、已拒绝或已完成交付的历史订单；待审核及待交付订单不能归档。" }, 409);
      const { data, error } = await supabase.from("store_orders")
        .update({ archived_at: new Date().toISOString(), archived_by: user.id })
        .eq("id", orderId).is("archived_at", null)
        .select("id,archived_at").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "订单状态已变化，请刷新后重试。" }, 409);
      return json({ success: true, order: data });
    }

    if (body.action === "archive_all_pending_orders") {
      const archivedAt = new Date().toISOString();
      let archive = supabase.from("store_orders")
        .update({ archived_at: archivedAt, archived_by: user.id })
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

    if (body.action === "list_delivery_pending") {
      const { data, error } = await supabase
        .from("store_orders")
        .select("id, product_id, selected_game, amount_cents, customer_email, created_at, paid_at, payment_method, payment_reference, payment_review_status, delivery_status, delivery_note, merchant_id, merchant_store_name, merchant_store_slug")
        .eq("payment_status", "paid")
        .is("archived_at", null)
        .in("delivery_status", ["awaiting_integration", "awaiting_review", "failed"])
        .order("paid_at", { ascending: true })
        .limit(200);
      if (error) throw error;
      return json({ orders: data || [] });
    }

    if (body.action === "list_licenses") {
      const offset = Number(body.offset ?? 0);
      if (!Number.isSafeInteger(offset) || offset < 0) return json({ error: "无效的分页位置。" }, 400);
      const { data, error } = await supabase
        .from("store_licenses")
        .select("id, order_id, customer_email, game, product_id, status, starts_at, expires_at, created_at, revoked_at, revocation_reason, revoked_by_type")
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(offset, offset + 500);
      if (error) throw error;
      // License keys are never returned in bulk. Administrators must use
      // reveal_license_key for a single audited, on-demand disclosure.
      return json({ licenses: (data || []).slice(0, 500), has_more: (data || []).length > 500 });
    }

    if (body.action === "reveal_license_key") {
      const licenseId = String(body.license_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(licenseId)) return json({ error: "授权编号无效" }, 400);
      const { data: key, error: keyError } = await supabase.rpc("get_store_license_key", { p_license_id: licenseId });
      if (keyError) throw keyError;
      if (!key) return json({ error: "该授权密钥不存在或无法恢复" }, 404);
      const { error: auditError } = await supabase.from("store_license_key_access_audit").insert({
        license_id: licenseId,
        accessed_by: user.id,
        access_source: "admin_reveal"
      });
      if (auditError) throw auditError;
      return json({ license_id: licenseId, license_key: key });
    }

    if (body.action === "reject_payment") {
      const orderId = String(body.order_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(orderId)) return json({ error: "订单编号无效" }, 400);
      const { data, error } = await supabase
        .from("store_orders")
        .update({ payment_review_status: "rejected", payment_reviewed_at: new Date().toISOString(), payment_rejection_reason: "被AeRifvX拒绝" })
        .eq("id", orderId)
        .eq("payment_status", "pending")
        .eq("payment_review_status", "pending")
        .select("id, payment_review_status, payment_rejection_reason")
        .maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "订单不存在或当前状态不能拒绝" }, 409);
      return json({ order: data });
    }

    if (body.action === "confirm_paid") {
      const orderId = String(body.order_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(orderId)) return json({ error: "订单编号无效" }, 400);
      const { data: reviewOrder, error: reviewError } = await supabase
        .from("store_orders")
        .select("product_id, selected_game, payment_reference, payment_review_status, payment_status")
        .is("archived_at", null)
        .eq("id", orderId)
        .maybeSingle();
      if (reviewError) throw reviewError;
      if (!reviewOrder?.payment_reference || reviewOrder.payment_review_status !== "pending" || reviewOrder.payment_status !== "pending") {
        return json({ error: "该订单尚未提交支付订单号或不处于待审核状态。" }, 409);
      }
      const variableExpiryProducts = ["zzz_season", "genshin_season", "yihuan_version", "silvercity_version"];
      let expiresAt: string | null = null;
      if (variableExpiryProducts.includes(reviewOrder.product_id)) {
        const suppliedExpiry = String(body.expires_at || "").trim();
        const parsedExpiry = Date.parse(suppliedExpiry);
        if (!suppliedExpiry || !Number.isFinite(parsedExpiry) || parsedExpiry <= Date.now()) {
          return json({ error: "该赛季/版本授权必须填写一个晚于当前时间的实际结束日期。" }, 400);
        }
        expiresAt = new Date(parsedExpiry).toISOString();
      } else if (body.expires_at) {
        return json({ error: "天卡、周卡、月卡由系统自动计算有效期，无需填写结束日期。" }, 400);
      }
      const { data, error } = await supabase.rpc("admin_confirm_store_order", {
        p_order_id: orderId,
        p_expires_at: expiresAt
      });
      if (error) throw error;
      // The database trigger marks payment review approved in the same transaction
      // that changes payment_status to paid; do not split the state transition here.
      return json({ result: data });
    }

    if (body.action === "restore_license") {
      const licenseId = String(body.license_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(licenseId)) return json({ error: "授权编号无效。" }, 400);
      const { data: current, error: currentError } = await supabase.from("store_licenses").select("id,status,expires_at").eq("id", licenseId).maybeSingle();
      if (currentError) throw currentError;
      if (!current || current.status !== "revoked") return json({ error: "该卡密不存在或当前并未封禁。" }, 409);
      if (!current.expires_at || new Date(current.expires_at).getTime() <= Date.now()) return json({ error: "该卡密已过期，不能解除封禁。" }, 409);
      const { data, error } = await supabase.from("store_licenses").update({ status: "active", revoked_at: null, revoked_by: null, revocation_reason: null, revoked_by_type: null }).eq("id", licenseId).eq("status", "revoked").select("id,status").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "卡密状态已变化，请刷新后重试。" }, 409);
      return json({ license: data, success: true });
    }

    if (body.action === "revoke_license") {
      const licenseId = String(body.license_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(licenseId)) return json({ error: "授权编号无效" }, 400);
      const reason = String(body.reason || "").trim().slice(0, 500);
      if (reason.length < 3) return json({ error: "请填写至少3个字符的封禁原因。" }, 400);
      const { data, error } = await supabase
        .from("store_licenses")
        .update({ status: "revoked", revoked_at: new Date().toISOString(), revoked_by: user.id, revocation_reason: reason, revoked_by_type: "developer" })
        .eq("id", licenseId)
        .eq("status", "active")
        .gt("expires_at", new Date().toISOString())
        .select("id, status, revoked_at, revocation_reason, revoked_by_type")
        .maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "授权不存在或已被吊销" }, 404);
      return json({ license: data });
    }


    if (body.action === "list_activation_projects") {
      const { data, error } = await supabase
        .from("store_activation_projects")
        .select("id, project_code, game, enabled, adapter_type, public_config, created_at, updated_at")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return json({ projects: data || [] });
    }

    if (body.action === "create_activation_project") {
      const projectCode = String(body.project_code || "").trim().toLowerCase();
      const game = String(body.game || "").trim();
      const adapterType = String(body.adapter_type || "license_only");
      const publicConfig = body.public_config && typeof body.public_config === "object" && !Array.isArray(body.public_config) ? body.public_config : {};
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(projectCode) || projectCode.length > 48) return json({ error: "项目代码仅允许小写字母、数字和单个连字符，长度不超过48位。" }, 400);
      if (!game || game.length > 100) return json({ error: "请填写有效的游戏 / 项目名称。" }, 400);
      if (!["license_only", "external_adapter"].includes(adapterType)) return json({ error: "适配器类型无效。" }, 400);
      const projectKey = randomProjectKey();
      const secretHash = await sha256Hex(projectKey);
      const { data, error } = await supabase.from("store_activation_projects").insert({
        project_code: projectCode, game, enabled: false, adapter_type: adapterType,
        secret_hash: secretHash, public_config: publicConfig
      }).select("id, project_code, game, enabled, adapter_type, public_config, created_at, updated_at").single();
      if (error) {
        if (error.code === "23505") return json({ error: "项目代码已存在，请更换一个唯一代码。" }, 409);
        throw error;
      }
      return json({ project: data, project_key: projectKey });
    }

    if (body.action === "set_activation_project") {
      const projectId = String(body.project_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(projectId) || typeof body.enabled !== "boolean") return json({ error: "项目编号或启用状态无效。" }, 400);
      const { data, error } = await supabase.from("store_activation_projects")
        .update({ enabled: body.enabled, updated_at: new Date().toISOString() })
        .eq("id", projectId).select("id, project_code, enabled, updated_at").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "激活项目不存在。" }, 404);
      return json({ project: data });
    }

    if (body.action === "rotate_activation_project_key") {
      const projectId = String(body.project_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(projectId)) return json({ error: "项目编号无效。" }, 400);
      const projectKey = randomProjectKey();
      const secretHash = await sha256Hex(projectKey);
      const { data, error } = await supabase.from("store_activation_projects")
        .update({ secret_hash: secretHash, updated_at: new Date().toISOString() })
        .eq("id", projectId).select("id, project_code, enabled, updated_at").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "激活项目不存在。" }, 404);
      return json({ project: data, project_key: projectKey });
    }

    if (body.action === "list_maintenance_payments") {
      const { data, error } = await supabase.from("store_maintenance_payments")
        .select("id,merchant_id,user_id,amount_cents,requested_days,requested_hours,payment_method,payment_reference,status,created_at,reviewed_at,review_note,store_merchants(store_name,username,slug,server_enabled,server_expires_at)")
        .eq("status", "pending").order("created_at", { ascending: true }).limit(200);
      if (error) throw error;
      return json({ payments: data || [] });
    }

    if (body.action === "confirm_maintenance_payment") {
      const paymentId = String(body.payment_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(paymentId)) return json({ error: "维护费申请编号无效。" }, 400);
      const { data, error } = await supabase.rpc("admin_confirm_merchant_maintenance_payment", { p_payment_id: paymentId, p_reviewed_by: user.id });
      if (error) throw error;
      return json({ result: data });
    }

    if (body.action === "gift_merchant_maintenance") {
      const merchantId = String(body.merchant_id || "");
      const days = Number(body.days);
      const note = String(body.note || "").trim().slice(0, 300);
      if (!/^[0-9a-f-]{36}$/i.test(merchantId) || !Number.isInteger(days) || days < 1 || days > 365) return json({ error: "请选择有效商家，并设置1–365天的赠送时长。" }, 400);
      const { data, error } = await supabase.rpc("admin_gift_merchant_maintenance", { p_merchant_id: merchantId, p_days: days, p_reviewed_by: user.id, p_note: note || "开发商赠送服务器维护时间" });
      if (error) throw error;
      return json({ result: data, message: "已成功赠送" + days + "天服务器维护时间。" });
    }

    if (body.action === "reject_maintenance_payment") {
      const paymentId = String(body.payment_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(paymentId)) return json({ error: "维护费申请编号无效。" }, 400);
      const { data, error } = await supabase.from("store_maintenance_payments")
        .update({ status: "rejected", reviewed_at: new Date().toISOString(), reviewed_by: user.id, review_note: String(body.review_note || "未核实到账").slice(0, 300) })
        .eq("id", paymentId).eq("status", "pending")
        .select("id,status").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "该申请不存在或已处理。" }, 409);
      return json({ payment: data });
    }



    if (body.action === "register_developer_source") {
      const productId = String(body.product_id || ""), path = String(body.storage_path || "");
      const fileName = String(body.file_name || "").trim(), size = Number(body.file_size);
      const mime = String(body.mime_type || "application/zip");
      if (!productId || !fileName || fileName.length > 180 || !Number.isSafeInteger(size) || size < 1 || size > 209715200 || !fileName.toLowerCase().endsWith(".zip") || !path.startsWith(user.id + "/developer-source/") || !/^[a-zA-Z0-9_./-]+$/.test(path) || path.split("/").some((part: string) => !part || part === "." || part === "..")) return json({ error: "源码必须为 ZIP，且文件信息或存储路径无效（最大200MB）。" }, 400);
      let product: any = null;
      if (productId.startsWith("d_")) {
        const { data, error: pe } = await supabase.from("store_developer_custom_products").select("product_id").eq("product_id", productId).eq("active", true).maybeSingle();
        if (pe) throw pe;
        product = data;
      } else {
        const { data, error: pe } = await supabase.from("store_product_catalog").select("product_id").eq("product_id", productId).eq("active", true).maybeSingle();
        if (pe) throw pe;
        product = data;
      }
      if (!product) return json({ error: "开发商商品不存在或已下架。" }, 404);
      const parts = path.split("/"), folder = parts.slice(0, -1).join("/"), baseName = parts[parts.length - 1];
      const { data: objects, error: se } = await supabase.storage.from("store-project-files").list(folder, { search: baseName, limit: 5 });
      if (se) throw se;
      const storedObject = (objects || []).find((x: any) => x.name === baseName);
      if (!storedObject) return json({ error: "服务器未找到已上传源码，请重新上传。" }, 404);
      if (Number(storedObject.metadata?.size) !== size) return json({ error: "源码实际大小与登记信息不一致，请重新上传。" }, 409);
      const { data, error } = await supabase.from("store_developer_source_files").upsert({
        product_id: productId, uploaded_by: user.id, storage_path: path, file_name: fileName,
        file_size: size, mime_type: mime, linked_to_runtime: false, source_analysis_status: "pending", authorization_mode: "pending",
        source_project_type: null, source_build_status: "not_started", source_adapter_status: "not_assessed",
        source_analysis_note: "源码已接收，等待安全扫描与授权机制识别。", source_analysis_evidence: [], scanned_at: null, updated_at: new Date().toISOString()
      }, { onConflict: "product_id" }).select("id,product_id,file_name,file_size,source_analysis_status,authorization_mode").single();
      if (error) throw error;
      return json({ source: data }, 201);
    }

    if (body.action === "analyze_developer_source") {
      const productId = String(body.product_id || "");
      if (!productId) return json({ error: "商品编号无效。" }, 400);
      const { data: source, error: sourceError } = await supabase.from("store_developer_source_files").select("*").eq("product_id", productId).maybeSingle();
      if (sourceError) throw sourceError;
      if (!source) return json({ error: "尚未上传该商品的源码 ZIP。" }, 404);
      if (source.source_analysis_status === "completed") return json({ source, reused: true });
      if (source.source_analysis_status === "scanning") return json({ error: "源码正在扫描，请勿重复提交。" }, 409);
      const claimTimestamp = new Date().toISOString();
      const { data: claimed, error: claimError } = await supabase.from("store_developer_source_files")
        .update({ source_analysis_status: "scanning", updated_at: claimTimestamp })
        .eq("id", source.id).eq("updated_at", source.updated_at).in("source_analysis_status", ["pending", "failed"])
        .select("id,storage_path,file_size,uploaded_by,updated_at").maybeSingle();
      if (claimError) throw claimError;
      if (!claimed) return json({ error: "源码已更新或扫描任务已被其他请求领取，请刷新后重试。" }, 409);
      try {
        if (!claimed.storage_path.startsWith(claimed.uploaded_by + "/developer-source/")) throw new Error("源码存储路径校验失败。");
        const { data: blob, error: downloadError } = await supabase.storage.from("store-project-files").download(claimed.storage_path);
        if (downloadError || !blob) throw new Error("无法读取私有源码文件，请重新上传。");
        if (blob.size !== Number(claimed.file_size)) throw new Error("源码实际大小与登记信息不一致，已停止扫描。");
        if (blob.size > MAX_ARCHIVE_BYTES) throw new Error("源码 ZIP 超过50MB安全扫描限制。");
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const files = await readZipTextFiles(bytes);
        const project = detectSourceProject(files);
        const auth = classifyAuthorization(files);
        const adapter = project.adapter;
        const note = auth.mode === "merchant"
          ? "检测到开发商原有授权逻辑，保留原验证机制。工程类型：" + project.type + "。"
          : auth.mode === "needs_review"
          ? auth.note + " 工程类型：" + project.type + "。"
          : auth.note + " 工程类型：" + project.type + "。当前尚未改写源码或生成运行文件。";
        const { data: updated, error: updateError } = await supabase.from("store_developer_source_files").update({
          source_analysis_status: "completed", authorization_mode: auth.mode, source_project_type: project.type,
          source_build_status: "awaiting_isolated_build", source_adapter_status: adapter,
          source_analysis_note: note, source_analysis_evidence: [...project.evidence, ...auth.evidence],
          scanned_at: new Date().toISOString(), updated_at: new Date().toISOString()
        }).eq("id", claimed.id).eq("storage_path", claimed.storage_path).eq("file_size", claimed.file_size)
          .eq("uploaded_by", claimed.uploaded_by).eq("updated_at", claimed.updated_at).eq("source_analysis_status", "scanning")
          .select("id,product_id,file_name,file_size,source_analysis_status,authorization_mode,source_project_type,source_build_status,source_adapter_status,source_analysis_note,source_analysis_evidence,scanned_at").maybeSingle();
        if (updateError) throw updateError;
        if (!updated) return json({ error: "源码在扫描期间已被替换，旧扫描结果已丢弃，请重新扫描。" }, 409);
        return json({ source: updated });
      } catch (scanError) {
        const message = scanError instanceof Error ? scanError.message : "源码扫描失败。";
        await supabase.from("store_developer_source_files").update({ source_analysis_status: "failed", source_analysis_note: message, updated_at: new Date().toISOString() })
          .eq("id", claimed.id).eq("storage_path", claimed.storage_path).eq("file_size", claimed.file_size)
          .eq("uploaded_by", claimed.uploaded_by).eq("updated_at", claimed.updated_at).eq("source_analysis_status", "scanning");
        return json({ error: message, source_analysis_status: "failed" }, 422);
      }
    }

    if (body.action === "list_product_files") {
      const [{ data: products, error: pe }, { data: files, error: fe }, { data: sources, error: se }, { data: customProducts, error: customError }] = await Promise.all([
        supabase.from("store_product_catalog").select("product_id,game,product_name,duration,active").eq("active", true).order("game"),
        supabase.from("store_product_files").select("id,owner_type,merchant_id,product_id,file_name,file_size,mime_type,description,status,created_at,deleted_at,store_merchants(store_name,slug)").in("status", ["active","pending_sdk"]).order("created_at", { ascending: false }).limit(500),
        supabase.from("store_developer_source_files").select("id,product_id,file_name,file_size,source_analysis_status,authorization_mode,source_project_type,source_build_status,source_adapter_status,source_analysis_note,source_analysis_evidence,scanned_at,created_at,updated_at").order("updated_at", { ascending: false }).limit(300),
        supabase.from("store_developer_custom_products").select("product_id,game,product_name,duration,active").order("created_at", { ascending: false })
      ]);
      if (pe) throw pe; if (fe) throw fe; if (se) throw se; if (customError) throw customError;
      const visible = new Set((files || []).filter(f => f.owner_type === "developer").map(f => f.product_id));
      return json({ products: [...(products || []), ...(customProducts || [])], files: files || [], sources: (sources || []).filter(s => visible.has(s.product_id)) });
    }

    if (body.action === "register_developer_file") {
      const productId = String(body.product_id || ""), path = String(body.storage_path || "");
      const fileName = String(body.file_name || "").trim(), size = Number(body.file_size), mime = String(body.mime_type || "application/octet-stream"), description = String(body.description || "").trim();
      if (!productId || !fileName || fileName.length > 180 || !Number.isSafeInteger(size) || size < 1 || size > 209715200 || mime.length > 120 || description.length > 300 || !path.startsWith(user.id + "/developer/") || !/^[a-zA-Z0-9_./-]+$/.test(path) || path.split("/").some((part: string) => !part || part === "." || part === "..")) return json({ error: "文件信息或存储路径无效（最大200MB）。" }, 400);
      const { data: product, error: pe } = await supabase.from(productId.startsWith("d_") ? "store_developer_custom_products" : "store_product_catalog").select("product_id").eq("product_id", productId).eq("active", true).maybeSingle();
      if (pe) throw pe; if (!product) return json({ error: "开发商商品目录不存在。" }, 404);
      const parts = path.split("/"), folder = parts.slice(0, -1).join("/"), baseName = parts[parts.length - 1];
      const { data: objects, error: se } = await supabase.storage.from("store-project-files").list(folder, { search: baseName, limit: 5 });
      if (se) throw se;
      const storedObject = (objects || []).find((x: any) => x.name === baseName);
      if (!storedObject) return json({ error: "服务器未找到已上传文件，请重新上传。" }, 404);
      if (Number(storedObject.metadata?.size) !== size) return json({ error: "文件实际大小与登记信息不一致，请重新上传。" }, 409);
      let sources;
      if (!productId.startsWith("d_") && runtimeName.test(fileName)) {
        const {data:source,error:sourceError}=await supabase.from("store_developer_source_files")
          .select("storage_path,authorization_mode,source_analysis_status").eq("product_id",productId).maybeSingle();
        if(sourceError) throw sourceError;
        sources=[];
        if(source?.source_analysis_status==="completed" && source.authorization_mode==="needs_central_integration"){
          const {data:archive,error:readError}=await supabase.storage.from("store-project-files").download(source.storage_path);
          if(readError||!archive||archive.size>MAX_ARCHIVE_BYTES) throw new Error("无法核对已扫描源码");
          sources=await readZipTextFiles(new Uint8Array(await archive.arrayBuffer()));
        }
      }
      const apk = isApk(fileName);
      if (apk && !await verifyApk(path, size)) return json({ error: "APK 结构不完整，请选择含 Android 清单和签名信息的安装包。" }, 422);
      const runtime = apk ? {storage_path:path, file_size:size, status:"active"} :
        await prepareRuntime(supabase,productId,path,fileName,size,sources);
      const { data, error } = await supabase.from("store_product_files").insert({ owner_type: "developer", merchant_id: null, product_id: productId, uploaded_by: user.id, file_name: fileName, ...runtime, original_storage_path: runtime.storage_path === path ? null : path, mime_type: apk ? apkMime : mime, description }).select("id,owner_type,product_id,file_name,file_size,mime_type,description,status,created_at").single();
      if (error) throw error;
      return json({ file: data }, 201);
    }

    if (body.action === "delete_product_file") {
      const fileId = String(body.file_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(fileId)) return json({ error: "文件编号无效。" }, 400);
      const result = await deleteProjectFile(supabase, fileId, null);
      return result ? json(result) : json({ error: "文件不存在或已删除。" }, 404);
    }

    if (body.action === "list_merchants") {
      const { data, error } = await supabase.from("store_merchants")
        .select("id,user_id,login_mode,username,email,store_name,description,contact,status,review_note,created_at,reviewed_at,server_enabled,server_expires_at,server_suspended_at,server_fee_cents,banned_at,banned_by,ban_reason")
        .order("created_at", { ascending: false }).limit(300);
      if (error) throw error;
      return json({ merchants: data || [] });
    }

    if (body.action === "set_merchant_ban") {
      const merchantId = String(body.merchant_id || "");
      const banned = body.banned === true;
      const reason = String(body.reason || "").trim().slice(0, 500);
      if (!/^[0-9a-f-]{36}$/i.test(merchantId)) return json({ error: "商家编号无效。" }, 400);
      if (banned && reason.length < 3) return json({ error: "请填写至少3个字符的封禁原因。" }, 400);
      const { data: current, error: currentError } = await supabase.from("store_merchants").select("id,status,banned_at,server_expires_at").eq("id", merchantId).maybeSingle();
      if (currentError) throw currentError;
      if (!current) return json({ error: "商家店铺不存在。" }, 404);
      if (banned) {
        if (current.status !== "approved" && !current.banned_at) return json({ error: "仅可封禁已审核通过的商家店铺。" }, 409);
        const { data, error } = await supabase.from("store_merchants").update({ status: "suspended", server_enabled: false, banned_at: new Date().toISOString(), banned_by: user.id, ban_reason: reason, review_note: reason, reviewed_at: new Date().toISOString(), reviewed_by: user.id, updated_at: new Date().toISOString() }).eq("id", merchantId).select("id,store_name,status,banned_at,ban_reason,server_enabled").maybeSingle();
        if (error) throw error;
        if (!data) return json({ error: "封禁失败，店铺状态可能已变化。" }, 409);
        return json({ merchant: data, success: true });
      }
      if (!current.banned_at) return json({ error: "该店铺当前并未被封禁。" }, 409);
      const serviceActive = !!current.server_expires_at && new Date(current.server_expires_at).getTime() > Date.now();
      const { data, error } = await supabase.from("store_merchants").update({ status: "approved", server_enabled: serviceActive, server_suspended_at: serviceActive ? null : new Date().toISOString(), banned_at: null, banned_by: null, ban_reason: null, updated_at: new Date().toISOString() }).eq("id", merchantId).select("id,store_name,status,banned_at,ban_reason,server_enabled,server_expires_at").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "解除封禁失败，请刷新后重试。" }, 409);
      return json({ merchant: data, success: true, service_active: serviceActive });
    }

    if (body.action === "review_merchant") {
      const merchantId = String(body.merchant_id || "");
      const status = String(body.status || "");
      const reviewNote = String(body.review_note || "").trim().slice(0, 500);
      if (!/^[0-9a-f-]{36}$/i.test(merchantId) || !["approved", "rejected", "suspended"].includes(status)) {
        return json({ error: "商家编号或审核状态无效。" }, 400);
      }
      const { data: existingMerchant, error: existingMerchantError } = await supabase.from("store_merchants").select("server_expires_at,banned_at").eq("id", merchantId).maybeSingle();
      if (existingMerchantError) throw existingMerchantError;
      if (!existingMerchant) return json({ error: "商家申请不存在。" }, 404);
      if (existingMerchant.banned_at && status !== "suspended") return json({ error: "该店铺处于封禁状态，请先执行解除封禁操作。" }, 409);
      const trialStillValid = !!existingMerchant.server_expires_at && new Date(existingMerchant.server_expires_at).getTime() > Date.now();
      const merchantUpdate: Record<string, unknown> = { status, review_note: reviewNote || null, reviewed_at: new Date().toISOString(), reviewed_by: user.id, updated_at: new Date().toISOString() };
      if (status === "approved") {
        merchantUpdate.server_enabled = trialStillValid;
        merchantUpdate.server_suspended_at = trialStillValid ? null : new Date().toISOString();
      }
      if (status !== "approved") merchantUpdate.server_enabled = false;
      const { data, error } = await supabase.from("store_merchants")
        .update(merchantUpdate)
        .eq("id", merchantId)
        .select("id,store_name,status,review_note,reviewed_at").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "商家申请不存在。" }, 404);
      return json({ merchant: data });
    }

    if (body.action === "list_store_catalog") {
      const [{ data: catalog, error: catalogError }, { data: custom, error: customError }] = await Promise.all([
        supabase.from("store_product_catalog").select("product_id,game,product_name,duration,expiry_type,developer_price_cents,active,updated_at").order("game"),
        supabase.from("store_developer_custom_products").select("product_id,game,product_name,description,duration,price_cents,active,created_at,updated_at").order("created_at", { ascending: false })
      ]);
      if (catalogError) throw catalogError;
      if (customError) throw customError;
      return json({ catalog: catalog || [], developer_products: custom || [] });
    }

    if (body.action === "set_store_catalog_price") {
      const productId = String(body.product_id || "");
      const price = Number(body.price_cents);
      if (!productId || productId.length > 100 || !Number.isSafeInteger(price) || price <= 0 || price > 100000000) return json({ error: "商品编号或售价无效，请填写大于0且不超过1000000元的价格。" }, 400);
      const { data, error } = await supabase.from("store_product_catalog").update({ developer_price_cents: price, updated_at: new Date().toISOString() }).eq("product_id", productId).select("product_id,developer_price_cents,updated_at").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "开发商目录商品不存在。" }, 404);
      return json({ product: data, storefront_synced: true, merchant_prices_preserved: true });
    }

    if (body.action === "set_store_catalog_product") {
      const productId = String(body.product_id || "");
      if (!productId || productId.length > 100 || typeof body.active !== "boolean") return json({ error: "商品编号或上下架状态无效。" }, 400);
      const { data, error } = await supabase.from("store_product_catalog")
        .update({ active: body.active, updated_at: new Date().toISOString() })
        .eq("product_id", productId).select("product_id,active").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "开发商目录商品不存在。" }, 404);
      return json({ product: data, storefront_synced: true });
    }

    if (body.action === "create_developer_custom_product") {
      const game = String(body.game || "").trim();
      const productName = String(body.product_name || "").trim();
      const description = String(body.description || "").trim();
      const duration = String(body.duration || "永久").trim() || "永久";
      const price = Number(body.price_cents);
      if (game.length < 2 || game.length > 80) return json({ error: "商品分类需为2至80个字符。" }, 400);
      if (productName.length < 2 || productName.length > 100) return json({ error: "商品名称需为2至100个字符。" }, 400);
      if (description.length > 2000 || duration.length > 40) return json({ error: "商品详情或规格超出长度限制。" }, 400);
      if (!Number.isSafeInteger(price) || price <= 0) return json({ error: "售价必须大于0。" }, 400);
      const productId = "d_" + crypto.randomUUID().replaceAll("-", "");
      const { data, error } = await supabase.from("store_developer_custom_products").insert({
        product_id: productId, game, product_name: productName, description, duration,
        price_cents: price, active: true, updated_at: new Date().toISOString()
      }).select("product_id,game,product_name,description,duration,price_cents,active,created_at,updated_at").single();
      if (error) throw error;
      return json({ product: data, published: true }, 201);
    }

    if (body.action === "set_developer_custom_product_price") {
      const productId = String(body.product_id || "");
      const price = Number(body.price_cents);
      if (!/^d_[0-9a-f]{32}$/.test(productId) || !Number.isSafeInteger(price) || price <= 0 || price > 100000000) return json({ error: "开发商商品编号或售价无效。" }, 400);
      const { data, error } = await supabase.from("store_developer_custom_products").update({ price_cents: price, updated_at: new Date().toISOString() }).eq("product_id", productId).select("product_id,price_cents,updated_at").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "开发商自有商品不存在。" }, 404);
      return json({ product: data, storefront_synced: true });
    }

    if (body.action === "set_developer_custom_product") {
      const productId = String(body.product_id || "");
      if (!/^d_[0-9a-f]{32}$/.test(productId) || typeof body.active !== "boolean") return json({ error: "开发商商品编号或上下架状态无效。" }, 400);
      const { data, error } = await supabase.from("store_developer_custom_products")
        .update({ active: body.active, updated_at: new Date().toISOString() })
        .eq("product_id", productId).select("product_id,active").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "开发商自有商品不存在。" }, 404);
      return json({ product: data, storefront_synced: true });
    }

    return json({ error: "不支持的操作" }, 400);
  } catch (error) {
    const status = Number((error as any)?.status || 500);
    if (status === 400 || status === 413) return json({ error: (error as Error).message }, status);
    console.error("store-admin error", error);
    return json({ error: "管理员服务暂时不可用，请稍后重试" }, 500);
  }
  })();
  const responseHeaders = new Headers(response.headers);
  responseHeaders.delete("Access-Control-Allow-Origin");
  if (origin && ALLOWED_ORIGINS.includes(origin)) responseHeaders.set("Access-Control-Allow-Origin", origin);
  responseHeaders.set("Vary", "Origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
});
