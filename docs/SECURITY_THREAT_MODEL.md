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
