# Release decisions
- PostgreSQL/Supabase remains authoritative; no SQLite or alternate persistence.
- QA remains isolated from live data. No new paid project; local Supabase is the recommended future QA system. Promotion of HH-dev to production is conditional, not yet approved.
- Manual DuitNow first; Stripe and real interactive lab runtime deferred. Consent, payment verification and server-side entitlement must remain prerequisites.
- Domain chosen by owner: hacktivisthaven.tech. DNS and auth URL changes only at controlled launch.
- No global learner leaderboard, points or reward system. Internal certificate-derived ranks only.
