import * as XLSX from 'xlsx';
import type {
  AgingBucket,
  DebtSnapshot,
  DebtStore,
  MainOfficeCode,
  Zcair019Record,
  Zcajr001Plan,
  Zcanr030OverdueCustomer,
  Zcanr030SummaryRow,
  Zcanr054Item,
} from '../types/debt';
import { OFFICE_MAP } from '../types/debt';
import { buildHistoryPoint } from './deltaEngine';

const ALLOWED_MAIN = new Set<MainOfficeCode>(['D051', 'D052', 'D053']);

function parseDate(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date && !isNaN(val.getTime())) return val;
  if (typeof val === 'number' && val > 25000) {
    const d = new Date(Math.round((val - 25569) * 86400 * 1000));
    return isNaN(d.getTime()) ? null : d;
  }
  const s = String(val).trim();
  const m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!m) return null;
  let y = parseInt(m[3], 10);
  if (y > 2400) y -= 543;
  return new Date(y, parseInt(m[2], 10) - 1, parseInt(m[1], 10));
}

function diffDays(refDate: Date, targetDate: Date | null): number {
  if (!targetDate) return 0;
  return Math.floor((refDate.getTime() - targetDate.getTime()) / 86400000);
}

export function getAgingBucket(days: number): AgingBucket {
  if (days > 365) return 'เกิน 1 ปี';
  if (days > 180) return '181-365 วัน';
  if (days > 90) return '91-180 วัน';
  if (days > 60) return '61-90 วัน';
  if (days > 30) return '31-60 วัน';
  if (days > 0) return '1-30 วัน';
  return 'ยังไม่ครบกำหนด';
}

export function isElectricityInstallment(itemType: string): boolean {
  const s = String(itemType || '').trim();
  return s.includes('ค่าไฟ') || s.includes('วางบิลครั้งสุดท้าย');
}

export function detectReportType(
  fileName: string,
  rows: unknown[][]
): 'ZCANR030' | 'ZCANR054' | 'ZCAJR001' | 'ZCAIR019' | 'UNKNOWN' {
  const upper = fileName.toUpperCase();
  if (upper.includes('ZCANR030')) return 'ZCANR030';
  if (upper.includes('ZCANR054')) return 'ZCANR054';
  if (upper.includes('ZCAJR001')) return 'ZCAJR001';
  if (upper.includes('ZCAIR019')) return 'ZCAIR019';
  const headText = rows.slice(0, 18).map((r) => r.join(' ')).join(' ');
  if (headText.includes('ZCANR030')) return 'ZCANR030';
  if (headText.includes('ZCANR054')) return 'ZCANR054';
  if (headText.includes('ZCAJR001')) return 'ZCAJR001';
  if (headText.includes('ZCAIR019')) return 'ZCAIR019';
  return 'UNKNOWN';
}

function formatThaiBillMonth(d: Date | null): string {
  if (!d) return '';
  const m = d.toLocaleDateString('th-TH', { month: 'short' });
  const y = String(d.getFullYear() + 543).slice(-2);
  return `${m} ${y}`;
}

