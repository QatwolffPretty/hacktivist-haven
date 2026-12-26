import 'server-only';
import { qaWorkspaceAllowed, productionCoreAllowed } from '@/lib/release/policy';

export function billingEnabled() {
  return process.env.HH_ENABLE_QA_BILLING === 'true' && qaWorkspaceAllowed(process.env);
}
export function billingRoute(route: string): route is 'super-admin' | 'admin' | 'student' {
  return ['super-admin','admin','student'].includes(route);
}

// Real payment mutation requires both explicit production flags and the
// separately locked database control. No QA billing in production.
export function manualPaymentWritesEnabled() {
  return process.env.HH_ENABLE_MANUAL_RECONCILIATION==='true' &&
    (productionCoreAllowed(process.env) ||
     (!process.env.VERCEL_ENV && qaWorkspaceAllowed(process.env)));
}
export function manualPaymentSurfaceEnabled() {
  return billingEnabled() || manualPaymentWritesEnabled();
}
