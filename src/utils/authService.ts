import type { EmployeeSession } from '../types/followup';

const SESSION_KEY = 'pea_skk_employee_session_v2';

/** Allowed admin employee IDs for Google Sheets & System Settings */
export const ADMIN_EMPLOYEE_IDS = new Set(['495199']);

/**
 * Role/permission check: passing SSO authentication does NOT automatically grant
 * all menus or administrative actions — the target app enforces its own permissions.
 */
export function hasPermission(
  session: EmployeeSession | null,
  permission: 'write_followup' | 'admin_sync'
): boolean {
  if (!session) return false;
  if (permission === 'write_followup') return true;
  if (permission === 'admin_sync') return ADMIN_EMPLOYEE_IDS.has(session.employeeId.trim());
  return false;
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
  // Clear HttpOnly cookie on backend as well
  fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
}

export async function loginEmployee(username: string, password: string): Promise<EmployeeSession> {
  const empUser = username.trim();
  if (!empUser || !password) {
    throw new Error('กรุณากรอกรหัสพนักงานและรหัสผ่าน');
  }

  // Always call our backend Netlify Function (/api/auth/verify).
  // Client ID & API Key live strictly in Netlify server environment variables, never in browser JS.
  const res = await fetch('/api/auth/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: empUser, password }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    authen?: boolean;
    employeeId?: string;
    fullname?: string;
    error?: string;
  };

  if (!res.ok || data.authen !== true) {
    throw new Error(data.error || 'รหัสพนักงานหรือรหัสผ่านไม่ถูกต้อง');
  }

  const session: EmployeeSession = {
    employeeId: data.employeeId || empUser,
    fullName: data.fullname || empUser,
    position: 'พนักงาน กฟภ.',
    department: 'กฟจ.สกลนคร (D051–D053)',
    officeCode: 'D05101',
    authMode: 'sso_api',
  };

  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}
