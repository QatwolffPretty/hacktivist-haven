export function invitationRole(value: unknown): 'STUDENT' | 'INSTRUCTOR' | null {
  return value === 'STUDENT' || value === 'INSTRUCTOR' ? value : null;
}
export function admissionsRoute(route: string) {
  return route === 'super-admin' || route === 'admin' || route === 'student';
}
