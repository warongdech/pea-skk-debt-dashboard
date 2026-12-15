export type MainOfficeCode = 'D051' | 'D052' | 'D053';

export interface OfficeMeta {
  code: string;
  mainCode: MainOfficeCode;
  name: string;
  mainName: string;
}

export const OFFICE_MAP: Record<string, OfficeMeta> = {
  D05101: { code: 'D05101', mainCode: 'D051', name: 'กฟจ.สกลนคร', mainName: 'กฟจ.สกลนคร (D051)' },
  D05102: { code: 'D05102', mainCode: 'D051', name: 'กฟอ.กุสุมาลย์', mainName: 'กฟจ.สกลนคร (D051)' },
  D05103: { code: 'D05103', mainCode: 'D051', name: 'กฟอ.โคกศรีสุพรรณ', mainName: 'กฟจ.สกลนคร (D051)' },
  D05106: { code: 'D05106', mainCode: 'D051', name: 'กฟอ.ภูพาน', mainName: 'กฟจ.สกลนคร (D051)' },
  D05109: { code: 'D05109', mainCode: 'D051', name: 'กฟอ.เต่างอย', mainName: 'กฟจ.สกลนคร (D051)' },
  D05111: { code: 'D05111', mainCode: 'D051', name: 'กฟอ.โพนนาแก้ว', mainName: 'กฟจ.สกลนคร (D051)' },
  D05201: { code: 'D05201', mainCode: 'D052', name: 'กฟอ.อากาศอำนวย', mainName: 'กฟอ.อากาศอำนวย (D052)' },
  D05301: { code: 'D05301', mainCode: 'D053', name: 'กฟอ.พรรณานิคม', mainName: 'กฟอ.พรรณานิคม (D053)' },
  D05302: { code: 'D05302', mainCode: 'D053', name: 'กฟอ.กุดบาก', mainName: 'กฟอ.พรรณานิคม (D053)' },
};

export type AgingBucket =
  | 'ยังไม่ครบกำหนด'
  | '1-30 วัน'
  | '31-60 วัน'
  | '61-90 วัน'
  | '91-180 วัน'
  | '181-365 วัน'
  | 'เกิน 1 ปี';

export type DeltaStatus = 'new' | 'cleared' | 'increased' | 'decreased' | 'unchanged';

/** ZCANR030: ตารางสรุปทุกบิล (150k rows) แยกตาม กฟฟ. × คลาสบัญชี × อายุหนี้ */
export interface Zcanr030SummaryRow {
  mainCode: MainOfficeCode;
  officeCode: string;
  officeName: string;
  acctClass: string;
  agingBucket: AgingBucket;
  billCount: number;
  caCount: number;
  amount: number;
}

/** ZCANR030: รายชื่อลูกหนี้ค่าไฟฟ้าค้างชำระระดับบุคคล (1 แถว = 1 CA) */
export interface Zcanr030OverdueCustomer {
  ca: string;
  mainCode: MainOfficeCode;
  officeCode: string;
  officeName: string;
  route: string;
  customerName: string;
  acctClass: string;
  rateType: string;
  paymentMethod: string;
  billCount: number;
  overdueAmount: number;
  maxDaysOverdue: number;
  agingBucket: AgingBucket;
  oldestDueDate: string;
  dunningLocked: boolean;
  hasInstallment: boolean;
  glAccount?: string;
  isPostOffset121?: boolean; // บัญชี 121 หรือ ล็อค X (ผ่านการโอนหักเงินประกันแล้ว)
  billCategory?: 'normal' | 'adjusted' | 'mixed'; // ค่าไฟฟ้าปกติ vs ค่าไฟฟ้าปรับปรุง
  normalAmount?: number;
  adjustedAmount?: number;
  billMonths?: string; // เดือนของบิลที่ค้างชำระ เช่น "ต.ค. 69, พ.ย. 69"
  billDetails?: string; // รายละเอียดแต่ละบิลแบบกระชับ "เดือน|วันครบกำหนด|ยอดเงิน|วันค้าง|normal/adjusted;;..."
}

/** ZCANR054: รายงานรายการลูกหนี้อื่น/การค้าอื่น */
export interface Zcanr054Item {
  id: string;
  mainCode: MainOfficeCode;
  officeCode: string;
  officeName: string;
  controlAcctCode: string;
  controlAcctName: string;
  route: string;
  acctClass: string;
  ca: string;
  customerName: string;
  description: string;
  docType: string;
  docDate: string;
  postingDate: string;
  docNo: string;
  invoiceNo: string;
  installmentDoc: string;
  amount: number;
  dueDate: string;
  daysOverdue: number;
  agingBucket: AgingBucket;
  dunningLocked: boolean;
  salesOrderNo: string;
  requestNo: string;
}

