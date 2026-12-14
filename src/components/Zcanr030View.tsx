import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  Building2,
  ChevronDown,
  ChevronRight,
  Download,
  Lock,
  Search,
  Users,
  Zap,
} from 'lucide-react';
import type { MainOfficeCode, Zcajr001Plan, Zcanr030OverdueCustomer } from '../types/debt';
import type { FollowupNote, FollowupTarget } from '../types/followup';
import { FOLLOWUP_STATUSES } from '../types/followup';
import { OFFICE_MAP } from '../types/debt';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import { formatCompactTHB, formatInt, formatTHB } from '../utils/format';
import { exportRowsToExcel } from '../utils/exportExcel';
import { AnimatedNumber } from './AnimatedNumber';
import { DebtDetailModal, type DebtDetailTarget } from './DebtDetailModal';
import { FollowupCellButton } from './FollowupCellButton';
import { InstallmentPlanModal } from './InstallmentPlanModal';
import { PaginationBar } from './PaginationBar';

interface Zcanr030ViewProps {
  customers: Zcanr030OverdueCustomer[];
  installmentPlans: Zcajr001Plan[];
  reportDate: string;
  initialPreset?: string;
  selectedMainOffice: 'ALL' | MainOfficeCode;
  onSelectMainOffice: (code: 'ALL' | MainOfficeCode) => void;
  onBack: () => void;
  latestNoteMap: Map<string, FollowupNote>;
  onOpenFollowup: (target: FollowupTarget) => void;
}

type SortKey = 'officeName' | 'customerName' | 'billCount' | 'overdueAmount' | 'maxDaysOverdue';

type CustomerGroup4 = 'priv_small' | 'priv_large' | 'gov' | 'state_ent';

function getCustomerGroup4(acctClass: string): CustomerGroup4 {
  if (acctClass.includes('รัฐวิสาหกิจ')) return 'state_ent';
  if (acctClass.includes('ราชการ')) return 'gov';
  if (acctClass === 'เอกชน - รายใหญ่') return 'priv_large';
  return 'priv_small';
}

