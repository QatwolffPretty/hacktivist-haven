# Batch 8A — learning schedule (QA candidate)

Base: public GitHub QA branch hh/phase2-auth-qa at d876b2bc60d03dbf75ff4bf35804f4713add1689. Local automatic deployment is not used. No additional hosted project or production credentials.

## Implemented
- Private classes with programme, title, one verified active instructor, capacity (1–500), creator and creation timestamp.
- Sessions belonging to a class, ordered start/end instants, UTC storage and Malaysia-time inputs/display. Unique class/start combination and positive duration.
- Admin and Super Admin create/list, instructor reads own assigned records, student/guardian/anon denied. No client update/delete. Verified identity checks in trusted private-schema functions; insert column grants block forged actor/id/timestamp.
- Server actions validate payloads, verify identity and role via existing cookie-bound Supabase client, and redirect to safe status messages. Server Component lists actual rows with 25 class rows per page, capped lists of sessions/tutors, empty/error states.
- `HH_ENABLE_LEARNING=false` by default: gate the route and its actions. This is a UI/application gate, not a replacement for DB RLS.
- No hardcoded demo data in application code. Synthetic fixtures only in test files. Generated TypeScript types are provisional hand additions; regenerate from real isolated migrated Supabase.

## Deferred
- Account provisioning and first owner activation need verified real Supabase, authorized staff invitation, MFA and release review. This slice only uses existing verified instructor accounts; no role mutation.
- Multi-instructor assignments, edits/cancellation, schedule overlaps beyond exact duplicate start, enrolment uniqueness/capacity transactions, student/guardian links, eligibility and paid entitlements. No student data, attendance, progress, public seat counts, or billing yet.
- Nonduplicate class creation across repeated submits and audit of future corrections; current rows preserve creator and timestamps. No claim that capacity is enforced for enrolment (not implemented).
- Real Supabase Auth and Data API acceptance, advisor run and migration history reconciliation. Never execute QA SQL on live project before acceptance and approval.

## Files
`supabase/migrations/20261224165848_learning_classes_sessions.sql`, `src/lib/learning/{config,policy}.ts`, `src/app/dashboard/[role]/classes/{page.tsx,actions.ts}`, dashboard role navigation, global CSS, database types, environment example, package scripts and tests. Local synthetic QA harness files are not part of the original GitHub base. No production writes.
