import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Download,
  Lock,
  Search,
  AlertCircle,
  Layers,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AgingBucket, MainOfficeCode, Zcajr001Plan, Zcanr054Item } from '../types/debt';
import type { FollowupNote, FollowupTarget } from '../types/followup';
import { FOLLOWUP_STATUSES } from '../types/followup';
import { OFFICE_MAP } from '../types/debt';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import { formatCompactTHB, formatInt, formatTHB } from '../utils/format';
import {
  classifyN054Activity,
  GENERAL_ACTIVITY_ORDER,
  isOver60DaysReversalRisk,
  N054_ACTIVITY_META,
} from '../utils/n054Classifier';
import { exportRowsToExcel } from '../utils/exportExcel';
import { AnimatedNumber } from './AnimatedNumber';
import { DebtDetailModal, type DebtDetailTarget } from './DebtDetailModal';
import { FollowupCellButton } from './FollowupCellButton';
import { InstallmentPlanModal } from './InstallmentPlanModal';
import { PaginationBar } from './PaginationBar';

interface Zcanr054ViewProps {
  scope?: 'general' | '12910030';
  items: Zcanr054Item[];
  installmentPlans: Zcajr001Plan[];
  reportDate: string;
  initialPreset?: string;
  initialOffice?: string;
  selectedMainOffice: 'ALL' | MainOfficeCode;
  onSelectMainOffice: (code: 'ALL' | MainOfficeCode) => void;
  onBack: () => void;
  latestNoteMap: Map<string, FollowupNote>;
  onOpenFollowup: (target: FollowupTarget) => void;
}

const AGING_ORDER: AgingBucket[] = [
  'ยังไม่ครบกำหนด',
  '1-30 วัน',
  '31-60 วัน',
  '61-90 วัน',
  '91-180 วัน',
  '181-365 วัน',
  'เกิน 1 ปี',
];

const AGING_COLORS: Record<AgingBucket, string> = {
  'ยังไม่ครบกำหนด': '#10B981',
  '1-30 วัน': '#0EA5E9',
  '31-60 วัน': '#6366F1',
  '61-90 วัน': '#8B5CF6',
  '91-180 วัน': '#F59E0B',
  '181-365 วัน': '#F97316',
  'เกิน 1 ปี': '#E11D48',
};