export function parseZcanr030Rows(
  rows: unknown[][],
  refDate = new Date()
): { summary: Zcanr030SummaryRow[]; overdue: Zcanr030OverdueCustomer[] } {
  const summaryMap = new Map<string, Zcanr030SummaryRow & { _caSet: Set<string> }>();
  const overdueMap = new Map<
    string,
    Zcanr030OverdueCustomer & {
      _monthSet: Set<string>;
      _bills: { month: string; dueDate: string; amount: number; days: number; type: string; docNo: string }[];
    }
  >();

  for (let i = 15; i < rows.length; i++) {
    const r = rows[i];
    const mainCode = String(r[1] || '').trim() as MainOfficeCode;
    if (!ALLOWED_MAIN.has(mainCode)) continue;

    const officeCode = String(r[3] || `${mainCode}01`).trim();
    const officeName = String(r[6] || OFFICE_MAP[officeCode]?.name || officeCode).trim();
    const acctClass = String(r[8] || '(ไม่ระบุ)').trim();
    const route = String(r[10] || '').trim();
    const ca = String(r[11] || '').trim();
    const customerName = String(r[12] || '').trim();
    const rateType = String(r[13] || '').trim();
    const amount = Math.round((Number(r[15]) || 0) * 100) / 100;
    const dueStr = String(r[18] || r[17] || '').trim();
    const daysOverdue = diffDays(refDate, parseDate(dueStr));
    const bucket = getAgingBucket(daysOverdue);
    const hasInstallment = Boolean(String(r[19] || '').trim());
    const docType = String(r[20] || '').trim().toUpperCase();
    const glAccount = String(r[21] || '').trim();
    const paymentMethod = String(r[22] || '').trim();
    const dunningLocked = String(r[24] || '').trim().toUpperCase() === 'X';
    const isPostOffset121 = glAccount.startsWith('121') || dunningLocked;
    const isAdjusted = docType !== 'IN' || glAccount === '12010020';

    const sumKey = `${officeCode}|${acctClass}|${bucket}`;
    let sRow = summaryMap.get(sumKey);
    if (!sRow) {
      sRow = {
        mainCode,
        officeCode,
        officeName,
        acctClass,
        agingBucket: bucket,
        billCount: 0,
        caCount: 0,
        amount: 0,
        _caSet: new Set(),
      };
      summaryMap.set(sumKey, sRow);
    }
    sRow.billCount += 1;
    sRow._caSet.add(ca);
    sRow.amount = Math.round((sRow.amount + amount) * 100) / 100;

    if (daysOverdue > 0 && amount > 0) {
      let cRow = overdueMap.get(ca);
      if (!cRow) {
        cRow = {
          ca,
          mainCode,
          officeCode,
          officeName,
          route,
          customerName,
          acctClass,
          rateType,
          paymentMethod,
          billCount: 0,
          overdueAmount: 0,
          maxDaysOverdue: daysOverdue,
          agingBucket: bucket,
          oldestDueDate: dueStr,
          dunningLocked,
          hasInstallment,
          glAccount,
          isPostOffset121,
          billCategory: isAdjusted ? 'adjusted' : 'normal',
          normalAmount: 0,
          adjustedAmount: 0,
          _monthSet: new Set<string>(),
          _bills: [],
        };
        overdueMap.set(ca, cRow);
      }
      const bm = formatThaiBillMonth(parseDate(r[17] || dueStr));
      if (bm) cRow._monthSet.add(bm);
      const docNo = String(r[14] || r[16] || '').trim();
      cRow._bills.push({
        month: bm || dueStr || '-',
        dueDate: dueStr || '-',
        amount,
        days: daysOverdue,
        type: isAdjusted ? 'adjusted' : 'normal',
        docNo,
      });
      cRow.billCount += 1;
      cRow.overdueAmount = Math.round((cRow.overdueAmount + amount) * 100) / 100;
      if (isAdjusted) {
        cRow.adjustedAmount = Math.round(((cRow.adjustedAmount || 0) + amount) * 100) / 100;
      } else {
        cRow.normalAmount = Math.round(((cRow.normalAmount || 0) + amount) * 100) / 100;
      }
      if ((cRow.normalAmount || 0) > 0 && (cRow.adjustedAmount || 0) > 0) cRow.billCategory = 'mixed';
      else if ((cRow.adjustedAmount || 0) > 0) cRow.billCategory = 'adjusted';
      else cRow.billCategory = 'normal';

      if (daysOverdue > cRow.maxDaysOverdue) {
        cRow.maxDaysOverdue = daysOverdue;
        cRow.agingBucket = bucket;
        cRow.oldestDueDate = dueStr;
      }
      if (dunningLocked) cRow.dunningLocked = true;
      if (isPostOffset121) cRow.isPostOffset121 = true;
      if (hasInstallment) cRow.hasInstallment = true;
    }
  }

  const summary = Array.from(summaryMap.values()).map(({ _caSet, ...rest }) => ({
    ...rest,
    caCount: _caSet.size,
  }));
  const overdue = Array.from(overdueMap.values())
    .map(({ _monthSet, _bills, ...rest }) => {
      const sortedBills = _bills.sort((a, b) => b.days - a.days);
      return {
        ...rest,
        billMonths: Array.from(_monthSet).join(', '),
        billDetails:
          sortedBills.length > 1
            ? sortedBills
                .map((b) => `${b.month}|${b.dueDate}|${b.amount}|${b.days}|${b.type}|${b.docNo}`)
                .join(';;')
            : '',
      };
    })
    .sort((a, b) => b.overdueAmount - a.overdueAmount);
  return { summary, overdue };
}

