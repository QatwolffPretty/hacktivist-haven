export function learningRoute(route: string) {
  return route === 'admin' || route === 'super-admin' || route === 'tutor';
}
export function titleValue(value: unknown) {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name.length >= 1 && name.length <= 120 ? name : null;
}
export function programmeValue(value: unknown) {
  return typeof value==='string' && (['adult','student','kids'].includes(value)||(value.length<=64&&/^special-[a-z0-9]+(-[a-z0-9]+)*$/.test(value))) ? value : null;
}
export function capacityValue(value: unknown) {
  if (typeof value !== 'string' || !/^\d{1,3}$/.test(value)) return null;
  const capacity = Number(value);
  return capacity >= 1 && capacity <= 500 ? capacity : null;
}
// Explicit Malaysia-local wall time; no reliance on server locale.
export function malaysiaDateTime(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const stamp = new Date(value + ':00+08:00');
  if (!Number.isFinite(stamp.getTime())) return null;
  const roundtrip = new Date(stamp.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0,16);
  return roundtrip === value ? stamp.toISOString() : null;
}
