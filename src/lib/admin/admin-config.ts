import { UserRole } from '@/types/user';

export const ADMIN_EMAIL = 'aviroopdeca@gmail.com';

export function normalizeEmail(email?: string | null): string {
  return (email || '').trim().toLowerCase();
}

export function isValidCoachGmail(email?: string | null): boolean {
  const clean = normalizeEmail(email);
  return /^[a-z0-9._%+-]+@(gmail\.com|googlemail\.com)$/.test(clean);
}

export function isSystemAdminEmail(email?: string | null): boolean {
  return normalizeEmail(email) === ADMIN_EMAIL;
}

export function resolveUserRoleForEmail(
  email?: string | null,
  preferredRole?: UserRole
): UserRole {
  if (isSystemAdminEmail(email)) {
    return 'ADMIN';
  }
  return preferredRole === 'ATHLETE' ? 'ATHLETE' : 'COACH';
}
