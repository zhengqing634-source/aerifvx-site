import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = [
  "https://zhengqing634-source.github.io",
  "https://aerifvx-site.pages.dev",
] as const;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
  "Cache-Control": "no-store",
  "Pragma": "no-cache",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Content-Type": "application/json; charset=utf-8",
};
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: cors });
const encoder = new TextEncoder();
const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (v) => v.toString(16).padStart(2, "0")).join("");
async function sha256(value: string) { return hex(await crypto.subtle.digest("SHA-256", encoder.encode(value))); }
function randomHex(length = 32) {
  const bytes = new Uint8Array(length); crypto.getRandomValues(bytes);
  return Array.from(bytes, (v) => v.toString(16).padStart(2, "0")).join("");
}
function randomCode() {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = new Uint8Array(6); crypto.getRandomValues(bytes);
  return Array.from(bytes, (v) => alphabet[v % alphabet.length]).join("");
}
function svgFor(code: string) {
  const colors = ["#244b70", "#315b7d", "#49627a", "#273e58"];
  const glyphs = [...code].map((char, i) => {
    const x = 28 + i * 31 + (i % 2 ? 2 : -2), y = 47 + (i % 3 - 1) * 4;
    const rotate = (i % 2 ? 1 : -1) * (7 + i * 2);
    return `<text x="${x}" y="${y}" transform="rotate(${rotate} ${x} ${y})" fill="${colors[i % colors.length]}" font-size="31" font-weight="700" font-family="Arial,sans-serif">${char}</text>`;
  }).join("");
  const lines = Array.from({ length: 5 }, (_, i) => `<path d="M${i * 37} ${10 + i * 12} Q110 ${60 - i * 7} 220 ${18 + i * 12}" stroke="#7f9bb2" stroke-opacity=".34" stroke-width="1.4" fill="none"/>`).join("");
  const dots = Array.from({ length: 38 }, (_, i) => `<circle cx="${(i * 47 + 19) % 218}" cy="${(i * 29 + 11) % 68}" r="${i % 4 === 0 ? 1.5 : 0.8}" fill="#607d94" opacity=".38"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="72" viewBox="0 0 220 72" role="img" aria-label="AeRifvX 人机验证图形"><rect width="220" height="72" rx="12" fill="#edf3f7"/>${lines}${dots}${glyphs}</svg>`;
}
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  const response = await (async () => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const origin = req.headers.get("origin");
  if (origin && !ALLOWED_ORIGINS.includes(origin as typeof ALLOWED_ORIGINS[number])) return json({ error: "Origin not allowed" }, 403);
  try {
    const raw = await req.text();
    if (raw.length > 4096) return json({ error: "请求内容过大" }, 413);
    const body = JSON.parse(raw), action = String(body.action || "");
    const url = Deno.env.get("SUPABASE_URL"), serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return json({ error: "验证码服务配置不完整" }, 503);
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const ipHash = await sha256(ip + ":" + serviceKey);
    if (action === "verify_turnstile") {
      const token = String(body.token || "");
      const secret = Deno.env.get("TURNSTILE_SECRET_KEY");
      if (!secret) return json({ error: "原有人机验证尚未配置服务端密钥，请切换备用验证。" }, 503);
      if (!token || token.length > 2048) return json({ error: "原有人机验证凭证无效，请重试。" }, 400);
      const form = new URLSearchParams({ secret, response: token, remoteip: ip === "unknown" ? "" : ip });
      const verifyResponse = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form });
      const verifyData = await verifyResponse.json().catch(() => ({}));
      if (!verifyResponse.ok || verifyData.success !== true) return json({ error: "原有人机验证未通过，请重新验证或切换备用方式。", codes: verifyData["error-codes"] || [] }, 400);
      const proof = randomHex(32), proofHash = await sha256(proof);
      const { data, error } = await admin.rpc("issue_aerifvx_turnstile_proof", { p_proof_hash: proofHash, p_ip_hash: ipHash });
      if (error) throw error;
      if (data !== true) return json({ error: "无法签发验证凭证，请切换备用验证。" }, 503);
      return json({ proof, expires_in: 120, method: "turnstile" });
    }
    if (action === "issue") {
      const challengeId = crypto.randomUUID(), answer = randomCode();
      const answerHash = await sha256(challengeId + ":" + answer + ":" + serviceKey);
      const { data, error } = await admin.rpc("issue_aerifvx_captcha", { p_id: challengeId, p_answer_hash: answerHash, p_ip_hash: ipHash });
      if (error) throw error;
      if (data !== true) return json({ error: "请求过于频繁，请稍后再试。" }, 429);
      return json({ challenge_id: challengeId, image: svgFor(answer), expires_in: 120 });
    }
    if (action === "verify") {
      const challengeId = String(body.challenge_id || ""), answer = String(body.answer || "").trim().toUpperCase();
      if (!/^[0-9a-f-]{36}$/i.test(challengeId) || !/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/.test(answer)) return json({ error: "验证码格式不正确，请重新输入。" }, 400);
      const proof = randomHex(32), answerHash = await sha256(challengeId + ":" + answer + ":" + serviceKey), proofHash = await sha256(proof);
      const { data, error } = await admin.rpc("verify_aerifvx_captcha", { p_id: challengeId, p_answer_hash: answerHash, p_proof_hash: proofHash });
      if (error) throw error;
      if (data !== true) return json({ error: "验证码错误或已过期，请重新获取。" }, 400);
      return json({ proof, expires_in: 120 });
    }
    return json({ error: "未知验证码操作" }, 400);
  } catch (error) {
    console.error("aerifvx-captcha error", error);
    return json({ error: "验证码服务暂时不可用，请稍后重试。" }, 500);
  }
  })();
  const responseHeaders = new Headers(response.headers);
  responseHeaders.delete("Access-Control-Allow-Origin");
  if (origin && ALLOWED_ORIGINS.includes(origin)) responseHeaders.set("Access-Control-Allow-Origin", origin);
  responseHeaders.set("Vary", "Origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
});