import 'server-only';
import { learningEnabled } from '@/lib/learning/config';
import { onboardingEnabled } from '@/lib/onboarding/config';
export function trackingEnabled(){return process.env.HH_ENABLE_TRACKING==='true'&&learningEnabled()&&onboardingEnabled();}
