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

## Batch 10 learning workspace (QA)
| Capability | Super Admin | Admin | Assigned tutor | Eligible student | Linked guardian |
|---|---|---|---|---|---|
| Syllabus create/edit/publish/archive | Yes | Yes | Own assigned class | No | No |
| PDF reserve/upload/archive | Yes | Yes | Own assigned class | No | No |
| Ready PDF download | Yes | Yes | Own assigned class | Own eligible published module | No |
| Confirm paid class enrolment | Yes | Yes | No | No | No |
| Mark module completion | Yes | Yes | Own assigned class, enrolled eligible learner | Read own only | Count only |
| Private instructor notes | Read/add | Read/add | Author only while assigned | No | No |
| Guardian relationship link/revoke | Verified separate accounts and attestation | No | No | No | No |
| Guardian summary | No by guardian route without role/link | No by guardian route without role/link | No | No | Own active verified link only |

No direct write grants on new tables. Guardian summary excludes email, private notes, bank data, resources, assessments and identities unrelated to explicitly linked learners. Not a complete child-account consent, age verification, account provisioning or purchase workflow; keep child signup disabled until independently accepted. Module ownership follows existing class tutor assignment; independent per-module tutor delegation and graded submissions remain deferred.

### Batch 11 Cyber Lab (QA gate)
Admin/Super Admin: manage class labs and review submissions, not own submissions. Tutor: only assigned classes, submissions and review. Student: eligible published class labs, own capped attempts and immutable submitted evidence/results; no cross-user access or self-review. Guardian/public: denied. Runtime audit and gate have no client access; own/assigned runtime metadata read only, no launch capability. Multi-role UI stays route-specific and DB policies evaluate actual assigned roles.

### Batch 12 — assessments / certificates
- Admin and assigned tutor: create immutable assessment drafts, publish, review other learners' manual/hybrid attempts. No learner self-review.
- Approved eligible student: submit own attempts, view own scores and feedback; no direct scores, answer keys, certificate issuance, or rank mutation.
- Super Admin only: configure certificate rule, explicitly issue to another eligible learner, revoke with reason; correction is revoke and reissue, preserving historical records.
- Linked verified guardian: certificate records only, no attempt evidence or grade mutation. Anonymous certificate verification deferred until release.

### Batch 13 — Events & CTF
Super Admin/Admin and assigned tutor manage class events. Eligible approved student reads own class published events, registers once, sees challenges after start, submits flags and unlocks hints for own entry during active event, accesses alias-only event scoreboard. Guardian/public/nonparticipants denied CTF actions and scoreboard. Flags and score/hint/attempt ledgers remain private; no direct client DML. No paid or public event workflow yet.

- Batch 14: all active verified roles may read/mark only their own inbox and set own reminder preferences. Admin/Super Admin only run reminder sweep or retrieve reports/export CSV. Anonymous, direct notification writes and non-administrative analytics denied; guardians do not receive automatic child notifications.

## Hostinger candidate release boundary
The existing module-specific permission rules remain in force. Production workspace admission additionally requires a verified active identity, matching designated production origin, explicit application switches and private DB mode PRODUCTION. The DB mode is not user-editable even by Super Admin; only a trusted DB operator after acceptance. QA payments are blocked in production regardless of role, including direct RPC and private receipt Storage access. Live manual reconciliation is separate and must have its own explicit gates. No permission to run student commands in the application.
