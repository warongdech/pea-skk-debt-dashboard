import * as XLSX from 'xlsx';
import type {
  DebtSnapshot,
  DebtStore,
  MainOfficeCode,
  SnapshotHistoryPoint,
  Zcair019Record,
  Zcajr001Plan,
  Zcanr030OverdueCustomer,
  Zcanr030SummaryRow,
  Zcanr054Item,
} from '../types/debt';
import { OFFICE_MAP } from '../types/debt';
import { getAgingBucket, isElectricityInstallment } from './sapParser';

const STORAGE_KEY = 'pea_skk_gsheet_config_v3';

export interface GoogleSheetConfig {
  mode: 'sheet_id' | 'apps_script';
  sheetUrlOrId: string;
  appsScriptUrl: string;
  autoSync: boolean;
}

export const DEFAULT_SHEET_CONFIG: GoogleSheetConfig = {
  mode: 'apps_script',
  sheetUrlOrId:
    'https://docs.google.com/spreadsheets/d/1JAqRzWmkJt7lq4r1SjOITqUjmQ8sm2GNjDqTMOx6OCs/edit?usp=sharing',
  appsScriptUrl:
    'https://script.google.com/macros/s/AKfycbwAMniw_G4j2DSTxR8mvw2TALYdi4tPtWxtZ412TzmaUBQZQwXruCRLiVCj3KhgFsQB/exec',
  autoSync: true,
};

export function loadSheetConfig(): GoogleSheetConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GoogleSheetConfig>;
      return {
        ...DEFAULT_SHEET_CONFIG,
        ...parsed,
        sheetUrlOrId: parsed.sheetUrlOrId || DEFAULT_SHEET_CONFIG.sheetUrlOrId,
        appsScriptUrl: parsed.appsScriptUrl || DEFAULT_SHEET_CONFIG.appsScriptUrl,
      };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_SHEET_CONFIG };
}

export function saveSheetConfig(config: GoogleSheetConfig) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : trimmed;
}

async function fetchGvizSheet(spreadsheetId: string, sheetName: string): Promise<Record<string, unknown>[]> {
  const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`ไม่สามารถดึงแท็บ ${sheetName} ได้ (HTTP ${res.status})`);
  const text = await res.text();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error(`แท็บ ${sheetName} ไม่สามารถอ่านได้ (กรุณาเปิดแชร์ "ทุกคนที่มีลิงก์ดูได้")`);
  const json = JSON.parse(text.slice(start, end + 1));
  if (json.status === 'error') throw new Error(json.errors?.[0]?.detailed_message || `Error in ${sheetName}`);
  const cols: string[] = (json.table?.cols || []).map((c: { label?: string; id?: string }) =>
    String(c.label || c.id || '').trim()
  );
  return (json.table?.rows || []).map((row: { c?: ({ v?: unknown; f?: string } | null)[] }) => {
    const obj: Record<string, unknown> = {};
    (row.c || []).forEach((cell, idx) => {
      obj[cols[idx] || `col_${idx}`] = cell ? (cell.f ?? cell.v ?? '') : '';
    });
    return obj;
  });
}

const s = (v: unknown) => String(v ?? '').trim();

/** Convert Google Sheets auto-parsed ISO date (e.g. "2569-11-29T17:00:00.000Z" or "2026-11-29T17:00:00.000Z") back to local Thai Date */
function parseSheetDateValue(raw: string): Date | null {
  const val = raw.trim();
  if (!val) return null;
  if (/^\d{4}-\d{2}-\d{2}T/.test(val)) {
    const d = new Date(val);
    if (!isNaN(d.getTime())) {
      // Shift to Asia/Bangkok (+07:00) using UTC getters
      const bkk = new Date(d.getTime() + 7 * 3600 * 1000);
      let y = bkk.getUTCFullYear();
      if (y > 2400) y -= 543;
      return new Date(y, bkk.getUTCMonth(), bkk.getUTCDate());
    }
  }
  const dot = val.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (dot) {
    let y = parseInt(dot[3], 10);
    if (y > 2400) y -= 543;
    return new Date(y, parseInt(dot[2], 10) - 1, parseInt(dot[1], 10));
  }
  return null;
}

