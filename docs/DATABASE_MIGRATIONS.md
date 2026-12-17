# Database migrations

`20261217134912_identity_and_catalogue.sql` was generated with Supabase CLI v3.7.0 migration new; defines profiles, roles, programmes and membership plans. Integer sen avoids floating-point price storage. Initial monthly/trial prices are inactive until publication is approved. Adult trial is RM50 per master blueprint, not RM48 from visual reference. The one-time RM49 reference, guardian relationships, admin catalogue edits and historical billing are deferred.

The migration expects an empty, isolated HH database. It intentionally fails on conflicting existing objects; it does not backfill old accounts. No hosted migration was applied. When HH dev is active: inspect schema and migration history first; reconcile any previous manually-run SQL; review and apply migration in isolated QA; test real Supabase Auth, RLS through API for all roles, assess advisors, generate TypeScript DB types, then enable the catalogue if approved. Never target KD HerStacks or The GulungGulung.

Local embedded PostgreSQL tests use a synthetic auth.users table and auth.uid function, not actual Supabase Auth. The package is a development test dependency only, not a second application database.
