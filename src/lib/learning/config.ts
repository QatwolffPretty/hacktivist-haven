import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { classManagementAllowed, databaseEnvironmentAllowed, learningWorkspaceAllowed, productionWorkspaceAllowed } from '@/lib/release/policy';
export function learningEnabled() {
  return databaseEnvironmentAllowed(process.env) && process.env.HH_ENABLE_LEARNING === 'true';
}
export function programmeDraftsEnabled() {
  return databaseEnvironmentAllowed(process.env) && process.env.HH_ENABLE_PROGRAMME_DRAFTS === 'true';
}
// Core class/session management has its own approved-production gate.
export function classManagementEnabled() {
  return classManagementAllowed(process.env);
}
// Advanced production workspace requires separate explicit acceptance.
export async function learningWorkspaceEnabled() {
  if (!learningWorkspaceAllowed(process.env)) return false;
  if (!productionWorkspaceAllowed(process.env)) return true;
  // Fail closed until the separately reviewed DB release mode is PRODUCTION.
  try {
    const db = await createClient();
    const result = await db.rpc('production_workspace_open');
    return !result.error && result.data === true;
  } catch { return false; }
}
