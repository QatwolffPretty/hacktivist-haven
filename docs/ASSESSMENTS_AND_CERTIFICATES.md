# Batch 12 — assessments and certificates

QA only. Existing learning access and verified account checks apply. Drafts are immutable; only published mandatory assessments are counted. Create replacement drafts if a draft is incorrect; there is no published-assessment correction/retirement workflow yet.

Automatic: exact trimmed case-insensitive answer, 0 or 100 score. Manual: tutor enters 0–100 and feedback. Hybrid: integer floor of equal-weight automatic and tutor scores. Threshold stored in assessment. Private answer key is not returned to browser. Per-learner attempt limits 1–10, no retry while pending or after pass; same request UUID/content is idempotent. Submission evidence is text only; no external execution, no real secrets. Grades immutable; formal grade correction remains pending.

Certificate: active admitted learner, actual enrolment, nonzero completed class sessions, no future noncancelled sessions, all published mandatory assessments passed (at least one), configured attendance and latest tutor-recorded progress thresholds. Attendance denominator all noncancelled sessions, unmarked/absent/excused do not count as present; present and late count. Eligibility does not issue. Super Admin explicitly issues, one active certificate per class/learner; immutable title and requirement snapshot, revoke/reissue with reasons and audit. Historical snapshot stays valid until explicit revocation if records change. No downloadable PDF or external credential claim in this batch. Signed-in UUID verification returns status only; anonymous verification and rate limiting remain release gates.

Rank is derived from active class certificates: 0 Foundation, 1 Practitioner, 2 Advanced, 3+ Specialist. These are internal learning tiers, not independent external proficiency certification. Revocation recalculates rank without client-side writes. Staff/guardian designations unchanged. Criteria are initial proposed defaults.

No real learner fixtures in hosted QA. Full child onboarding, guardian grade summary, configurable rank criteria, assessment corrections, public verification and production hardening remain deferred.
