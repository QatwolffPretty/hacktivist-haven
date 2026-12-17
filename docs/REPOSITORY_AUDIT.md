# Repository audit — 17 December 2026

Base: verified GitHub main commit bb5b83e23164d5f515a763d01b32b4a2925d4c47. Connector recursive tree was not truncated. All 14 tracked text files were fetched into a disposable local baseline. No remote worktree was modified. No branch other than main was returned. Git transport was unavailable (TLS certificate error); GitHub API is the authorized write path.

The starter has Next.js App Router, React, TypeScript, ESLint and Supabase browser/server helpers. No package lock, .gitignore, env template, original logos, migrations, Auth routes, database types, dashboards, tests or actual database queries were present. No SQLite or Drizzle. The homepage used hardcoded catalogue prices and email enquiries. Supabase cookies already had the user's TypeScript fix. Retain Next.js and Supabase; replace the homepage and shared styles, add preview-only dashboard layouts and database-backed catalogue adapter. The attached PDF provides HH, Nexaris and CyberAsia raster logos; reuse them, rather than creating a new official logo. KrackedDev logo is not in the repository or reference.

Supabase project hacktivist-haven-dev was previously confirmed INACTIVE; existing remote schema and migrations are unknown. Do not apply DDL or connect preview to other projects. QA runs in a disposable local workspace and separate Git branch. Hosted database/auth tests and staging deployment are blocked until the HH dev project is active or a separate local Supabase stack is available.

Official docs checked: https://nextjs.org/docs/app/getting-started/installation ; https://nextjs.org/docs/app/api-reference/file-conventions/proxy ; https://supabase.com/docs/guides/auth/server-side/nextjs ; https://supabase.com/changelog.md .
