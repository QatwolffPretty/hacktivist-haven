# HH release roadmap — 25 December 2026 (MYT)

15 numbered implementation batches, with sub-batches for incremental review.
The numbering is a delivery breakdown of the original blueprint phases 0–13, not a claim that all phases to date passed release acceptance. No extra paid service or production release without approval.

| Batch | Scope | Status |
|---|---|---|
| 1 | Repository audit, architecture, brand and public site | Partial; public policy/SEO/brand verification outstanding |
| 2 | Supabase schema, pricing and RLS baseline | Implemented in QA; release verification pending |
| 3 | Auth foundation and server-side session checks | Implemented in QA |
| 4 | Login, registration and recovery UI | Implemented in QA; email delivery and recovery acceptance outstanding |
| 5 | Role dashboards and workspace routing | Implemented in QA |
| 6 | Super Admin administration, price edits and audit | Implemented in QA; full account lifecycle outstanding |
| 7 | QA, Super Admin activation and sign-in | Partial; user reported sign-in success; provider/security gates remain |
| 8A–8E | Learning: classes/sessions, admissions, manual adult enrolments, attendance/progress, programme drafts, cohorts, tutor assignment and calendar | Implemented in QA; publishing/cancellations, roster, guardian workflow and resource entitlement remain |
| 9A | Breaking Barriers private placement, calendar improvements and profile card | Placement/calendar deployed to QA; profile change tracked separately below |
| 9B | Invoice, DuitNow configuration, private upload and manual review (Stripe deferred option) | QA implementation; actual Storage HTTP and release verification pending |
| 9C-A | Super Admin class and session editing, cancellation, direct learner approvals and cohort roster management | QA implementation; hosted signed-in acceptance pending |
| 9C-B | QA transactional fulfilment, monthly membership, expiry/renewals, cohort schedule entitlements, billing history | Implemented locally; QA acceptance pending; refunds, actual seat enrolment and production commerce deferred |
| 9C-C | Reconcile already-received Breaking Barriers monthly fees, audit and schedule access | Local QA candidate; live switch locked, no real records, production acceptance pending |
| 10 | Syllabus, resource permissions, instructor operations, attendance/progress, guardian linkage and children's privacy | QA implementation: class syllabus, private PDF, completion, paid roster and verified guardian summary; full child admission, scanning and release acceptance pending |
| 11 | Cyber Lab application-management layer; isolated runtime provider boundary | QA implementation: guided/challenge assignments, attempts, evidence, tutor review, private runtime metadata; interactive execution unavailable, release acceptance pending |
| 12 | Practical assessments, learning rank transitions, explicit certificate eligibility/issuance/verification | QA implementation; anonymous verification, grade correction, certificate PDF and hosted acceptance pending |
| 13 | Events, team registration, CTF flags/hints/scoring/scoreboards | QA implementation; public/paid events, artifact runtime, team corrections and hosted acceptance pending |
| 14 | Notifications/delivery/reminders, reporting, comparison filters and safe CSV exports | QA implementation: private in-app notifications, manual reminder sweep, restricted reports and CSV; provider delivery, automatic scheduler, historical metrics and release acceptance pending |
| 15 | Staging acceptance, full RLS/API/security/backup-restore checks, monitoring, docs/policies, deployment and rollback | PARTIAL; baseline hardening and runbook added; release blocked (see RELEASE_GATE.md) |

## Profile card and rank
- Role designation is the authenticated active workspace (Super Admin/Admin/Tutor/Guardian). Multi-role accounts show other assigned roles without merging privileges.
- A Student displays a derived internal learning rank, starting at Foundation. No reward points, competitive leaderboard or public learner profile.
- Foundation → Practitioner → Advanced → Specialist based on 0, 1, 2, or 3+ valid class certificates. Revocation recalculates rank. These are internal tiers, not external qualification claims.
- Name, verified email, active status, assigned roles and join date derive from authenticated stored data. Approved HH emblem is a fallback, not a fabricated user avatar. Email is private; no externally shared identity cards.
