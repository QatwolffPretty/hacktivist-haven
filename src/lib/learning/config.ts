import 'server-only';
import { classManagementAllowed, databaseEnvironmentAllowed, qaWorkspaceAllowed } from '@/lib/release/policy';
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
// Resources, assessments, events, labs and reporting still require QA acceptance.
export function learningWorkspaceEnabled() {
  return learningEnabled() && qaWorkspaceAllowed(process.env);
}
