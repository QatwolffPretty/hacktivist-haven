# Architecture — development increment

Next.js App Router, React/TypeScript and local Geist fonts share a responsive CSS design. Server Components render the public homepage; `getCatalogue` makes a server-side Supabase Data API query only when `HH_ENABLE_LIVE_CATALOGUE=true`. This feature flag defaults off. Offline reference prices are visible only in local development or Vercel Preview; production without live pricing shows unavailable. Live mode never falls back to reference fees. No checkout or financial operation exists.

The existing SSR helper uses cookie-aware server and browser Supabase clients, but it is not a completed authentication architecture. Login is intentionally closed. Future phases must add current Next.js proxy session refresh, server-side identity validation, authoritative role checks, verified guardian relationships and rate limits before enabling any real portal.

`/preview/[role]` is a visual-only review surface with static module labels and empty metrics. The route denies access unless VERCEL_ENV is exactly preview or a local development server without Vercel environment. These pages have no private data or writes; switching roles does not authenticate or authorize a user. They are not a substitute for authenticated dashboards. Production must not define VERCEL_ENV manually as preview.

Future lab infrastructure must be isolated from the web/database host; no interactive runtime exists.
