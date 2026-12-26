# QA matrix
| Check | Method | Scope |
|---|---|---|
| Static validation | npm run lint, npm run typecheck, npm run build | local code |
| Unit | npm run test:unit | local policy and helpers |
| SQL | node --test --test-concurrency=2 tests/*schema.test.mjs | disposable PGlite; synthetic Auth schema, RLS, workflows; not real Supabase HTTP |
| Public / protected UI | CHROMIUM_PATH=/path/to/chromium npx --no-install playwright test tests/website.spec.ts --workers=1 | local browser, preview and production disabled-feature behavior |
| Role UI | CHROMIUM_PATH=/path/to/chromium npx --no-install playwright test --config=playwright.auth.config.ts | synthetic HTTP Auth fixture |
| Real Auth / API | HH_DISPOSABLE_QA=true npm run test:auth:local with loopback stack keys | blocked until disposable Supabase stack exists; extend tests for all domain workflows |
| Real file upload/download, mail, refresh, child permissions | approved disposable real Auth / Storage / SMTP tests | pending |
| Backup / restore, hosting, domain, monitoring | deployment runbook | pending |
Actual Batch 15 outcomes recorded in PROGRESS.md. Never label synthetic tests as real provider acceptance.