function normalizeSheetDateDot(raw: string, fallback: string): string {
  const d = parseSheetDateValue(raw);
  if (!d) return raw || fallback;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${d.getFullYear()}`;
}

function normalizeSheetDateThai(rawThai: string, rawDot: string, fallback: string, shortYear = false): string {
  const d = parseSheetDateValue(rawThai) || parseSheetDateValue(rawDot);
  if (d && (/^\d{4}-\d{2}-\d{2}T/.test(rawThai.trim()) || !rawThai.trim())) {
    const formatted = d.toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    return shortYear ? formatted.replace('25', '') : formatted;
  }
  return rawThai || fallback;
}
const toNum = (v: unknown) => {
  const n = Number(String(v ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : 0;
};

function mapR030Summary(rows: Record<string, unknown>[]): Zcanr030SummaryRow[] {
  return rows
    .filter((r) => ['D051', 'D052', 'D053'].includes(s(r.mainCode)))
    .map((r) => ({
      mainCode: s(r.mainCode) as MainOfficeCode,
      officeCode: s(r.officeCode),
      officeName: s(r.officeName) || OFFICE_MAP[s(r.officeCode)]?.name || s(r.officeCode),
      acctClass: s(r.acctClass),
      agingBucket: s(r.agingBucket) as Zcanr030SummaryRow['agingBucket'],
      billCount: toNum(r.billCount),
      caCount: toNum(r.caCount),
      amount: toNum(r.amount),
    }));
}

function mapR030Overdue(rows: Record<string, unknown>[]): Zcanr030OverdueCustomer[] {
  return rows
    .filter((r) => ['D051', 'D052', 'D053'].includes(s(r.mainCode)))
    .map((r) => {
      const days = toNum(r.maxDaysOverdue);
      const officeCode = s(r.officeCode);
      return {
        ca: s(r.ca),
        mainCode: s(r.mainCode) as MainOfficeCode,
        officeCode,
        officeName: s(r.officeName) || OFFICE_MAP[officeCode]?.name || officeCode,
        route: s(r.route),
        customerName: s(r.customerName),
        acctClass: s(r.acctClass),
        rateType: s(r.rateType),
        paymentMethod: s(r.paymentMethod),
        billCount: toNum(r.billCount) || 1,
        overdueAmount: toNum(r.overdueAmount),
        maxDaysOverdue: days,
        agingBucket: (s(r.agingBucket) as Zcanr030OverdueCustomer['agingBucket']) || getAgingBucket(days),
        oldestDueDate: s(r.oldestDueDate),
        dunningLocked: ['TRUE', 'true', 'X', '1'].includes(s(r.dunningLocked)),
        hasInstallment: ['TRUE', 'true', 'X', '1'].includes(s(r.hasInstallment)),
        glAccount: s(r.glAccount),
        isPostOffset121: ['TRUE', 'true', 'X', '1'].includes(s(r.isPostOffset121)) || s(r.glAccount).startsWith('121'),
        billCategory: (s(r.billCategory) as Zcanr030OverdueCustomer['billCategory']) || 'normal',
        normalAmount: toNum(r.normalAmount),
        adjustedAmount: toNum(r.adjustedAmount),
        billMonths: s(r.billMonths),
        billDetails: s(r.billDetails),
      };
    });
}

function mapN054(rows: Record<string, unknown>[]): Zcanr054Item[] {
  return rows
    .filter((r) => ['D051', 'D052', 'D053'].includes(s(r.mainCode)))
    .map((r, idx) => {
      const days = toNum(r.daysOverdue);
      const officeCode = s(r.officeCode);
      return {
        id: s(r.id) || `N54-${idx + 1}`,
        mainCode: s(r.mainCode) as MainOfficeCode,
        officeCode,
        officeName: s(r.officeName) || OFFICE_MAP[officeCode]?.name || officeCode,
        controlAcctCode: s(r.controlAcctCode),
        controlAcctName: s(r.controlAcctName),
        route: s(r.route),
        acctClass: s(r.acctClass),
        ca: s(r.ca),
        customerName: s(r.customerName),
        description: s(r.description),
        docType: s(r.docType),
        docDate: s(r.docDate),
        postingDate: s(r.postingDate),
        docNo: s(r.docNo),
        invoiceNo: s(r.invoiceNo),
        installmentDoc: s(r.installmentDoc),
        amount: toNum(r.amount),
        dueDate: s(r.dueDate),
        daysOverdue: days,
        agingBucket: (s(r.agingBucket) as Zcanr054Item['agingBucket']) || getAgingBucket(days),
        dunningLocked: ['TRUE', 'true', 'X', '1'].includes(s(r.dunningLocked)),
        salesOrderNo: s(r.salesOrderNo),
        requestNo: s(r.requestNo),
      };
    });
}

function mapJ001(rows: Record<string, unknown>[]): Zcajr001Plan[] {
  const planMap = new Map<string, Zcajr001Plan>();
  for (const r of rows) {
    const mainCode = s(r.mainCode);
    if (!['D051', 'D052', 'D053'].includes(mainCode)) continue;
    const planDoc = s(r.planDoc);
    if (!planDoc) continue;
    const officeCode = s(r.officeCode);
    const itemType = s(r.itemType);
    if (!planMap.has(planDoc)) {
      planMap.set(planDoc, {
        planDoc,
        category: (s(r.category) as 'electricity' | 'other') || (isElectricityInstallment(itemType) ? 'electricity' : 'other'),
        mainCode: mainCode as MainOfficeCode,
        officeCode,
        officeName: s(r.officeName) || OFFICE_MAP[officeCode]?.name || officeCode,
        ca: s(r.ca),
        customerName: s(r.customerName),
        sourceDoc: s(r.sourceDoc),
        invoiceNo: s(r.invoiceNo),
        itemType,
        originalAmount: toNum(r.originalAmount),
        remainingAmount: 0,
        overdueAmount: 0,
        due30Amount: 0,
        overdueCount: 0,
        due30Count: 0,
        totalUnpaidCount: 0,
        maxDaysOverdue: -99999,
        nextDueDate: s(r.dueDate),
        createdBy: s(r.createdBy),
        acctClass: s(r.acctClass),
        planStatus: 'future',
        installments: [],
      });
    }
    const plan = planMap.get(planDoc)!;
    const days = toNum(r.daysOverdue);
    const amt = toNum(r.amount);
    const status = (s(r.status) || (days > 0 ? 'overdue' : days >= -30 ? 'due30' : 'future')) as
      | 'overdue'
      | 'due30'
      | 'future'
      | 'paid'
      | 'reversed';
    plan.installments.push({
      installmentNo: toNum(r.installmentNo),
      dueDate: s(r.dueDate),
      amount: amt,
      payDate: s(r.payDate),
      reverseDate: s(r.reverseDate),
      daysOverdue: days,
      status,
      note: s(r.note),
    });
    if (status !== 'paid' && status !== 'reversed') {
      plan.remainingAmount = Math.round((plan.remainingAmount + amt) * 100) / 100;
      plan.totalUnpaidCount++;
      if (days > plan.maxDaysOverdue) {
        plan.maxDaysOverdue = days;
        plan.nextDueDate = s(r.dueDate);
      }
      if (status === 'overdue') {
        plan.overdueAmount = Math.round((plan.overdueAmount + amt) * 100) / 100;
        plan.overdueCount++;
      } else if (status === 'due30') {
        plan.due30Amount = Math.round((plan.due30Amount + amt) * 100) / 100;
        plan.due30Count++;
      }
    }
  }
  return Array.from(planMap.values()).map((p) => {
    p.installments.sort((a, b) => a.installmentNo - b.installmentNo);
    p.planStatus = p.overdueCount > 0 ? 'overdue' : p.due30Count > 0 ? 'due30' : 'future';
    if (p.maxDaysOverdue === -99999) p.maxDaysOverdue = 0;
    return p;
  });
}

function mapI019(rows: Record<string, unknown>[]): Zcair019Record[] {
  return rows
    .filter((r) => ['D051', 'D052', 'D053'].includes(s(r.mainCode)))
    .map((r, idx) => {
      const depositAmount = toNum(r.depositAmount);
      const debtTotal = toNum(r.debtTotal);
      const netBalance = toNum(r.netBalance);
      const officeCode = s(r.officeCode);
      return {
        id: s(r.id) || `I19-${idx + 1}`,
        seq: toNum(r.seq) || idx + 1,
        mainCode: s(r.mainCode) as MainOfficeCode,
        officeCode,
        officeName: s(r.officeName) || OFFICE_MAP[officeCode]?.name || officeCode,
        route: s(r.route),
        ca: s(r.ca),
        contractNo: s(r.contractNo),
        customerName: s(r.customerName),
        acctClass: s(r.acctClass),
        contractClass: s(r.contractClass),
        meterSize: s(r.meterSize),
        wmsStatus: s(r.wmsStatus),
        wmsDate: s(r.wmsDate),
        dmStatus: s(r.dmStatus),
        dmDate: s(r.dmDate),
        daysDisconnected: toNum(r.daysDisconnected),
        depositNo: s(r.depositNo),
        depositType: s(r.depositType),
        depositStatus: s(r.depositStatus),
        depositReceipt: s(r.depositReceipt),
        depositAmount,
        debtNet: toNum(r.debtNet),
        debtVat: toNum(r.debtVat),
        debtTotal,
        netBalance,
        actionGroup:
          depositAmount > 0 && netBalance <= 0
            ? 'ready_full_offset'
            : depositAmount > 0
              ? 'partial_offset'
              : 'no_deposit',
        billCount: toNum(r.billCount) || 1,
        latestBillMonth: s(r.latestBillMonth),
        bills: [],
      };
    });
}

function mapHistory(rows: Record<string, unknown>[]): SnapshotHistoryPoint[] {
  return rows
    .filter((r) => s(r.roundDate))
    .map((r) => {
      const elecOverdueAmt = toNum(r.elecOverdueAmt);
      const otherDebtAmt = toNum(r.otherDebtAmt);
      const hasElecSplit = r.elecExistingAmt !== undefined && r.elecExistingAmt !== '';
      const hasOtherSplit = r.otherExistingAmt !== undefined && r.otherExistingAmt !== '';
      return {
        roundDate: normalizeSheetDateDot(s(r.roundDate), s(r.roundDate)),
        roundLabel: normalizeSheetDateThai(s(r.roundLabel), s(r.roundDate), s(r.roundDate), true),
        elecOverdueAmt,
        elecOverdueCA: toNum(r.elecOverdueCA),
        elecExistingAmt: hasElecSplit ? toNum(r.elecExistingAmt) : elecOverdueAmt,
        elecNewAmt: hasElecSplit ? toNum(r.elecNewAmt) : 0,
        elecClearedAmt: toNum(r.elecClearedAmt),
        elecClearedCA: toNum(r.elecClearedCA),
        elecOver1YAmt: toNum(r.elecOver1YAmt),
        elecPrivSmallAmt: toNum(r.elecPrivSmallAmt),
        elecPrivLargeAmt: toNum(r.elecPrivLargeAmt),
        elecGovAmt: toNum(r.elecGovAmt),
        elecStateEntAmt: toNum(r.elecStateEntAmt),
        elecGovLargeAmt: toNum(r.elecGovLargeAmt),
        elecDepositAmt: toNum(r.elecDepositAmt),
        elecInstallmentAmt: toNum(r.elecInstallmentAmt),
        otherDebtAmt,
        otherDebtCount: toNum(r.otherDebtCount),
        otherGeneralAmt: r.otherGeneralAmt !== undefined && r.otherGeneralAmt !== '' ? toNum(r.otherGeneralAmt) : otherDebtAmt,
        other1291Amt: toNum(r.other1291Amt),
        otherExistingAmt: hasOtherSplit ? toNum(r.otherExistingAmt) : otherDebtAmt,
        otherNewAmt: hasOtherSplit ? toNum(r.otherNewAmt) : 0,
        otherClearedAmt: toNum(r.otherClearedAmt),
        otherOver1YAmt: toNum(r.otherOver1YAmt),
        otherInstallmentAmt: toNum(r.otherInstallmentAmt),
      };
    });
}

export async function fetchStoreFromGoogleSheet(config: GoogleSheetConfig): Promise<DebtStore> {
  let raw: Record<string, Record<string, unknown>[]> = {};

  if (config.mode === 'apps_script') {
    const url = config.appsScriptUrl.trim();
    if (!url) throw new Error('กรุณาระบุ Google Apps Script Web App URL');
    let res: Response;
    try {
      res = await fetch(url);
    } catch {
      res = await fetch(`/api/gsheet-proxy?url=${encodeURIComponent(url)}`);
    }
    if (!res.ok) throw new Error(`Apps Script HTTP ${res.status}`);
    raw = await res.json();
  } else {
    const sheetId = extractSpreadsheetId(config.sheetUrlOrId);
    if (!sheetId) throw new Error('กรุณาระบุ Google Sheet URL หรือ Spreadsheet ID');
    const [meta, history, r030Sum, r030Cur, r030Prev, i019Cur, n054Cur, n054Prev, j001Cur] =
      await Promise.all([
        fetchGvizSheet(sheetId, 'META').catch(() => []),
        fetchGvizSheet(sheetId, 'HISTORY').catch(() => []),
        fetchGvizSheet(sheetId, 'R030_SUMMARY').catch(() => []),
        fetchGvizSheet(sheetId, 'R030_CUR').catch(() => []),
        fetchGvizSheet(sheetId, 'R030_PREV').catch(() => []),
        fetchGvizSheet(sheetId, 'I019_CUR').catch(() => []),
        fetchGvizSheet(sheetId, 'N054_CUR').catch(() => []),
        fetchGvizSheet(sheetId, 'N054_PREV').catch(() => []),
        fetchGvizSheet(sheetId, 'J001_CUR').catch(() => []),
      ]);
    raw = { meta, history, r030Sum, r030Cur, r030Prev, i019Cur, n054Cur, n054Prev, j001Cur };
  }

  const metaMap = new Map(
    (raw.meta || []).map((r) => [s(r.key || Object.values(r)[0]), s(r.value || Object.values(r)[1])])
  );

  const rawReportDate = metaMap.get('reportDate') || '';
  const rawReportDateThai = metaMap.get('reportDateThai') || '';

  const current: DebtSnapshot = {
    reportDate: normalizeSheetDateDot(rawReportDate, '23.11.2026'),
    reportDateThai: normalizeSheetDateThai(rawReportDateThai, rawReportDate, '23 พ.ย. 2569', false),
    generatedAt: new Date().toISOString(),
    zcanr030Summary: mapR030Summary(raw.r030Sum || []),
    zcanr030Overdue: mapR030Overdue(raw.r030Cur || []),
    zcair019: mapI019(raw.i019Cur || []),
    zcanr054: mapN054(raw.n054Cur || []),
    zcajr001Plans: mapJ001(raw.j001Cur || []),
  };

  const hasPrev = (raw.r030Prev || []).length > 0 || (raw.n054Prev || []).length > 0;
  const previous: DebtSnapshot | null = hasPrev
    ? {
        reportDate: metaMap.get('prevReportDate') || '',
        reportDateThai: metaMap.get('prevReportDateThai') || 'รอบก่อนหน้า',
        generatedAt: '',
        zcanr030Summary: [],
        zcanr030Overdue: mapR030Overdue(raw.r030Prev || []),
        zcair019: [],
        zcanr054: mapN054(raw.n054Prev || []),
        zcajr001Plans: [],
      }
    : null;

  return {
    current,
    previous,
    history: mapHistory(raw.history || []),
  };
}

/** Chunked push directly to Apps Script (6-min limit, avoids Netlify 10s 504 timeout) */
export async function pushStoreToAppsScript(
  appsScriptUrl: string,
  store: DebtStore,
  onProgress?: (msg: string, percent?: number) => void
): Promise<void> {
  const url = appsScriptUrl.trim();

  const postChunk = async (payload: Record<string, unknown>, attempt = 1): Promise<void> => {
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      });
    } catch {
      // Fallback to Netlify proxy if direct call blocked by local network
      res = await fetch(`/api/gsheet-proxy?url=${encodeURIComponent(url)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      });
    }
    const text = await res.text().catch(() => '');
    if ((res.status === 504 || res.status === 502) && attempt < 3) {
      await new Promise((r) => setTimeout(r, 1500 * attempt));
      return postChunk(payload, attempt + 1);
    }
    if (!res.ok) {
      throw new Error(`ส่งข้อมูลไปยัง Apps Script ไม่สำเร็จ (HTTP ${res.status}) ${text.slice(0, 120)}`);
    }
    try {
      const json = JSON.parse(text) as { ok?: boolean; error?: string };
      if (json.ok !== true) {
        throw new Error(json.error || 'Apps Script ไม่ได้ตอบกลับ ok: true');
      }
    } catch (parseErr) {
      if (text.trim().startsWith('<')) {
        throw new Error(
          'Apps Script ตอบกลับเป็นหน้า HTML (ไม่ได้เปิดสิทธิ์ "ทุกคน / Anyone") — กรุณาไปที่ Apps Script > Deploy > Manage deployments > เปลี่ยน Who has access เป็น "ทุกคน (Anyone)"'
        );
      }
      throw parseErr instanceof Error ? parseErr : new Error('Apps Script ตอบกลับรูปแบบไม่ถูกต้อง');
    }
  };

  // 1. Clear old current sheets and write META + HISTORY + R030_SUMMARY + I019_CUR + N054_CUR + J001_CUR
  onProgress?.('กำลังล้างข้อมูลรอบเก่า บันทึกสรุป HISTORY และข้อมูลหลักลง Google Sheets...', 42);
  const flatJ01 = store.current.zcajr001Plans.flatMap((p) =>
    p.installments.map((inst) => ({
      planDoc: p.planDoc,
      category: p.category,
      mainCode: p.mainCode,
      officeCode: p.officeCode,
      officeName: p.officeName,
      ca: p.ca,
      customerName: p.customerName,
      sourceDoc: p.sourceDoc,
      invoiceNo: p.invoiceNo,
      itemType: p.itemType,
      originalAmount: p.originalAmount,
      createdBy: p.createdBy,
      acctClass: p.acctClass,
      installmentNo: inst.installmentNo,
      dueDate: inst.dueDate,
      amount: inst.amount,
      payDate: inst.payDate,
      reverseDate: inst.reverseDate,
      daysOverdue: inst.daysOverdue,
      status: inst.status,
      note: inst.note,
    }))
  );

  await postChunk({
    action: 'begin_round',
    meta: [
      { key: 'reportDate', value: store.current.reportDate },
      { key: 'reportDateThai', value: store.current.reportDateThai },
      { key: 'prevReportDate', value: store.previous?.reportDate || '' },
      { key: 'prevReportDateThai', value: store.previous?.reportDateThai || '' },
    ],
    history: store.history,
    r030Sum: store.current.zcanr030Summary,
    i019Cur: store.current.zcair019.map(({ bills: _b, ...rest }) => rest),
    n054Cur: store.current.zcanr054,
    j001Cur: flatJ01,
  });

  // 2. Chunked upload for ALL R030_CUR rows (100% of current round; clears old rows on first chunk)
  const allR030 = store.current.zcanr030Overdue;
  const chunkSize = 2000;
  const total = allR030.length;
  if (total === 0) {
    await postChunk({
      action: 'append_r030_chunk',
      isFirst: true,
      rows: [],
    });
    return;
  }
  for (let i = 0; i < total; i += chunkSize) {
    const chunk = allR030.slice(i, i + chunkSize);
    const sent = Math.min(i + chunkSize, total);
    const pct = total > 0 ? Math.min(99, Math.round(45 + (sent / total) * 54)) : 99;
    onProgress?.(
      `กำลังส่งรายชื่อค้างชำระ ZCANR030 ทั้งหมด (${sent.toLocaleString('th-TH')} / ${total.toLocaleString('th-TH')} ราย)...`,
      pct
    );
    await postChunk({
      action: 'append_r030_chunk',
      isFirst: i === 0,
      rows: chunk,
    });
  }
}

