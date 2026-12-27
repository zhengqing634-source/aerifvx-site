# AeRifvX Production Security Review

Scope: website, Supabase Edge Functions, database access boundaries, Cloudflare Pages, and GitHub automation. This document distinguishes code controls from dashboard-only settings and runtime verification.

## Implemented or present in the inspected project

- Cloudflare Pages response headers include CSP, HSTS, frame protection, MIME sniffing protection, referrer policy, and restrictive permissions policy. The CSP response header is kept aligned with the existing document CSP and current required external origins.
- Auth endpoints use Cloudflare Turnstile or one-time CAPTCHA proofs; buyer and merchant flows also retain device binding and account lockout.
- Shared IP + endpoint throttling is added to developer admin login, merchant email OTP/recovery, merchant login, and buyer registration/login/recovery. Raw IPs and identities are not persisted by the new helper; keyed SHA-256 fingerprints are used.
- The existing database limiter applies a per-IP and per-endpoint minute window, records security events, supports temporary/permanent IP blocks, emergency mode, security overview, admin release, and event review.
- Store admin authenticates the bearer token with Supabase Auth and checks the configured developer administrator email before privileged actions. Merchant portal independently verifies the user token and merchant ownership.
- Merchant source archive inspection already rejects unsafe paths, symlinks, encrypted ZIP entries, ZIP64/multivolume archives, excessive entry counts, and excessive expanded size.
- Storefront/order/activation functions already include server-side ownership checks and/or rate limiting. The buyer order history path verifies the authenticated buyer account; guest order access uses a hashed guest token.
- PWA service worker safeguards exclude API/auth/payment/order/license/download/OTA responses from caching.
- GitHub CodeQL and weekly Dependabot are present. A dedicated npm audit and Gitleaks workflow is added in this change. GitHub's dependency-review action is not enabled because this repository's dependency graph is currently disabled; Dependabot and npm audit remain the active dependency checks.

## Database access boundary findings

A read-only inspection of pg_policies returned no policies for the public or private schemas. The application tables inspected have RLS enabled. This is a deny-by-default posture for direct browser roles; data access is mediated through server-side Edge Functions using privileged credentials. The Storage inspection found that payment proofs and project files are private buckets, while product images and merchant payment QR codes are public buckets with image-only MIME allowlists and 5 MB limits. Storage object policies restrict merchant uploads/deletes to the merchant's own folder and server-validated ownership. Do not add broad anon or authenticated policies to make a UI feature work. If direct client access is ever required, add table- and operation-specific policies after reviewing ownership columns and data sensitivity.

## Manual dashboard action still required

The connected Supabase project's security advisor reports leaked-password protection disabled. Enable it in Supabase Dashboard → Authentication → Settings / Password security (the exact menu label may vary), if the project plan supports it. This setting cannot be safely toggled through the available project tools in this workflow.

## Release gates

1. Apply the accompanying SQL migration before deploying the updated auth Edge Functions; the new event categories are validated by the database RPC.
2. Deploy the updated Edge Functions with the shared _shared/rateLimit.ts module included in each function bundle.
3. Run the project verification suite, GitHub Actions npm audit / Gitleaks workflow, CodeQL, and Supabase security/performance advisors.
4. Exercise successful and failed buyer, merchant, developer-admin, CAPTCHA, order, file-download, and security-review flows in staging.
5. Confirm Cloudflare Pages actually emits the expected response headers on both production domains.
6. Keep the APK frozen; this change is website/backend only.

## Important limitations

- A static code review cannot prove resistance to every SQL injection, XSS, CSRF, or IDOR variant. Those require endpoint-by-endpoint tests with authenticated and unauthenticated identities and malicious payloads.
- The HSTS policy remains at its existing one-year value without includeSubDomains or preload, because this project is hosted across shared platform domains.
- Automatic permanent IP blocks can affect shared networks. The existing admin release/review controls must remain available and be monitored.