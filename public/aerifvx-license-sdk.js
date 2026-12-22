const AERIFVX_LICENSE_ENDPOINT = 'https://pgcveuohlpvygipzbqio.supabase.co/functions/v1/activation-gateway';
const AERIFVX_PUBLIC_KEY = 'sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG';

/**
 * Verify an AeRifvX license key for one product.
 * This SDK contains only the public publishable key; never place a service-role key in client code.
 * @param {{ productId: string, licenseKey: string, signal?: AbortSignal }} options
 * @returns {Promise<{valid: boolean, code: string, message: string, license?: object}>}
 */
export async function validateAeRifvXLicense({ productId, licenseKey, signal } = {}) {
  if (typeof productId !== 'string' || !productId.trim()) throw new TypeError('productId is required');
  if (typeof licenseKey !== 'string' || !/^[A-Fa-f0-9]{20,80}$/.test(licenseKey.trim())) {
    throw new TypeError('licenseKey format is invalid');
  }
  const response = await fetch(AERIFVX_LICENSE_ENDPOINT, {
    method: 'POST',
    headers: { apikey: AERIFVX_PUBLIC_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'validate_product_license',
      product_id: productId.trim(),
      license_key: licenseKey.trim().toUpperCase()
    }),
    signal
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok && typeof data.valid !== 'boolean') {
    throw new Error(data.message || data.error || 'AeRifvX license service is unavailable');
  }
  return data;
}

export default validateAeRifvXLicense;