export function exportGoogleSheetsTemplate(store: DebtStore) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet([
      { key: 'reportDate', value: store.current.reportDate },
      { key: 'reportDateThai', value: store.current.reportDateThai },
      { key: 'prevReportDate', value: store.previous?.reportDate || '' },
      { key: 'prevReportDateThai', value: store.previous?.reportDateThai || '' },
    ]),
    'META'
  );
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(store.history), 'HISTORY');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(store.current.zcanr030Summary), 'R030_SUMMARY');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(store.current.zcanr030Overdue), 'R030_CUR');
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(store.current.zcair019.map(({ bills: _b, ...r }) => r)),
    'I019_CUR'
  );
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(store.current.zcanr054), 'N054_CUR');
  const flatJ01 = store.current.zcajr001Plans.flatMap((p) =>
    p.installments.map((inst) => ({
      planDoc: p.planDoc,
      category: p.category,
      mainCode: p.mainCode,
      officeCode: p.officeCode,
      officeName: p.officeName,
      ca: p.ca,
      customerName: p.customerName,
      sourceDoc: p.sourceDoc,
      invoiceNo: p.invoiceNo,
      itemType: p.itemType,
      originalAmount: p.originalAmount,
      createdBy: p.createdBy,
      acctClass: p.acctClass,
      installmentNo: inst.installmentNo,
      dueDate: inst.dueDate,
      amount: inst.amount,
      payDate: inst.payDate,
      reverseDate: inst.reverseDate,
      daysOverdue: inst.daysOverdue,
      status: inst.status,
      note: inst.note,
    }))
  );
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(flatJ01), 'J001_CUR');
  XLSX.writeFile(wb, `PEA_SKK_Hybrid_GoogleSheet_${store.current.reportDate}.xlsx`);
}

