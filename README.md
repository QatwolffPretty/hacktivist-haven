# Hacktivist Haven — rebuild v2 development preview

Not production-ready. Existing production branch remains untouched.

## Local review
Requires Node.js compatible with Next.js 16 (tested with Node 24.24.0) and npm.
1. `npm ci`
2. `npm run dev`
3. Open `http://localhost:3000`. Preview role links appear near the footer and are available at `/preview/admin`, `/preview/student`, `/preview/tutor`, `/preview/guardian`, `/preview/super-admin`.
4. Run `npm run lint`, `npm run build`, `npm run typecheck`, `npm run test:schema`.
5. Install Playwright Chromium with `npx playwright install chromium`; run `npm run test:e2e`. Set CHROMIUM_PATH only if using an existing compatible browser.

Vercel branch Preview should be used, not production. Preview routes require Vercel's actual VERCEL_ENV=preview or a local development server. They are intentionally blocked in production. No real login, enrolment, payment, live classes, or private data access is enabled. Enquiry actions open the supplied contact email. The reference prices are preview-only.

## Backend
Copy .env.example to .env.local only if using a verified HH development Supabase project. Keep HH_ENABLE_LIVE_CATALOGUE=false until the catalogue migration and permissions have been tested on Supabase. Do not apply SQL blindly to an existing or production project. See docs/DATABASE_MIGRATIONS.md, docs/ROLE_PERMISSION_MATRIX.md and docs/PROGRESS.md.
