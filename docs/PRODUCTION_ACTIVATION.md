# Hostinger production activation candidate
Baseline GitHub main 207b183223b5a66c2e85b49cb172cec57918409f, 26 December 2026 MYT. Existing Hostinger installation/domain retained. **Do not activate or merge before acceptance.**

## Gap and scope
- Core profile, protected roles, pricing/audit, class/session scheduling, admissions, placement and attendance/progress are already implemented; real sign-up/approval, complete tutor and student workflows and real-provider isolation need acceptance.
- Advanced learning routes, PDFs, guardian links, lab assignments/evidence, assessments/certificates, events/CTF, in-app notifications, aggregates/CSV existed behind QA-only application guard. Candidate permits them only with explicit core/workspace flags and a signed-in check of the owner-controlled DB release mode. Existing route and RLS role checks unchanged. Individual DB gates remain mandatory. Labs are non-executing evidence activities; no actual isolated interactive runtime is implemented. Certificate verification is signed-in only. Email delivery, worker, complete analytics, full guardian billing and refund workflows remain incomplete.
- QA invoice/QR/payment receipt and QA memberships are not live commerce. They remain disabled in production, including direct RPCs, writes, Storage, reads, and entitlements. Manual ledger is historical reconciliation of actually received Breaking Barriers monthly fees; not a live checkout. Stripe and production receipt checkout/refunds/recurring payments not implemented by this candidate. No live payment or data writes performed.
- Existing hosted read-only check: 18 migrations, 0 tables without RLS, 0 QA invoices/memberships, 0 enrolments; manual reconciliation false. Individual lab, assessment, certificate-verification, event and reporting gates true. Existing SQL tied lab/assessment/event access to manual reconciliation being off; candidate permits verified production mode and live ledger to coexist. Candidate migration starts LOCKED. In QA, existing fixtures explicitly set mode QA. No automatic migration on production deployment.
- Security: private mode table grants revoked; protected functions remain role/RLS constrained; test payment SQL writes/RPCs and live entitlements explicitly separated. No new privileged server keys. Review hosted existing function definitions against migrations and inspect all prior QA records before release. Mode isn't a replacement for RLS, audit, storage validation, real-provider tests or backup/restore.
- Database generated type added provisionally for new RPC; regenerate after migration in isolated real provider. Supabase CLI unavailable/offline; versioned forward SQL candidate authored directly and tested in PGlite. No migration applied to hosted.

## Acceptance and rollout order
1. Verify secure encrypted backup of DB and private Storage and restore in isolated disposable Supabase; confirm correct main SHA, migration names, existing DB state, no test artefacts, and production-only credential boundaries. Do not reset hosted database.
2. Apply candidate migration ONLY after review/backup; it starts LOCKED, which blocks QA invoices and advanced production workspaces. Test against actual local Supabase Auth/Storage, five roles, signup and email, direct API, file access, and real manual reconciliation with synthetic fixtures. No production fixture records. Independent code and DB gates both required.
3. Once accepted, owner uses SQL Editor to set `hh_private.release_mode.mode='PRODUCTION'` for singleton. Confirm manual reconciliation separately with actual owner approval and audited records. Do not turn on QA mode for production. Existing individual gates reviewed and enabled only as accepted. No blanket grant.
4. Hostinger hPanel > Websites > hacktivisthaven.tech > Dashboard > Environment variables > Edit. Runtime configuration:
```dotenv
HH_DEPLOYMENT_ENV=production
HH_ENABLE_PRODUCTION_CORE=true
HH_ENABLE_AUTH=true
HH_ENABLE_PUBLIC_SIGNUP=true
HH_AUTH_LOCAL_QA=false
HH_AUTH_SITE_URL=https://www.hacktivisthaven.tech
HH_AUTH_RECOVERY_SECRET=<existing strong server-side secret>
HH_PRODUCTION_SUPABASE_URL=https://vdzjliydmnmzkxbsjnsg.supabase.co
NEXT_PUBLIC_SUPABASE_URL=https://vdzjliydmnmzkxbsjnsg.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<existing publishable key>
HH_ENABLE_LIVE_CATALOGUE=true
HH_ENABLE_ADMIN_MANAGEMENT=true
HH_ENABLE_LEARNING=true
HH_ENABLE_ONBOARDING=true
HH_ENABLE_TRACKING=true
HH_ENABLE_PROGRAMME_DRAFTS=true
HH_ENABLE_PRODUCTION_WORKSPACE=false
HH_ENABLE_QA_BILLING=false
HH_ENABLE_MANUAL_RECONCILIATION=false
```
Remove incompatible VERCEL_ENV if present; don't pretend production is preview. After all gates accepted set HH_ENABLE_PRODUCTION_WORKSPACE=true. Set HH_ENABLE_MANUAL_RECONCILIATION=true only after separate approval and database control enabled. Keep QA false. Existing secret retained, do not print it. Deploy exact approved main revision from Hostinger; NEXT_PUBLIC values require rebuild. Check Supabase Auth Site URL and exact redirect allowlist. Validate HTTPS and login, roles, signup, approved placement, official price, session calendar, PDF/receipt isolation, notifications and CSV. Do not open public launch until SMTP and real provider checks pass.
5. Rollback: disable HH_ENABLE_PRODUCTION_WORKSPACE; set release_mode LOCKED in an audited maintenance window only with owner approval; keep data. Revert application deployment if required, no destructive SQL rollback. LOCKED mode intentionally prevents verified manual ledger actions/schedule access. Plan affected learners before applying.

## Verified regression and residual blockers
27 unit, 39 PGlite schema, 13 public browser and 39 synthetic Auth browser tests passed (118 total). Lint, typecheck and production build passed. Initial build failed on a dependency symlink outside the Turbopack root, fixed by making a local dependency copy. Browser live homepage/login observation only: monthly catalogue RM199/RM129/RM99, Adult trial RM70 versus initial blueprint RM50 (confirm intended price, no overwrite), registration link available; classes not publicly listed and checkout disabled. 80+ real concurrent sessions, actual signup and email delivery, native RLS/Storage HTTP, restoration, production payments and isolated runtime remain unverified. No release approval inferred from local tests. The GitHub branch exists but write connector returns 403.
