# @aerifvx/license-sdk (reference package)

This is a small reference client for the existing AeRifvX `activation-gateway` action `validate_product_license`.

## What it does

- Sends a product ID and customer-entered license key to the central gateway.
- Accepts a license only when HTTP succeeds and the gateway returns `valid: true` with `LICENSE_VALID`.
- Fails closed on malformed input, network failure, invalid responses, and timeout.
- Does not persist, cache, or log license keys.

## Example

Copy the package into a supported Node.js project or bundle its source into the application:

```js
import { validateProductLicense } from "./aerifvx-license-sdk/index.js";

const result = await validateProductLicense({
  productId: "m_your_product_id",
  licenseKey: customerEnteredKey
});

if (!result.valid) {
  // Keep protected features locked. Never treat offline as valid.
  showLicenseError(result.message);
} else {
  unlockLicensedFeaturesUntil(result.license.expires_at);
}
```

## Important integration requirements

- Replace the example product ID with the exact AeRifvX product ID assigned to the merchant item.
- Call validation before enabling protected features; do not merely show a “verified” badge.
- Revalidate after a bounded session interval and on expiry-sensitive operations.
- Do not put a merchant/project secret in browser JavaScript.
- Do not store the license key in localStorage, URLs, analytics, logs, or crash reports.
- This SDK is a reference client only. It does not alter an application automatically, protect a server API by itself, or prevent a modified client from bypassing client-side checks.
- A production adapter still needs application-specific enforcement, tamper-resistant server-side checks where possible, integration tests, and review before `source_adapter_status` may become `integrated`.

## Test

```bash
npm test
```