export function parseZcanr054Rows(rows: unknown[][], refDate = new Date()): Zcanr054Item[] {
  const items: Zcanr054Item[] = [];
  let idx = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const mainCode = String(r[1] || '').trim() as MainOfficeCode;
    if (!ALLOWED_MAIN.has(mainCode)) continue;
    const officeCode = String(r[5] || r[6] || `${mainCode}01`).trim();
    const dueStr = String(r[24] || '').trim();
    const daysOverdue = diffDays(refDate, parseDate(dueStr));
    const amount = Math.round((Number(r[23]) || 0) * 100) / 100;
    items.push({
      id: `N54-${++idx}`,
      mainCode,
      officeCode,
      officeName: OFFICE_MAP[officeCode]?.name || officeCode,
      controlAcctCode: String(r[8] || '').trim(),
      controlAcctName: String(r[10] || '').trim(),
      route: String(r[11] || '').trim(),
      acctClass: String(r[12] || '').trim(),
      ca: String(r[13] || '').trim(),
      customerName: String(r[14] || '').trim(),
      description: String(r[15] || '').trim(),
      docType: String(r[17] || '').trim(),
      docDate: String(r[18] || '').trim(),
      postingDate: String(r[19] || '').trim(),
      docNo: String(r[20] || '').trim(),
      invoiceNo: String(r[21] || '').trim(),
      installmentDoc: String(r[22] || '').trim(),
      amount,
      dueDate: dueStr,
      daysOverdue,
      agingBucket: getAgingBucket(daysOverdue),
      dunningLocked: String(r[26] || '').trim().toUpperCase() === 'X',
      salesOrderNo: String(r[27] || '').trim(),
      requestNo: String(r[28] || '').trim(),
    });
  }
  return items;
}

