
type Env = Readonly<Record<string, string | undefined>>;

export function deploymentEnvironment(env: Env): string {
  if (env.VERCEL_ENV && env.HH_DEPLOYMENT_ENV && env.VERCEL_ENV !== env.HH_DEPLOYMENT_ENV) return 'invalid';
  const value = env.VERCEL_ENV ?? env.HH_DEPLOYMENT_ENV ?? 'development';
  return ['production','preview','development'].includes(value) ? value : 'invalid';
}

function origin(raw: string | undefined): string | null {
  if (!raw) return null;

  try {
    const url = new URL(raw);

    return url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      url.pathname === '/' &&
      !url.search &&
      !url.hash
      ? url.origin
      : null;
  } catch {
    return null;
  }
}

export function productionCoreAllowed(env: Env): boolean {
  const expected = origin(env.HH_PRODUCTION_SUPABASE_URL);
  const actual = origin(env.NEXT_PUBLIC_SUPABASE_URL);

  return deploymentEnvironment(env) === 'production' &&
    env.HH_ENABLE_PRODUCTION_CORE === 'true' &&
    env.HH_AUTH_LOCAL_QA !== 'true' &&
    expected !== null &&
    actual === expected;
}

export function databaseEnvironmentAllowed(env: Env): boolean {
  if (deploymentEnvironment(env) === 'invalid') return false;
  if (deploymentEnvironment(env) === 'production') {
    return productionCoreAllowed(env);
  }

  if (env.HH_PRODUCTION_SUPABASE_URL) {
    const expected = origin(env.HH_PRODUCTION_SUPABASE_URL);

    if (
      !expected ||
      expected === origin(env.NEXT_PUBLIC_SUPABASE_URL)
    ) {
      return false;
    }
  }

  return true;
}

export function qaWorkspaceAllowed(env: Env): boolean {
  const deployment = deploymentEnvironment(env);

  return databaseEnvironmentAllowed(env) && (
    deployment === 'preview' ||
    (
      deployment === 'development' &&
      env.HH_AUTH_LOCAL_QA === 'true'
    )
  );
}

export function classManagementAllowed(env: Env): boolean {
  return env.HH_ENABLE_LEARNING === 'true' && (
    qaWorkspaceAllowed(env) ||
    productionCoreAllowed(env)
  );
}

// Advanced production functionality is a separate acceptance decision.
export function productionWorkspaceAllowed(env: Env): boolean {
  return productionCoreAllowed(env) && env.HH_ENABLE_PRODUCTION_WORKSPACE === 'true';
}

export function learningWorkspaceAllowed(env: Env): boolean {
  return env.HH_ENABLE_LEARNING === 'true' && (
    qaWorkspaceAllowed(env) || productionWorkspaceAllowed(env)
  );
}

export function manualPaymentAllowed(env: Env): boolean {
  return env.HH_ENABLE_MANUAL_RECONCILIATION === 'true' && (
    productionCoreAllowed(env) ||
    (deploymentEnvironment(env) === 'development' &&
     env.HH_AUTH_LOCAL_QA === 'true' && qaWorkspaceAllowed(env))
  );
}
