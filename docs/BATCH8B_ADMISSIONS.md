# Batch 8B — learning admissions and explicitly manual adult enrolment

QA only. No hosted changes or additional service. Existing Batch 8A snapshot preserved in ../hh-batch8.

## Flow
1. Super Admin verifies adult eligibility outside the app and approves a normalized email with role STUDENT or INSTRUCTOR. Approval expires after seven days; revoke an expired/unclaimed approval before reissuing.
2. Share the existing registration/login URL privately. Recipient creates their own password via Supabase Auth (or signs in to an existing account), verifies email, then chooses the type of access under Learning admissions. The app does not send an invitation email, create an Auth user through a privileged API, or guarantee delivery. The Auth provider must have email confirmations enabled; do not rely on autoconfirm. Adult registration and email confirmation are unchanged from Batch 7.
3. Claim is an authenticated RPC. Protected private-schema function reads actual verified email, profile status, current issuer's active Super Admin role, checks unclaimed/unrevoked/unexpired approval, locks the approval, consumes it, adds only STUDENT or INSTRUCTOR and records learner admission when appropriate. An instructor may retain the pre-existing STUDENT role but has no learner admission merely from a tutor invitation. Replayed claims fail.
4. Admin/Super Admin creates an Adult class explicitly marked manual unpaid access. Existing classes remain ineligible. Assign an approved active adult learner; an allocation trigger derives seat number from available bounded slots under class row lock. Unique class/student and class/seat constraints fail closed, including stale-snapshot seat collisions. No updates/deletes, cancellation, or paid entitlement fulfilment.
5. Student sees only enrolled classes/sessions (verified active student with approved admission). Tutor only sees assigned class records and corresponding enrolment UUIDs; no unrelated records or guardian access. Staff creation timestamps and actor IDs derived by DB, not browser.

## Scope and controls
- Email approval is **not** invitation-only Auth signup: uninvited adults can still have a basic STUDENT account when public signup enabled, but have no learning admission or enrolment. Only approved adults; do not onboard minors until guardian model is done. Staff must verify adults manually; no age verification/identity provider yet.
- The public registration flag, `HH_ENABLE_AUTH`, `HH_ENABLE_LEARNING`, and new `HH_ENABLE_ONBOARDING` remain off by default. For QA enable features in disposable process only. Application flag is not a substitute for database RLS.
- No service role/secret or automated email sending; do not use this as a paid membership access grant. Women in Cybersecurity 2027 participation/payment still requires programme-specific policy and payment entitlement implementation.
- Private-schema security definer functions perform necessary protected Auth, role, approval and seat lookups. Only explicitly granted invoker public RPCs, no public definer. All new tables use RLS and explicit grants. Approval email visible only to Super Admin; Admin accesses admitted learner UUIDs but no approval emails. Append-only approval history except controlled claim/revocation.
- Direct SQL embedded tests include capacity, duplicate, multi-row rollback; true separate-connection concurrency, API-level grants, real Supabase confirmation, email deliverability, Auth provider rate limits, staff MFA and advisors remain release gates. Generated Supabase types are provisional hand additions. No general invite email/SMTP or staff role revocation UX; revoke unclaimed invite only, not claimed role. No IT Student verification/Kids/guardian, enrolment cancellation, attendance, or paid access.

## Changed files
- Migration `supabase/migrations/20261224175150_approved_onboarding_and_enrolments.sql`
- `src/lib/onboarding/{config,policy}.ts`, `src/app/dashboard/[role]/admissions/{page,actions}.tsx/ts`
- Classes page/actions and dashboard navigation; provisional database types, disabled-by-default env flag, package scripts.
- Embedded schema and policy tests; local-only synthetic HTTP fixture and Playwright auth test/config.
