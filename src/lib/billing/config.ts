import 'server-only';

export function billingEnabled() {
  return process.env.HH_ENABLE_QA_BILLING === 'true' &&
    (process.env.VERCEL_ENV === 'preview' ||
      (!process.env.VERCEL_ENV && process.env.HH_AUTH_LOCAL_QA === 'true'));
}
export function billingRoute(route: string): route is 'super-admin' | 'admin' | 'student' {
  return ['super-admin','admin','student'].includes(route);
}

// Preview may show the workflow, but real payment mutation requires both
// an explicit production flag and the separately locked database control.
export function manualPaymentWritesEnabled() {
  return process.env.HH_ENABLE_MANUAL_RECONCILIATION==='true' &&
    (process.env.VERCEL_ENV==='production' ||
     (!process.env.VERCEL_ENV && process.env.HH_AUTH_LOCAL_QA==='true'));
}
export function manualPaymentSurfaceEnabled() {
  return billingEnabled() || manualPaymentWritesEnabled();
}
