import XLSX from 'xlsx';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '..', '..');
const OUT_FILE = path.resolve(__dirname, '..', 'public', 'data', 'debt-data.json');

const ALLOWED_MAIN = new Set(['D051', 'D052', 'D053']);

const OFFICE_NAMES = {
  D05101: 'กฟจ.สกลนคร',
  D05102: 'กฟอ.กุสุมาลย์',
  D05103: 'กฟอ.โคกศรีสุพรรณ',
  D05106: 'กฟอ.ภูพาน',
  D05109: 'กฟอ.เต่างอย',
  D05111: 'กฟอ.โพนนาแก้ว',
  D05201: 'กฟอ.อากาศอำนวย',
  D05301: 'กฟอ.พรรณานิคม',
  D05302: 'กฟอ.กุดบาก',
};

const REF_DATE = new Date(2026, 10, 23); // 23.11.2026

function parseDate(val) {
  if (!val) return null;
  if (val instanceof Date && !isNaN(val)) return val;
  if (typeof val === 'number' && val > 25000) {
    const d = new Date(Math.round((val - 25569) * 86400 * 1000));
    return isNaN(d) ? null : d;
  }
  const s = String(val).trim();
  const m = s.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!m) return null;
  let y = parseInt(m[3], 10);
  if (y > 2400) y -= 543;
  return new Date(y, parseInt(m[2], 10) - 1, parseInt(m[1], 10));
}

function diffDays(refDate, targetDate) {
  if (!targetDate) return 0;
  return Math.floor((refDate.getTime() - targetDate.getTime()) / 86400000);
}

function getAgingBucket(days) {
  if (days > 365) return 'เกิน 1 ปี';
  if (days > 180) return '181-365 วัน';
  if (days > 90) return '91-180 วัน';
  if (days > 60) return '61-90 วัน';
  if (days > 30) return '31-60 วัน';
  if (days > 0) return '1-30 วัน';
  return 'ยังไม่ครบกำหนด';
}

function isElectricityInstallment(itemType) {
  const s = String(itemType || '').trim();
  return (
    s.includes('ค่าไฟ') ||
    s.includes('วางบิลครั้งสุดท้าย')
  );
}

function parseZcanr030(filePath) {
  console.log('  Parsing ZCANR030 (this takes ~20s for 150k rows)...');
  const wb = XLSX.readFile(filePath);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

  const summaryMap = new Map();
  const overdueMap = new Map();

  for (let i = 19; i < rows.length; i++) {
    const r = rows[i];
    const mainCode = String(r[1] || '').trim();
    if (!ALLOWED_MAIN.has(mainCode)) continue;

    const officeCode = String(r[3] || `${mainCode}01`).trim();
    const officeName = String(r[6] || OFFICE_NAMES[officeCode] || officeCode).trim();
    const acctClass = String(r[8] || '(ไม่ระบุ)').trim();
    const route = String(r[10] || '').trim();
    const ca = String(r[11] || '').trim();
    const customerName = String(r[12] || '').trim();
    const rateType = String(r[13] || '').trim();
    const amount = Math.round((Number(r[15]) || 0) * 100) / 100;
    const dueStr = String(r[18] || r[17] || '').trim();
    const dueDateObj = parseDate(dueStr);
    const daysOverdue = dueDateObj ? diffDays(REF_DATE, dueDateObj) : 0;
    const bucket = getAgingBucket(daysOverdue);
    const hasInstallment = Boolean(String(r[19] || '').trim());
    const docType = String(r[20] || '').trim().toUpperCase();
    const glAccount = String(r[21] || '').trim();
    const paymentMethod = String(r[22] || '').trim();
    const dunningLocked = String(r[24] || '').trim().toUpperCase() === 'X';
    const isPostOffset121 = glAccount.startsWith('121') || dunningLocked;
    const isAdjusted = docType !== 'IN' || glAccount === '12010020';

    // Summary aggregation (ALL 150k rows)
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
        _caSet: new Set(),
        amount: 0,
      };
      summaryMap.set(sumKey, sRow);
    }
    sRow.billCount += 1;
    sRow._caSet.add(ca);
    sRow.amount = Math.round((sRow.amount + amount) * 100) / 100;

    // Customer-level aggregation for OVERDUE (> 0 days)
    if (daysOverdue > 0) {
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
        };
        overdueMap.set(ca, cRow);
      }
      cRow.billCount += 1;
      cRow.overdueAmount = Math.round((cRow.overdueAmount + amount) * 100) / 100;
      if (isAdjusted) {
        cRow.adjustedAmount = Math.round((cRow.adjustedAmount + amount) * 100) / 100;
      } else {
        cRow.normalAmount = Math.round((cRow.normalAmount + amount) * 100) / 100;
      }
      if (cRow.normalAmount > 0 && cRow.adjustedAmount > 0) cRow.billCategory = 'mixed';
      else if (cRow.adjustedAmount > 0) cRow.billCategory = 'adjusted';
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

  const zcanr030Summary = Array.from(summaryMap.values()).map(({ _caSet, ...rest }) => ({
    ...rest,
    caCount: _caSet.size,
  }));

  const zcanr030Overdue = Array.from(overdueMap.values()).sort(
    (a, b) => b.overdueAmount - a.overdueAmount
  );

  return { zcanr030Summary, zcanr030Overdue };
}

