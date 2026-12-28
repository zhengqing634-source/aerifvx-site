import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = [
  "https://zhengqing634-source.github.io",
  "https://aerifvx-site.pages.dev", "https://ax.xavio.icu", "https://localhost",
] as const;
const cors = {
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
const CAPTCHA_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const GLYPH_ROWS: Record<string, string[]> = {
  "2": ["01110","10001","00001","00010","00100","01000","11111"],
  "3": ["11110","00001","00001","01110","00001","00001","11110"],
  "4": ["00010","00110","01010","10010","11111","00010","00010"],
  "5": ["11111","10000","10000","11110","00001","00001","11110"],
  "6": ["01110","10000","10000","11110","10001","10001","01110"],
  "7": ["11111","00001","00010","00100","01000","01000","01000"],
  "8": ["01110","10001","10001","01110","10001","10001","01110"],
  "9": ["01110","10001","10001","01111","00001","00001","01110"],
  "A": ["01110","10001","10001","11111","10001","10001","10001"],
  "B": ["11110","10001","10001","11110","10001","10001","11110"],
  "C": ["01111","10000","10000","10000","10000","10000","01111"],
  "D": ["11110","10001","10001","10001","10001","10001","11110"],
  "E": ["11111","10000","10000","11110","10000","10000","11111"],
  "F": ["11111","10000","10000","11110","10000","10000","10000"],
  "G": ["01111","10000","10000","10111","10001","10001","01111"],
  "H": ["10001","10001","10001","11111","10001","10001","10001"],
  "J": ["00111","00010","00010","00010","10010","10010","01100"],
  "K": ["10001","10010","10100","11000","10100","10010","10001"],
  "L": ["10000","10000","10000","10000","10000","10000","11111"],
  "M": ["10001","11011","10101","10101","10001","10001","10001"],
  "N": ["10001","11001","10101","10011","10001","10001","10001"],
  "P": ["11110","10001","10001","11110","10000","10000","10000"],
  "Q": ["01110","10001","10001","10001","10101","10010","01101"],
  "R": ["11110","10001","10001","11110","10100","10010","10001"],
  "S": ["01111","10000","10000","01110","00001","00001","11110"],
  "T": ["11111","00100","00100","00100","00100","00100","00100"],
  "U": ["10001","10001","10001","10001","10001","10001","01110"],
  "V": ["10001","10001","10001","10001","10001","01010","00100"],
  "W": ["10001","10001","10001","10101","10101","10101","01010"],
  "X": ["10001","10001","01010","00100","01010","10001","10001"],
  "Y": ["10001","10001","01010","00100","00100","00100","00100"],
  "Z": ["11111","00001","00010","00100","01000","10000","11111"],
};
function randomCode() {
  const bytes = new Uint8Array(6); crypto.getRandomValues(bytes);
  return Array.from(bytes, (v) => CAPTCHA_ALPHABET[v % CAPTCHA_ALPHABET.length]).join("");
}
function randomInt(min: number, max: number) {
  const bytes = new Uint8Array(1); crypto.getRandomValues(bytes);
  return min + (bytes[0] % (max - min + 1));
}
function svgFor(code: string) {
  const colors = ["#244b70", "#315b7d", "#49627a", "#273e58"];
  const glyphs = [...code].map((char, i) => {
    const rows = GLYPH_ROWS[char];
    if (!rows || rows.length !== 7 || rows.some((row) => row.length !== 5)) {
      throw new Error("Unsupported CAPTCHA glyph");
    }
    const x = 12 + i * 32 + randomInt(-2, 2);
    const y = 22 + randomInt(-4, 4);
    const rotate = randomInt(-13, 13);
    const scale = (0.92 + randomInt(0, 18) / 100).toFixed(2);
    const cells = rows.map((row, rowIndex) => [...row].map((bit, colIndex) =>
      bit === "1"
        ? '<rect x="' + (colIndex * 3.5) + '" y="' + (rowIndex * 3.5) + '" width="3.2" height="3.2" rx=".55"/>'
        : ""
    ).join("")).join("");
    return '<g transform="translate(' + x + ' ' + y + ') rotate(' + rotate + ' 9 12) scale(' + scale + ')" fill="' + colors[i % colors.length] + '">' + cells + '</g>';
  }).join("");
  const lines = Array.from({ length: 7 }, () => {
    const x1 = randomInt(0, 220), y1 = randomInt(4, 68);
    const cx = randomInt(30, 190), cy = randomInt(2, 70);
    const x2 = randomInt(0, 220), y2 = randomInt(4, 68);
    return '<path d="M' + x1 + ' ' + y1 + ' Q' + cx + ' ' + cy + ' ' + x2 + ' ' + y2 + '" stroke="#7f9bb2" stroke-opacity=".26" stroke-width="1.3" fill="none"/>';
  }).join("");
  const dots = Array.from({ length: 48 }, () =>
    '<circle cx="' + randomInt(2, 218) + '" cy="' + randomInt(2, 70) + '" r="' + (randomInt(0, 3) / 2 + 0.5) + '" fill="#607d94" opacity=".34"/>'
  ).join("");
  return '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="72" viewBox="0 0 220 72" role="img" aria-label="AeRifvX 人机验证图形"><rect width="220" height="72" rx="12" fill="#edf3f7"/>' + lines + dots + glyphs + '</svg>';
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
      const idempotencyKey = String(body.idempotency_key || crypto.randomUUID());
      if (!/^[0-9a-f-]{36}$/i.test(idempotencyKey)) return json({ error: "验证请求无效，请重新完成验证。" }, 400);
      const form = new URLSearchParams({
        secret,
        response: token,
        remoteip: ip === "unknown" ? "" : ip,
        idempotency_key: idempotencyKey,
      });
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      let verifyResponse: Response;
      try {
        verifyResponse = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: form,
          signal: controller.signal,
        });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return json({ error: "原有人机验证服务响应超时，请重新验证或使用备用验证。" }, 503);
        }
        return json({ error: "原有人机验证服务暂时无法连接，请重试或使用备用验证。" }, 503);
      } finally {
        clearTimeout(timeout);
      }
      const verifyData = await verifyResponse.json().catch(() => ({}));
      const allowedHostnames = new Set(ALLOWED_ORIGINS.map((value) => new URL(value).hostname));
      const expectedHostname = origin ? new URL(origin).hostname : null;
      const verifiedHostname = String(verifyData.hostname || "").toLowerCase();
      const verifiedAction = String(verifyData.action || "");
      if (!verifyResponse.ok || verifyData.success !== true) {
        console.warn("Turnstile siteverify rejected", { codes: verifyData["error-codes"] || [] });
        return json({ error: "原有人机验证未通过，请重新验证或切换备用方式。" }, 400);
      }
      if (!verifiedHostname || !allowedHostnames.has(verifiedHostname) ||
          (expectedHostname && verifiedHostname !== expectedHostname)) {
        console.warn("Turnstile hostname mismatch", { verifiedHostname, expectedHostname });
        return json({ error: "人机验证来源校验失败，请刷新后重试。" }, 400);
      }
      if (verifiedAction !== "aerifvx_auth") {
        console.warn("Turnstile action mismatch", { verifiedAction });
        return json({ error: "人机验证用途校验失败，请重新验证。" }, 400);
      }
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