export function parseZcajr001Rows(rows: unknown[][], refDate = new Date()): Zcajr001Plan[] {
  const planMap = new Map<string, Zcajr001Plan>();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const officeCode = String(r[1] || '').trim();
    const mainCode = officeCode.slice(0, 4) as MainOfficeCode;
    if (!ALLOWED_MAIN.has(mainCode)) continue;
    const planDoc = String(r[15] || '').trim();
    if (!planDoc) continue;

    const officeName = String(r[3] || OFFICE_MAP[officeCode]?.name || officeCode).trim();
    const itemType = String(r[9] || '').trim();
    const dueStr = String(r[17] || '').trim();
    const daysOverdue = diffDays(refDate, parseDate(dueStr));
    const payDate = String(r[19] || '').trim();
    const reverseDate = String(r[20] || '').trim();
    const amt = Math.round((Number(r[18]) || 0) * 100) / 100;

    let status: 'overdue' | 'due30' | 'future' | 'paid' | 'reversed' = 'future';
    if (reverseDate) status = 'reversed';
    else if (payDate) status = 'paid';
    else if (daysOverdue > 0) status = 'overdue';
    else if (daysOverdue >= -30) status = 'due30';

    if (!planMap.has(planDoc)) {
      planMap.set(planDoc, {
        planDoc,
        category: isElectricityInstallment(itemType) ? 'electricity' : 'other',
        mainCode,
        officeCode,
        officeName,
        ca: String(r[5] || '').trim(),
        customerName: String(r[6] || '').trim(),
        sourceDoc: String(r[7] || '').trim(),
        invoiceNo: String(r[8] || '').trim(),
        itemType,
        originalAmount: Math.round((Number(r[13]) || 0) * 100) / 100,
        remainingAmount: 0,
        overdueAmount: 0,
        due30Amount: 0,
        overdueCount: 0,
        due30Count: 0,
        totalUnpaidCount: 0,
        maxDaysOverdue: -99999,
        nextDueDate: dueStr,
        createdBy: String(r[22] || '').trim(),
        acctClass: String(r[23] || '').trim(),
        planStatus: 'future',
        installments: [],
      });
    }

    const plan = planMap.get(planDoc)!;
    plan.installments.push({
      installmentNo: Number(r[16]) || 0,
      dueDate: dueStr,
      amount: amt,
      payDate,
      reverseDate,
      daysOverdue,
      status,
      note: String(r[24] || '').trim(),
    });

    if (status !== 'paid' && status !== 'reversed') {
      plan.remainingAmount = Math.round((plan.remainingAmount + amt) * 100) / 100;
      plan.totalUnpaidCount++;
      if (daysOverdue > plan.maxDaysOverdue) {
        plan.maxDaysOverdue = daysOverdue;
        plan.nextDueDate = dueStr;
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

  return Array.from(planMap.values())
    .map((p) => {
      p.installments.sort((a, b) => a.installmentNo - b.installmentNo);
      p.planStatus = p.overdueCount > 0 ? 'overdue' : p.due30Count > 0 ? 'due30' : 'future';
      if (p.maxDaysOverdue === -99999) p.maxDaysOverdue = 0;
      return p;
    })
    .sort((a, b) => b.overdueAmount - a.overdueAmount || b.remainingAmount - a.remainingAmount);
}

export function parseZcair019Rows(rows: unknown[][]): Zcair019Record[] {
  const records: Zcair019Record[] = [];
  let current: Zcair019Record | null = null;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const col1 = String(r[1] || '').trim();
    const officeCode = String(r[3] || '').trim();
    const mainCode = officeCode.slice(0, 4) as MainOfficeCode;
    if (!ALLOWED_MAIN.has(mainCode)) continue;

    if (col1.startsWith('*')) {
      if (current) {
        const depositAmount = Math.round(Math.abs(Number(r[22]) || 0) * 100) / 100;
        const debtNet = Math.round((Number(r[26]) || 0) * 100) / 100;
        const debtVat = Math.round((Number(r[27]) || 0) * 100) / 100;
        const debtTotal = Math.round((Number(r[28]) || 0) * 100) / 100;
        const netBalance = Math.round((Number(r[29]) || 0) * 100) / 100;
        current.depositAmount = depositAmount;
        current.debtNet = debtNet;
        current.debtVat = debtVat;
        current.debtTotal = debtTotal;
        current.netBalance = netBalance;
        current.billCount = current.bills.length;
        current.actionGroup =
          depositAmount > 0 && netBalance <= 0
            ? 'ready_full_offset'
            : depositAmount > 0
              ? 'partial_offset'
              : 'no_deposit';
        if (!current.acctClass.includes('ราชการ') && !current.acctClass.includes('รัฐวิสาหกิจ')) {
          records.push(current);
        }
        current = null;
      }
    } else if (/^\d+$/.test(col1)) {
      const seq = parseInt(col1, 10);
      const ca = String(r[5] || '').trim();
      if (!current || current.ca !== ca || current.seq !== seq) {
        current = {
          id: `I19-${mainCode}-${seq}`,
          seq,
          mainCode,
          officeCode,
          officeName: OFFICE_MAP[officeCode]?.name || officeCode,
          route: String(r[4] || '').trim(),
          ca,
          contractNo: String(r[6] || '').trim(),
          customerName: String(r[7] || '').trim(),
          acctClass: String(r[8] || '').trim(),
          contractClass: String(r[9] || '').trim(),
          meterSize: String(r[10] || '').trim(),
          wmsStatus: String(r[11] || '').trim(),
          wmsDate: String(r[12] || '').trim(),
          dmStatus: String(r[13] || '').trim(),
          dmDate: String(r[14] || '').trim(),
          daysDisconnected: Number(r[15]) || 0,
          depositNo: String(r[16] || '').trim(),
          depositType: String(r[17] || '').trim(),
          depositStatus: String(r[18] || '').trim(),
          depositReceipt: String(r[19] || '').trim(),
          depositAmount: 0,
          debtNet: 0,
          debtVat: 0,
          debtTotal: 0,
          netBalance: 0,
          actionGroup: 'no_deposit',
          billCount: 0,
          latestBillMonth: String(r[31] || '').trim(),
          bills: [],
        };
      }
      const billTotal = Math.round((Number(r[28]) || 0) * 100) / 100;
      if (r[24] || billTotal !== 0) {
        current.bills.push({
          docDate: String(r[23] || '').trim(),
          docNo: String(r[24] || '').trim(),
          itemType: String(r[25] || '').trim(),
          netAmount: Math.round((Number(r[26]) || 0) * 100) / 100,
          vat: Math.round((Number(r[27]) || 0) * 100) / 100,
          totalAmount: billTotal,
        });
      }
    }
  }
  return records;
}

function extractSapReportDate(rows: unknown[][]): Date | null {
  const headIndices = Array.from({ length: Math.min(20, rows.length) }, (_, idx) => idx);
  const tailStart = Math.max(20, rows.length - 25);
  const tailIndices = Array.from({ length: Math.max(0, rows.length - tailStart) }, (_, idx) => tailStart + idx);
  const indicesToCheck = [...headIndices, ...tailIndices];

  for (const i of indicesToCheck) {
    const row = rows[i] || [];
    const line = row.map((c) => String(c || '')).join(' ');
    const m =
      line.match(/วันที่หลัก\s*[:：]?\s*(\d{1,2}[./-]\d{1,2}[./-]\d{4})/) ||
      line.match(/ประจำวันที่\s*[:：]?\s*(\d{1,2}[./-]\d{1,2}[./-]\d{4})/) ||
      line.match(/ณ\s*วันที่\s*[:：]?\s*(\d{1,2}[./-]\d{1,2}[./-]\d{4})/) ||
      line.match(/วันที่พิมพ์\s*[:：]?\s*(\d{1,2}[./-]\d{1,2}[./-]\d{4})/) ||
      line.match(/วันที่\s*[:：]?\s*(\d{1,2}[./-]\d{1,2}[./-]\d{4})/) ||
      line.match(/Key\s*Date\s*[:：]?\s*(\d{1,2}[./-]\d{1,2}[./-]\d{4})/i);
    if (m) {
      const parsed = parseDate(m[1]);
      if (parsed) return parsed;
    }
    // Fallback: if a cell contains the label and an adjacent cell has an Excel date serial
    if (/วันที่หลัก|ประจำวันที่|ณ\s*วันที่|วันที่พิมพ์/.test(line)) {
      for (const cell of row) {
        if (typeof cell === 'number' && cell > 25000) {
          const parsed = parseDate(cell);
          if (parsed) return parsed;
        }
      }
    }
  }
  return null;
}

export async function parseUploadedSapRound(
  files: File[],
  existingStore: DebtStore,
  rotatePrevious: boolean,
  onProgress?: (percent: number, message: string) => void
): Promise<{ store: DebtStore; summary: string[] }> {
  const cur = existingStore.current;
  let nextR030Sum = cur.zcanr030Summary;
  let nextR030Overdue = cur.zcanr030Overdue;
  let nextN054 = cur.zcanr054;
  let nextJ001 = cur.zcajr001Plans;

  const i19Map = new Map<MainOfficeCode, Zcair019Record[]>();
  for (const r of cur.zcair019) {
    if (!i19Map.has(r.mainCode)) i19Map.set(r.mainCode, []);
    i19Map.get(r.mainCode)!.push(r);
  }

  const summary: string[] = [];
  const today = new Date();
  let detectedReportDate: Date | null = null;
  const totalFiles = files.length;

  for (let idx = 0; idx < totalFiles; idx++) {
    const file = files[idx];
    const basePct = Math.round((idx / totalFiles) * 85);
    onProgress?.(
      Math.max(5, basePct),
      `กำลังอ่านไฟล์ (${idx + 1}/${totalFiles}): ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)...`
    );
    // Yield to browser so progress bar repaints smoothly before heavy XLSX parse
    await new Promise((r) => setTimeout(r, 40));

    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as unknown[][];
    const type = detectReportType(file.name, rows);

    if (type === 'ZCANR030') {
      const sapDate = extractSapReportDate(rows) || today;
      detectedReportDate = sapDate;
      const parsed = parseZcanr030Rows(rows, sapDate);
      nextR030Sum = parsed.summary;
      nextR030Overdue = parsed.overdue;
      summary.push(`ZCANR030 (${file.name}): ค้างชำระ ${parsed.overdue.length.toLocaleString('th-TH')} ราย`);
    } else if (type === 'ZCANR054') {
      const sapDate: Date = extractSapReportDate(rows) || detectedReportDate || today;
      if (!detectedReportDate) detectedReportDate = sapDate;
      nextN054 = parseZcanr054Rows(rows, sapDate);
      summary.push(`ZCANR054 (${file.name}): ${nextN054.length.toLocaleString('th-TH')} รายการ`);
    } else if (type === 'ZCAJR001') {
      const sapDate: Date = extractSapReportDate(rows) || detectedReportDate || today;
      if (!detectedReportDate) detectedReportDate = sapDate;
      nextJ001 = parseZcajr001Rows(rows, sapDate);
      summary.push(`ZCAJR001 (${file.name}): ${nextJ001.length.toLocaleString('th-TH')} แผนผ่อน`);
    } else if (type === 'ZCAIR019') {
      const sapDate = extractSapReportDate(rows);
      if (sapDate && !detectedReportDate) detectedReportDate = sapDate;
      const parsed = parseZcair019Rows(rows);
      const officesFound = new Set(parsed.map((p) => p.mainCode));
      for (const mc of officesFound) {
        i19Map.set(mc, parsed.filter((p) => p.mainCode === mc));
      }
      summary.push(`ZCAIR019 (${file.name}): ${parsed.length.toLocaleString('th-TH')} ราย (${Array.from(officesFound).join(', ')})`);
    } else {
      summary.push(`ไม่รู้จักรูปแบบไฟล์: ${file.name}`);
    }
    onProgress?.(Math.round(((idx + 1) / totalFiles) * 90), `ประมวลผล ${file.name} เสร็จแล้ว`);
    await new Promise((r) => setTimeout(r, 25));
  }

  const effectiveDate = detectedReportDate || today;
  const dd = String(effectiveDate.getDate()).padStart(2, '0');
  const mm = String(effectiveDate.getMonth() + 1).padStart(2, '0');
  const yyyy = effectiveDate.getFullYear();

  const nextSnapshot: DebtSnapshot = {
    reportDate: `${dd}.${mm}.${yyyy}`,
    reportDateThai: effectiveDate.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }),
    generatedAt: today.toISOString(),
    zcanr030Summary: nextR030Sum,
    zcanr030Overdue: nextR030Overdue,
    zcair019: [...(i19Map.get('D051') || []), ...(i19Map.get('D052') || []), ...(i19Map.get('D053') || [])],
    zcanr054: nextN054,
    zcajr001Plans: nextJ001,
  };

  const nextHistoryPoint = buildHistoryPoint(nextSnapshot, existingStore.current);
  const nextHistory = [
    ...existingStore.history.filter((h) => h.roundDate !== nextHistoryPoint.roundDate),
    nextHistoryPoint,
  ];

  return {
    store: {
      current: nextSnapshot,
      previous: rotatePrevious ? existingStore.current : existingStore.previous,
      history: nextHistory,
    },
    summary,
  };
}
