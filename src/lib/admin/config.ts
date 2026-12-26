import 'server-only';

export function managementEnabled() {
  return process.env.HH_ENABLE_ADMIN_MANAGEMENT === 'true';
}
