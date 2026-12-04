import type { EmployeeSession } from '../types/followup';
import { extractSpreadsheetId, type GoogleSheetConfig } from './googleSheets';

export type AccessLogAction = 'LOGIN' | 'UPLOAD_SAP' | 'RESET_DB' | 'CHANGE_ROLE';

export interface AccessLogEntry {
  id: string;
  timestamp: string;
  employeeId: string;
  employeeName: string;
  position: string;
  businessArea: string;
  action: AccessLogAction;
  detail: string;
}

const LOCAL_LOG_KEY = 'pea_skk_access_logs_v1';
export const MAX_ACCESS_LOGS = 1000;

export const ACCESS_ACTION_LABELS: Record<AccessLogAction, string> = {
  LOGIN: 'เข้าสู่ระบบ (SSO)',
  UPLOAD_SAP: 'อัปเดตไฟล์ SAP',
  RESET_DB: 'ล้างข้อมูลทั้งหมด',
  CHANGE_ROLE: 'เปลี่ยนสิทธิ์พนักงาน',
};

export function loadLocalAccessLogs(): AccessLogEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_LOG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AccessLogEntry[];
      if (Array.isArray(parsed)) return parsed.slice(0, MAX_ACCESS_LOGS);
    }
  } catch {
    // ignore
  }
  return [];
}

function saveLocalAccessLogs(logs: AccessLogEntry[]) {
  try {
    localStorage.setItem(LOCAL_LOG_KEY, JSON.stringify(logs.slice(0, MAX_ACCESS_LOGS)));
  } catch {
    // ignore quota errors
  }
}

export async function recordAccessLog(
  session: EmployeeSession | null,
  action: AccessLogAction,
  detail: string,
  sheetConfig?: GoogleSheetConfig
): Promise<void> {
  if (!session) return;
  const entry: AccessLogEntry = {
    id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    employeeId: session.employeeId,
    employeeName: session.fullName,
    position: session.position || '',
    businessArea: session.businessArea || session.officeCode.slice(0, 4) || '',
    action,
    detail,
  };

  // Ring buffer: keep newest 1,000 rows locally
  const next = [entry, ...loadLocalAccessLogs()].slice(0, MAX_ACCESS_LOGS);
  saveLocalAccessLogs(next);

  // Best-effort non-blocking sync to Google Sheets ACCESS_LOGS tab
  if (sheetConfig?.mode === 'apps_script' && sheetConfig.appsScriptUrl.trim()) {
    const url = sheetConfig.appsScriptUrl.trim();
    const payload = JSON.stringify({
      action: 'append_access_log',
      maxRows: MAX_ACCESS_LOGS,
      entry,
    });
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: payload,
    }).catch(() => {
      // ignore if Apps Script doesn't handle append_access_log yet
    });
  }
}

export async function fetchAccessLogsFromSheet(config: GoogleSheetConfig): Promise<AccessLogEntry[]> {
  if (config.mode === 'apps_script' && config.appsScriptUrl.trim()) {
    const url = `${config.appsScriptUrl.trim()}?action=access_logs`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    const rows = Array.isArray(data) ? data : Array.isArray(data?.rows) ? data.rows : [];
    return rows
      .filter((r: Record<string, unknown>) => r.id && r.timestamp)
      .slice(0, MAX_ACCESS_LOGS) as AccessLogEntry[];
  }
  if (config.mode === 'sheet_id' && config.sheetUrlOrId.trim()) {
    const sheetId = extractSpreadsheetId(config.sheetUrlOrId);
    if (!sheetId) return [];
  }
  return [];
}
