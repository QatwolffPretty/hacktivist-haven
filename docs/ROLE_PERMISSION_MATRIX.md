# Identity foundation permission matrix

Current migration, pending actual Supabase QA. Access not explicitly granted is denied.

| Principal | Own profile | Other profiles | Own role list | Role changes | Active public catalogue | Alter prices |
|---|---|---|---|---|---|---|
| anon | denied | denied | denied | denied | read | denied |
| authenticated with active profile | read; update display_name only | denied | read | denied | read | denied |
| suspended or disabled | read own status | denied | denied | denied | read | denied |

All role names (SUPER_ADMIN, ADMIN, INSTRUCTOR, STUDENT, GUARDIAN) are allowed values in the protected table, not yet enabled business privileges. Only trusted database operators may change roles or prices until audited, server-authorised flows are implemented. No child links, staff permissions, payments or other role-specific grants exist yet.

## Batch 8A — private schedule (QA)
| Principal | Class list | Schedule list | Create class/session | Update/delete |
|---|---|---|---|---|
| verified active Admin/Super Admin | all | all | yes, fixed actor | denied |
| verified active Instructor | assigned only | assigned only | denied | denied |
| Student/Guardian | denied | denied | denied | denied |
| suspended/unverified | denied | denied | denied | denied |
| anon | denied | denied | denied | denied |

This does not grant enrolment, attendance, guardian access, or staff role mutation.

## Batch 8B — approval and manual enrolment (QA)
| Principal | Create/revoke approval | Read approval emails | Claim own verified email | Create manual enrolment | Read enrolments |
|---|---|---|---|---|---|
| Super Admin active verified | yes | yes | eligible own only | yes | all |
| Admin active verified | denied | denied | eligible own only | yes | all |
| Tutor active verified | denied | denied | eligible own only | denied | assigned classes |
| Student active verified | denied | denied | eligible own only | denied | own approved/enrolled |
| Guardian only / anonymous / inactive / unverified | denied | denied | no valid invite for anonymous/inactive/unverified; verified guardian must have explicit adult approval and student workspace to claim in UI | denied | denied |

Role claim is scoped to STUDENT/INSTRUCTOR, never Admin or Super Admin; SQL derives email from Auth. No learner admissions from a tutor-only approval, no child or paid access.

## Batch 8C — learning tracking (QA)
| Principal | Roster and audit | Mark/correct attendance | Record progress | Read attendance/progress |
|---|---|---|---|---|
| verified active Admin / Super Admin | all | eligible enrolments | eligible enrolments | all |
| verified active Instructor | assigned classes | assigned only | assigned only | assigned only |
| verified approved active Student | denied | denied | denied | own only |
| guardian-only, inactive, unverified, anon | denied | denied | denied | denied |

All principals forbidden direct INSERT/UPDATE/DELETE against tracking tables; verified staff can use controlled RPCs only. Unrelated tutor denied. Private audit reasons are not exposed to students. No guardian linkage or child enrolment.

## Batch 8D — calendar and programme drafts
- Calendar inherits classes/sessions RLS: Admin/Super Admin all permitted records, tutor assigned classes, approved learner own enrolled classes; guardian-only and anonymous denied. No new data grant.
- Programme draft creation: active verified Super Admin only, guarded by server route/action and database RPC. Admin can view/edit existing permitted prices via the pre-existing price workflow, not create new drafts. Anonymous/ordinary user cannot read inactive programme/plan, and all client direct catalogue insert/delete remains forbidden. No draft access can activate membership or override student verification. Programme publication remains forbidden for special drafts under this migration.