export const APPS_SCRIPT_CODE = `// วางโค้ดนี้ใน Google Sheets > ส่วนขยาย > Apps Script > Deploy as Web App (ทุกคน)
function doGet(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const readTab = (name) => {
    const sh = ss.getSheetByName(name);
    if (!sh) return [];
    const vals = sh.getDataRange().getValues();
    if (vals.length < 2) return [];
    const headers = vals[0];
    return vals.slice(1).map(row => {
      const obj = {};
      headers.forEach((h, i) => obj[h] = row[i]);
      return obj;
    });
  };
  if (e && e.parameter && e.parameter.action === 'get_notes') {
    return ContentService.createTextOutput(JSON.stringify({
      notes: readTab('FOLLOWUP_NOTES')
    })).setMimeType(ContentService.MimeType.JSON);
  }
  return ContentService.createTextOutput(JSON.stringify({
    meta: readTab('META'),
    history: readTab('HISTORY'),
    r030Sum: readTab('R030_SUMMARY'),
    r030Cur: readTab('R030_CUR'),
    r030Prev: readTab('R030_PREV'),
    i019Cur: readTab('I019_CUR'),
    n054Cur: readTab('N054_CUR'),
    n054Prev: readTab('N054_PREV'),
    j001Cur: readTab('J001_CUR'),
    notes: readTab('FOLLOWUP_NOTES')
  })).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const req = JSON.parse(e.postData.contents);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const getOrCreate = (name) => ss.getSheetByName(name) || ss.insertSheet(name);
  const copyTab = (srcName, dstName) => {
    const src = ss.getSheetByName(srcName);
    if (!src || src.getLastRow() < 2) return;
    const dst = getOrCreate(dstName);
    dst.clearContents();
    const data = src.getDataRange().getValues();
    dst.getRange(1, 1, data.length, data[0].length).setValues(data);
  };
  const writeRows = (name, rows, append) => {
    const sh = getOrCreate(name);
    if (!append) sh.clearContents();
    if (!rows || !rows.length) return;
    const headers = Object.keys(rows[0]);
    const values = rows.map(r => headers.map(h => r[h] ?? ''));
    if (!append || sh.getLastRow() === 0) {
      sh.getRange(1, 1, values.length + 1, headers.length).setValues([headers, ...values]);
    } else {
      const startRow = sh.getLastRow() + 1;
      sh.getRange(startRow, 1, values.length, headers.length).setValues(values);
    }
  };

  if (req.action === 'begin_round') {
    copyTab('R030_CUR', 'R030_PREV');
    copyTab('N054_CUR', 'N054_PREV');
    writeRows('META', req.meta, false);
    writeRows('HISTORY', req.history, false);
    writeRows('R030_SUMMARY', req.r030Sum, false);
    writeRows('I019_CUR', req.i019Cur, false);
    writeRows('N054_CUR', req.n054Cur, false);
    writeRows('J001_CUR', req.j001Cur, false);
  } else if (req.action === 'append_r030_chunk') {
    writeRows('R030_CUR', req.rows, !req.isFirst);
  } else if (req.action === 'append_followup_note') {
    writeRows('FOLLOWUP_NOTES', [req.note], true);
  }
  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}`;
