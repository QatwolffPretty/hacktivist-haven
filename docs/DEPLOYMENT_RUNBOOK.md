# Controlled launch and rollback — Batch 15

**No release approval yet.** See RELEASE_GATE.md. Branch hh/batch8-learning-qa is QA; main is production source. Merge may trigger Vercel automatically. The main-only commit f353115 adds the old local QA workflow; reconcile it without re-enabling paid CI. No new Supabase project or paid plan has been approved.

## Preflight
1. Confirm hosting terms permit paid education (Vercel Hobby is non-commercial: https://vercel.com/legal/terms). Do not upgrade without owner approval.
2. Freeze merges. Record current production commit, deployment ID, verified DB project reference, schema versions, and DNS records. Export encrypted database and private Storage object backups into restricted off-repo storage; test restore into disposable local Supabase. Never restore over the hosted original. Reconcile hosted migration names/versions against Git. No db reset or blind migration push to hosted.
3. Existing hosted HH-dev is not yet designated production. If owner chooses to promote it, disconnect Preview from that database first, lock QA gates, remove only verified synthetic records with separate approval, and use local isolated Supabase for future QA. Do not copy live student records. Do not enable learning/commerce gates by merely spoofing VERCEL_ENV; implement and verify explicit production permissions and gates.
4. Use local Supabase CLI + Docker on a trusted machine. Initialize configuration if absent, start local stack, apply fresh migrations, use local-only keys and HH_DISPOSABLE_QA=true for npm run test:auth:local. Run tests with synthetic users. Never link QA CLI to hosted data. Stop local stack when done. See QA_TEST_MATRIX.md.
5. Confirm role matrix, real Auth email/recovery, file access, rate limits, reconciliation, privacy policy and owner acceptance; rotate temporary admin password and enforce strong credentials. Configure SMTP and test genuine invitation with consenting owner; check provider limits before 80+ invitations. Verify security advisor, operational monitoring and rollback plan. No hosted fixture inserts.
6. Confirm build, checks, merge base/conflicts, approved final scope; create reviewed PR to main. Do not merge or deploy without explicit production approval after acceptance.

## Domain cutover (after readiness and approval)
- Vercel project Settings > Domains > Add Existing: hacktivisthaven.tech, optionally www.hacktivisthaven.tech (redirect www to apex).
- Hostinger hPanel > Domains > DNS/Nameservers > DNS records: enter exact A record for @ and exact CNAME for www supplied by Vercel. Keep MX/TXT and other unrelated records; do not change nameservers unless intentionally migrating all DNS. Resolve only verified conflicts. Wait for valid configuration and HTTPS.
- Supabase Auth URL Configuration: Site URL https://hacktivisthaven.tech; allow exact application callback URLs verified against code, not wildcard domains. In Vercel production set HH_AUTH_SITE_URL=https://hacktivisthaven.tech, correct project URL and publishable key, strong server-only recovery secret. Keep HH_AUTH_LOCAL_QA=false and QA billing disabled. Enable only separately approved production features. Set live catalogue only after verifying price data. Preview uses isolated credentials or disables auth; never production secrets.
- Redeploy after environment changes. Test login, logout, fresh reset link, registration email, admin/tutor/student/guardian appropriate route, catalogue, session timezone, private files and disabled feature gates. Link to new domain only after acceptance. Existing sessions may require signing in again.
- Official guides: https://vercel.com/docs/domains/working-with-domains/add-a-domain ; https://supabase.com/docs/guides/auth/redirect-urls ; https://supabase.com/docs/guides/platform/backups.

## Operations and rollback
- GET /api/health verifies app liveness only; monitor database connectivity and Auth separately. Inspect sanitized Vercel/Supabase logs; do not log secrets, personal data or receipt contents.
- On critical defects: close enrollment/payment gates; revert to recorded known-good deployment through Vercel; restore prior DNS only if necessary. Never roll back SQL by discarding new student/payment records; use reviewed forward fixes. Restore encrypted backups to an isolated instance first, reconcile data and obtain owner approval before recovery.
- No actual hosted backup, restoration, domain cutover, monitoring service, email delivery or production deployment has been verified in Batch 15.