function parseZcanr054(filePath) {
  const wb = XLSX.readFile(filePath);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const items = [];
  let idx = 0;

  for (let i = 20; i < rows.length; i++) {
    const r = rows[i];
    const mainCode = String(r[1] || '').trim();
    if (!ALLOWED_MAIN.has(mainCode)) continue;

    const officeCode = String(r[5] || r[6] || `${mainCode}01`).trim();
    const dueStr = String(r[24] || '').trim();
    const daysOverdue = diffDays(REF_DATE, parseDate(dueStr));
    const amount = Math.round((Number(r[23]) || 0) * 100) / 100;

    items.push({
      id: `N54-${++idx}`,
      mainCode,
      officeCode,
      officeName: OFFICE_NAMES[officeCode] || officeCode,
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

function parseZcajr001(filePath) {
  const wb = XLSX.readFile(filePath);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const planMap = new Map();

  for (let i = 7; i < rows.length; i++) {
    const r = rows[i];
    const officeCode = String(r[1] || '').trim();
    const mainCode = officeCode.slice(0, 4);
    if (!ALLOWED_MAIN.has(mainCode)) continue;

    const planDoc = String(r[15] || '').trim();
    if (!planDoc) continue;

    const officeName = String(r[3] || OFFICE_NAMES[officeCode] || officeCode).trim();
    const itemType = String(r[9] || '').trim();
    const dueStr = String(r[17] || '').trim();
    const daysOverdue = diffDays(REF_DATE, parseDate(dueStr));
    const payDate = String(r[19] || '').trim();
    const reverseDate = String(r[20] || '').trim();
    const amt = Math.round((Number(r[18]) || 0) * 100) / 100;

    let status = 'future';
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

    const plan = planMap.get(planDoc);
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

function parseZcair019File(filePath, mainCode) {
  const wb = XLSX.readFile(filePath);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const records = [];
  let current = null;

  for (let i = 7; i < rows.length; i++) {
    const r = rows[i];
    const col1 = String(r[1] || '').trim();
    const officeCode = String(r[3] || '').trim();
    if (!officeCode.startsWith(mainCode)) continue;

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

        // เฉพาะเอกชนเท่านั้นที่สามารถโอนหักเงินประกันได้ (ไม่รวมราชการและรัฐวิสาหกิจ)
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
          officeName: OFFICE_NAMES[officeCode] || officeCode,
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
      } else if (!current.depositNo && r[16]) {
        current.depositNo = String(r[16]).trim();
        current.depositType = String(r[17] || '').trim();
        current.depositStatus = String(r[18] || '').trim();
        current.depositReceipt = String(r[19] || '').trim();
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

console.log('Processing all 6 SAP Excel files from:', DATA_DIR);

const { zcanr030Summary, zcanr030Overdue } = parseZcanr030(path.join(DATA_DIR, 'ZCANR030_D05.xlsx'));
const zcanr054 = parseZcanr054(path.join(DATA_DIR, 'ZCANR054.xlsx'));
const zcajr001Plans = parseZcajr001(path.join(DATA_DIR, 'ZCAJR001_D05.xlsx'));
const zcair019 = [
  ...parseZcair019File(path.join(DATA_DIR, 'ZCAIR019_D051.xlsx'), 'D051'),
  ...parseZcair019File(path.join(DATA_DIR, 'ZCAIR019_D052.xlsx'), 'D052'),
  ...parseZcair019File(path.join(DATA_DIR, 'ZCAIR019_D053.xlsx'), 'D053'),
];

const current = {
  reportDate: '23.11.2026',
  reportDateThai: '23 พ.ย. 2569',
  generatedAt: new Date().toISOString(),
  zcanr030Summary,
  zcanr030Overdue,
  zcair019,
  zcanr054,
  zcajr001Plans,
};

const elecOverdueAmt = Math.round(zcanr030Overdue.reduce((s, r) => s + r.overdueAmount, 0) * 100) / 100;
const elecGovLargeAmt =
  Math.round(
    zcanr030Overdue
      .filter((r) => r.acctClass === 'ราชการ - รายใหญ่')
      .reduce((s, r) => s + r.overdueAmount, 0) * 100
  ) / 100;
const elecDepositAmt = Math.round(zcair019.reduce((s, r) => s + r.depositAmount, 0) * 100) / 100;
const elecInstallmentAmt =
  Math.round(
    zcajr001Plans
      .filter((p) => p.category === 'electricity')
      .reduce((s, p) => s + p.remainingAmount, 0) * 100
  ) / 100;
const otherDebtAmt = Math.round(zcanr054.reduce((s, r) => s + r.amount, 0) * 100) / 100;
const otherOver1YAmt =
  Math.round(
    zcanr054.filter((r) => r.daysOverdue > 365).reduce((s, r) => s + r.amount, 0) * 100
  ) / 100;
const otherInstallmentAmt =
  Math.round(
    zcajr001Plans
      .filter((p) => p.category === 'other')
      .reduce((s, p) => s + p.remainingAmount, 0) * 100
  ) / 100;

const store = {
  current,
  previous: null,
  history: [
    {
      roundDate: '23.11.2026',
      roundLabel: '23 พ.ย. 69',
      elecOverdueAmt,
      elecOverdueCA: zcanr030Overdue.length,
      elecGovLargeAmt,
      elecDepositAmt,
      elecInstallmentAmt,
      otherDebtAmt,
      otherDebtCount: zcanr054.length,
      otherOver1YAmt,
      otherInstallmentAmt,
    },
  ],
};

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
fs.writeFileSync(OUT_FILE, JSON.stringify(store), 'utf8');

const sizeMB = (fs.statSync(OUT_FILE).size / (1024 * 1024)).toFixed(2);
console.log(`Generated ${OUT_FILE} (${sizeMB} MB)`);
console.log(`  ZCANR030: ${zcanr030Summary.length} summary buckets, ${zcanr030Overdue.length} overdue CA (${elecOverdueAmt.toLocaleString()} THB)`);
console.log(`  ZCAIR019: ${zcair019.length} accounts`);
console.log(`  ZCANR054: ${zcanr054.length} items (${otherDebtAmt.toLocaleString()} THB)`);
console.log(`  ZCAJR001: ${zcajr001Plans.filter((p) => p.category === 'electricity').length} elec plans, ${zcajr001Plans.filter((p) => p.category === 'other').length} other plans`);
