export type FollowupStatus =
  | 'contacted'
  | 'promised'
  | 'notice_sent'
  | 'deposit_offset'
  | 'legal'
  | 'closed'
  | 'other';

export interface FollowupStatusMeta {
  id: FollowupStatus;
  label: string;
  badgeCls: string;
  dotCls: string;
}

export const FOLLOWUP_STATUSES: Record<FollowupStatus, FollowupStatusMeta> = {
  contacted: {
    id: 'contacted',
    label: 'ติดต่อแล้ว',
    badgeCls: 'bg-sky-100 text-sky-800 border-sky-200',
    dotCls: 'bg-sky-500',
  },
  promised: {
    id: 'promised',
    label: 'นัดชำระ',
    badgeCls: 'bg-amber-100 text-amber-800 border-amber-200',
    dotCls: 'bg-amber-500',
  },
  notice_sent: {
    id: 'notice_sent',
    label: 'ส่งหนังสือทวงถาม',
    badgeCls: 'bg-violet-100 text-violet-800 border-violet-200',
    dotCls: 'bg-violet-500',
  },
  deposit_offset: {
    id: 'deposit_offset',
    label: 'โอนหักเงินประกันแล้ว',
    badgeCls: 'bg-teal-100 text-teal-800 border-teal-200',
    dotCls: 'bg-teal-500',
  },
  legal: {
    id: 'legal',
    label: 'ส่งฝ่ายกฎหมาย',
    badgeCls: 'bg-rose-100 text-rose-800 border-rose-200',
    dotCls: 'bg-rose-500',
  },
  closed: {
    id: 'closed',
    label: 'ปิดจบแล้ว',
    badgeCls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    dotCls: 'bg-emerald-500',
  },
  other: {
    id: 'other',
    label: 'อื่น ๆ',
    badgeCls: 'bg-slate-100 text-slate-700 border-slate-200',
    dotCls: 'bg-slate-400',
  },
};

export type FollowupReportType = 'ZCANR030' | 'ZCAIR019' | 'ZCAJR001' | 'ZCANR054';

export interface FollowupTarget {
  recordKey: string; // e.g. R030:<ca> | I019:<ca> | J001:<planDoc> | N054:<docNo>
  reportType: FollowupReportType;
  category: 'electricity' | 'other';
  ca: string;
  customerName: string;
  officeCode: string;
  officeName: string;
  amount: number;
  subLabel?: string;
  relatedRecordKeys?: { recordKey: string; label: string }[];
  defaultApplyAll?: boolean;
}

export interface FollowupNote {
  id: string;
  recordKey: string;
  reportType: FollowupReportType;
  category: 'electricity' | 'other';
  ca: string;
  customerName: string;
  officeCode: string;
  officeName: string;
  status: FollowupStatus;
  note: string;
  promiseDate: string; // YYYY-MM-DD (optional)
  employeeId: string;
  employeeName: string;
  department: string;
  createdAt: string; // ISO string
}

export interface EmployeeSession {
  employeeId: string;
  fullName: string;
  position: string;
  department: string;
  officeCode: string;
  businessArea?: string;
  authMode: 'sso_api' | 'directory';
}
