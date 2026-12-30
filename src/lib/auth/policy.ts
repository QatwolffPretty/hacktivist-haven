export const roleRoutes = {
  SUPER_ADMIN: 'super-admin',
  ADMIN: 'admin',
  INSTRUCTOR: 'tutor',
  STUDENT: 'student',
  GUARDIAN: 'guardian',
} as const;

export type AccountRole = keyof typeof roleRoutes;
export type AccountRoute = typeof roleRoutes[AccountRole];

export const roleLabels: Record<AccountRole, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  INSTRUCTOR: 'Instructor',
  STUDENT: 'Student',
  GUARDIAN: 'Guardian',
};

export function knownRoles(
  roles: readonly string[]
): AccountRole[] {
  return (Object.keys(roleRoutes) as AccountRole[])
    .filter(role => roles.includes(role));
}

export function hasRoute(
  roles: readonly AccountRole[],
  route: string
) {
  return roles.some(role => roleRoutes[role] === route);
}

export function firstDashboard(
  roles: readonly AccountRole[]
) {
  const role = knownRoles(roles)[0];
  return role ? '/dashboard/' + roleRoutes[role] : null;
}

export function emailValue(value: unknown) {
  if (typeof value !== 'string') return null;

  const email = value.trim().toLowerCase();

  return email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? email
    : null;
}

export function loginPassword(value: unknown) {
  return typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 256
    ? value
    : null;
}

export function newPassword(
  value: unknown,
  confirm: unknown
) {
  if (
    typeof value !== 'string' ||
    value !== confirm ||
    Array.from(value).length < 12 ||
    new TextEncoder().encode(value).length > 72
  ) {
    return null;
  }

  return value;
}
