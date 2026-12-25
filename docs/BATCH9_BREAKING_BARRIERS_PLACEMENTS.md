# Batch 9 — Breaking Barriers group planning (QA)

## Scope
- Calendar: every dated session displays a red, labelled chip inside its date cell, even at mobile widths. Short cohort labels and session titles may truncate; the selected-day agenda provides full titles and MYT times. Unscheduled cohorts are listed separately; no invented dates or placeholder sessions.
- Super Admin → Learning admissions: existing email approval and verified self-claim; assign an eligible learner to one Breaking Barriers cohort and move with expected-revision checks. Admin reads planning rows; only Super Admin mutates and sees audit history through authorized database access. Learner can read only their own group label and preferred window, no roster or protected schedule.
- Placement is NOT enrolment, payment verification, membership, eligibility or seat reservation. No attendee accounts or private data created by this migration. No access to course content, attendance, or tutor roster until proper enrolment/entitlement workflow.

## Design
The migration creates two RLS-protected tables: current placement (one per adult learner) and append-only revision history (actor, old/new class and timestamp). Public RPCs are invoker wrappers around narrow private security-definer functions. Protected Auth identity, learner approval, eligible cohort, row lock, expected revision and unique key enforce scope and race resistance. Direct INSERT/UPDATE/DELETE are denied. Students have an isolated no-argument own-placement RPC. No new dependencies.

## Verification
- Supabase CLI 3.7.0 generated local version 20261225075800.
- Fresh embedded PostgreSQL migration chain: 36/36 tests, including verified placement, replay/no-op, move, unauthorized roles, direct DML denial, own-only projection and no enrolment.
- Unit 22/22; lint, typecheck, Next.js build pass. Browser: two synthetic-provider tests pass (mobile event text and Super Admin placement/move + learner visibility). No actual learner assignment.
- Development migration applied only to the approved HH project. Reconcile the hosted migration history before any CLI push. Production migration/release, actual Auth/role browser acceptance and full e2e regression are not complete. No paid infrastructure added.
- Next: verified paid invoice and DuitNow/Stripe workflow before converting placements into actual entitlements/enrolments. Tutor roster/attendance remains for actually enrolled students. Private syllabus/resources and certificate/assessment features are pending.

Hosted dev migration version: `20261225080205`. Read-back: 4 cohort rows, 0 dated sessions, 0 placements, RLS enabled. Migration filename is the locally generated version; do not reapply. Existing advisor warnings: executable `public.rls_auto_enable()` and leaked password protection disabled.
