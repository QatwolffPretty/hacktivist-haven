# Database migrations

`20261217134912_identity_and_catalogue.sql` was generated with Supabase CLI v3.7.0 migration new; defines profiles, roles, programmes and membership plans. Integer sen avoids floating-point price storage. Initial monthly/trial prices are inactive until publication is approved. Adult trial is RM50 per master blueprint, not RM48 from visual reference. The one-time RM49 reference, guardian relationships, admin catalogue edits and historical billing are deferred.

The migration expects an empty, isolated HH database. It intentionally fails on conflicting existing objects; it does not backfill old accounts. No hosted migration was applied. When HH dev is active: inspect schema and migration history first; reconcile any previous manually-run SQL; review and apply migration in isolated QA; test real Supabase Auth, RLS through API for all roles, assess advisors, generate TypeScript DB types, then enable the catalogue if approved. Never target KD HerStacks or The GulungGulung.

Local embedded PostgreSQL tests use a synthetic auth.users table and auth.uid function, not actual Supabase Auth. The package is a development test dependency only, not a second application database.

## Batch 8A
`20261224165848_learning_classes_sessions.sql` depends on identity and administrator catalogue migrations. Created using Supabase CLI 3.7.0. Adds private classes and sessions with explicit grants/RLS, no seeds. Validate on disposable local DB only; real Data API verification and hosted migration history reconciliation remain release gates.

## Batch 8B
`20261224175150_approved_onboarding_and_enrolments.sql` generated with CLI 3.7.0, depends on all prior migrations. Adds learning_invitations, learner_admissions, enrolments and manual_enrolment_allowed (default false). No production data migration, no seeds. Actual Supabase API and remote migration history remain unverified; do not apply to hosted database.

## Batch 8C
\`20261225030222_attendance_and_learning_progress.sql\` generated with CLI 3.7.0, depends on Batch 8B and earlier migrations. Adds composite session/class FK target, attendance and append-only attendance audit, progress revisions, a security-invoker latest view, and staff-authorized roster and recording RPCs. All new data tables enable RLS, authenticated has SELECT only; RPCs perform role/ownership and revision checks. No real data or seed inserts. Run in disposable QA first.

## Batch 8D
`20261225061733_programme_drafts.sql` extends the core catalogue with explicit audience and optional draft dates, actor and timestamp. Existing core rows are backfilled without altering prices. Special programmes are inactive and Adult-only until a separately reviewed publication/entitlement migration. Atomic Super Admin-only draft RPC inserts programme and monthly plan together. No new public or direct write grant. Embedded PostgreSQL QA is not a hosted migration approval. Reconcile the schema before any actual database write; generated Supabase types and real provider RLS acceptance remain pending.

### Batch 8E dev migration reconciliation
See BATCH8E_BREAKING_BARRIERS_COHORTS.md for hosted dev migration IDs and local versions. Do not blindly reapply already-applied migrations. Production has not been migrated.

## Batch 9B — QA-only DuitNow
`20261225115944_qa_duitnow_invoices.sql`: private QR and receipt buckets, immutable monthly invoice snapshots, receipt history, guarded transactional RPCs and RLS. Applied to hosted HH-dev using the management connector; no QA rows or real payment data inserted. Provider migration history uses its own timestamp; reconcile before future CLI pushes. Do not apply it to production. See PAYMENT_LIFECYCLE.md.

## Batch 9C-A — class and student management
`20261225124404_class_management_qa.sql` adds schedule revisions, cancellation markers, an RLS-protected audit table, guarded Super Admin edit RPCs, active-session overlap prevention and planned-capacity checks. The original session uniqueness constraint is transactionally replaced by an active-only unique index so cancelled history can remain while replacement sessions use the same time. Applied to existing HH-dev on 25 December 2026 (hosted migration version `20261225124853`); pre/post verification retained 4 classes and 2 sessions, no cancelled sessions and no audit mutations. Do not reapply blindly or apply to production.

## Batch 9C-B — QA membership terms
`20261225141500_qa_membership_fulfilment.sql` adds read-only QA membership terms, a security-invoker status view, a private transactional paid-invoice trigger and two restricted class/session SELECT policies. No seed data. Rejects existing paid invoices to avoid silent backfill; do not apply to production. Applied to HH-dev via management connector (hosted version `20261225141800`); pre/post verification retained 4 classes and 2 sessions, with no invoices or membership rows. Reconcile versions before using the CLI. Review PAYMENT_LIFECYCLE.md for time boundaries and restrictions.

### 20261226004749_manual_payment_reconciliation.sql
Adds the private default-off reconciliation control, immutable monthly payment snapshot ledger, protected record/void/history procedures, independent paid schedule policies, and suppression of QA schedule entitlements when live reconciliation is enabled. No real payment rows or accounts are seeded. Hosted activation is a separate release action, not a migration side effect.

## Batch 10 — Learning workspace
`20261226010115_learning_workspace.sql`: six RLS-enabled tables for class syllabus, PDF resources, class/module completion, audit, instructor-only notes and verified guardian relationships. Private PDF Storage bucket (3 MiB, PDF-only) with reservation-based INSERT and eligibility-based SELECT; no public URLs or raw mutation grants. Reuses existing attendance, progress and enrolment tables. Explicit paid Breaking Barriers enrolment checks active paid placement and capacity; historical enrolments do not bypass term expiry. Guardian linkage is Super Admin-only with separate verified accounts and documented offline consent/authority verification; revoked links lose summary access. Hosted HH-dev migration version `20261226010703`; live reconciliation gate remained false. No real learners or assets seeded.

- Batch 11: `20261226033116_cyber_lab_workspace.sql` adds six RLS tables (assignments, attempts, results, lab audit, runtime instances, runtime audit) and a locked private QA gate. All exposed writes via validated invoker RPC/private checked functions; runtime has no client writes. Fresh migration leaves gate false; enable only on verified disposable QA, never production or live reconciliation. No learner/test data seeded in HH-dev. See CYBER_LAB_RUNTIME_BOUNDARY.md.

## Batch 12 — assessments and certificates (2026-12-26)
`20261226034305_assessments_certificates.sql` adds six RLS-protected public tables, private answer keys and a locked QA gate. Applied to existing HH-dev only; enabled gate and signed-in verification after checking all six tables have RLS, no anonymous SELECT or raw authenticated writes. No real assessments, enrolments or certificates seeded. The migration defaults disabled; never enable against real commerce without release review.

## Batch 13 — events and CTF
`20261226035632_events_ctf.sql`: events, entry groups, registrations, challenges, audit, private flag digests/attempts/hints/solves and QA-only control. Applied to HH-dev; verified RLS/grants before enabling gate; no hosted fixtures. No production changes.

- Batch 14: `20261226063334_notifications_reporting.sql`, hosted HH-dev version `20261226063732`. Private default-off gate, two RLS tables, explicit grants, private trigger enqueue/authorized RPCs. Reporting aggregate RPC only. Gate enabled on verified HH-dev; no production or fixtures.

## Batch 15
20261226065214_release_security_hardening.sql conditionally revokes platform event-trigger function client EXECUTE; applied to existing HH-dev. Anon/authenticated privileges verified false and one event trigger retained. No data writes. Reconcile hosted migration version with repository before release; do not reset or push blindly.