/** ZCAJR001: งวดผ่อนชำระรายงวด */
export interface Zcajr001Installment {
  installmentNo: number;
  dueDate: string;
  amount: number;
  payDate: string;
  reverseDate: string;
  daysOverdue: number;
  status: 'overdue' | 'due30' | 'future' | 'paid' | 'reversed';
  note: string;
}

/** ZCAJR001: แผนผ่อนชำระ (แยก category: electricity vs other) */
export interface Zcajr001Plan {
  planDoc: string;
  category: 'electricity' | 'other';
  mainCode: MainOfficeCode;
  officeCode: string;
  officeName: string;
  ca: string;
  customerName: string;
  sourceDoc: string;
  invoiceNo: string;
  itemType: string;
  originalAmount: number;
  remainingAmount: number;
  overdueAmount: number;
  due30Amount: number;
  overdueCount: number;
  due30Count: number;
  totalUnpaidCount: number;
  maxDaysOverdue: number;
  nextDueDate: string;
  createdBy: string;
  acctClass: string;
  planStatus: 'overdue' | 'due30' | 'future';
  installments: Zcajr001Installment[];
}

/** ZCAIR019: บิลย่อยของผู้ถูกงดจ่ายไฟ */
export interface Zcair019Bill {
  docDate: string;
  docNo: string;
  itemType: string;
  netAmount: number;
  vat: number;
  totalAmount: number;
}

/** ZCAIR019: รายการเงินประกันโอนหักหนี้คงค้าง (ระดับผู้ใช้ไฟฟ้า) */
export interface Zcair019Record {
  id: string;
  seq: number;
  mainCode: MainOfficeCode;
  officeCode: string;
  officeName: string;
  route: string;
  ca: string;
  contractNo: string;
  customerName: string;
  acctClass: string;
  contractClass: string;
  meterSize: string;
  wmsStatus: string;
  wmsDate: string;
  dmStatus: string;
  dmDate: string;
  daysDisconnected: number;
  depositNo: string;
  depositType: string;
  depositStatus: string;
  depositReceipt: string;
  depositAmount: number;
  debtNet: number;
  debtVat: number;
  debtTotal: number;
  netBalance: number;
  actionGroup: 'ready_full_offset' | 'partial_offset' | 'no_deposit';
  billCount: number;
  latestBillMonth: string;
  bills: Zcair019Bill[];
}

/** ประวัติสรุปรายรอบสำหรับกราฟแนวโน้ม (WEEKLY_HISTORY) */
export interface SnapshotHistoryPoint {
  roundDate: string; // YYYY-MM-DD or DD.MM.YYYY
  roundLabel: string; // e.g. 23 พ.ย. 69
  // Electricity Debt (Page 1)
  elecOverdueAmt: number;
  elecOverdueCA: number;
  elecExistingAmt?: number;
  elecNewAmt?: number;
  elecClearedAmt?: number;
  elecClearedCA?: number;
  elecOver1YAmt?: number;
  elecPrivSmallAmt?: number;
  elecPrivLargeAmt?: number;
  elecGovAmt?: number;
  elecStateEntAmt?: number;
  elecGovLargeAmt: number;
  elecDepositAmt: number;
  elecInstallmentAmt: number;
  // Other Debt (Page 2)
  otherDebtAmt: number;
  otherDebtCount: number;
  otherGeneralAmt?: number; // ไม่รวม 12910030 (Y1-Y4, ละเมิด, ไม่มีคำร้อง)
  other1291Amt?: number; // เฉพาะบัญชี 12910030
  otherExistingAmt?: number;
  otherNewAmt?: number;
  otherClearedAmt?: number;
  otherOver1YAmt: number;
  otherInstallmentAmt: number;
}

/** ข้อมูลรอบเดียว (Snapshot) */
export interface DebtSnapshot {
  reportDate: string;
  reportDateThai: string;
  generatedAt: string;
  zcanr030Summary: Zcanr030SummaryRow[];
  zcanr030Overdue: Zcanr030OverdueCustomer[];
  zcair019: Zcair019Record[];
  zcanr054: Zcanr054Item[];
  zcajr001Plans: Zcajr001Plan[];
}

/** Dataset หลักของระบบ (Hybrid: current + previous + history) */
export interface DebtStore {
  current: DebtSnapshot;
  previous: DebtSnapshot | null;
  history: SnapshotHistoryPoint[];
}
