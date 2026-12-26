import 'server-only';
export function learningEnabled() {
  return process.env.HH_ENABLE_LEARNING === 'true';
}

export function programmeDraftsEnabled() {
  return process.env.HH_ENABLE_PROGRAMME_DRAFTS === 'true';
}

/** Management changes are available only in isolated QA, never production. */
export function classManagementEnabled() {
  return learningEnabled() && (process.env.VERCEL_ENV === 'preview' ||
    (!process.env.VERCEL_ENV && process.env.HH_AUTH_LOCAL_QA === 'true'));
}

// The whole Batch 10 workspace remains isolated to QA pending release acceptance.
export function learningWorkspaceEnabled() {
  return classManagementEnabled();
}
