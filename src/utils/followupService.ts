import type { FollowupNote, FollowupReportType, FollowupStatus } from '../types/followup';
import type { GoogleSheetConfig } from './googleSheets';
import { extractSpreadsheetId } from './googleSheets';

const NOTES_STORAGE_KEY = 'pea_skk_followup_notes_v1';

export function loadLocalFollowupNotes(): FollowupNote[] {
  try {
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return [];
}

export function saveLocalFollowupNotes(notes: FollowupNote[]) {
  localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
}

export function getLatestNoteMap(notes: FollowupNote[]): Map<string, FollowupNote> {
  const map = new Map<string, FollowupNote>();
  // Sort oldest -> newest so latest overwrites
  const sorted = [...notes].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const n of sorted) {
    map.set(n.recordKey, n);
    if (n.ca) {
      map.set(`CA:${n.ca}`, n);
    }
  }
  return map;
}

export function getTimelineForKey(notes: FollowupNote[], recordKey: string, ca?: string): FollowupNote[] {
  return notes
    .filter((n) => n.recordKey === recordKey || (Boolean(ca) && n.ca === ca))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function fetchFollowupNotesFromSheet(config: GoogleSheetConfig): Promise<FollowupNote[]> {
  if (config.mode === 'apps_script' && config.appsScriptUrl.trim()) {
    const target = `${config.appsScriptUrl.trim()}?action=get_notes`;
    let res: Response;
    try {
      res = await fetch(target);
    } catch {
      res = await fetch(`/api/gsheet-proxy?url=${encodeURIComponent(target)}`);
    }
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data.notes)) return [];
    return (data.notes as FollowupNote[]).map((n) => ({
      ...n,
      ca: String(n.ca ?? '').trim(),
      recordKey: String(n.recordKey ?? '').trim(),
      officeCode: String(n.officeCode ?? '').trim(),
      employeeId: String(n.employeeId ?? '').trim(),
    }));
  }

  if (config.mode === 'sheet_id' && config.sheetUrlOrId.trim()) {
    const sheetId = extractSpreadsheetId(config.sheetUrlOrId);
    const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:json&sheet=FOLLOWUP_NOTES`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const text = await res.text();
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start === -1 || end === -1) return [];
    const json = JSON.parse(text.slice(start, end + 1));
    const cols: string[] = (json.table?.cols || []).map((c: { label?: string; id?: string }) =>
      String(c.label || c.id || '').trim()
    );
    return (json.table?.rows || [])
      .map((row: { c?: ({ v?: unknown; f?: string } | null)[] }) => {
        const obj: Record<string, string> = {};
        (row.c || []).forEach((cell, idx) => {
          obj[cols[idx] || `col_${idx}`] = cell ? String(cell.f ?? cell.v ?? '').trim() : '';
        });
        return {
          id: obj.id || '',
          recordKey: obj.recordKey || '',
          reportType: (obj.reportType || 'ZCANR030') as FollowupReportType,
          category: (obj.category === 'other' ? 'other' : 'electricity') as 'electricity' | 'other',
          ca: obj.ca || '',
          customerName: obj.customerName || '',
          officeCode: obj.officeCode || '',
          officeName: obj.officeName || '',
          status: (obj.status || 'contacted') as FollowupStatus,
          note: obj.note || '',
          promiseDate: obj.promiseDate || '',
          employeeId: obj.employeeId || '',
          employeeName: obj.employeeName || '',
          department: obj.department || '',
          createdAt: obj.createdAt || new Date().toISOString(),
        };
      })
      .filter((n: FollowupNote) => Boolean(n.recordKey));
  }

  return [];
}

export async function pushFollowupNoteToSheet(
  config: GoogleSheetConfig,
  note: FollowupNote
): Promise<boolean> {
  if (config.mode !== 'apps_script' || !config.appsScriptUrl.trim()) {
    return false;
  }
  const url = config.appsScriptUrl.trim();
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'append_followup_note', note }),
    });
    return res.ok;
  } catch {
    const res = await fetch(`/api/gsheet-proxy?url=${encodeURIComponent(url)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'append_followup_note', note }),
    });
    return res.ok;
  }
}
