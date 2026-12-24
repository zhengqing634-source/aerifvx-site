import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createHash } from "node:crypto";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const EXPECTED_REPOSITORY = "zhengqing634-source/aerifvx-site";
const EXPECTED_REPOSITORY_ID = "1472534287";
const EXPECTED_AUDIENCE = SUPABASE_URL + "/functions/v1/merchant-build-bridge";
const ALLOWED_WORKFLOW_REFS = new Set([
  "zhengqing634-source/aerifvx-site/.github/workflows/merchant-source-build.yml@refs/heads/worker/merchant-source-build"
]);
const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
function decodePart(part: string): Uint8Array {
  const raw = atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
function decodeJson(part: string): any {
  return JSON.parse(new TextDecoder().decode(decodePart(part)));
}
async function verifyGitHubOidc(token: string) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("INVALID_OIDC_TOKEN");
  const header = decodeJson(parts[0]);
  const claims = decodeJson(parts[1]);
  if (header.alg !== "RS256" || !header.kid) throw new Error("INVALID_OIDC_HEADER");
  const now = Math.floor(Date.now() / 1000);
  if (claims.iss !== "https://token.actions.githubusercontent.com") throw new Error("INVALID_OIDC_ISSUER");
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(EXPECTED_AUDIENCE)) throw new Error("INVALID_OIDC_AUDIENCE");
  if (!Number.isFinite(claims.exp) || claims.exp <= now || (claims.nbf && claims.nbf > now + 30)) throw new Error("EXPIRED_OIDC_TOKEN");
  if (claims.repository !== EXPECTED_REPOSITORY || String(claims.repository_id) !== EXPECTED_REPOSITORY_ID) throw new Error("UNTRUSTED_REPOSITORY");
  if (claims.event_name !== "workflow_dispatch") throw new Error("UNTRUSTED_EVENT");
  if (!ALLOWED_WORKFLOW_REFS.has(claims.workflow_ref)) throw new Error("UNTRUSTED_WORKFLOW_REF");
  if (!/^\d+$/.test(String(claims.run_id || "")) || !/^\d+$/.test(String(claims.run_attempt || ""))) throw new Error("INVALID_RUN_ID");
  const response = await fetch("https://token.actions.githubusercontent.com/.well-known/jwks", { headers: { "accept": "application/json" } });
  if (!response.ok) throw new Error("OIDC_JWKS_UNAVAILABLE");
  const jwks = await response.json();
  const jwk = (jwks.keys || []).find((key: any) => key.kid === header.kid && key.kty === "RSA");
  if (!jwk) throw new Error("OIDC_SIGNING_KEY_NOT_FOUND");
  const publicKey = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify(
    { name: "RSASSA-PKCS1-v1_5" },
    publicKey,
    decodePart(parts[2]),
    new TextEncoder().encode(parts[0] + "." + parts[1])
  );
  if (!valid) throw new Error("INVALID_OIDC_SIGNATURE");
  return claims;
}

// Stream the actual private Storage object through SHA-256. Never trust the
// digest supplied by the GitHub runner as proof of what Storage contains.
async function verifyStoredArtifact(path: string, expectedSize: number, expectedDigest: string) {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(
    `${SUPABASE_URL}/storage/v1/object/authenticated/store-project-files/${encodedPath}`,
    {
      headers: { apikey: SERVICE_ROLE_KEY, authorization: `Bearer ${SERVICE_ROLE_KEY}` },
      signal: AbortSignal.timeout(120000)
    }
  );
  if (!response.ok || !response.body) throw new Error("ARTIFACT_STORAGE_READ_FAILED");
  const hash = createHash("sha256");
  const reader = response.body.getReader();
  let actualSize = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      actualSize += value.byteLength;
      if (actualSize > 200 * 1024 * 1024 || actualSize > expectedSize) {
        await reader.cancel();
        throw new Error("ARTIFACT_SIZE_LIMIT_EXCEEDED");
      }
      hash.update(value);
    }
  } finally {
    reader.releaseLock();
  }
  const actualDigest = hash.digest("hex");
  if (actualSize !== expectedSize) throw new Error("ARTIFACT_CONTENT_SIZE_MISMATCH");
  if (actualDigest !== expectedDigest.toLowerCase()) throw new Error("ARTIFACT_SHA256_MISMATCH");
  return { actualSize, actualDigest };
}

