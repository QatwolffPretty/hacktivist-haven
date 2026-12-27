import { deploymentEnvironment, databaseEnvironmentAllowed } from '@/lib/release/policy';
/** A visual-only fixture environment; never an authorization mechanism. */
export function previewsEnabled() {
  const deployment = deploymentEnvironment(process.env);
  return databaseEnvironmentAllowed(process.env) && (deployment === 'preview' ||
    (deployment === 'development' && process.env.NODE_ENV === 'development'));
}
