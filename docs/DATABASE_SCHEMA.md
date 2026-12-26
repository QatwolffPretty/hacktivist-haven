# Database schema
Authoritative definition: ordered SQL files in supabase/migrations. Current TypeScript alignment: src/lib/supabase/database.types.ts (some legacy blocks provisional). Regenerate and compare with a fresh real Supabase stack before launch.
- Identity/catalogue: profiles, user_roles, programmes, membership_plans, catalogue audit. Auth creates learner baseline; protected role operations.
- Learning: classes, sessions, onboarding/admission, enrolments, attendance, progress, programme/cohort drafts, private placements, syllabus, module completion, resources and guardian links.
- Finance: QA invoice, private receipt/review, membership terms and separately gated manual reconciliation. Stored historical amount, exact verified approval and transactional fulfilment. Not general production commerce.
- Assessments/certificates: private verification keys, submissions/results, explicit issue/revoke. Labs: assignments, attempts/results, runtime metadata, no real execution. Events/CTF: event registrations/teams, private flag verification and score history.
- Notifications and reports: private per-user inbox/preference, bounded admin aggregation and reminder sweep. No automatic provider delivery.
Private schemas and storage are deny by default; public exposed tables require appropriate RLS and grants. Schema details, keys and constraints are maintained in the migrations rather than a duplicate unverified ERD. See ROLE_PERMISSION_MATRIX.md and DATABASE_MIGRATIONS.md.