async function readBoundedJson(req: Request) {
  const declaredLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(declaredLength) && declaredLength > 16384) throw Object.assign(new Error("REQUEST_BODY_TOO_LARGE"), { status: 413 });
  if (!req.body) throw Object.assign(new Error("EMPTY_REQUEST_BODY"), { status: 400 });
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
        throw Object.assign(new Error("REQUEST_BODY_TOO_LARGE"), { status: 413 });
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
    const body = JSON.parse(new TextDecoder().decode(bytes));
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("INVALID_JSON_OBJECT");
    return body;
  } catch {
    throw Object.assign(new Error("INVALID_JSON_BODY"), { status: 400 });
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  try {
    if (!(req.headers.get("content-type") || "").toLowerCase().includes("application/json")) return json({ error: "JSON_REQUIRED" }, 415);
    const bearer = req.headers.get("authorization") || "";
    const token = bearer.replace(/^Bearer\s+/i, "");
    if (!token || token === bearer) return json({ error: "MISSING_GITHUB_OIDC_TOKEN" }, 401);
    const claims = await verifyGitHubOidc(token);
    const body = await readBoundedJson(req);
    const taskId = String(body.task_id || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(taskId)) return json({ error: "INVALID_TASK_ID" }, 400);

    if (body.action === "claim") {
      const { data: task, error } = await supabase.from("store_merchant_build_tasks")
        .select("id,merchant_id,product_id,source_storage_path,source_file_name,project_type,status,expires_at")
        .eq("id", taskId).eq("status", "queued").gt("expires_at", new Date().toISOString()).maybeSingle();
      if (error) throw error;
      if (!task) return json({ error: "TASK_NOT_AVAILABLE" }, 404);
      const { data: merchant, error: merchantError } = await supabase.from("store_merchants")
        .select("id,status,server_enabled,server_expires_at").eq("id", task.merchant_id).maybeSingle();
      if (merchantError) throw merchantError;
      if (!merchant || merchant.status !== "approved" || !merchant.server_enabled ||
          !merchant.server_expires_at || new Date(merchant.server_expires_at).getTime() <= Date.now()) {
        return json({ error: "MERCHANT_NOT_ELIGIBLE" }, 409);
      }
      const { data: product, error: productError } = await supabase.from("store_merchant_custom_products")
        .select("product_id,source_storage_path,source_file_name,source_analysis_status,source_project_type,authorization_mode,source_adapter_status,active")
        .eq("merchant_id", task.merchant_id).eq("product_id", task.product_id).maybeSingle();
      if (productError) throw productError;
      if (!product || !product.active || task.project_type !== "javascript_node" ||
          product.source_storage_path !== task.source_storage_path ||
          product.source_analysis_status !== "completed" ||
          product.source_project_type !== "javascript_node" ||
          product.authorization_mode !== "needs_central_integration" ||
          product.source_adapter_status !== "candidate") {
        return json({ error: "SOURCE_PRODUCT_STATE_CHANGED" }, 409);
      }
      const { data: claimed, error: claimError } = await supabase.from("store_merchant_build_tasks")
        .update({
          status: "claimed",
          github_run_id: String(claims.run_id),
          github_run_attempt: String(claims.run_attempt),
          claim_expires_at: new Date(Date.now() + 90 * 60 * 1000).toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq("id", taskId).eq("status", "queued").select("id").maybeSingle();
      if (claimError) throw claimError;
      if (!claimed) return json({ error: "TASK_ALREADY_CLAIMED" }, 409);
      const { data: signed, error: signedError } = await supabase.storage.from("store-project-files").createSignedUrl(task.source_storage_path, 3600);
      if (signedError) {
        await supabase.from("store_merchant_build_tasks").update({ status: "failed", error_code: "SOURCE_SIGN_URL_FAILED", updated_at: new Date().toISOString() }).eq("id", taskId);
        throw signedError;
      }
      const artifactPath = `merchant-build-artifacts/${task.merchant_id}/${task.product_id}/${task.id}.tar.gz`;
      const { data: artifactSigned, error: artifactSignError } = await supabase.storage.from("store-project-files").createSignedUploadUrl(artifactPath);
      if (artifactSignError) {
        await supabase.from("store_merchant_build_tasks").update({ status: "failed", error_code: "ARTIFACT_SIGN_URL_FAILED", updated_at: new Date().toISOString() }).eq("id", taskId);
        throw artifactSignError;
      }
      return json({
        task_id: task.id,
        source_url: new URL(signed.signedUrl, SUPABASE_URL).toString(),
        source_file_name: task.source_file_name,
        project_type: task.project_type,
        run_id: String(claims.run_id),
        artifact_upload_url: new URL(artifactSigned.signedUrl, SUPABASE_URL).toString(),
        artifact_storage_path: artifactPath
      });
    }

    if (body.action === "complete") {
      const result = String(body.result || "");
      const digest = String(body.artifact_sha256 || "");
      const size = Number(body.artifact_size_bytes || 0);
      if (!["succeeded_quarantined", "failed"].includes(result)) return json({ error: "INVALID_RESULT" }, 400);
      if (result === "succeeded_quarantined" && (!/^[a-f0-9]{64}$/i.test(digest) || !Number.isSafeInteger(size) || size < 1 || size > 200 * 1024 * 1024)) return json({ error: "INVALID_ARTIFACT_METADATA" }, 400);
      const update: Record<string, unknown> = {
        status: result,
        artifact_sha256: result === "succeeded_quarantined" ? digest.toLowerCase() : null,
        artifact_size_bytes: result === "succeeded_quarantined" ? size : null,
        build_log_summary: String(body.summary || "").slice(0, 500),
        error_code: result === "failed" ? String(body.error_code || "BUILD_FAILED").slice(0, 80) : null,
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      const { data: taskForArtifact, error: taskLookupError } = await supabase.from("store_merchant_build_tasks")
        .select("id,merchant_id,product_id").eq("id", taskId).eq("status", "claimed")
        .eq("github_run_id", String(claims.run_id)).eq("github_run_attempt", String(claims.run_attempt))
        .gt("claim_expires_at", new Date().toISOString()).maybeSingle();
      if (taskLookupError) throw taskLookupError;
      if (!taskForArtifact) return json({ error: "TASK_CLAIM_MISMATCH_OR_EXPIRED" }, 409);
      let artifactPath: string | null = null;
      let verifiedAt: string | null = null;
      if (result === "succeeded_quarantined") {
        artifactPath = String(body.artifact_storage_path || "");
        const expectedPath = `merchant-build-artifacts/${taskForArtifact.merchant_id}/${taskForArtifact.product_id}/${taskId}.tar.gz`;
        if (artifactPath !== expectedPath) return json({ error: "ARTIFACT_PATH_MISMATCH" }, 400);
        const folder = artifactPath.slice(0, artifactPath.lastIndexOf("/"));
        const fileName = artifactPath.slice(artifactPath.lastIndexOf("/") + 1);
        const { data: objects, error: objectError } = await supabase.storage.from("store-project-files")
          .list(folder, { limit: 20, search: fileName });
        if (objectError) throw objectError;
        const uploadedObject = (objects || []).find((item: any) => item.name === fileName);
        if (!uploadedObject || Number(uploadedObject.metadata?.size || 0) !== size) {
          return json({ error: "ARTIFACT_NOT_FOUND_OR_SIZE_MISMATCH" }, 409);
        }
        const verified = await verifyStoredArtifact(artifactPath, size, digest);
        verifiedAt = new Date().toISOString();
        update.artifact_sha256 = verified.actualDigest;
        update.artifact_size_bytes = verified.actualSize;
      }
      update.artifact_storage_path = artifactPath;
      update.artifact_content_type = result === "succeeded_quarantined" ? "application/gzip" : null;
      update.artifact_uploaded_at = result === "succeeded_quarantined" ? new Date().toISOString() : null;
      update.artifact_verified_at = verifiedAt;
      const { error: productUpdateError } = await supabase.from("store_merchant_custom_products")
        .update({
          source_build_status: result === "succeeded_quarantined" ? "quarantined" : "failed",
          source_artifact_path: result === "succeeded_quarantined" ? artifactPath : null,
          source_artifact_sha256: result === "succeeded_quarantined" ? digest.toLowerCase() : null,
          source_artifact_size: result === "succeeded_quarantined" ? size : null,
          source_artifact_created_at: result === "succeeded_quarantined" ? new Date().toISOString() : null,
          source_analysis_note: result === "succeeded_quarantined"
            ? "Node.js 隔离构建产物已回传私有隔离存储；服务端已对私有对象流式复核 SHA-256 与实际大小。产物仍隔离，尚未完成授权 SDK 适配、运行验收或公开发布。"
            : "Node.js 隔离构建失败；原始源码仍保存在私有存储，未修改商品运行文件。"
        })
        .eq("merchant_id", taskForArtifact.merchant_id).eq("product_id", taskForArtifact.product_id);
      if (productUpdateError) throw productUpdateError;
      const { data: updated, error } = await supabase.from("store_merchant_build_tasks").update(update)
        .eq("id", taskId).eq("status", "claimed").eq("github_run_id", String(claims.run_id))
        .eq("github_run_attempt", String(claims.run_attempt)).gt("claim_expires_at", new Date().toISOString())
        .select("id,status,merchant_id,product_id").maybeSingle();
      if (error) throw error;
      if (!updated) return json({ error: "TASK_CLAIM_MISMATCH_OR_EXPIRED" }, 409);
      return json({ success: true, task_id: updated.id, status: updated.status, note: "构建记录已回写；服务端已重新计算私有产物 SHA-256，产物仍处于隔离区，未发布，商品购买仍保持关闭。" });
    }
    return json({ error: "UNKNOWN_ACTION" }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "INTERNAL_ERROR";
    const explicitStatus = Number((error as any)?.status || 0);
    const status = explicitStatus === 400 || explicitStatus === 413 ? explicitStatus :
      message.startsWith("INVALID_") || message.startsWith("UNTRUSTED_") || message.startsWith("EXPIRED_") ? 401 : 500;
    return json({ error: message }, status);
  }
});
