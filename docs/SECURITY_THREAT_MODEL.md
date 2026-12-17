# Threat model — current increment

- Public request can read public catalogue only when active and published. RLS and grants actively deny identity rows to anonymous callers.
- Profile owners may only update display_name; account status and role assignments cannot be self-written. Signup trigger ignores user metadata; its privileged function lives in a private schema and client execute grants are revoked.
- Preview pages show labels and empty records, do not access Auth, accept credentials, or write data. Production gate and invalid roles are tested.
- No service-role key is used or committed. Env template contains only empty placeholders.
- No live payment, lab or child data exists in this implementation. Real Auth refresh/verification, role-specific workflows, request rate limits, secure storage, audit logs, CSP, privacy review, Supabase advisors and direct PostgREST tests are required before release.
