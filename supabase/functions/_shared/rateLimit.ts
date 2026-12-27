import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type EndpointCategory = "auth_login" | "auth_registration" | "auth_recovery";

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Shared server-side IP + endpoint throttling.
 * Raw IPs and submitted identities are never stored; only keyed SHA-256 fingerprints
 * are sent to the existing database limiter. The database owns temporary/permanent
 * block escalation and administrator review/release.
 */
export async function enforceRateLimit(
  admin: ReturnType<typeof createClient>,
  req: Request,
  serviceKey: string,
  scope: string,
  identity: string,
  category: EndpointCategory,
): Promise<Response | null> {
  const forwarded = (req.headers.get("x-forwarded-for") || "")
    .split(",").map(value => value.trim()).filter(Boolean);
  const clientIp = req.headers.get("cf-connecting-ip") || forwarded[forwarded.length - 1] || "";
  if (!clientIp || clientIp.length > 128) {
    return new Response(JSON.stringify({ error: "暂时无法验证请求来源，请稍后重试", code: "RATE_LIMIT_ID_UNAVAILABLE" }), {
      status: 503, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }

  const normalizedIdentity = identity.trim().toLowerCase().slice(0, 254) || "unknown";
  const [ipFingerprint, keyFingerprint] = await Promise.all([
    sha256("aerifvx-auth-ip:" + clientIp + ":" + serviceKey),
    sha256("aerifvx-auth-endpoint:" + scope + ":" + normalizedIdentity + ":" + serviceKey),
  ]);
  const { data, error } = await admin.rpc("consume_activation_rate_limit", {
    p_ip_fingerprint: ipFingerprint,
    p_key_fingerprint: keyFingerprint,
  });
  if (error) throw error;
  if (data?.allowed === true) return null;

  const keyThreshold = Number(data?.key_threshold || 10);
  const requestCount = Number(data?.key_count || 0);
  if (requestCount > keyThreshold) {
    const { error: eventError } = await admin.rpc("record_store_endpoint_rate_limit_event", {
      p_fingerprint_hash: keyFingerprint,
      p_endpoint_category: category,
      p_request_count: requestCount,
      p_threshold: keyThreshold,
    });
    if (eventError) console.error("auth endpoint security event logging failed");
  }

  const retryAfter = Math.max(1, Number(data?.retry_after_seconds || 60));
  const blocked = data?.ip_blocked === true;
  return new Response(JSON.stringify({
    error: blocked ? "请求来源触发安全限制，暂时无法继续访问。" : "操作过于频繁，请稍后重试。",
    code: blocked ? "IP_TEMPORARILY_BLOCKED" : "RATE_LIMITED",
    retry_after_seconds: retryAfter,
    ...(data?.is_permanent ? { requires_admin_review: true } : {}),
  }), {
    status: 429,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": String(retryAfter) },
  });
}
