import 'server-only';

export function billingEnabled() {
  return process.env.HH_ENABLE_QA_BILLING === 'true' &&
    (process.env.VERCEL_ENV === 'preview' ||
      (!process.env.VERCEL_ENV && process.env.HH_AUTH_LOCAL_QA === 'true'));
}
export function billingRoute(route: string): route is 'super-admin' | 'admin' | 'student' {
  return ['super-admin','admin','student'].includes(route);
}
