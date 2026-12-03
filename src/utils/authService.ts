import type { EmployeeSession } from '../types/followup';

const SESSION_KEY = 'pea_skk_employee_session_v2';
const ROLES_KEY = 'pea_skk_rbac_roles_v1';

export type UserRole = 'super_admin' | 'admin' | 'staff';

export interface RoleAssignment {
  employeeId: string;
  role: UserRole;
  note?: string;
  updatedAt: string;
}

/** Built-in immutable Super Admin */
export const ROOT_SUPER_ADMIN_ID = '495199';

/** Default staff IDs in แผนกบริหารรายได้ค่าไฟฟ้า กฟจ.สกลนคร */
export const DEFAULT_STAFF_IDS = [
  '501549',
  '500689',
  '501813',
  '448729',
  '507183',
  '511589',
  '9006114',
  '9006838',
  '9006115',
];

export function loadRoleAssignments(): RoleAssignment[] {
  try {
    const raw = localStorage.getItem(ROLES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as RoleAssignment[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  const now = new Date().toISOString();
  return [
    {
      employeeId: ROOT_SUPER_ADMIN_ID,
      role: 'super_admin',
      note: 'ผู้ดูแลระบบหลัก (Root Super Admin)',
      updatedAt: now,
    },
    ...DEFAULT_STAFF_IDS.map((employeeId) => ({
      employeeId,
      role: 'staff' as UserRole,
      note: 'พนักงาน แผนกบริหารรายได้ค่าไฟฟ้า กฟจ.สกลนคร',
      updatedAt: now,
    })),
  ];
}

export function saveRoleAssignments(list: RoleAssignment[]) {
  // Ensure root super admin always stays super_admin
  const hasRoot = list.some((r) => r.employeeId === ROOT_SUPER_ADMIN_ID);
  const normalized = hasRoot
    ? list.map((r) =>
        r.employeeId === ROOT_SUPER_ADMIN_ID ? { ...r, role: 'super_admin' as UserRole } : r
      )
    : [
        {
          employeeId: ROOT_SUPER_ADMIN_ID,
          role: 'super_admin' as UserRole,
          note: 'ผู้ดูแลระบบหลัก (Root Super Admin)',
          updatedAt: new Date().toISOString(),
        },
        ...list,
      ];
  localStorage.setItem(ROLES_KEY, JSON.stringify(normalized));
}

export function getUserRole(session: EmployeeSession | null): UserRole {
  if (!session) return 'staff';
  const empId = session.employeeId.trim();
  if (empId === ROOT_SUPER_ADMIN_ID) return 'super_admin';
  const roles = loadRoleAssignments();
  const found = roles.find((r) => r.employeeId.trim() === empId);
  return found ? found.role : 'staff';
}

export function getRoleLabel(role: UserRole): string {
  if (role === 'super_admin') return 'Super Admin';
  if (role === 'admin') return 'Admin';
  return 'พนักงาน (Staff)';
}

/**
 * Role/permission check: passing SSO authentication does NOT automatically grant
 * all menus or administrative actions — the target app enforces its own permissions.
 */
export function hasPermission(
  session: EmployeeSession | null,
  permission: 'write_followup' | 'admin_sync' | 'manage_roles' | 'view_db_links'
): boolean {
  if (!session) return false;
  const role = getUserRole(session);
  if (permission === 'write_followup') return true;
  if (permission === 'manage_roles') return role === 'super_admin' || role === 'admin';
  if (permission === 'admin_sync') return role === 'super_admin' || role === 'admin';
  if (permission === 'view_db_links') return role === 'super_admin';
  return false;
}

/**
 * Restrict editing/saving followup notes to the employee's own business_area (e.g. D051, D052, D053).
 * Super Admin (495199), Admin, and executive positions (ผจก. / รจก.) can access & edit all areas.
 */
export function canEditCustomerByArea(
  session: EmployeeSession | null,
  targetOfficeCode?: string
): boolean {
  if (!session) return false;
  if (session.employeeId.trim() === ROOT_SUPER_ADMIN_ID) return true;
  const role = getUserRole(session);
  if (role === 'super_admin' || role === 'admin') return true;
  const pos = (session.position || '').trim();
  if (pos.includes('ผจก.') || pos.includes('รจก.')) return true;
  const area = (session.businessArea || session.officeCode.slice(0, 4) || '').trim().toUpperCase();
  if (!area || !targetOfficeCode) return true;
  return targetOfficeCode.trim().toUpperCase().startsWith(area);
}

export function loadEmployeeSession(): EmployeeSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return null;
}

export function clearEmployeeSession() {
  localStorage.removeItem(SESSION_KEY);
  fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
}

export async function loginEmployee(username: string, password: string): Promise<EmployeeSession> {
  const empUser = username.trim();
  if (!empUser || !password) {
    throw new Error('กรุณากรอกรหัสพนักงานและรหัสผ่าน');
  }

  const res = await fetch('/api/auth/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: empUser, password }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    authen?: boolean;
    employeeId?: string;
    fullname?: string;
    peaCode?: string;
    businessArea?: string;
    department?: string;
    position?: string;
    error?: string;
  };

  if (!res.ok || data.authen !== true) {
    throw new Error(data.error || 'รหัสพนักงานหรือรหัสผ่านไม่ถูกต้อง');
  }

  const officeCode = (data.peaCode || 'D05101').trim();
  const businessArea = (data.businessArea || officeCode.slice(0, 4) || 'D051').trim();

  const session: EmployeeSession = {
    employeeId: data.employeeId || empUser,
    fullName: data.fullname || empUser,
    position: data.position || 'พนักงาน กฟภ.',
    department: data.department || 'แผนกบริหารรายได้ค่าไฟฟ้า',
    officeCode,
    businessArea,
    authMode: 'sso_api',
  };

  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}
