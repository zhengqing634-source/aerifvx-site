import test from "node:test";
import assert from "node:assert/strict";
import { validateProductLicense } from "../index.js";

const validKey = "A".repeat(32);

test("rejects missing product before network access", async () => {
  let called = false;
  const result = await validateProductLicense({ productId: "", licenseKey: validKey, fetchImpl: async () => { called = true; } });
  assert.equal(result.valid, false);
  assert.equal(result.code, "PRODUCT_REQUIRED");
  assert.equal(called, false);
});

test("rejects malformed license keys before network access", async () => {
  let called = false;
  const result = await validateProductLicense({ productId: "m_123", licenseKey: "not-a-key", fetchImpl: async () => { called = true; } });
  assert.equal(result.valid, false);
  assert.equal(result.code, "LICENSE_FORMAT_INVALID");
  assert.equal(called, false);
});

test("accepts only a successful LICENSE_VALID gateway response", async () => {
  let request;
  const result = await validateProductLicense({
    productId: "m_123",
    licenseKey: validKey,
    fetchImpl: async (url, init) => {
      request = { url, init };
      return new Response(JSON.stringify({
        valid: true, code: "LICENSE_VALID", message: "ok",
        license: { id: "lic_1", product_id: "m_123", expires_at: "2030-01-01T00:00:00Z" }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  assert.equal(result.valid, true);
  assert.equal(result.code, "LICENSE_VALID");
  assert.equal(request.init.method, "POST");
  assert.equal(JSON.parse(request.init.body).product_id, "m_123");
  assert.equal(JSON.parse(request.init.body).license_key, validKey);
});

test("fails closed when gateway rejects the license", async () => {
  const result = await validateProductLicense({
    productId: "m_123", licenseKey: validKey,
    fetchImpl: async () => new Response(JSON.stringify({ valid: false, code: "LICENSE_REVOKED", message: "revoked" }), { status: 403 })
  });
  assert.equal(result.valid, false);
  assert.equal(result.code, "LICENSE_REVOKED");
});

test("fails closed when gateway is unavailable", async () => {
  const result = await validateProductLicense({
    productId: "m_123", licenseKey: validKey,
    fetchImpl: async () => { throw new Error("offline"); }
  });
  assert.equal(result.valid, false);
  assert.equal(result.code, "GATEWAY_UNAVAILABLE");
});

test("fails closed on timeout", async () => {
  const result = await validateProductLicense({
    productId: "m_123", licenseKey: validKey, timeoutMs: 1000,
    fetchImpl: (_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    })
  });
  assert.equal(result.valid, false);
  assert.equal(result.code, "GATEWAY_TIMEOUT");
});
