# AeRifvX Supabase backend

This folder tracks the currently deployed Edge Function source for the AeRifvX store backend.

## Functions

- `create-store-order`: developer-store guest orders, payment-reference submission, order lookup, secure cancellation and signed downloads.
- `merchant-portal`: merchant registration, account-scoped management, store listing, maintenance status, source scanning and private build-task creation.
- `merchant-storefront`: public merchant-store orders, payment-reference submission, secure cancellation, lookup and signed downloads.
- `store-admin`: administrator-only order review, license delivery/revocation, merchant review, file management and maintenance review.
- `activation-gateway`: product-license validation and project-key validation with server-side rate limiting.
- `merchant-build-bridge`: GitHub OIDC validation and integrity verification for quarantined build artifacts.

## Deployment

Project reference: `pgcveuohlpvygipzbqio`.

Deploy an individual function with the Supabase CLI:

```sh
supabase functions deploy create-store-order --project-ref pgcveuohlpvygipzbqio
```

Repeat for the other function names. Configure service-role credentials only in Supabase's server-side environment; never commit them to this repository.

The `verify_jwt` settings are recorded in `config.toml`. Functions with JWT verification disabled perform their own authentication or guest-token / GitHub OIDC checks. `store-admin` additionally checks the configured administrator identity.

## Database

The hosted project currently has its production schema and migrations applied. The repository does not yet contain the original SQL migration history. The applied migration version list is available from the Supabase project. Do not reset or recreate production tables from a guessed schema; export and review the original migration SQL before attempting a fresh database bootstrap.

## Build worker

The private source-build pilot is maintained on branch `worker/merchant-source-build`. Its current pipeline validates and builds supported Node.js source projects in an isolated runner, scans output, and stores build artifacts in quarantine. It does not yet inject the central authorization SDK into arbitrary source projects or automatically publish the resulting artifact.
