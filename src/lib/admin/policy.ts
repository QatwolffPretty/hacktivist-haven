export const adminSections = [
  'overview',
  'pricing',
  'accounts',
  'audit',
] as const;

export type AdminSection =
  typeof adminSections[number];

export function isAdminRoute(route: string) {
  return route === 'admin' ||
    route === 'super-admin';
}

export function parseSection(
  value: unknown
): AdminSection | null {
  if (value === undefined) {
    return 'overview';
  }

  return adminSections.find(
    section => section === value
  ) ?? null;
}

export function parsePrice(
  value: unknown
): number | null {
  if (
    typeof value !== 'string' ||
    !/^\d{1,8}(\.\d{1,2})?$/.test(value)
  ) {
    return null;
  }

  const [whole, fraction = ''] = value.split('.');

  const sen =
    Number(whole) * 100 +
    Number(fraction.padEnd(2, '0'));

  return sen <= 2147483647 ? sen : null;
}

export function parsePage(value: unknown) {
  if (
    typeof value !== 'string' ||
    !/^\d{1,5}$/.test(value)
  ) return 1;

  return Math.max(
    1,
    Math.min(10000, Number(value))
  );
}

export function parseUuid(
  value: unknown
): string | null {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
      ? value
      : null;
}
