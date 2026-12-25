# Batch 8E — Breaking Barriers cohort drafts

## Implementation
Super Admin can assign a verified active instructor and capacity to each of four private Breaking Barriers 2027 draft classes. A draft can exist before staffing; no fake instructor, open enrolment or billing entitlement is created. The calendar shows independently of the class list and uses Malaysia-local week/month boundaries and RLS-scoped sessions.

On 25 December 2026, the approved HH development project received the two reviewed migrations and the requested four unstaffed classes (A: weekday evening, B: weekend daytime, C: weekend evening, FLEX: rotating/other hours and catch-up), a private programme, and an inactive RM15/month draft plan. Exact dates, capacity and instructor assignments remain unset by request. No students, enrolments or paid memberships were created.

## Migration reconciliation
| Local version | Hosted dev migration version |
| --- | --- |
| 20261225061733_programme_drafts.sql | 20261225065311 |
| 20261225065044_breaking_barriers_cohort_drafts.sql | 20261225065324 |

Hosted migration timestamps differ from the version-controlled filenames because changes were applied through the management connector. Reconcile history before a CLI push; do not reapply migrations blindly.

## Verification
- Supabase CLI 3.7.0 migration new; typecheck, lint, unit 22/22, embedded PostgreSQL schema 36/36 and Next build passed.
- The prior Batch 8D calendar browser tests passed in a synthetic Auth/data fixture. Actual hosted cohort records verified by PostgreSQL read-back. No actual tutor assignment performed. Full hosted browser/Auth/RLS acceptance remains pending.
- SQL tests verify null-pair constraints for special drafts, assignment privileges, inactive/invalid instructor denial and audited one-time assignment. Existing Supabase advisor warnings: exposed SECURITY DEFINER rls_auto_enable() and leaked-password protection disabled; investigate before production.
- GitHub integration initially refused branch creation (403). Remote deployment status must be verified independently. Production not deployed. No paid service added.
