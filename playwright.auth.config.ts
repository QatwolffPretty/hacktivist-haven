import { defineConfig } from '@playwright/test';

// Test-only server environment, not a Vercel/production config.
export default defineConfig({
  testDir: './tests', testMatch: 'auth-qa.spec.ts', workers: 1,
  use: { baseURL: 'http://127.0.0.1:3104', browserName:'chromium',
    launchOptions: process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']} : {} },
  webServer: [
    {command:'node tests/auth-http-fixture.mjs',url:'http://127.0.0.1:54329/qa/health',reuseExistingServer:false},
    {command:'env -u VERCEL_ENV HH_AUTH_LOCAL_QA=true HH_ENABLE_AUTH=true HH_ENABLE_ADMIN_MANAGEMENT=true HH_ENABLE_LEARNING=true HH_ENABLE_ONBOARDING=true HH_ENABLE_TRACKING=true HH_ENABLE_QA_BILLING=true HH_ENABLE_PROGRAMME_DRAFTS=true HH_ENABLE_PUBLIC_SIGNUP=true HH_ENABLE_LIVE_CATALOGUE=false HH_AUTH_SITE_URL=http://127.0.0.1:3104 HH_AUTH_RECOVERY_SECRET=qa-fixture-secret-only-not-for-production NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54329 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_fixture_only npm run start -- --hostname 127.0.0.1 --port 3104',url:'http://127.0.0.1:3104/login',reuseExistingServer:false},
  ],
});
