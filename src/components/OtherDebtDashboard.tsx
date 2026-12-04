import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarClock,
  Download,
  FileSpreadsheet,
  Lock,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DebtStore, MainOfficeCode } from '../types/debt';
import type { FollowupNote, FollowupTarget } from '../types/followup';
import { OFFICE_MAP } from '../types/debt';
import { computeOtherDebtDelta } from '../utils/deltaEngine';
import { formatCompactTHB, formatInt, formatPct, formatTHB } from '../utils/format';
import {
  classifyN054Activity,
  GENERAL_ACTIVITY_ORDER,
  N054_ACTIVITY_META,
  type N054ActivityGroup,
} from '../utils/n054Classifier';
import { exportRowsToExcel } from '../utils/exportExcel';
import { AnimatedNumber } from './AnimatedNumber';
import { RoundHistoryTrendCard } from './RoundHistoryTrendCard';
import { RecentFollowupsCard } from './RecentFollowupsCard';
import { Zcanr054View } from './Zcanr054View';
import { Zcajr001View } from './Zcajr001View';

interface OtherDebtDashboardProps {
  store: DebtStore;
  isDemoMode: boolean;
  onToggleDemo: () => void;
  selectedMainOffice: 'ALL' | MainOfficeCode;
  onSelectMainOffice: (code: 'ALL' | MainOfficeCode) => void;
  followupNotes: FollowupNote[];
  latestNoteMap: Map<string, FollowupNote>;
  onOpenFollowup: (target: FollowupTarget) => void;
  onOpen1291?: () => void;
}

type SubView = 'overview' | 'zcanr054' | 'zcajr001';

