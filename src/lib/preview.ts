/** A visual-only fixture environment; never an authorization mechanism. */
export function previewsEnabled() {
  return process.env.VERCEL_ENV === 'preview' ||
    (process.env.NODE_ENV === 'development' && !process.env.VERCEL_ENV);
}
