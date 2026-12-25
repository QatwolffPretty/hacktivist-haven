import 'server-only';
export function learningEnabled() {
  return process.env.HH_ENABLE_LEARNING === 'true';
}