export function Zcanr054View({
  scope = 'general',
  items,
  installmentPlans,
  reportDate,
  initialPreset,
  initialOffice,
  selectedMainOffice,
  onSelectMainOffice,
  onBack,
  latestNoteMap,
  onOpenFollowup,
}: Zcanr054ViewProps) {
  const [subOffice, setSubOffice] = useState<string[]>(initialOffice ? [initialOffice] : []);
  const [agingFilter, setAgingFilter] = useState<'ALL' | 'OVER1Y' | 'OVER90' | 'REV60' | 'LOCKED'>('ALL');
  const [activityFilter, setActivityFilter] = useState<string[]>([]);
  const [controlAcct, setControlAcct] = useState<string[]>([]);
  const [followupFilter, setFollowupFilter] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<'officeName' | 'customerName' | 'amount' | 'daysOverdue'>('amount');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [expandedCas, setExpandedCas] = useState<Record<string, boolean>>({});
  const [selectedPlan, setSelectedPlan] = useState<Zcajr001Plan | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<DebtDetailTarget | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const toggleCaExpand = (ca: string) => {
    setExpandedCas((prev) => ({ ...prev, [ca]: !prev[ca] }));
  };

  const planByDoc = useMemo(() => {
    const m = new Map<string, Zcajr001Plan>();
    for (const p of installmentPlans) m.set(p.planDoc, p);
    return m;
  }, [installmentPlans]);

  const toggleSort = (key: 'officeName' | 'customerName' | 'amount' | 'daysOverdue') => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'officeName' || key === 'customerName' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  useEffect(() => {
    if (initialPreset === 'over1y') setAgingFilter('OVER1Y');
    else if (initialPreset === 'locked') setAgingFilter('LOCKED');
    else if (initialPreset === 'violation') setActivityFilter(['VIOLATION']);
    else if (initialPreset?.startsWith('act:')) {
      setActivityFilter([initialPreset.slice(4)]);
    }
    setPage(1);
  }, [initialPreset]);

  useEffect(() => {
    setSubOffice([]);
    setPage(1);
  }, [selectedMainOffice]);

  const scopedItems = useMemo(
    () =>
      scope === '12910030'
        ? items.filter((r) => r.controlAcctCode === '12910030')
        : items.filter((r) => r.controlAcctCode !== '12910030'),
    [items, scope]
  );

  const controlAccts = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of scopedItems) {
      if (r.controlAcctCode) map.set(r.controlAcctCode, r.controlAcctName);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [scopedItems]);

  const officeOptions = useMemo(
    () =>
      Object.values(OFFICE_MAP).filter(
        (o) => selectedMainOffice === 'ALL' || o.mainCode === selectedMainOffice
      ),
    [selectedMainOffice]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedItems
      .filter((r) => {
        if (selectedMainOffice !== 'ALL' && r.mainCode !== selectedMainOffice) return false;
        if (subOffice.length > 0 && !subOffice.includes(r.officeCode)) return false;
        if (scope === 'general' && activityFilter.length > 0 && !activityFilter.includes(classifyN054Activity(r))) {
          return false;
        }
        if (controlAcct.length > 0 && !controlAcct.includes(r.controlAcctCode)) return false;
        if (agingFilter === 'OVER1Y' && r.daysOverdue <= 365) return false;
        if (agingFilter === 'OVER90' && r.daysOverdue <= 90) return false;
        if (agingFilter === 'REV60' && !isOver60DaysReversalRisk(r)) return false;
        if (agingFilter === 'LOCKED' && !r.dunningLocked) return false;
        const note = latestNoteMap.get(`N054:${r.docNo || r.id}`) ?? latestNoteMap.get(`CA:${r.ca}`);
        if (followupFilter.length > 0) {
          const matchTracked = followupFilter.includes('TRACKED') && Boolean(note);
          const matchUntracked = followupFilter.includes('UNTRACKED') && !note;
          const matchPromised = followupFilter.includes('PROMISED') && Boolean(note && (note.status === 'promised' || note.promiseDate));
          if (!matchTracked && !matchUntracked && !matchPromised) return false;
        }
        if (q) {
          const hay = `${r.ca} ${r.customerName} ${r.docNo} ${r.invoiceNo} ${r.description} ${r.controlAcctName} ${note?.note || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const mult = sortDir === 'asc' ? 1 : -1;
        if (sortKey === 'officeName') return a.officeName.localeCompare(b.officeName, 'th') * mult;
        if (sortKey === 'customerName') return a.customerName.localeCompare(b.customerName, 'th') * mult;
        return ((a[sortKey] as number) - (b[sortKey] as number)) * mult;
      });
  }, [scopedItems, scope, selectedMainOffice, subOffice, activityFilter, controlAcct, agingFilter, followupFilter, search, latestNoteMap, sortKey, sortDir]);

  const stats = useMemo(() => {
    const totalAmt = filtered.reduce((s, r) => s + r.amount, 0);
    const uniqueCA = new Set(filtered.map((r) => r.ca)).size;
    const over1y = filtered.filter((r) => r.daysOverdue > 365);
    const over1yAmt = over1y.reduce((s, r) => s + r.amount, 0);
    const lockedCount = filtered.filter((r) => r.dunningLocked).length;
    return { totalAmt, uniqueCA, over1yCount: over1y.length, over1yAmt, lockedCount };
  }, [filtered]);

  const agingChartData = useMemo(() => {
    return AGING_ORDER.map((bucket) => {
      const subset = filtered.filter((r) => r.agingBucket === bucket);
      return {
        bucket,
        amount: Math.round(subset.reduce((s, r) => s + r.amount, 0) * 100) / 100,
        count: subset.length,
        color: AGING_COLORS[bucket],
      };
    });
  }, [filtered]);

  const controlChartData = useMemo(() => {
    const map = new Map<string, { name: string; amount: number; count: number }>();
    for (const r of filtered) {
      const key = r.controlAcctCode;
      const cur = map.get(key) || { name: `${r.controlAcctCode} ${r.controlAcctName}`, amount: 0, count: 0 };
      cur.amount += r.amount;
      cur.count += 1;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
  }, [filtered]);

  const caGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        ca: string;
        officeCode: string;
        officeName: string;
        customerName: string;
        acctClass: string;
        items: Zcanr054Item[];
        totalAmount: number;
        maxDaysOverdue: number;
        hasLocked: boolean;
      }
    >();
    for (const r of filtered) {
      const existing = map.get(r.ca);
      if (existing) {
        existing.items.push(r);
        existing.totalAmount += r.amount;
        if (r.daysOverdue > existing.maxDaysOverdue) existing.maxDaysOverdue = r.daysOverdue;
        if (r.dunningLocked) existing.hasLocked = true;
      } else {
        map.set(r.ca, {
          ca: r.ca,
          officeCode: r.officeCode,
          officeName: r.officeName,
          customerName: r.customerName,
          acctClass: r.acctClass,
          items: [r],
          totalAmount: r.amount,
          maxDaysOverdue: r.daysOverdue,
          hasLocked: r.dunningLocked,
        });
      }
    }
    return Array.from(map.values());
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(caGroups.length / pageSize));
  const pagedGroups = caGroups.slice((page - 1) * pageSize, page * pageSize);

  const handleExport = () => {
    exportRowsToExcel(
      filtered.map((r) => ({
        'กลุ่ม กฟฟ.': r.mainCode,
        'รหัส กฟฟ.': r.officeCode,
        'ชื่อ กฟฟ.': r.officeName,
        'รหัสบัญชีคุม': r.controlAcctCode,
        'ชื่อบัญชีคุม': r.controlAcctName,
        'คลาสบัญชี': r.acctClass,
        'บัญชีแสดงสัญญา (CA)': r.ca,
        'ชื่อลูกหนี้': r.customerName,
        'คำอธิบาย': r.description,
        'เลขที่เอกสาร': r.docNo,
        'เลขที่ใบแจ้งหนี้': r.invoiceNo,
        'วันที่ครบกำหนด': r.dueDate,
        'เกินกำหนด (วัน)': r.daysOverdue,
        'ช่วงอายุหนี้': r.agingBucket,
        'จำนวนเงิน (บาท)': r.amount,
        'ล็อคติดตามหนี้': r.dunningLocked ? 'X' : '',
        'เอกสารผ่อนชำระ': r.installmentDoc,
        'สถานะติดตามล่าสุด': latestNoteMap.get(`N054:${r.docNo || r.id}`)
          ? FOLLOWUP_STATUSES[latestNoteMap.get(`N054:${r.docNo || r.id}`)!.status]?.label
          : '',
        'บันทึกติดตามล่าสุด': latestNoteMap.get(`N054:${r.docNo || r.id}`)?.note || '',
        'วันนัดชำระ': latestNoteMap.get(`N054:${r.docNo || r.id}`)?.promiseDate || '',
        'ผู้บันทึก': latestNoteMap.get(`N054:${r.docNo || r.id}`)?.employeeName || '',
      })),
      'ZCANR054_Worklist',
      `ZCANR054_Filtered_${reportDate}.xlsx`
    );
  };

  return (
    <div className="space-y-6 pb-16 pt-2 animate-fade-up">
      {/* TOP HEADER BAR WITH CLEAR BACK BUTTON */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-full bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-bold text-white shadow-sm transition-all cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          กลับภาพรวมลูกหนี้อื่น
        </button>
        <span className="rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-bold text-slate-700">
          {scope === '12910030'
            ? 'บัญชี 12910030 • ลูกหนี้อื่นจากการใช้กระแสไฟฟ้า'
            : 'ลูกหนี้อื่นตามคำร้อง Y1–Y4 / ละเมิด / ไม่มีคำร้อง (ZCANR054)'}
        </span>
      </div>

      {/* COHESIVE GRADIENT KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-indigo-900 to-indigo-700 shadow-md">
          <div className="flex items-center justify-between text-indigo-200 text-xs font-semibold">
            <span>ยอดลูกหนี้ตามเงื่อนไข (ZCANR054)</span>
            <Wallet className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            <AnimatedNumber value={stats.totalAmt} format="thb" prefix="฿" />
          </div>
          <div className="mt-1 text-xs text-indigo-200 tabular-nums">{formatInt(filtered.length)} รายการ</div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-violet-900 to-violet-700 shadow-md">
          <div className="flex items-center justify-between text-violet-200 text-xs font-semibold">
            <span>ลูกหนี้ค้างนานเกิน 1 ปี</span>
            <AlertCircle className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            <AnimatedNumber value={stats.over1yAmt} format="thb" prefix="฿" />
          </div>
          <div className="mt-1 text-xs text-violet-200 tabular-nums">
            {formatInt(stats.over1yCount)} รายการ ({((stats.over1yAmt / (stats.totalAmt || 1)) * 100).toFixed(1)}%)
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-slate-900 to-slate-700 shadow-md">
          <div className="flex items-center justify-between text-slate-300 text-xs font-semibold">
            <span>รายการล็อค X</span>
            <Lock className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            <AnimatedNumber value={stats.lockedCount} format="int" suffix=" รายการ" />
          </div>
          <div className="mt-1 text-xs text-slate-300 tabular-nums">
            คิดเป็น {((stats.lockedCount / (filtered.length || 1)) * 100).toFixed(1)}% ของรายการที่เลือก
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-purple-900 to-purple-700 shadow-md">
          <div className="flex items-center justify-between text-purple-200 text-xs font-semibold">
            <span>จำนวนลูกหนี้ (Unique CA)</span>
            <Users className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            <AnimatedNumber value={stats.uniqueCA} format="int" suffix=" ราย" />
          </div>
          <div className="mt-1 text-xs text-purple-200 tabular-nums">เฉลี่ย ฿{formatTHB(stats.totalAmt / (stats.uniqueCA || 1))} / ราย</div>
        </div>
      </div>

      {/* ANALYTICS CHARTS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 glass-card rounded-3xl p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">การกระจายยอดหนี้ตามช่วงอายุหนี้ (Aging)</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={agingChartData} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#475569' }} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCompactTHB(v)} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v) => `฿${formatTHB(Number(v ?? 0))}`} />
                <Bar dataKey="amount" name="ยอดหนี้ (บาท)" radius={[8, 8, 0, 0]}>
                  {agingChartData.map((entry) => (
                    <Cell key={entry.bucket} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 glass-card rounded-3xl p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-violet-700" />
            ยอดหนี้แยกตามรหัสบัญชีคุม (Control Accounts)
          </h3>
          <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
            {controlChartData.map((c) => {
              const pct = (c.amount / (stats.totalAmt || 1)) * 100;
              return (
                <div key={c.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-medium text-slate-700 truncate">{c.name}</span>
                    <span className="font-bold text-slate-900 tabular-nums shrink-0">
                      ฿{formatTHB(c.amount)} <span className="text-slate-400 font-normal">({formatInt(c.count)})</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-600 to-teal-500"
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* GROUPED-HEADER WORKLIST TABLE WITH INTEGRATED FILTERS */}
      <div className="glass-card rounded-3xl overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedMainOffice}
              onChange={(e) => onSelectMainOffice(e.target.value as 'ALL' | MainOfficeCode)}
              className="rounded-full bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none focus:border-violet-500"
            >
              <option value="ALL">ทุก กฟฟ. (D051–D053)</option>
              <option value="D051">D051 กฟจ.สกลนคร (6 สาขา)</option>
              <option value="D052">D052 กฟอ.อากาศอำนวย (1 สาขา)</option>
              <option value="D053">D053 กฟอ.พรรณานิคม (2 สาขา)</option>
            </select>

            <MultiSelectDropdown
              options={officeOptions.map((o) => ({ value: o.code, label: `${o.code} ${o.name}` }))}
              selected={subOffice}
              onChange={(next) => {
                setSubOffice(next);
                setPage(1);
              }}
              placeholder="ทุกสาขาในกลุ่ม"
              className="min-w-[160px]"
            />

            {scope === 'general' && (
              <MultiSelectDropdown
                options={GENERAL_ACTIVITY_ORDER.map((id) => ({
                  value: id,
                  label: N054_ACTIVITY_META[id].label,
                }))}
                selected={activityFilter}
                onChange={(next) => {
                  setActivityFilter(next);
                  setPage(1);
                }}
                placeholder="ทุกกิจกรรม (Y1–Y4 / ละเมิด / อื่น)"
                className="min-w-[195px]"
              />
            )}

            <MultiSelectDropdown
              options={controlAccts.map(([code, name]) => ({ value: code, label: `${code} — ${name}` }))}
              selected={controlAcct}
              onChange={(next) => {
                setControlAcct(next);
                setPage(1);
              }}
              placeholder={`ทุกบัญชีคุม (${controlAccts.length} บัญชี)`}
              className="min-w-[185px] max-w-xs"
            />

            <MultiSelectDropdown
              options={[
                { value: 'TRACKED', label: 'มีบันทึกติดตามแล้ว' },
                { value: 'UNTRACKED', label: 'ยังไม่เคยบันทึกติดตาม' },
                { value: 'PROMISED', label: 'นัดชำระ' },
              ]}
              selected={followupFilter}
              onChange={(next) => {
                setFollowupFilter(next);
                setPage(1);
              }}
              placeholder="ทุกสถานะบันทึกติดตาม"
              className="min-w-[165px]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-slate-100/90 p-1 rounded-full self-start lg:self-auto">
            {(
              [
                { id: 'ALL', label: 'ทั้งหมด' },
                ...(scope === 'general' ? [{ id: 'REV60', label: '>60 วัน (กลับรายการ)' } as const] : []),
                { id: 'OVER1Y', label: 'ค้าง >1 ปี' },
                { id: 'OVER90', label: 'ค้าง >90 วัน' },
                { id: 'LOCKED', label: 'ล็อค X' },
              ] as const
            ).map((seg) => (
              <button
                key={seg.id}
                type="button"
                onClick={() => {
                  setAgingFilter(seg.id);
                  setPage(1);
                }}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
                  agingFilter === seg.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {seg.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="ค้นหา CA, ชื่อลูกหนี้, เลขที่เอกสาร, คำอธิบาย..."
              className="w-full rounded-full bg-slate-50 border border-slate-200 pl-9 pr-4 py-2 text-xs focus:bg-white focus:outline-none focus:border-violet-500"
            />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 tabular-nums">
              พบ <strong>{formatInt(filtered.length)}</strong> รายการ
            </span>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              ส่งออก Excel
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#1E293B] text-white">
                <th rowSpan={2} className="py-3 px-3 text-left font-semibold border-r border-slate-700/80">
                  <button type="button" onClick={() => toggleSort('officeName')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    สาขา กฟฟ. <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th colSpan={2} className="py-2 px-3 text-center font-semibold border-r border-slate-700/80 bg-violet-950/60">
                  ข้อมูลลูกหนี้
                </th>
                <th colSpan={2} className="py-2 px-3 text-center font-semibold border-r border-slate-700/80 bg-slate-800">
                  บัญชีคุมและรายละเอียด
                </th>
                <th colSpan={4} className="py-2 px-3 text-center font-semibold bg-indigo-950/50">
                  สถานะหนี้และการติดตาม
                </th>
              </tr>
              <tr className="bg-slate-800 text-slate-200 text-[11px]">
                <th className="py-2 px-3 text-left font-medium">CA / คลาส</th>
                <th className="py-2 px-3 text-left font-medium border-r border-slate-700/80">
                  <button type="button" onClick={() => toggleSort('customerName')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    ชื่อลูกหนี้ <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2 px-3 text-left font-medium">บัญชีคุม</th>
                <th className="py-2 px-3 text-left font-medium border-r border-slate-700/80">คำอธิบาย / เอกสาร / ผ่อนพ่วง</th>
                <th className="py-2 px-3 text-right font-medium">
                  <button type="button" onClick={() => toggleSort('amount')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    จำนวนเงิน (฿) <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2 px-3 text-center font-medium">
                  <button type="button" onClick={() => toggleSort('daysOverdue')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    อายุหนี้ <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2 px-3 text-center font-medium">ล็อค X</th>
                <th className="py-2 px-3 text-left font-medium">ผลการติดตามล่าสุด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 bg-white/80">
              {pagedGroups.map((group) => {
                const isMulti = group.items.length > 1;
                const isExpanded = Boolean(expandedCas[group.ca]);

                if (!isMulti) {
                  const r = group.items[0];
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedDetail({ kind: 'n054', item: r })}
                      className="hover:bg-indigo-100/75 transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{r.officeName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{r.officeCode}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-700">{r.ca}</div>
                        <div className="text-[10px] text-slate-500">{r.acctClass}</div>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 max-w-[200px] truncate" title={r.customerName}>
                        {r.customerName}
                      </td>
                      <td className="py-2.5 px-3 max-w-[190px]">
                        {(() => {
                          const act = N054_ACTIVITY_META[classifyN054Activity(r)];
                          return (
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border mb-0.5 ${act.badgeCls}`}>
                              {act.shortLabel}
                            </span>
                          );
                        })()}
                        <div className="font-mono text-[10px] text-violet-700 font-semibold">{r.controlAcctCode}</div>
                        <div className="text-[11px] text-slate-600 truncate" title={r.controlAcctName}>
                          {r.controlAcctName}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 max-w-[180px]">
                        <div className="text-slate-800 truncate" title={r.description}>{r.description || '-'}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          Doc: {r.docNo}
                          {r.requestNo && <span className="ml-1.5 text-indigo-700">คำร้อง: {r.requestNo}</span>}
                        </div>
                        {r.installmentDoc && (() => {
                          const linkedPlan = planByDoc.get(r.installmentDoc);
                          if (linkedPlan) {
                            return (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedPlan(linkedPlan);
                                }}
                                className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[10px] font-bold text-indigo-800 transition-colors cursor-pointer"
                                title="คลิกดูรายละเอียดตารางงวดผ่อนชำระ"
                              >
                                ผ่อนพ่วง: {r.installmentDoc} ({linkedPlan.totalUnpaidCount} งวด)
                              </button>
                            );
                          }
                          return (
                            <div className="mt-0.5 text-[10px] font-semibold text-indigo-700">
                              ผ่อนพ่วง: {r.installmentDoc}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        {formatTHB(r.amount)}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="text-[11px] text-slate-600 tabular-nums">{r.dueDate || '-'}</div>
                        <span
                          className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            r.daysOverdue > 365
                              ? 'bg-rose-100 text-rose-700'
                              : r.daysOverdue > 90
                                ? 'bg-amber-100 text-amber-800'
                                : r.daysOverdue > 0
                                  ? 'bg-blue-100 text-blue-700'
                                  : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {r.daysOverdue > 0 ? `เกิน ${formatInt(r.daysOverdue)} วัน` : 'ยังไม่ครบกำหนด'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        {r.dunningLocked ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 text-white text-[10px] font-semibold">
                            <Lock className="w-2.5 h-2.5" /> ล็อค X
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                            ปกติ
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <FollowupCellButton
                          latestNote={latestNoteMap.get(`N054:${r.docNo || r.id}`)}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenFollowup({
                              recordKey: `N054:${r.docNo || r.id}`,
                              reportType: 'ZCANR054',
                              category: 'other',
                              ca: r.ca,
                              customerName: r.customerName,
                              officeCode: r.officeCode,
                              officeName: r.officeName,
                              amount: r.amount,
                              subLabel: r.controlAcctName,
                            });
                          }}
                        />
                      </td>
                    </tr>
                  );
                }

                return (
                  <Fragment key={group.ca}>
                    <tr
                      onClick={() => toggleCaExpand(group.ca)}
                      className="bg-violet-50/40 hover:bg-indigo-100/75 transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{group.officeName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{group.officeCode}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-violet-700 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-violet-700 shrink-0" />
                          )}
                          <span className="font-mono font-semibold text-slate-800">{group.ca}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 pl-5">{group.acctClass}</div>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 max-w-[200px] truncate" title={group.customerName}>
                        {group.customerName}
                      </td>
                      <td className="py-2.5 px-3" colSpan={2}>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 text-violet-800 px-2.5 py-0.5 text-[11px] font-semibold">
                          รวม {group.items.length} รายการเอกสาร (คลิกเพื่อ{isExpanded ? 'ยุบ' : 'ขยาย'})
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold text-violet-900 whitespace-nowrap">
                        {formatTHB(group.totalAmount)}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            group.maxDaysOverdue > 365
                              ? 'bg-rose-100 text-rose-700'
                              : group.maxDaysOverdue > 90
                                ? 'bg-amber-100 text-amber-800'
                                : group.maxDaysOverdue > 0
                                  ? 'bg-blue-100 text-blue-700'
                                  : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {group.maxDaysOverdue > 0 ? `สูงสุด ${formatInt(group.maxDaysOverdue)} วัน` : 'ยังไม่ครบกำหนด'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        {group.hasLocked ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 text-white text-[10px] font-semibold">
                            <Lock className="w-2.5 h-2.5" /> มีล็อค X
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                            ปกติ
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <FollowupCellButton
                          latestNote={latestNoteMap.get(`CA:${group.ca}`)}
                          onClick={(e) => {
                            e.stopPropagation();
                            const related = group.items.map((it) => ({
                              recordKey: `N054:${it.docNo || it.id}`,
                              label: `Doc: ${it.docNo || it.id}`,
                            }));
                            onOpenFollowup({
                              recordKey: related[0].recordKey,
                              reportType: 'ZCANR054',
                              category: 'other',
                              ca: group.ca,
                              customerName: group.customerName,
                              officeCode: group.officeCode,
                              officeName: group.officeName,
                              amount: group.totalAmount,
                              subLabel: `รวม ${group.items.length} เอกสาร`,
                              relatedRecordKeys: related,
                              defaultApplyAll: true,
                            });
                          }}
                        />
                      </td>
                    </tr>

                    {isExpanded &&
                      group.items.map((r) => (
                        <tr
                          key={r.id}
                          onClick={() => setSelectedDetail({ kind: 'n054', item: r })}
                          className="bg-slate-50/70 hover:bg-indigo-100/75 transition-colors cursor-pointer"
                        >
                          <td className="py-2 px-3 pl-6 text-[11px] text-slate-400 whitespace-nowrap">↳</td>
                          <td className="py-2 px-3 text-[11px] text-slate-500 font-mono whitespace-nowrap">{r.ca}</td>
                          <td className="py-2 px-3 text-[11px] text-slate-500 truncate max-w-[200px]">{r.customerName}</td>
                          <td className="py-2 px-3 max-w-[180px]">
                            <div className="font-mono text-[10px] text-violet-700 font-semibold">{r.controlAcctCode}</div>
                            <div className="text-[11px] text-slate-600 truncate" title={r.controlAcctName}>
                              {r.controlAcctName}
                            </div>
                          </td>
                          <td className="py-2 px-3 max-w-[180px]">
                            <div className="text-slate-800 truncate" title={r.description}>{r.description || '-'}</div>
                            <div className="text-[10px] text-slate-400 font-mono">Doc: {r.docNo}</div>
                            {r.installmentDoc && (() => {
                              const linkedPlan = planByDoc.get(r.installmentDoc);
                              if (linkedPlan) {
                                return (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedPlan(linkedPlan);
                                    }}
                                    className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[10px] font-bold text-indigo-800 transition-colors cursor-pointer"
                                    title="คลิกดูรายละเอียดตารางงวดผ่อนชำระ"
                                  >
                                    ผ่อนพ่วง: {r.installmentDoc} ({linkedPlan.totalUnpaidCount} งวด)
                                  </button>
                                );
                              }
                              return (
                                <div className="mt-0.5 text-[10px] font-semibold text-indigo-700">
                                  ผ่อนพ่วง: {r.installmentDoc}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums font-semibold text-slate-800 whitespace-nowrap">
                            {formatTHB(r.amount)}
                          </td>
                          <td className="py-2 px-3 text-center whitespace-nowrap">
                            <div className="text-[11px] text-slate-600 tabular-nums">{r.dueDate || '-'}</div>
                            <span
                              className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                r.daysOverdue > 365
                                  ? 'bg-rose-100 text-rose-700'
                                  : r.daysOverdue > 90
                                    ? 'bg-amber-100 text-amber-800'
                                    : r.daysOverdue > 0
                                      ? 'bg-blue-100 text-blue-700'
                                      : 'bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              {r.daysOverdue > 0 ? `เกิน ${formatInt(r.daysOverdue)} วัน` : 'ยังไม่ครบกำหนด'}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-center whitespace-nowrap">
                            {r.dunningLocked ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 text-white text-[10px] font-semibold">
                                <Lock className="w-2.5 h-2.5" /> ล็อค X
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                                ปกติ
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <FollowupCellButton
                              latestNote={latestNoteMap.get(`N054:${r.docNo || r.id}`)}
                              onClick={(e) => {
                                e.stopPropagation();
                                const related = group.items.map((it) => ({
                                  recordKey: `N054:${it.docNo || it.id}`,
                                  label: `Doc: ${it.docNo || it.id}`,
                                }));
                                onOpenFollowup({
                                  recordKey: `N054:${r.docNo || r.id}`,
                                  reportType: 'ZCANR054',
                                  category: 'other',
                                  ca: r.ca,
                                  customerName: r.customerName,
                                  officeCode: r.officeCode,
                                  officeName: r.officeName,
                                  amount: r.amount,
                                  subLabel: `Doc: ${r.docNo || r.id}`,
                                  relatedRecordKeys: related,
                                  defaultApplyAll: false,
                                });
                              }}
                            />
                          </td>
                        </tr>
                      ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={page}
          totalPages={totalPages}
          showingCount={pagedGroups.length}
          totalCount={caGroups.length}
          unitLabel="ราย CA"
          onPageChange={setPage}
        />
      </div>

      <InstallmentPlanModal plan={selectedPlan} onClose={() => setSelectedPlan(null)} />
      <DebtDetailModal target={selectedDetail} onClose={() => setSelectedDetail(null)} />
    </div>
  );
}
