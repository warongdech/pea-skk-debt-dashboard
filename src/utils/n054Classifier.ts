import type { Zcanr054Item } from '../types/debt';

export type N054ActivityGroup =
  | 'Y1'
  | 'Y2'
  | 'Y3'
  | 'Y4'
  | 'VIOLATION'
  | 'NO_REQUEST'
  | 'ELEC_OTHER_12910030';

export interface N054ActivityMeta {
  id: N054ActivityGroup;
  shortLabel: string;
  label: string;
  ruleLabel: string;
  has60DayRule: boolean;
  badgeCls: string;
}

export const N054_ACTIVITY_META: Record<N054ActivityGroup, N054ActivityMeta> = {
  Y1: {
    id: 'Y1',
    shortLabel: 'Y1 ขอใช้ไฟฟ้า',
    label: 'Y1 คำร้องขอใช้ไฟฟ้า (11*)',
    ruleLabel: 'เกณฑ์กลับรายการ 60 วัน',
    has60DayRule: true,
    badgeCls: 'bg-violet-100 text-violet-900 border-violet-200',
  },
  Y2: {
    id: 'Y2',
    shortLabel: 'Y2 ขอขยายเขต',
    label: 'Y2 คำร้องขอขยายเขต (12*)',
    ruleLabel: 'ตามระเบียบ กฟภ.',
    has60DayRule: false,
    badgeCls: 'bg-indigo-100 text-indigo-900 border-indigo-200',
  },
  Y3: {
    id: 'Y3',
    shortLabel: 'Y3 ขอใช้บริการ',
    label: 'Y3 คำร้องขอใช้บริการ (13*)',
    ruleLabel: 'เกณฑ์กลับรายการ 60 วัน',
    has60DayRule: true,
    badgeCls: 'bg-sky-100 text-sky-900 border-sky-200',
  },
  Y4: {
    id: 'Y4',
    shortLabel: 'Y4 ขอร้องขอ',
    label: 'Y4 คำร้องขอร้องขอ (14*)',
    ruleLabel: 'ตามระเบียบ กฟภ.',
    has60DayRule: false,
    badgeCls: 'bg-teal-100 text-teal-900 border-teal-200',
  },
  VIOLATION: {
    id: 'VIOLATION',
    shortLabel: 'ค่าละเมิด (8*)',
    label: 'ค่าละเมิดสิทธิการใช้ไฟฟ้า (8*)',
    ruleLabel: 'ดำเนินคดี/ติดตามละเมิด',
    has60DayRule: false,
    badgeCls: 'bg-rose-100 text-rose-900 border-rose-200',
  },
  NO_REQUEST: {
    id: 'NO_REQUEST',
    shortLabel: 'หนี้อื่น ไม่มีคำร้อง',
    label: 'หนี้อื่นๆ ที่ไม่มีคำร้องขอใช้บริการ',
    ruleLabel: 'เกณฑ์กลับรายการ 60 วัน',
    has60DayRule: true,
    badgeCls: 'bg-amber-100 text-amber-900 border-amber-200',
  },
  ELEC_OTHER_12910030: {
    id: 'ELEC_OTHER_12910030',
    shortLabel: 'บัญชี 12910030',
    label: '12910030 ลูกหนี้อื่นจากการใช้กระแสไฟฟ้า',
    ruleLabel: 'แยกหน้าต่างเฉพาะ',
    has60DayRule: false,
    badgeCls: 'bg-slate-100 text-slate-800 border-slate-200',
  },
};

export const GENERAL_ACTIVITY_ORDER: Exclude<N054ActivityGroup, 'ELEC_OTHER_12910030'>[] = [
  'Y1',
  'Y2',
  'Y3',
  'Y4',
  'VIOLATION',
  'NO_REQUEST',
];

export function classifyN054Activity(item: Zcanr054Item): N054ActivityGroup {
  if (item.controlAcctCode === '12910030') return 'ELEC_OTHER_12910030';
  const req = (item.requestNo || '').trim();
  if (req.startsWith('11')) return 'Y1';
  if (req.startsWith('12')) return 'Y2';
  if (req.startsWith('13')) return 'Y3';
  if (req.startsWith('14')) return 'Y4';
  if (req.startsWith('8') || item.controlAcctCode === '12010030') return 'VIOLATION';
  return 'NO_REQUEST';
}

export function isOver60DaysReversalRisk(item: Zcanr054Item): boolean {
  const grp = classifyN054Activity(item);
  return N054_ACTIVITY_META[grp].has60DayRule && item.daysOverdue > 60;
}
