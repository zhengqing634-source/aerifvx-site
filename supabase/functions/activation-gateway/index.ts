import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-project-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Cache-Control": "no-store",
  "Pragma": "no-cache",
  "Content-Type": "application/json",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders });
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function readJsonBody(req: Request) {
  const declaredLength = Number(req.headers.get("content-length") || "0");
  if (declaredLength > 8192) throw Object.assign(new Error("请求内容过大"), { status: 413 });
  if (!req.body) throw Object.assign(new Error("请求内容为空"), { status: 400 });
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 8192) {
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

async function enforceRateLimit(supabase: any, req: Request, serviceKey: string, keyMaterial: string, endpointCategory: 'activation_license' | 'activation_project') {
  // Prefer the Cloudflare-provided client IP. If unavailable, use the final
  // proxy-appended address in x-forwarded-for rather than the caller's first entry.
  const forwardedChain = (req.headers.get("x-forwarded-for") || "")
    .split(",").map(value => value.trim()).filter(Boolean);
  const clientIp = req.headers.get("cf-connecting-ip") || forwardedChain[forwardedChain.length - 1] || "";
  if (!clientIp || clientIp.length > 128) {
    return json({ valid: false, code: "RATE_LIMIT_ID_UNAVAILABLE", message: "暂时无法验证请求来源，请稍后重试" }, 503);
  }
  // Pepper fingerprints with the server-only service key; raw IPs and license
  // credentials are never written to the rate-limit table.
  const pepper = serviceKey;
  const ipFingerprint = await sha256("activation-ip:" + clientIp + ":" + pepper);
  const keyFingerprint = await sha256("activation-key:" + keyMaterial + ":" + pepper);
  const { data, error } = await supabase.rpc("consume_activation_rate_limit", {
    p_ip_fingerprint: ipFingerprint,
    p_key_fingerprint: keyFingerprint
  });
  if (error) throw error;
  if (data?.allowed) return null;
  const keyThreshold = Number(data?.key_threshold || 10);
  if (Number(data?.key_count || 0) > keyThreshold) {
    const { error: eventError } = await supabase.rpc("record_store_endpoint_rate_limit_event", {
      p_fingerprint_hash: keyFingerprint, p_endpoint_category: endpointCategory,
      p_request_count: Number(data.key_count), p_threshold: keyThreshold
    });
    if (eventError) console.error("endpoint rate-limit event logging failed");
  }
  return new Response(JSON.stringify({
    valid: false,
    code: "RATE_LIMITED",
    message: "授权验证请求过于频繁，请稍后重试",
    retry_after_seconds: data?.retry_after_seconds || 60
  }), {
    status: 429,
    headers: { ...corsHeaders, "Cache-Control": "no-store", "Retry-After": String(data?.retry_after_seconds || 60) }
  });
}

/**
 * Future activation adapter contract:
 * - A project adapter may call its own activation provider after this license check.
 * - Provider credentials must be stored server-side (never in the browser bundle).
 * - Until an adapter is explicitly implemented and enabled, this gateway only verifies
 *   the AeRifvX license and returns a verification result; it does not activate third-party software.
 */
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "仅支持 POST 请求" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return json({ error: "服务器配置不完整" }, 500);

    if (!(req.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
      return json({ error: "仅支持 application/json 请求" }, 415);
    }
    const body = await readJsonBody(req);
    const action = String(body.action || "validate_project");
    const licenseKey = String(body.license_key || "").trim().toUpperCase();

    const supabase = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Apply source-level throttling before credential-format validation so malformed
    // keys and reconnaissance probes cannot bypass the IP bucket.
    const earlyCategory = action === "validate_product_license" ? "activation_license" : "activation_project";
    const earlyKeyMaterial = JSON.stringify({
      action,
      license_key: licenseKey.slice(0, 96),
      product_id: String(body.product_id || "").slice(0, 100),
      project_code: String(body.project_code || "").slice(0, 64),
      project_key: String(req.headers.get("x-project-key") || "").slice(0, 256),
    });
    const earlyRateLimit = await enforceRateLimit(
      supabase, req, serviceKey, earlyKeyMaterial, earlyCategory
    );
    if (earlyRateLimit) return earlyRateLimit;

    if (!/^[A-F0-9]{20,80}$/.test(licenseKey)) {
      return json({ error: "授权密钥格式无效" }, 400);
    }

    // Central developer verification for products that do not ship their own license checker.
    // The random license key is the credential; the product ID binds it to one product.
    if (action === "validate_product_license") {
      const productId = String(body.product_id || "").trim();
      if (!productId || productId.length > 100) return json({ valid: false, code: "PRODUCT_REQUIRED", message: "缺少有效商品编号" }, 400);

      const { data: matchedLicenses, error: licenseError } = await supabase.rpc("lookup_store_license", {
        p_license_key: licenseKey,
        p_product_id: productId
      });
      if (licenseError) throw licenseError;
      const license = matchedLicenses?.[0] || null;
      if (!license) return json({ valid: false, code: "LICENSE_NOT_FOUND", message: "授权密钥不存在或不属于该商品" }, 404);
      const now = Date.now();
      if (license.status === "revoked") return json({ valid: false, code: "LICENSE_REVOKED", message: "授权已被撤销" }, 403);
      if (new Date(license.starts_at).getTime() > now) return json({ valid: false, code: "NOT_STARTED", message: "授权尚未生效", starts_at: license.starts_at }, 403);
      if (new Date(license.expires_at).getTime() <= now || license.status !== "active") return json({ valid: false, code: "LICENSE_EXPIRED", message: "授权已过期或不可用" }, 403);
      return json({ valid: true, code: "LICENSE_VALID", message: "AeRifvX 中央授权验证通过", license: { id: license.id, product_id: license.product_id, game: license.game, expires_at: license.expires_at } });
    }

    const projectCode = String(body.project_code || "").trim().toLowerCase();
    const projectKey = String(req.headers.get("x-project-key") || "");
    if (!/^[a-z0-9][a-z0-9_-]{2,63}$/.test(projectCode)) return json({ error: "项目编号无效" }, 400);
    if (projectKey.length < 24 || projectKey.length > 256) return json({ error: "缺少有效项目访问凭证" }, 401);
    const projectKeyHash = await sha256(projectKey);
    const { data: project, error: projectError } = await supabase
      .from("store_activation_projects")
      .select("project_code, game, enabled, adapter_type, secret_hash, public_config")
      .eq("project_code", projectCode)
      .maybeSingle();
    if (projectError) throw projectError;
    if (!project || !project.enabled || project.secret_hash !== projectKeyHash) {
      return json({ valid: false, code: "PROJECT_NOT_CONFIGURED", message: "项目未启用或项目凭证无效" }, 403);
    }

    const { data: matchedLicenses, error: licenseError } = await supabase.rpc("lookup_store_license", {
      p_license_key: licenseKey,
      p_product_id: null
    });
    if (licenseError) throw licenseError;
    const license = matchedLicenses?.[0] || null;
    if (!license) return json({ valid: false, code: "LICENSE_NOT_FOUND", message: "授权密钥不存在" }, 404);
    if (license.game !== project.game) return json({ valid: false, code: "GAME_MISMATCH", message: "授权与项目不匹配" }, 403);
    if (license.status === "revoked") return json({ valid: false, code: "LICENSE_REVOKED", message: "授权已被撤销" }, 403);

    const now = Date.now();
    if (new Date(license.starts_at).getTime() > now) {
      return json({ valid: false, code: "NOT_STARTED", message: "授权尚未生效", starts_at: license.starts_at }, 403);
    }
    if (new Date(license.expires_at).getTime() <= now || license.status !== "active") {
      return json({ valid: false, code: "LICENSE_EXPIRED", message: "授权已过期或不可用" }, 403);
    }

    // Adapter execution is intentionally not enabled by default.
    return json({
      valid: true,
      code: "LICENSE_VALID",
      message: "AeRifvX 授权验证通过",
      license: { id: license.id, game: license.game, product_id: license.product_id, expires_at: license.expires_at },
      project: { project_code: project.project_code, adapter_type: project.adapter_type, public_config: project.public_config },
      activation: { performed: false, message: "当前为授权验证接口；第三方项目激活适配器尚未接入。" }
    });
  } catch (error) {
    const status = Number((error as any)?.status || 500);
    if (status === 400 || status === 413) return json({ error: (error as Error).message }, status);
    console.error("activation-gateway error", error);
    return json({ error: "激活网关暂时不可用" }, 500);
  }
});
