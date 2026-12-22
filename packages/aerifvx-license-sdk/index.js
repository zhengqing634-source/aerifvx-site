const DEFAULT_ENDPOINT = "https://pgcveuohlpvygipzbqio.supabase.co/functions/v1/activation-gateway";
const LICENSE_KEY_PATTERN = /^[A-F0-9]{20,80}$/;

export async function validateProductLicense(options = {}) {
  const productId = String(options.productId || "").trim();
  const licenseKey = String(options.licenseKey || "").trim().toUpperCase();
  const endpoint = String(options.endpoint || DEFAULT_ENDPOINT).trim();
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const timeoutMs = Number.isFinite(options.timeoutMs) ? Math.min(Math.max(options.timeoutMs, 1000), 30000) : 8000;

  if (!productId || productId.length > 100) {
    return { valid: false, code: "PRODUCT_REQUIRED", message: "缺少有效商品编号" };
  }
  if (!LICENSE_KEY_PATTERN.test(licenseKey)) {
    return { valid: false, code: "LICENSE_FORMAT_INVALID", message: "授权密钥格式无效" };
  }
  if (!/^https:\/\//i.test(endpoint) || typeof fetchImpl !== "function") {
    return { valid: false, code: "SDK_CONFIGURATION_INVALID", message: "授权服务配置无效" };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", "accept": "application/json" },
      body: JSON.stringify({
        action: "validate_product_license",
        product_id: productId,
        license_key: licenseKey
      }),
      signal: controller.signal
    });
    const payload = await response.json().catch(() => null);
    if (!payload || typeof payload !== "object") {
      return { valid: false, code: "INVALID_GATEWAY_RESPONSE", message: "授权服务返回了无效响应" };
    }
    const valid = response.ok && payload.valid === true && payload.code === "LICENSE_VALID";
    return {
      valid,
      code: String(payload.code || (response.ok ? "INVALID_GATEWAY_RESPONSE" : "GATEWAY_REJECTED")),
      message: String(payload.message || (valid ? "AeRifvX 授权验证通过" : "授权验证未通过")),
      ...(valid && payload.license ? { license: payload.license } : {})
    };
  } catch (error) {
    return {
      valid: false,
      code: controller.signal.aborted ? "GATEWAY_TIMEOUT" : "GATEWAY_UNAVAILABLE",
      message: controller.signal.aborted ? "授权验证超时，请联网后重试" : "暂时无法连接 AeRifvX 授权服务"
    };
  } finally {
    clearTimeout(timeout);
  }
}

export { DEFAULT_ENDPOINT };
