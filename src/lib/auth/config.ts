import 'server-only';
import { databaseEnvironmentAllowed, deploymentEnvironment } from '@/lib/release/policy';

function trustedOrigin(
  raw: string | undefined,
  localQA: boolean
) {
  if (!raw) return null;

  try {
    const url = new URL(raw);

    if (
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    ) return null;

    if (url.protocol === 'https:') {
      return url.origin;
    }

    if (
      localQA &&
      url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    ) {
      return url.origin;
    }
  } catch {
    return null;
  }

  return null;
}

export function authConfig() {
  if (process.env.HH_ENABLE_AUTH !== 'true' || !databaseEnvironmentAllowed(process.env)) {
    return null;
  }

  const localQA =
    process.env.HH_AUTH_LOCAL_QA === 'true' &&
    deploymentEnvironment(process.env) === 'development';

  const site = trustedOrigin(
    process.env.HH_AUTH_SITE_URL,
    localQA
  );

  const supabaseUrl = trustedOrigin(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    localQA
  );

  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  const recoverySecret =
    process.env.HH_AUTH_RECOVERY_SECRET;

  if (
    !site ||
    !supabaseUrl ||
    !key?.startsWith('sb_publishable_') ||
    !recoverySecret ||
    recoverySecret.length < 32
  ) {
    return null;
  }

  return {
    site,
    supabaseUrl,
    key,
    recoverySecret,
    cookieSecure: site.startsWith('https:'),
    signup:
      process.env.HH_ENABLE_PUBLIC_SIGNUP === 'true',
  };
}