export function Zcanr030View({
  customers,
  installmentPlans,
  reportDate,
  initialPreset,
  selectedMainOffice,
  onSelectMainOffice,
  onBack,
  latestNoteMap,
  onOpenFollowup,
}: Zcanr030ViewProps) {
  const [subOffice, setSubOffice] = useState<string[]>([]);
  const [group4, setGroup4] = useState<string[]>([]);
  const [accountScope, setAccountScope] = useState<'ACTIVE' | 'POST121'>('ACTIVE');
  const [billTypeFilter, setBillTypeFilter] = useState<'ALL' | 'normal' | 'adjusted'>(
    initialPreset === 'adjusted' ? 'adjusted' : 'normal'
  );
  const [quickFilter, setQuickFilter] = useState<'ALL' | 'OVERDUE30' | 'MULTI2' | 'OVER1Y' | 'HAS_INST'>('ALL');
  const [expandedCas, setExpandedCas] = useState<Record<string, boolean>>({});
  const [selectedPlan, setSelectedPlan] = useState<Zcajr001Plan | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<DebtDetailTarget | null>(null);
  const toggleCaExpand = (ca: string) => setExpandedCas((prev) => ({ ...prev, [ca]: !prev[ca] }));
  const [followupFilter, setFollowupFilter] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('overdueAmount');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  useEffect(() => {
    if (initialPreset === 'priv_small') setGroup4(['priv_small']);
    else if (initialPreset === 'priv_large') setGroup4(['priv_large']);
    else if (initialPreset === 'gov') setGroup4(['gov']);
    else if (initialPreset === 'state_ent') setGroup4(['state_ent']);
    else if (initialPreset === 'post121') setAccountScope('POST121');
    else if (initialPreset === 'multi2') setQuickFilter('MULTI2');
    else if (initialPreset === 'over1y') setQuickFilter('OVER1Y');
    setPage(1);
  }, [initialPreset]);

  useEffect(() => {
    setSubOffice([]);
    setPage(1);
  }, [selectedMainOffice]);

  const planByCa = useMemo(() => {
    const m = new Map<string, Zcajr001Plan>();
    for (const p of installmentPlans) {
      if (!m.has(p.ca)) m.set(p.ca, p);
    }
    return m;
  }, [installmentPlans]);

  const officeOptions = useMemo(
    () =>
      Object.values(OFFICE_MAP).filter(
        (o) => selectedMainOffice === 'ALL' || o.mainCode === selectedMainOffice
      ),
    [selectedMainOffice]
  );

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'officeName' || key === 'customerName' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const getParsedBills = (c: Zcanr030OverdueCustomer) => {
    if (!c.billDetails) return [];
    return c.billDetails
      .split(';;')
      .filter(Boolean)
      .map((entry) => {
        const [month, dueDate, amtStr, daysStr, type, docNo] = entry.split('|');
        return {
          month: month || '-',
          dueDate: dueDate || '-',
          amount: Number(amtStr) || 0,
          days: Number(daysStr) || 0,
          type: type || 'normal',
          docNo: docNo || '',
        };
      })
      .filter((b) => b.amount > 0 && (billTypeFilter === 'ALL' || b.type === billTypeFilter));
  };

  const getDisplayAmount = (c: Zcanr030OverdueCustomer) => {
    const bills = getParsedBills(c);
    if (bills.length > 0) {
      return Math.round(bills.reduce((s, b) => s + b.amount, 0) * 100) / 100;
    }
    if (billTypeFilter === 'adjusted') return c.adjustedAmount && c.adjustedAmount > 0 ? c.adjustedAmount : c.overdueAmount;
    if (billTypeFilter === 'normal') return c.normalAmount && c.normalAmount > 0 ? c.normalAmount : c.overdueAmount;
    return c.overdueAmount;
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = customers.filter((c) => {
      if (c.overdueAmount <= 0) return false;
      const dispAmt = getDisplayAmount(c);
      if (dispAmt <= 0) return false;
      const is121 = Boolean(c.isPostOffset121 || c.dunningLocked);
      if (accountScope === 'ACTIVE' && is121) return false;
      if (accountScope === 'POST121' && !is121) return false;
      if (selectedMainOffice !== 'ALL' && c.mainCode !== selectedMainOffice) return false;
      if (subOffice.length > 0 && !subOffice.includes(c.officeCode)) return false;
      if (group4.length > 0 && !group4.includes(getCustomerGroup4(c.acctClass))) return false;
      if (billTypeFilter === 'normal' && c.billCategory === 'adjusted') return false;
      if (billTypeFilter === 'adjusted' && c.billCategory !== 'adjusted' && c.billCategory !== 'mixed') return false;
      if (quickFilter === 'OVERDUE30' && c.maxDaysOverdue <= 30) return false;
      if (quickFilter === 'MULTI2' && c.billCount < 2) return false;
      if (quickFilter === 'OVER1Y' && c.maxDaysOverdue <= 365) return false;
      if (quickFilter === 'HAS_INST' && !c.hasInstallment && !planByCa.has(c.ca)) return false;
      const note = latestNoteMap.get(`R030:${c.ca}`) ?? latestNoteMap.get(`CA:${c.ca}`);
      if (followupFilter.length > 0) {
        const matchTracked = followupFilter.includes('TRACKED') && Boolean(note);
        const matchUntracked = followupFilter.includes('UNTRACKED') && !note;
        const matchPromised = followupFilter.includes('PROMISED') && Boolean(note && (note.status === 'promised' || note.promiseDate));
        if (!matchTracked && !matchUntracked && !matchPromised) return false;
      }
      if (q) {
        const hay = `${c.ca} ${c.customerName} ${c.route} ${c.officeName} ${note?.note || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortKey === 'officeName') return a.officeName.localeCompare(b.officeName, 'th') * mult;
      if (sortKey === 'customerName') return a.customerName.localeCompare(b.customerName, 'th') * mult;
      return ((a[sortKey] as number) - (b[sortKey] as number)) * mult;
    });
  }, [customers, accountScope, selectedMainOffice, subOffice, group4, billTypeFilter, quickFilter, followupFilter, search, latestNoteMap, planByCa, sortKey, sortDir]);

  const stats = useMemo(() => {
    const totalAmt = filtered.reduce((s, c) => s + getDisplayAmount(c), 0);
    const totalBills = filtered.reduce((s, c) => s + c.billCount, 0);
    const overdue30 = filtered.filter((c) => c.maxDaysOverdue > 30);
    const multi2 = filtered.filter((c) => c.billCount >= 2);
    const over1y = filtered.filter((c) => c.maxDaysOverdue > 365);
    return {
      totalAmt,
      totalBills,
      overdue30Amt: overdue30.reduce((s, c) => s + getDisplayAmount(c), 0),
      overdue30Count: overdue30.length,
      multi2Amt: multi2.reduce((s, c) => s + getDisplayAmount(c), 0),
      multi2Count: multi2.length,
      over1yAmt: over1y.reduce((s, c) => s + getDisplayAmount(c), 0),
      over1yCount: over1y.length,
    };
  }, [filtered, billTypeFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleExport = () => {
    exportRowsToExcel(
      filtered.slice(0, 15000).map((c) => {
        const plan = planByCa.get(c.ca);
        return {
          'กลุ่ม กฟฟ.': c.mainCode,
          'รหัสสาขา กฟฟ.': c.officeCode,
          'ชื่อสาขา กฟฟ.': c.officeName,
          'สายจดหน่วย': c.route,
          'หมายเลขผู้ใช้ไฟฟ้า (CA)': c.ca,
          'ชื่อ-สกุล': c.customerName,
          'คลาสบัญชี': c.acctClass,
          'จำนวนบิลค้าง': c.billCount,
          'ยอดค้างชำระ (บาท)': c.overdueAmount,
          'ครบกำหนดเก่าสุด': c.oldestDueDate,
          'ค้างสูงสุด (วัน)': c.maxDaysOverdue,
          'ช่วงอายุหนี้': c.agingBucket,
          'ล็อค X': c.dunningLocked ? 'ล็อค X' : '',
          'แผนผ่อนชำระพ่วง': plan ? `${plan.planDoc} (ค้าง ${plan.totalUnpaidCount} งวด / ฿${formatTHB(plan.remainingAmount)})` : '',
          'สถานะติดตามล่าสุด': (latestNoteMap.get(`R030:${c.ca}`) ?? latestNoteMap.get(`CA:${c.ca}`))
            ? FOLLOWUP_STATUSES[(latestNoteMap.get(`R030:${c.ca}`) ?? latestNoteMap.get(`CA:${c.ca}`))!.status]?.label
            : '',
          'บันทึกติดตามล่าสุด': (latestNoteMap.get(`R030:${c.ca}`) ?? latestNoteMap.get(`CA:${c.ca}`))?.note || '',
        };
      }),
      'ZCANR030_Overdue',
      `ZCANR030_Overdue_${reportDate}.xlsx`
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
          กลับภาพรวมลูกหนี้ค่าไฟฟ้า
        </button>

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-bold text-slate-700">
            {billTypeFilter === 'adjusted' ? 'ลูกหนี้ค่าไฟฟ้าปรับปรุง' : 'ลูกหนี้ค่าไฟฟ้า (ZCANR030)'}
          </span>
        </div>
      </div>

      {/* COMPACT INTERACTIVE GRAY KPI CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setQuickFilter('ALL');
            setPage(1);
          }}
          className={`rounded-2xl p-3.5 text-left border transition-all cursor-pointer ${
            quickFilter === 'ALL'
              ? 'bg-slate-200/90 border-slate-900 ring-1 ring-slate-900 shadow-xs'
              : 'bg-slate-100 border-slate-200 hover:bg-slate-200/60'
          }`}
        >
          <div className="flex items-center justify-between text-slate-600 text-[11px] font-bold">
            <span>ยอดค่าไฟฟ้าค้างชำระรวม</span>
            <Zap className="w-3.5 h-3.5 text-slate-700" />
          </div>
          <div className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
            <AnimatedNumber value={stats.totalAmt} format="compact" prefix="฿" />
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
            {formatInt(filtered.length)} ราย ({formatInt(stats.totalBills)} บิล)
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setQuickFilter(quickFilter === 'OVERDUE30' ? 'ALL' : 'OVERDUE30');
            setPage(1);
          }}
          className={`rounded-2xl p-3.5 text-left border transition-all cursor-pointer ${
            quickFilter === 'OVERDUE30'
              ? 'bg-slate-200/90 border-amber-600 ring-1 ring-amber-500 shadow-xs'
              : 'bg-slate-100 border-slate-200 hover:bg-slate-200/60'
          }`}
        >
          <div className="flex items-center justify-between text-slate-600 text-[11px] font-bold">
            <span>ค้างชำระเกินกำหนด (&gt;30 วัน)</span>
            <Building2 className="w-3.5 h-3.5 text-amber-600" />
          </div>
          <div className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
            <AnimatedNumber value={stats.overdue30Amt} format="compact" prefix="฿" />
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
            {formatInt(stats.overdue30Count)} ราย
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setQuickFilter(quickFilter === 'MULTI2' ? 'ALL' : 'MULTI2');
            setPage(1);
          }}
          className={`rounded-2xl p-3.5 text-left border transition-all cursor-pointer ${
            quickFilter === 'MULTI2'
              ? 'bg-slate-200/90 border-violet-700 ring-1 ring-violet-600 shadow-xs'
              : 'bg-slate-100 border-slate-200 hover:bg-slate-200/60'
          }`}
        >
          <div className="flex items-center justify-between text-slate-600 text-[11px] font-bold">
            <span>ค้างชำระตั้งแต่ 2 บิลขึ้นไป</span>
            <Users className="w-3.5 h-3.5 text-indigo-700" />
          </div>
          <div className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
            <AnimatedNumber value={stats.multi2Amt} format="compact" prefix="฿" />
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
            {formatInt(stats.multi2Count)} ราย
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setQuickFilter(quickFilter === 'OVER1Y' ? 'ALL' : 'OVER1Y');
            setPage(1);
          }}
          className={`rounded-2xl p-3.5 text-left border transition-all cursor-pointer ${
            quickFilter === 'OVER1Y'
              ? 'bg-slate-200/90 border-rose-600 ring-1 ring-rose-500 shadow-xs'
              : 'bg-slate-100 border-slate-200 hover:bg-slate-200/60'
          }`}
        >
          <div className="flex items-center justify-between text-slate-600 text-[11px] font-bold">
            <span>ค้างนานเกิน 1 ปี</span>
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
          </div>
          <div className="mt-1 text-xl font-extrabold text-rose-700 tabular-nums">
            <AnimatedNumber value={stats.over1yAmt} format="compact" prefix="฿" />
          </div>
          <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
            {formatInt(stats.over1yCount)} ราย
          </div>
        </button>
      </div>

      {/* SORTABLE CUSTOMER-LEVEL TABLE WITH INTEGRATED FILTERS */}
      <div className="glass-card rounded-3xl overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center gap-2">
          <select
            value={selectedMainOffice}
            onChange={(e) => onSelectMainOffice(e.target.value as 'ALL' | MainOfficeCode)}
            className="rounded-full bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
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
            className="min-w-[155px]"
          />

          <MultiSelectDropdown
            options={[
              { value: 'priv_small', label: 'เอกชนรายย่อย' },
              { value: 'priv_large', label: 'เอกชนรายใหญ่' },
              { value: 'gov', label: 'ราชการ' },
              { value: 'state_ent', label: 'รัฐวิสาหกิจ' },
            ]}
            selected={group4}
            onChange={(next) => {
              setGroup4(next);
              setPage(1);
            }}
            placeholder="ทุกประเภท (4 กลุ่ม)"
            className="min-w-[155px]"
          />

          <select
            value={billTypeFilter}
            onChange={(e) => {
              setBillTypeFilter(e.target.value as 'ALL' | 'normal' | 'adjusted');
              setPage(1);
            }}
            className="rounded-full bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">ค่าไฟปกติ + ปรับปรุง</option>
            <option value="normal">เฉพาะค่าไฟฟ้าปกติ</option>
            <option value="adjusted">เฉพาะค่าไฟฟ้าปรับปรุง</option>
          </select>

          <select
            value={accountScope}
            onChange={(e) => {
              setAccountScope(e.target.value as 'ACTIVE' | 'POST121');
              setPage(1);
            }}
            className="rounded-full bg-violet-50 border border-violet-200 px-3 py-1.5 text-xs font-semibold text-violet-900"
          >
            <option value="ACTIVE">ลูกหนี้ค่าไฟฟ้า (ไม่รวมบัญชี 121)</option>
            <option value="POST121">แยกดูบัญชี 121 / โอนหักแล้ว (ล็อค X)</option>
          </select>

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
              placeholder="ค้นหา CA, ชื่อ-สกุล, สายจดหน่วย, สาขา กฟฟ..."
              className="w-full rounded-full bg-slate-50 border border-slate-200 pl-9 pr-4 py-2 text-xs focus:bg-white focus:outline-none focus:border-violet-500"
            />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 tabular-nums">
              พบ <strong>{formatInt(filtered.length)}</strong> ราย (คลิกหัวตารางเพื่อเรียงลำดับ)
            </span>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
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
                <th className="py-3 px-3 text-left font-semibold">
                  <button type="button" onClick={() => toggleSort('officeName')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    สาขา กฟฟ. <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-left font-semibold">
                  <button type="button" onClick={() => toggleSort('customerName')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    CA / ชื่อผู้ใช้ไฟฟ้า <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-left font-semibold">ประเภทผู้ใช้ไฟ</th>
                <th className="py-3 px-3 text-center font-semibold">
                  <button type="button" onClick={() => toggleSort('billCount')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    บิล <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right font-semibold">
                  <button type="button" onClick={() => toggleSort('overdueAmount')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    ยอดค้างชำระ (฿) <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-center font-semibold">
                  <button type="button" onClick={() => toggleSort('maxDaysOverdue')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    อายุหนี้สูงสุด <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-center font-semibold">ล็อค X / ผ่อนชำระพ่วง</th>
                <th className="py-3 px-3 text-left font-semibold">ผลการติดตามล่าสุด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 bg-white/80">
              {paged.map((c) => {
                const linkedPlan = planByCa.get(c.ca);
                const parsedBills = getParsedBills(c);
                const effectiveBillCount = parsedBills.length > 0 ? parsedBills.length : c.billCount;
                const effectiveMaxDays =
                  parsedBills.length > 0
                    ? Math.max(...parsedBills.map((b) => b.days))
                    : c.maxDaysOverdue;
                const effectiveOldestDue =
                  parsedBills.length > 0
                    ? parsedBills.reduce((oldest, b) => (b.days > oldest.days ? b : oldest), parsedBills[0]).dueDate
                    : c.oldestDueDate;
                const effectiveSingleMonth =
                  parsedBills.length === 1 ? parsedBills[0].month : c.billMonths || effectiveOldestDue || '-';
                const isExpandable = effectiveBillCount > 1;
                const isExpanded = Boolean(expandedCas[c.ca]);
                const monthList = c.billMonths
                  ? c.billMonths.split(',').map((m) => m.trim()).filter(Boolean)
                  : [];
                return (
                  <Fragment key={c.ca}>
                    <tr
                      onClick={() =>
                        isExpandable
                          ? toggleCaExpand(c.ca)
                          : setSelectedDetail({ kind: 'r030', item: c, displayAmount: getDisplayAmount(c) })
                      }
                      className="hover:bg-violet-100/75 transition-colors cursor-pointer"
                    >
                      <td className="py-2 px-2.5 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{c.officeName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{c.route || c.officeCode}</div>
                      </td>
                      <td className="py-2 px-2.5 max-w-[210px]">
                        <div className="flex items-start gap-1.5">
                          {isExpandable && (
                            <span className="mt-0.5 text-violet-700 shrink-0">
                              {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate" title={c.customerName}>{c.customerName}</div>
                            <div className="text-[10px] text-slate-500 font-mono">CA: {c.ca} • อัตรา {c.rateType}</div>
                          </div>
                        </div>
                      </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          getCustomerGroup4(c.acctClass) === 'gov'
                            ? 'bg-violet-100 text-violet-900'
                            : getCustomerGroup4(c.acctClass) === 'state_ent'
                              ? 'bg-purple-100 text-purple-900'
                              : getCustomerGroup4(c.acctClass) === 'priv_large'
                                ? 'bg-indigo-100 text-indigo-900'
                                : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {c.acctClass}
                      </span>
                      {(c.billCategory === 'adjusted' || c.billCategory === 'mixed') && (
                        <div className="mt-0.5">
                          <span className="inline-flex px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                            {c.billCategory === 'adjusted' ? 'ค่าไฟปรับปรุง' : 'ปกติ+ปรับปรุง'}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center tabular-nums font-semibold text-slate-700">
                      {isExpandable ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-800 text-[11px] font-bold whitespace-nowrap">
                          รวม {effectiveBillCount} บิล ({isExpanded ? 'คลิกเพื่อยุบ' : 'คลิกเพื่อขยาย'})
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold whitespace-nowrap">
                          {effectiveSingleMonth}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-bold text-slate-900 whitespace-nowrap">
                      {formatTHB(getDisplayAmount(c))}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      {effectiveOldestDue && (
                        <div className="text-[11px] text-slate-600 tabular-nums mb-0.5">
                          ครบกำหนด {effectiveOldestDue}
                        </div>
                      )}
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          effectiveMaxDays > 365
                            ? 'bg-rose-100 text-rose-700'
                            : effectiveMaxDays > 90
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {formatInt(effectiveMaxDays)} วัน ({effectiveMaxDays > 365 ? 'เกิน 1 ปี' : effectiveMaxDays > 180 ? '181-365 วัน' : effectiveMaxDays > 90 ? '91-180 วัน' : effectiveMaxDays > 60 ? '61-90 วัน' : effectiveMaxDays > 30 ? '31-60 วัน' : '1-30 วัน'})
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap space-y-1">
                      {c.dunningLocked && (
                        <div>
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-slate-800 text-white text-[10px] font-semibold">
                            <Lock className="w-2.5 h-2.5" /> ล็อค X
                          </span>
                        </div>
                      )}
                      {linkedPlan ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPlan(linkedPlan);
                          }}
                          className="inline-flex flex-col px-2.5 py-1 rounded-lg bg-violet-50 hover:bg-violet-100 border border-violet-200 text-violet-900 text-[10px] transition-colors cursor-pointer text-left"
                          title={`คลิกดูตารางงวดผ่อน ${linkedPlan.planDoc} คงเหลือ ฿${formatTHB(linkedPlan.remainingAmount)}`}
                        >
                          <span className="font-bold underline decoration-violet-300">ผ่อน: {linkedPlan.planDoc}</span>
                          <span className="tabular-nums text-violet-700">
                            ค้าง {linkedPlan.totalUnpaidCount} งวด (฿{formatCompactTHB(linkedPlan.remainingAmount)})
                          </span>
                        </button>
                      ) : c.hasInstallment ? (
                        <span className="inline-flex px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 text-[10px] font-semibold">
                          มีแผนผ่อน
                        </span>
                      ) : !c.dunningLocked ? (
                        <span className="text-slate-300">-</span>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-3">
                      <FollowupCellButton
                        latestNote={latestNoteMap.get(`R030:${c.ca}`) ?? latestNoteMap.get(`CA:${c.ca}`)}
                        onClick={(e) => {
                          e.stopPropagation();
                          const related =
                            parsedBills.length > 1
                              ? parsedBills.map((b, i) => ({
                                  recordKey: b.docNo ? `R030:${c.ca}:${b.docNo}` : `R030:${c.ca}:B${i + 1}`,
                                  label: `บิลเดือน ${b.month}${b.docNo ? ` (Doc: ${b.docNo})` : ''}`,
                                }))
                              : undefined;
                          onOpenFollowup({
                            recordKey: `R030:${c.ca}`,
                            reportType: 'ZCANR030',
                            category: 'electricity',
                            ca: c.ca,
                            customerName: c.customerName,
                            officeCode: c.officeCode,
                            officeName: c.officeName,
                            amount: getDisplayAmount(c),
                            subLabel: c.acctClass,
                            relatedRecordKeys: related,
                            defaultApplyAll: Boolean(related && related.length > 1),
                          });
                        }}
                      />
                    </td>
                  </tr>
                  {isExpandable && isExpanded && (() => {
                    if (parsedBills.length > 0) {
                      return parsedBills.map((b, idx) => {
                        const billKey = b.docNo ? `R030:${c.ca}:${b.docNo}` : `R030:${c.ca}:B${idx + 1}`;
                        return (
                          <tr
                            key={`${c.ca}-bill-${idx}`}
                            onClick={() => setSelectedDetail({ kind: 'r030', item: c, displayAmount: b.amount })}
                            className="bg-slate-50/75 hover:bg-violet-100/75 border-t border-slate-200/70 text-[11px] cursor-pointer transition-colors"
                          >
                            <td className="py-2.5 px-3 pl-6 text-slate-400 font-mono">↳</td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-slate-700">{c.customerName}</div>
                              <div className="text-[10px] text-slate-500 font-mono">
                                CA: {c.ca} • บิลเดือน <strong className="text-violet-800">{b.month}</strong>
                                {b.docNo && <span className="ml-1.5 text-slate-400">Doc: {b.docNo}</span>}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  b.type === 'adjusted'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {b.type === 'adjusted' ? 'ค่าไฟปรับปรุง' : 'ค่าไฟปกติ'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center text-slate-600 font-medium whitespace-nowrap">
                              <div>บิล #{idx + 1}</div>
                              <div className="text-[10px] text-slate-400 font-mono">{b.dueDate}</div>
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums font-bold text-slate-800 whitespace-nowrap">
                              {formatTHB(b.amount)}
                            </td>
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <span className="inline-flex px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-semibold tabular-nums">
                                เกิน {formatInt(b.days)} วัน
                              </span>
                            </td>
                            <td className="py-2.5 px-3" />
                            <td className="py-2.5 px-3">
                              <FollowupCellButton
                                latestNote={latestNoteMap.get(billKey)}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const related =
                                    parsedBills.length > 1
                                      ? parsedBills.map((pb, i) => ({
                                          recordKey: pb.docNo ? `R030:${c.ca}:${pb.docNo}` : `R030:${c.ca}:B${i + 1}`,
                                          label: `บิลเดือน ${pb.month}${pb.docNo ? ` (Doc: ${pb.docNo})` : ''}`,
                                        }))
                                      : undefined;
                                  onOpenFollowup({
                                    recordKey: billKey,
                                    reportType: 'ZCANR030',
                                    category: 'electricity',
                                    ca: c.ca,
                                    customerName: c.customerName,
                                    officeCode: c.officeCode,
                                    officeName: c.officeName,
                                    amount: b.amount,
                                    subLabel: `บิลเดือน ${b.month}${b.docNo ? ` (Doc: ${b.docNo})` : ''}`,
                                    relatedRecordKeys: related,
                                    defaultApplyAll: false,
                                  });
                                }}
                              />
                            </td>
                          </tr>
                        );
                      });
                    }
                    return (
                      <tr className="bg-violet-50/40">
                        <td colSpan={8} className="px-6 py-2.5">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-700">
                            <span className="font-semibold text-violet-900">
                              บิลค้างชำระ ({c.billCount} บิล):
                            </span>
                            {monthList.length > 0 ? (
                              monthList.map((m, idx) => (
                                <span
                                  key={`${c.ca}-m-${idx}`}
                                  className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white border border-violet-200 text-violet-800 font-semibold shadow-2xs"
                                >
                                  {m}
                                </span>
                              ))
                            ) : (
                              <span className="text-slate-500">
                                ครบกำหนดเก่าสุด {c.oldestDueDate || '-'} (อัปโหลดไฟล์ SAP รอบใหม่เพื่อแยกรายการบิลแต่ละเดือนพร้อมยอดเงิน)
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })()}
                </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={page}
          totalPages={totalPages}
          showingCount={paged.length}
          totalCount={filtered.length}
          unitLabel="ราย"
          onPageChange={setPage}
        />
      </div>

      <InstallmentPlanModal plan={selectedPlan} onClose={() => setSelectedPlan(null)} />
      <DebtDetailModal target={selectedDetail} onClose={() => setSelectedDetail(null)} />
    </div>
  );
}
