import 'server-only';
export function learningEnabled() {
  return process.env.HH_ENABLE_LEARNING === 'true';
}

export function programmeDraftsEnabled() {
  return process.env.HH_ENABLE_PROGRAMME_DRAFTS === 'true';
}