export function OtherDebtDashboard({
  store,
  selectedMainOffice,
  onSelectMainOffice,
  followupNotes,
  latestNoteMap,
  onOpenFollowup,
  onOpen1291,
}: OtherDebtDashboardProps) {
  const [subView, setSubView] = useState<SubView>('overview');
  const [preset, setPreset] = useState<string | undefined>(undefined);
  const [officePreset, setOfficePreset] = useState<string | undefined>(undefined);

  const cur = store.current;
  const generalN54 = useMemo(
    () => cur.zcanr054.filter((r) => r.controlAcctCode !== '12910030'),
    [cur.zcanr054]
  );
  const only1291N54 = useMemo(
    () => cur.zcanr054.filter((r) => r.controlAcctCode === '12910030'),
    [cur.zcanr054]
  );
  const otherPlans = useMemo(
    () => cur.zcajr001Plans.filter((p) => p.category === 'other'),
    [cur.zcajr001Plans]
  );

  const waterfall = useMemo(
    () =>
      computeOtherDebtDelta(
        generalN54,
        store.previous ? store.previous.zcanr054.filter((r) => r.controlAcctCode !== '12910030') : null,
        selectedMainOffice
      ),
    [generalN54, store.previous, selectedMainOffice]
  );

  const metrics = useMemo(() => {
    const n54 =
      selectedMainOffice === 'ALL'
        ? generalN54
        : generalN54.filter((r) => r.mainCode === selectedMainOffice);
    const n54_1291 =
      selectedMainOffice === 'ALL'
        ? only1291N54
        : only1291N54.filter((r) => r.mainCode === selectedMainOffice);
    const j01 =
      selectedMainOffice === 'ALL'
        ? otherPlans
        : otherPlans.filter((p) => p.mainCode === selectedMainOffice);

    const n54Total = n54.reduce((s, r) => s + r.amount, 0);
    const over1y = n54.filter((r) => r.daysOverdue > 365);
    const over1yAmt = over1y.reduce((s, r) => s + r.amount, 0);
    const lockedCount = n54.filter((r) => r.dunningLocked).length;

    const j01Total = j01.reduce((s, p) => s + p.remainingAmount, 0);
    const j01OverdueAmt = j01.reduce((s, p) => s + p.overdueAmount, 0);
    const j01OverduePlans = j01.filter((p) => p.planStatus === 'overdue').length;

    const tradeOther = n54.filter((r) => r.controlAcctCode === '12010110').reduce((s, r) => s + r.amount, 0);
    const violation = n54.filter((r) => r.controlAcctCode === '12010030').reduce((s, r) => s + r.amount, 0);
    const miscOther = Math.max(0, n54Total - tradeOther - violation);

    const activityStats = GENERAL_ACTIVITY_ORDER.map((grp) => {
      const rows = n54.filter((r) => classifyN054Activity(r) === grp);
      const amt = rows.reduce((s, r) => s + r.amount, 0);
      const over60 = N054_ACTIVITY_META[grp].has60DayRule
        ? rows.filter((r) => r.daysOverdue > 60).length
        : 0;
      return {
        ...N054_ACTIVITY_META[grp],
        count: rows.length,
        amount: amt,
        over60Count: over60,
      };
    });

    return {
      n54Total,
      n54Count: n54.length,
      over1yCount: over1y.length,
      over1yAmt,
      over1yPct: n54Total > 0 ? (over1yAmt / n54Total) * 100 : 0,
      lockedCount,
      j01PlanCount: j01.length,
      j01Total,
      j01OverdueAmt,
      j01OverduePlans,
      tradeOther,
      violation,
      miscOther,
      activityStats,
      n1291Count: n54_1291.length,
      n1291Amt: n54_1291.reduce((s, r) => s + r.amount, 0),
    };
  }, [generalN54, only1291N54, otherPlans, selectedMainOffice]);

  // Dedicated D051 / D052 / D053 comparison chart data (excluding 12910030)
  const mainOfficeChartData = useMemo(() => {
    const groups: { code: MainOfficeCode; label: string }[] = [
      { code: 'D051', label: 'D051 กฟจ.สกลนคร (6 สาขา)' },
      { code: 'D052', label: 'D052 อากาศอำนวย (1 สาขา)' },
      { code: 'D053', label: 'D053 พรรณานิคม (2 สาขา)' },
    ];
    return groups.map((g) => {
      const n54 = generalN54.filter((r) => r.mainCode === g.code);
      const total = n54.reduce((s, r) => s + r.amount, 0);
      const over1y = n54.filter((r) => r.daysOverdue > 365).reduce((s, r) => s + r.amount, 0);
      const violation = n54.filter((r) => r.controlAcctCode === '12010030').reduce((s, r) => s + r.amount, 0);
      return {
        label: g.label,
        total: Math.round(total),
        over1y: Math.round(over1y),
        violation: Math.round(violation),
      };
    });
  }, [generalN54]);

  const officeRows = useMemo(() => {
    const codes = Object.keys(OFFICE_MAP).filter(
      (c) => selectedMainOffice === 'ALL' || OFFICE_MAP[c].mainCode === selectedMainOffice
    );
    return codes.map((code) => {
      const meta = OFFICE_MAP[code];
      const n54 = generalN54.filter((r) => r.officeCode === code);
      const j01 = otherPlans.filter((p) => p.officeCode === code);
      const n54Amt = n54.reduce((s, r) => s + r.amount, 0);
      const over1yAmt = n54.filter((r) => r.daysOverdue > 365).reduce((s, r) => s + r.amount, 0);
      const violationAmt = n54.filter((r) => r.controlAcctCode === '12010030').reduce((s, r) => s + r.amount, 0);
      const locked = n54.filter((r) => r.dunningLocked).length;
      const j01Amt = j01.reduce((s, p) => s + p.remainingAmount, 0);
      return {
        code,
        name: meta.name,
        n54Count: n54.length,
        n54Amt,
        over1yAmt,
        violationAmt,
        locked,
        j01Plans: j01.length,
        j01Amt,
      };
    });
  }, [cur.zcanr054, otherPlans, selectedMainOffice]);

  const jump = (v: SubView, p?: string, office?: string) => {
    setSubView(v);
    setPreset(p);
    setOfficePreset(office);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (subView === 'zcanr054') {
    return (
      <Zcanr054View
        items={cur.zcanr054}
        installmentPlans={otherPlans}
        reportDate={cur.reportDate}
        initialPreset={preset}
        initialOffice={officePreset}
        selectedMainOffice={selectedMainOffice}
        onSelectMainOffice={onSelectMainOffice}
        onBack={() => jump('overview')}
        latestNoteMap={latestNoteMap}
        onOpenFollowup={onOpenFollowup}
      />
    );
  }
  if (subView === 'zcajr001') {
    return (
      <Zcajr001View
        plans={otherPlans}
        reportDate={cur.reportDate}
        initialPreset={preset}
        selectedMainOffice={selectedMainOffice}
        onSelectMainOffice={onSelectMainOffice}
        onBack={() => jump('overview')}
        latestNoteMap={latestNoteMap}
        onOpenFollowup={onOpenFollowup}
      />
    );
  }

  const r = 42;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - Math.min(100, metrics.over1yPct) / 100);

  return (
    <div className="space-y-8 pb-16">
      {/* HERO SECTION */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch pt-4">
        <div className="lg:col-span-7 flex flex-col justify-between space-y-5 animate-fade-up">
          <div className="space-y-3.5">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full bg-white/85 backdrop-blur-md border border-indigo-200/70 px-3.5 py-1.5 text-xs font-semibold text-indigo-900 shadow-xs">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-indigo-700" />
              </span>
              <span>รายงานที่ 2: ลูกหนี้อื่น / ลูกหนี้การค้าอื่น</span>
              <span className="text-slate-300">•</span>
              <span>ข้อมูล ณ {cur.reportDateThai}</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[2.55rem] leading-[1.15] tracking-tight">
              <span className="block font-extrabold bg-gradient-to-r from-slate-900 via-indigo-800 to-violet-800 bg-clip-text text-transparent">
                ติดตามลูกหนี้อื่นและลูกหนี้การค้าอื่น
              </span>
              <span className="block font-extrabold text-slate-900 mt-1">
                กฟจ.สกลนคร (D051 • D052 • D053)
              </span>
            </h1>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 mr-1">ขอบเขต กฟฟ.:</span>
              {(
                [
                  { id: 'ALL', label: 'ทั้งหมด (D051–D053)' },
                  { id: 'D051', label: 'D051 กฟจ.สกลนคร (6 สาขา)' },
                  { id: 'D052', label: 'D052 อากาศอำนวย (1 สาขา)' },
                  { id: 'D053', label: 'D053 พรรณานิคม (2 สาขา)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectMainOffice(opt.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    selectedMainOffice === opt.id
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-white/85 text-slate-600 border border-slate-200 hover:border-indigo-300 hover:text-indigo-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* KPI HERO CARD */}
        <div className="lg:col-span-5 glass-card rounded-3xl p-6 flex flex-col justify-between animate-fade-up-delay-1">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200/70 rounded-full px-2.5 py-0.5 mb-2">
                <Sparkles className="w-3 h-3" />
                ยอดลูกหนี้อื่นคงค้างรวม (ZCANR054)
              </div>
              <div className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                <AnimatedNumber value={metrics.n54Total} format="thb" prefix="฿" decimals={2} />
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500 tabular-nums">
                  <AnimatedNumber value={metrics.n54Count} format="int" /> รายการ
                </span>
                {store.previous && (
                  <span
                    className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                      waterfall.netDeltaAmt <= 0
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {waterfall.netDeltaAmt <= 0 ? (
                      <ArrowDownRight className="w-3 h-3" />
                    ) : (
                      <ArrowUpRight className="w-3 h-3" />
                    )}
                    {waterfall.netDeltaAmt > 0 ? '+' : ''}
                    ฿{formatCompactTHB(waterfall.netDeltaAmt)}
                  </span>
                )}
              </div>
            </div>

            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r={r} fill="none" stroke="#e2e8f0" strokeWidth="9" />
                <circle
                  cx="50"
                  cy="50"
                  r={r}
                  fill="none"
                  stroke="url(#otherGrad)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={offset}
                />
                <defs>
                  <linearGradient id="otherGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#312E81" />
                    <stop offset="100%" stopColor="#6D28D9" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-sm font-extrabold text-slate-900">
                  <AnimatedNumber value={metrics.over1yPct} format="pct" decimals={1} suffix="%" />
                </span>
                <span className="text-[10px] text-slate-500 font-semibold">เกิน 1 ปี</span>
              </div>
            </div>
          </div>

          <div className="mt-5 space-y-2">
            <div className="text-xs font-semibold text-slate-600">สัดส่วนตามบัญชีคุมหลัก</div>
            <div className="h-3.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
              <div
                style={{ width: `${(metrics.tradeOther / (metrics.n54Total || 1)) * 100}%` }}
                className="bg-indigo-800"
              />
              <div
                style={{ width: `${(metrics.violation / (metrics.n54Total || 1)) * 100}%` }}
                className="bg-violet-600"
              />
              <div
                style={{ width: `${(metrics.miscOther / (metrics.n54Total || 1)) * 100}%` }}
                className="bg-slate-400"
              />
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              <span className="flex items-center gap-1 text-slate-600 truncate">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-800 shrink-0" />
                การค้าอื่น <strong className="text-slate-900">{formatPct(metrics.tradeOther, metrics.n54Total)}</strong>
              </span>
              <span className="flex items-center gap-1 text-slate-600 truncate">
                <span className="w-2.5 h-2.5 rounded-full bg-violet-600 shrink-0" />
                ละเมิดสิทธิ <strong className="text-slate-900">{formatPct(metrics.violation, metrics.n54Total)}</strong>
              </span>
              <span className="flex items-center gap-1 text-slate-600 truncate">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400 shrink-0" />
                บัญชีอื่นฯ <strong className="text-slate-900">{formatPct(metrics.miscOther, metrics.n54Total)}</strong>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 4 COHESIVE BENTO CARDS */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 animate-fade-up-delay-2">
        <button
          type="button"
          onClick={() => jump('zcanr054')}
          style={{ '--card-accent': '#312E81' } as React.CSSProperties}
          className="flood-card p-5 text-left flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="card-icon-badge w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-800 border border-indigo-200/60 flex items-center justify-center">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <span className="card-muted text-[11px] font-bold text-indigo-800">ZCANR054</span>
            </div>
            <h3 className="card-title mt-4 text-sm font-bold text-slate-900">ลูกหนี้อื่นทั้งหมด (7 บัญชีคุม)</h3>
            <div className="card-value mt-1 text-2xl font-extrabold text-slate-900">
              <AnimatedNumber value={metrics.n54Total} format="compact" prefix="฿" />
            </div>
            <p className="card-muted mt-1 text-xs text-slate-500 tabular-nums">{formatInt(metrics.n54Count)} รายการ</p>
          </div>
          <div className="mt-4 card-link flex items-center justify-between text-xs font-bold text-indigo-800">
            <span>ตรวจสอบทุกรายการ</span>
            <span className="inline-flex items-center gap-1">เปิดดู <ArrowRight className="w-3.5 h-3.5" /></span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => jump('zcanr054', 'over1y')}
          style={{ '--card-accent': '#4C1D95' } as React.CSSProperties}
          className="flood-card p-5 text-left flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="card-icon-badge w-11 h-11 rounded-2xl bg-violet-50 text-violet-800 border border-violet-200/60 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <span className="card-muted text-[11px] font-bold text-violet-800">AGING &gt; 1Y</span>
            </div>
            <h3 className="card-title mt-4 text-sm font-bold text-slate-900">ลูกหนี้อื่นค้างนานเกิน 1 ปี</h3>
            <div className="card-value mt-1 text-2xl font-extrabold text-slate-900">
              <AnimatedNumber value={metrics.over1yAmt} format="compact" prefix="฿" />
            </div>
            <p className="card-muted mt-1 text-xs text-slate-500 tabular-nums">
              {formatInt(metrics.over1yCount)} รายการ ({metrics.over1yPct.toFixed(1)}% ของยอดรวม)
            </p>
          </div>
          <div className="mt-4 card-link flex items-center justify-between text-xs font-bold text-violet-800">
            <span>เร่งรัด/ดำเนินการทางกฎหมาย</span>
            <span className="inline-flex items-center gap-1">เปิดดู <ArrowRight className="w-3.5 h-3.5" /></span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => jump('zcajr001')}
          style={{ '--card-accent': '#4338CA' } as React.CSSProperties}
          className="flood-card p-5 text-left flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="card-icon-badge w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-800 border border-indigo-200/60 flex items-center justify-center">
                <CalendarClock className="w-5 h-5" />
              </div>
              <span className="card-muted text-[11px] font-bold text-indigo-800">ZCAJR001 (อื่น)</span>
            </div>
            <h3 className="card-title mt-4 text-sm font-bold text-slate-900">ผ่อนชำระละเมิดสิทธิ/ชนเสา</h3>
            <div className="card-value mt-1 text-2xl font-extrabold text-slate-900">
              <AnimatedNumber value={metrics.j01Total} format="compact" prefix="฿" />
            </div>
            <p className="card-muted mt-1 text-xs text-slate-500 tabular-nums">
              {formatInt(metrics.j01PlanCount)} แผน • เลยกำหนด {formatInt(metrics.j01OverduePlans)} แผน
            </p>
          </div>
          <div className="mt-4 card-link flex items-center justify-between text-xs font-bold text-indigo-800">
            <span>เลยกำหนด ฿{formatCompactTHB(metrics.j01OverdueAmt)}</span>
            <span className="inline-flex items-center gap-1">เปิดดู <ArrowRight className="w-3.5 h-3.5" /></span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => jump('zcanr054', 'locked')}
          style={{ '--card-accent': '#334155' } as React.CSSProperties}
          className="flood-card p-5 text-left flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="card-icon-badge w-11 h-11 rounded-2xl bg-slate-100 text-slate-800 border border-slate-200 flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <span className="card-muted text-[11px] font-bold text-slate-700">ล็อค X</span>
            </div>
            <h3 className="card-title mt-4 text-sm font-bold text-slate-900">รายการล็อค X</h3>
            <div className="card-value mt-1 text-2xl font-extrabold text-slate-900">
              <AnimatedNumber value={metrics.lockedCount} format="int" suffix=" รายการ" />
            </div>
            <p className="card-muted mt-1 text-xs text-slate-500 tabular-nums">
              ตรวจสอบสาเหตุการล็อค X ในระบบ SAP
            </p>
          </div>
          <div className="mt-4 card-link flex items-center justify-between text-xs font-bold text-slate-800">
            <span>ดูรายการล็อค X</span>
            <span className="inline-flex items-center gap-1">เปิดดู <ArrowRight className="w-3.5 h-3.5" /></span>
          </div>
        </button>
      </section>

        {/* 6 ACTIVITY CARDS (Y1-Y4, ละเมิด 8*, ไม่มีคำร้อง) + แยกบัญชี 12910030 */}
      <section className="glass-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              แยกตามประเภทกิจกรรม (ใบคำร้อง Y1–Y4 / ค่าละเมิด 8* / ไม่มีคำร้อง)
            </h2>
            <p className="text-xs text-slate-500">
              แยกบัญชี 12910030 ออกไปต่างหากแล้ว — คลิกแต่ละประเภทเพื่อเจาะลึกรายการและติดตามเกณฑ์กลับรายการ 60 วัน
            </p>
          </div>
          {onOpen1291 && (
            <button
              type="button"
              onClick={onOpen1291}
              className="inline-flex items-center gap-2 rounded-full bg-sky-700 hover:bg-sky-800 text-white px-4 py-2 text-xs font-bold shadow-xs cursor-pointer shrink-0"
            >
              <span>เปิดหน้าต่างบัญชี 12910030 ({formatInt(metrics.n1291Count)} รายการ • ฿{formatCompactTHB(metrics.n1291Amt)})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {metrics.activityStats.map((act: { id: N054ActivityGroup; shortLabel: string; ruleLabel: string; has60DayRule: boolean; count: number; amount: number; over60Count: number }) => (
            <button
              key={act.id}
              type="button"
              onClick={() => jump('zcanr054', `act:${act.id}`)}
              className="rounded-2xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 p-3.5 text-left transition-all cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="text-[11px] font-bold text-slate-700">{act.shortLabel}</div>
                <div className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
                  ฿{formatCompactTHB(act.amount)}
                </div>
                <div className="text-[11px] text-slate-600 tabular-nums">{formatInt(act.count)} รายการ</div>
              </div>
              <div className="mt-2 pt-2 border-t border-slate-200/80 flex items-center justify-between text-[10px]">
                <span className="text-slate-500">{act.ruleLabel}</span>
                {act.has60DayRule && act.over60Count > 0 && (
                  <span className="font-bold text-rose-700">&gt;60วัน: {act.over60Count}</span>
                )}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* DEDICATED D051 / D052 / D053 COMPARISON CHART */}
      <section className="glass-card rounded-3xl p-6">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-indigo-800" />
            เปรียบเทียบลูกหนี้อื่น แยก กฟฟ. D051 / D052 / D053
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            เปรียบเทียบยอดลูกหนี้อื่นรวม, ยอดค้างเกิน 1 ปี และหนี้ละเมิดสิทธิ ระหว่าง D051, D052 และ D053
          </p>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={mainOfficeChartData} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }} tickLine={false} />
              <YAxis tickFormatter={(v) => formatCompactTHB(v)} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v) => `฿${formatTHB(Number(v ?? 0))}`} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="total" name="ยอดลูกหนี้อื่นรวม" fill="#312E81" radius={[6, 6, 0, 0]} />
              <Bar dataKey="over1y" name="ค้างเกิน 1 ปี" fill="#6D28D9" radius={[6, 6, 0, 0]} />
              <Bar dataKey="violation" name="หนี้ละเมิดสิทธิ" fill="#64748B" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* ROUND HISTORY TREND CARD */}
      <RoundHistoryTrendCard
        title="แนวโน้มลูกหนี้อื่นรายรอบ (ลูกหนี้เดิม vs ลูกหนี้ใหม่)"
        accentColor="indigo"
        history={store.history}
        amountKey="otherDebtAmt"
        countKey="otherDebtCount"
        unitLabel="รายการ"
      />

      {/* RECENT FOLLOW-UPS SUMMARY CARD */}
      <RecentFollowupsCard
        category="other"
        notes={followupNotes}
        onOpenTarget={onOpenFollowup}
      />

      {/* GROUPED-HEADER OFFICE SUMMARY TABLE */}
      <section className="glass-card rounded-3xl overflow-hidden">
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              ตารางสรุปลูกหนี้อื่นรายสาขา กฟฟ. (9 สาขา)
            </h2>
            <p className="text-xs text-slate-500">สรุปยอดลูกหนี้อื่น ZCANR054, หนี้ละเมิดสิทธิ, ค้างเกิน 1 ปี และผ่อนชำระลูกหนี้อื่น</p>
          </div>
          <button
            type="button"
            onClick={() =>
              exportRowsToExcel(
                officeRows.map((r) => ({
                  'รหัส กฟฟ.': r.code,
                  'ชื่อสาขา กฟฟ.': r.name,
                  'จำนวนรายการ': r.n54Count,
                  'ยอดลูกหนี้อื่นรวม (บาท)': r.n54Amt,
                  'หนี้ละเมิดสิทธิ (บาท)': r.violationAmt,
                  'ค้างเกิน 1 ปี (บาท)': r.over1yAmt,
                  'ล็อค X (รายการ)': r.locked,
                  'ผ่อนชำระลูกหนี้อื่น (บาท)': r.j01Amt,
                })),
                'OtherDebt_Summary',
                `PEA_SKK_OtherDebt_Summary_${cur.reportDate}.xlsx`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            ส่งออก Excel
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#1E293B] text-white">
                <th className="py-3 px-4 text-left font-semibold">สาขา กฟฟ.</th>
                <th className="py-3 px-3 text-right font-semibold">รายการ</th>
                <th className="py-3 px-3 text-right font-semibold">ยอดลูกหนี้อื่น (฿)</th>
                <th className="py-3 px-3 text-right font-semibold">ละเมิดสิทธิ (฿)</th>
                <th className="py-3 px-3 text-right font-semibold">ค้าง &gt;1 ปี (฿)</th>
                <th className="py-3 px-3 text-right font-semibold">ล็อค X</th>
                <th className="py-3 px-3 text-right font-semibold">ผ่อนชำระอื่น (฿)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 bg-white/80">
              {officeRows.map((row) => (
                <tr key={row.code} className="hover:bg-indigo-50/50 transition-colors">
                  <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => jump('zcanr054', undefined, row.code)}
                      className="inline-flex items-center hover:text-indigo-700 hover:underline cursor-pointer text-left"
                      title={`ดูรายการลูกหนี้อื่นทั้งหมดของ ${row.name}`}
                    >
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] mr-2">
                        {row.code}
                      </span>
                      {row.name}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">
                    <button
                      type="button"
                      onClick={() => jump('zcanr054', undefined, row.code)}
                      className="hover:text-indigo-700 hover:underline cursor-pointer"
                    >
                      {formatInt(row.n54Count)}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-bold text-slate-900">
                    <button
                      type="button"
                      onClick={() => jump('zcanr054', undefined, row.code)}
                      className="hover:text-indigo-700 hover:underline cursor-pointer"
                    >
                      {formatTHB(row.n54Amt)}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-indigo-800 font-semibold">
                    {row.violationAmt > 0 ? (
                      <button
                        type="button"
                        onClick={() => jump('zcanr054', 'violation', row.code)}
                        className="hover:underline cursor-pointer"
                      >
                        {formatTHB(row.violationAmt)}
                      </button>
                    ) : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-rose-700 font-semibold">
                    {row.over1yAmt > 0 ? (
                      <button
                        type="button"
                        onClick={() => jump('zcanr054', 'over1y', row.code)}
                        className="hover:underline cursor-pointer"
                      >
                        {formatTHB(row.over1yAmt)}
                      </button>
                    ) : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">
                    {row.locked > 0 ? (
                      <button
                        type="button"
                        onClick={() => jump('zcanr054', 'locked', row.code)}
                        className="hover:text-indigo-700 hover:underline cursor-pointer"
                      >
                        {formatInt(row.locked)}
                      </button>
                    ) : '0'}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-slate-800 font-semibold">
                    {row.j01Amt > 0 ? (
                      <button
                        type="button"
                        onClick={() => jump('zcajr001')}
                        className="hover:text-indigo-700 hover:underline cursor-pointer"
                      >
                        {formatTHB(row.j01Amt)}
                      </button>
                    ) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
