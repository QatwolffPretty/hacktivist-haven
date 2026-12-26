# Stripe Live — setup and release gate (26 December 2026 MYT)

Stripe account: Nexaris Research Solutions, live mode. Owner approved both monthly self-payment and monthly auto-renewal, and stated SST is not collected. This is not a tax-status determination. No tax automation enabled. Seven live Products and eleven active MYR Prices were created and re-read from Stripe; no customers, subscriptions, payment links, checkout sessions, charges or webhook endpoints were created.

| Product | Manual payment (one-time) | Auto-renewal (monthly) |
|---|---:|---:|
| Breaking Barriers 2027 | RM15 | RM15 |
| Adult membership | RM199 | RM199 |
| IT Student membership | RM129 | RM129 |
| Kids membership | RM99 | RM99 |
| Adult trial | RM70 | — |
| IT Student trial | RM29 | — |
| Kids trial | RM20 | — |

Provider references: src/lib/billing/stripe-policy.ts. Supabase read-only comparison confirmed all prices, including Adult trial RM70. Breaking Barriers plan is inactive in hosted DB; do not publish or bypass eligibility until acceptance. Starting-reference individual class price is not a Stripe fixed product.

Installed official stripe npm 23.4.0 (API 2026-12-16.endive), pinned with lockfile. Server-only read-only price verification compares currency, amount, product, live state, frequency and billing variant against an active authoritative database plan. Signature verification helper rejects non-live events, missing configuration and forged signatures. No route or action calls these helpers yet; no checkout button and no webhook endpoint exist. This is a foundation, not a working payment gateway.

## Required before accepting live money
- Finish production workspace migration and verify separated QA; backup and restore. No hosted schema/data written.
- Create production-only order, billing periods, Stripe customer/subscription mapping and event-id ledger with private writes and RLS read isolation. Reserve eligible order and exact DB price under a transaction BEFORE creating an idempotent Checkout Session. Do not take a duplicate manual payment for an active auto-renewal term; avoid overlapping terms. Verify placement, student verification, guardian relationships and paid product entitlements. Add admin/student history and controlled cancellation/portal.
- Stripe Checkout hosted mode payment for manual renewal and trials, subscription for explicit monthly consent. No payment method hardcoding. Create separate immutable price when DB price changes, update approved mapping, preserve old invoices. No auto tax until applicable registration independently verified.
- Verify raw-body Stripe signature and live account, fetch correct first-class resources, then validate amount/currency/line items, paid status and order ownership. Transactionally deduplicate event and provider payment/invoice IDs, grant only the purchased period/product. Handle checkout.session.completed, checkout.session.async_payment_succeeded/failed, invoice.paid, invoice.payment_failed, customer.subscription lifecycle, charge.refunded, charge.dispute.created and radar.early_fraud_warning.created; reconcile retries, out-of-order events and cancellation/refund, never grant access from success page.
- After endpoint is implemented and deployed, create its exact HTTPS endpoint in Stripe Workbench and store its signing secret in Hostinger protected server environment. Do not register a nonexistent endpoint.
- Use restricted live key (rk_live_) with least necessary permissions; initialize SDK server-side. Hostinger protected server config STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET; never NEXT_PUBLIC, source control or chat. No secret needed for present catalogue-only functions unless invoked.
- Validate tests with synthetic signed events and isolated disposable database without creating a Stripe sandbox or charging any customer. Owner-approved live smoke test only if needed; separate amount and consent. Keep purchase controls disabled until required tests, risk handling, restoration and PR acceptance pass.
