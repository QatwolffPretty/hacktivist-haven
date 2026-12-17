# Preview deployment only

1. Use hh/rebuild-v2 branch; do not merge to main before acceptance. Vercel project's Git integration may automatically create a Preview deployment for a branch; confirm the deployment commit in Vercel.
2. Use actual Vercel system environment VERCEL_ENV=preview. Keep HH_ENABLE_LIVE_CATALOGUE=false. Never assign production database variables to preview or fake VERCEL_ENV.
3. Open the preview homepage and /preview/admin, /preview/student, /preview/tutor, /preview/guardian, /preview/super-admin. Test mobile layout, CTA email enquiry, and role navigation. No login or database writes.
4. Reactivate HH development project or provision isolated local Supabase before Auth/database acceptance. Reconcile migrations, generate types, run real API/RLS and security tests and obtain explicit release approval.
5. If preview fails, main was not changed; revert or repair only the preview branch. No production data has been touched.
