import 'server-only';
export function onboardingEnabled() {
  return process.env.HH_ENABLE_ONBOARDING === 'true';
}
