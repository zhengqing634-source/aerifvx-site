# AeRifvX License Adapter

This adapter lets a product verify an AeRifvX-issued license against the central license service.

## Endpoint

`POST https://pgcveuohlpvygipzbqio.supabase.co/functions/v1/activation-gateway`

JSON body:

```json
{
  "action": "validate_product_license",
  "product_id": "YOUR_PRODUCT_ID",
  "license_key": "28_CHARACTER_LICENSE_KEY"
}
```

The product ID is shown in the product/order data. For merchant-created products it has the form `m_<uuid-without-dashes>`. It must match the product bound to the issued license.

The public publishable key is not a secret. Never put a Supabase service-role key, developer secret, merchant password, or private API credential in a desktop/mobile app.

## Browser / JavaScript

```js
import validateAeRifvXLicense from '/aerifvx-license-sdk.js';

const result = await validateAeRifvXLicense({
  productId: 'YOUR_PRODUCT_ID',
  licenseKey: input.value
});

if (result.valid) {
  // Continue into the product.
  console.log('License expires:', result.license.expires_at);
} else {
  // Keep the protected feature locked.
  alert(result.message);
}
```

## Direct fetch (Android Kotlin / Java / other clients)

Send the same JSON body with an HTTP POST request. Example Kotlin:

```kotlin
val body = """{
  "action":"validate_product_license",
  "product_id":"YOUR_PRODUCT_ID",
  "license_key":"YOUR_LICENSE_KEY"
}""".toRequestBody("application/json".toMediaType())

val request = Request.Builder()
  .url("https://pgcveuohlpvygipzbqio.supabase.co/functions/v1/activation-gateway")
  .addHeader("apikey", "sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG")
  .post(body)
  .build()

client.newCall(request).execute().use { response ->
  val json = JSONObject(response.body?.string().orEmpty())
  val valid = response.isSuccessful && json.optBoolean("valid", false)
  if (valid) {
    // Unlock licensed functionality.
  } else {
    // Keep licensed functionality locked.
  }
}
```

## Windows / .NET

```csharp
using System.Net.Http.Json;

var payload = new {
    action = "validate_product_license",
    product_id = "YOUR_PRODUCT_ID",
    license_key = licenseKey
};

using var request = new HttpRequestMessage(HttpMethod.Post,
    "https://pgcveuohlpvygipzbqio.supabase.co/functions/v1/activation-gateway");
request.Headers.Add("apikey", "sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG");
request.Content = JsonContent.Create(payload);

using var response = await httpClient.SendAsync(request);
var result = await response.Content.ReadFromJsonAsync<LicenseResult>();
if (response.IsSuccessStatusCode && result?.valid == true) {
    // Unlock licensed functionality.
} else {
    // Keep licensed functionality locked.
}
```

## Response

Successful:

```json
{
  "valid": true,
  "code": "LICENSE_VALID",
  "message": "AeRifvX 中央授权验证通过",
  "license": {
    "id": "license-record-id",
    "product_id": "YOUR_PRODUCT_ID",
    "game": "Product",
    "expires_at": "2030-01-01T00:00:00.000Z"
  }
}
```

Invalid, expired, revoked, or wrong-product keys return `valid: false` with a machine-readable `code` and a user-facing `message`.

## Important compatibility rules

- The service validates the AeRifvX license record and its product binding. It does not patch or rewrite APK, EXE, DLL, ZIP, RAR, or 7z binaries.
- An app must call the adapter before unlocking the protected feature. A standalone ZIP/installer cannot be made license-aware merely by uploading it.
- If the merchant's original app already has its own license system, leave that system intact. Its private key database/API must remain merchant-controlled; do not replace its keys with AeRifvX keys unless the merchant explicitly migrates it.
- A browser/mobile/desktop client can be modified by an end user. For high-value software, enforce authorization on a server-side API as well as in the client.
- Do not treat a successful upload as proof that a binary contains a license checker. Binary inspection cannot reliably infer arbitrary proprietary license logic.
- The current merchant order workflow issues an AeRifvX license only after payment review is approved. Personal QR-code payment is not automatically confirmed by this adapter.
