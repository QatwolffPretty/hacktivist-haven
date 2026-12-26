# Threat model — current increment

- Public request can read public catalogue only when active and published. RLS and grants actively deny identity rows to anonymous callers.
- Profile owners may only update display_name; account status and role assignments cannot be self-written. Signup trigger ignores user metadata; its privileged function lives in a private schema and client execute grants are revoked.
- Preview pages show labels and empty records, do not access Auth, accept credentials, or write data. Production gate and invalid roles are tested.
- No service-role key is used or committed. Env template contains only empty placeholders.
- No live payment, lab or child data exists in this implementation. Real Auth refresh/verification, role-specific workflows, request rate limits, secure storage, audit logs, CSP, privacy review, Supabase advisors and direct PostgREST tests are required before release.

## Batch 10 learning threats
- Cross-class reads/writes and multi-role route leaks: DB entitlement/assignment helpers, strict role route check, learner-only class RPC, published/ready state filtering, RLS and protected RPCs. Class assignment is authoritative.
- File abuse: private bucket, 3 MiB limit, PDF MIME/extension/header validation in server action, randomized reserved object key, verified metadata before ready, no upsert, signed download expires in 60 seconds. PDFs are attachments, not executed in app. Header validation cannot guarantee malware-free PDFs; external scanning and retention/orphan cleanup remain release gates.
- Guardian impersonation: email-confirmed independent accounts, Super Admin attests offline identity/authority/consent, explicit link and revocation history, no self-service grant or raw child data visibility. No DOB/identity documents stored; child admission, full guardian-controlled account/consent workflow and child privacy policy remain blocked pending release review.
- Paid enrolments preserve history but never grant permanent paid access; active payment and current placement checked again for paid resources and new tracking. No actual payments, real learners, guardian links or files created in hosted QA.

### Cyber Lab boundary (Batch 11)
No runtime is available; arbitrary commands, URLs and flags are not executed. Learner input stored as bounded text rendered escaped by React. Private gate, class entitlement, individual ownership predicates on attempts/results/runtime, security-invoker wrappers, explicit grants, row locking and attempt constraints. Staff cannot self-review; no raw DML or anonymous access. Initial migration safety review requested explicit result/runtime ownership; corrected and verified with populated synthetic rows and unrelated tutor/student/guardian. Runtime isolation, callback auth, resource quotas, network containment, global throttling, actual hosted Auth/Data API acceptance remain mandatory before production; see CYBER_LAB_RUNTIME_BOUNDARY.md.

### Batch 12
Private keys and gate deny all client table access. New public tables read through RLS, writes only via checked private functions and invoker RPCs. Answer comparison is deterministic and attempt-capped; no arbitrary code execution. Certificates preserve snapshots and explicit revocation. Signed-in verification only returns a status for unguessable UUID, no PII; anonymous public verification and throttling not enabled. Existing advisor WARNs for `rls_auto_enable` and leaked-password protection remain release blockers to review.

### Batch 13 — CTF
No learner code execution. Flags hashed with random salt in inaccessible private table; input must be synthetic and sufficiently unpredictable. Attempts store only outcomes. Event lock and per-user advisory lock enforce capacity, team/attempt limits and scoring; unique constraints protect solves/hint charges. Scoreboard uses scoped role/entry checks. Existing advisor warnings for rls_auto_enable and leaked-password protection persist; lock QA gate outside development.

- Batch 14: private definer functions with explicit active verified administrator checks for aggregate reporting and reminder sweep; invoker wrappers, revoked default execute, no raw client DML. Fixed trigger templates and recipient ownership; duplicate protection; CSV formula escaping, 5,000-row cap, no-store. No provider or automatic scheduler; protect future worker with separate scope, do not expose privileged cron endpoint.

## Batch 15
Global baseline security headers deny framing, plugins, foreign form actions and sensor access; app liveness discloses no configuration. CSP is not a complete XSS mitigation; strict script policy, rate limits, real provider and restore acceptance remain release work. Revoked client EXECUTE on Supabase platform RLS event-trigger function without disabling trigger. No policy added to intentionally private tables.
