# Batch 8C — attendance and learning progress (local QA only)

Requires the previous identity, admin catalogue, learning and approved onboarding migrations. Feature is gated by HH_ENABLE_TRACKING=true plus learning and onboarding flags; default is off. No new hosted Supabase project, GitHub Actions, production deployment, or real accounts.

## Workflow
- Admin or assigned tutor opens /dashboard/<role>/tracking, selects class, enrolled learner and session, and records present, absent, late or excused. Only started sessions with an enrolment existing at session start can be marked. An unmarked session is not counted as absent.
- A changed attendance status requires a nonempty correction reason. The database stores the reviewer, old/new status, revision, reason and timestamp in an append-only audit record; ordinary API users cannot directly write the tables.
- Staff enter instructor-reported progress (0–100%) and feedback visible to that learner. Revisions are append-only and latest_learning_progress uses security_invoker to respect RLS. Progress is not an assessment score or certificate eligibility.
- Approved active students see their own attendance and latest progress only. Other tutors, unrelated students, suspended identities, guardian-only users and anonymous visitors cannot access unauthorized records. Guardian relationships are not implemented.
- Attendance changes and progress revisions lock the actual enrolment row; expected revision prevents lost updates and no-change submissions do not create additional history. Separate-connection concurrency has not been exercised against actual Supabase.

## Release gates
Run fresh migrations in isolated Supabase, generate TypeScript types from the live QA schema, test real Auth/PostgREST and role permissions, test concurrent writes, confirm private feedback handling and review audit/reporting. UI currently limits to first 100 classes/sessions/attendance, 50 audit entries without pagination; roster is not paginated. No attendance rates, cancelled sessions, resources, assessments, certificates, billing or child links. Do not enable or deploy until approval.
