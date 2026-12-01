import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarClock,
  Download,
  Factory,
  Landmark,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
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
import { computeElectricityDelta } from '../utils/deltaEngine';
import { formatCompactTHB, formatInt, formatPct, formatTHB } from '../utils/format';
import { exportRowsToExcel } from '../utils/exportExcel';
import { AnimatedNumber } from './AnimatedNumber';
import { SnapshotProgressPanel } from './SnapshotProgressPanel';
import { RecentFollowupsCard } from './RecentFollowupsCard';
import { Zcanr030View } from './Zcanr030View';
import { Zcair019View } from './Zcair019View';
import { Zcajr001View } from './Zcajr001View';

interface ElectricityDashboardProps {
  store: DebtStore;
  isDemoMode: boolean;
  onToggleDemo: () => void;
  selectedMainOffice: 'ALL' | MainOfficeCode;
  onSelectMainOffice: (code: 'ALL' | MainOfficeCode) => void;
  followupNotes: FollowupNote[];
  latestNoteMap: Map<string, FollowupNote>;
  onOpenFollowup: (target: FollowupTarget) => void;
}

type SubView = 'overview' | 'zcanr030' | 'zcair019' | 'zcajr001';

export function ElectricityDashboard({
  store,
  isDemoMode,
  onToggleDemo,
  selectedMainOffice,
  onSelectMainOffice,
  followupNotes,
  latestNoteMap,
  onOpenFollowup,
}: ElectricityDashboardProps) {
  const [subView, setSubView] = useState<SubView>('overview');
  const [preset, setPreset] = useState<string | undefined>(undefined);

  const cur = store.current;
  const elecPlans = useMemo(
    () => cur.zcajr001Plans.filter((p) => p.category === 'electricity'),
    [cur.zcajr001Plans]
  );

  const waterfall = useMemo(
    () =>
      computeElectricityDelta(
        cur.zcanr030Overdue,
        store.previous ? store.previous.zcanr030Overdue : null,
        selectedMainOffice
      ),
    [cur.zcanr030Overdue, store.previous, selectedMainOffice]
  );

  const metrics = useMemo(() => {
    const r030All =
      selectedMainOffice === 'ALL'
        ? cur.zcanr030Overdue
        : cur.zcanr030Overdue.filter((r) => r.mainCode === selectedMainOffice);
    // แยกบัญชี 121 / ผ่านการโอนหักเงินประกันไปแล้ว (ล็อค X) ออกจากลูกหนี้ค่าไฟฟ้าปกติ
    const r030 = r030All.filter((r) => !r.isPostOffset121 && !r.dunningLocked);
    const r030Post121 = r030All.filter((r) => r.isPostOffset121 || r.dunningLocked);

    const r030Sum =
      selectedMainOffice === 'ALL'
        ? cur.zcanr030Summary
        : cur.zcanr030Summary.filter((r) => r.mainCode === selectedMainOffice);
    // ZCAIR019 เฉพาะเอกชนเท่านั้น (ไม่รวมราชการและรัฐวิสาหกิจ)
    const i19 = (
      selectedMainOffice === 'ALL'
        ? cur.zcair019
        : cur.zcair019.filter((r) => r.mainCode === selectedMainOffice)
    ).filter((r) => !r.acctClass.includes('ราชการ') && !r.acctClass.includes('รัฐวิสาหกิจ'));

    const j01 =
      selectedMainOffice === 'ALL'
        ? elecPlans
        : elecPlans.filter((p) => p.mainCode === selectedMainOffice);

    const allBilledAmt = r030Sum.reduce((s, r) => s + r.amount, 0);
    const overdueAmt = r030.reduce((s, r) => s + r.overdueAmount, 0);
    const post121Amt = r030Post121.reduce((s, r) => s + r.overdueAmount, 0);
    const adjustedAmt = r030.reduce((s, r) => s + (r.adjustedAmount || 0), 0);

    // แยก 4 ประเภท: เอกชนรายย่อย / เอกชนรายใหญ่ / ราชการ / รัฐวิสาหกิจ
    const privSmall = r030.filter((r) => r.acctClass === 'เอกชน - รายย่อย');
    const privLarge = r030.filter((r) => r.acctClass === 'เอกชน - รายใหญ่');
    const govOnly = r030.filter((r) => r.acctClass.includes('ราชการ'));
    const stateEnt = r030.filter((r) => r.acctClass.includes('รัฐวิสาหกิจ'));

    const privSmallAmt = privSmall.reduce((s, r) => s + r.overdueAmount, 0);
    const privLargeAmt = privLarge.reduce((s, r) => s + r.overdueAmount, 0);
    const govAmt = govOnly.reduce((s, r) => s + r.overdueAmount, 0);
    const stateEntAmt = stateEnt.reduce((s, r) => s + r.overdueAmount, 0);

    const over1y = r030.filter((r) => r.maxDaysOverdue > 365);
    const over1yAmt = over1y.reduce((s, r) => s + r.overdueAmount, 0);

    const i19Debt = i19.reduce((s, r) => s + r.debtTotal, 0);
    const i19Dep = i19.reduce((s, r) => s + r.depositAmount, 0);
    // ครบเกณฑ์ 30 วันจึงดำเนินการโอนหัก (เฉพาะเอกชน)
    const i19Eligible30 = i19.filter((r) => r.daysDisconnected >= 30 && r.depositAmount > 0);
    const i19Waiting30 = i19.filter((r) => r.daysDisconnected < 30 && r.depositAmount > 0);

    const j01Amt = j01.reduce((s, p) => s + p.remainingAmount, 0);
    const j01OverdueAmt = j01.reduce((s, p) => s + p.overdueAmount, 0);
    const j01OverduePlans = j01.filter((p) => p.planStatus === 'overdue').length;

    const overdueRatio = allBilledAmt > 0 ? (overdueAmt / allBilledAmt) * 100 : 0;

    return {
      allBilledAmt,
      overdueAmt,
      overdueCount: r030.length,
      post121Count: r030Post121.length,
      post121Amt,
      adjustedAmt,
      privSmallAmt,
      privSmallCount: privSmall.length,
      privLargeAmt,
      privLargeCount: privLarge.length,
      govAmt,
      govCount: govOnly.length,
      stateEntAmt,
      stateEntCount: stateEnt.length,
      over1yCount: over1y.length,
      over1yAmt,
      i19Count: i19.length,
      i19Debt,
      i19Dep,
      i19Eligible30Count: i19Eligible30.length,
      i19Eligible30Dep: i19Eligible30.reduce((s, r) => s + r.depositAmount, 0),
      i19Waiting30Count: i19Waiting30.length,
      j01PlanCount: j01.length,
      j01Amt,
      j01OverdueAmt,
      j01OverduePlans,
      overdueRatio,
    };
  }, [cur, elecPlans, selectedMainOffice]);

  // Dedicated D051 / D052 / D053 comparison chart data (4 Groups, excluding GL 121)
  const mainOfficeChartData = useMemo(() => {
    const groups: { code: MainOfficeCode; label: string }[] = [
      { code: 'D051', label: 'D051 กฟจ.สกลนคร (6 สาขา)' },
      { code: 'D052', label: 'D052 อากาศอำนวย (1 สาขา)' },
      { code: 'D053', label: 'D053 พรรณานิคม (2 สาขา)' },
    ];
    return groups.map((g) => {
      const r030 = cur.zcanr030Overdue.filter(
        (r) => r.mainCode === g.code && !r.isPostOffset121 && !r.dunningLocked
      );
      const gov = r030
        .filter((r) => r.acctClass.includes('ราชการ'))
        .reduce((s, r) => s + r.overdueAmount, 0);
      const stateEnt = r030
        .filter((r) => r.acctClass.includes('รัฐวิสาหกิจ'))
        .reduce((s, r) => s + r.overdueAmount, 0);
      const privL = r030
        .filter((r) => r.acctClass === 'เอกชน - รายใหญ่')
        .reduce((s, r) => s + r.overdueAmount, 0);
      const privS = r030
        .filter((r) => r.acctClass === 'เอกชน - รายย่อย')
        .reduce((s, r) => s + r.overdueAmount, 0);
      return {
        code: g.code,
        label: g.label,
        gov: Math.round(gov),
        stateEnt: Math.round(stateEnt),
        privL: Math.round(privL),
        privS: Math.round(privS),
      };
    });
  }, [cur.zcanr030Overdue]);

  const officeRows = useMemo(() => {
    const codes = Object.keys(OFFICE_MAP).filter(
      (c) => selectedMainOffice === 'ALL' || OFFICE_MAP[c].mainCode === selectedMainOffice
    );
    return codes.map((code) => {
      const meta = OFFICE_MAP[code];
      const r030 = cur.zcanr030Overdue.filter((r) => r.officeCode === code);
      const i19 = cur.zcair019.filter((r) => r.officeCode === code);
      const j01 = elecPlans.filter((p) => p.officeCode === code);

      const r030Amt = r030.reduce((s, r) => s + r.overdueAmount, 0);
      const r030GovAmt = r030
        .filter((r) => r.acctClass.includes('ราชการ') || r.acctClass.includes('รัฐวิสาหกิจ'))
        .reduce((s, r) => s + r.overdueAmount, 0);
      const r030Over1Y = r030
        .filter((r) => r.maxDaysOverdue > 365)
        .reduce((s, r) => s + r.overdueAmount, 0);
      const i19Dep = i19.reduce((s, r) => s + r.depositAmount, 0);
      const i19Eligible30 = i19.filter((r) => r.daysDisconnected >= 30 && r.depositAmount > 0).length;
      const j01Amt = j01.reduce((s, p) => s + p.remainingAmount, 0);
      const j01Overdue = j01.reduce((s, p) => s + p.overdueAmount, 0);

      const officeNew = waterfall.items.filter((it) => it.officeCode === code && it.status === 'new').length;
      const officeCleared = waterfall.items.filter((it) => it.officeCode === code && it.status === 'cleared').length;

      return {
        code,
        name: meta.name,
        r030Count: r030.length,
        r030Amt,
        r030GovAmt,
        r030Over1Y,
        i19Count: i19.length,
        i19Dep,
        i19Eligible30,
        j01Plans: j01.length,
        j01Amt,
        j01Overdue,
        officeNew,
        officeCleared,
      };
    });
  }, [cur, elecPlans, selectedMainOffice, waterfall.items]);

  const jump = (v: SubView, p?: string) => {
    setSubView(v);
    setPreset(p);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (subView === 'zcanr030') {
    return (
      <Zcanr030View
        customers={cur.zcanr030Overdue}
        installmentPlans={elecPlans}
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
  if (subView === 'zcair019') {
    return (
      <Zcair019View
        records={cur.zcair019}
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
  if (subView === 'zcajr001') {
    return (
      <Zcajr001View
        plans={elecPlans}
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
  const offset = circ * (1 - Math.min(100, metrics.overdueRatio) / 100);

  return (
    <div className="space-y-8 pb-16">
      {/* HERO SECTION */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch pt-4">
        <div className="lg:col-span-7 flex flex-col justify-between space-y-5 animate-fade-up">
          <div className="space-y-3.5">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full bg-white/85 backdrop-blur-md border border-violet-200/70 px-3.5 py-1.5 text-xs font-semibold text-violet-900 shadow-xs">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-violet-700" />
              </span>
              <span>รายงานที่ 1: ลูกหนี้ค่าไฟฟ้า</span>
              <span className="text-slate-300">•</span>
              <span>ข้อมูล ณ {cur.reportDateThai}</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[2.55rem] leading-[1.15] tracking-tight">
              <span className="block font-extrabold bg-gradient-to-r from-violet-900 via-purple-700 to-indigo-700 bg-clip-text text-transparent">
                ติดตามลูกหนี้ค่าไฟฟ้าค้างชำระ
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
                      : 'bg-white/85 text-slate-600 border border-slate-200 hover:border-violet-300 hover:text-violet-800'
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
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-800 bg-violet-50 border border-violet-200/70 rounded-full px-2.5 py-0.5 mb-2">
                <Sparkles className="w-3 h-3" />
                ยอดค่าไฟฟ้าค้างชำระเกินกำหนด (ZCANR030)
              </div>
              <div className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                <AnimatedNumber value={metrics.overdueAmt} format="compact" prefix="฿" />
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500 tabular-nums">
                  <AnimatedNumber value={metrics.overdueCount} format="int" /> ราย (จากบิลรวม ฿{formatCompactTHB(metrics.allBilledAmt)})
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
                  stroke="url(#elecGrad)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={offset}
                />
                <defs>
                  <linearGradient id="elecGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#5B21B6" />
                    <stop offset="100%" stopColor="#4338CA" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center" title="สัดส่วนยอดค้างเกินกำหนด ÷ ยอดบิลทั้งหมดใน ZCANR030">
                <span className="text-sm font-extrabold text-slate-900">
                  <AnimatedNumber value={metrics.overdueRatio} format="pct" decimals={1} suffix="%" />
                </span>
                <span className="text-[9px] text-slate-500 font-semibold">ของบิลรวม</span>
              </div>
            </div>
          </div>

          {/* Stacked Progress Bar: 4 Groups */}
          <div className="mt-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>สัดส่วนหนี้ค่าไฟฟ้าแยก 4 ประเภท (ไม่รวมบัญชี 121)</span>
              {metrics.post121Count > 0 && (
                <button
                  type="button"
                  onClick={() => jump('zcanr030', 'post121')}
                  className="text-[11px] text-violet-800 hover:underline cursor-pointer"
                >
                  แยกบัญชี 121/ล็อค X ({formatInt(metrics.post121Count)} ราย)
                </button>
              )}
            </div>
            <div className="h-3.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
              <div
                style={{ width: `${(metrics.govAmt / (metrics.overdueAmt || 1)) * 100}%` }}
                className="bg-violet-800"
                title={`ราชการ: ฿${formatTHB(metrics.govAmt)}`}
              />
              <div
                style={{ width: `${(metrics.privSmallAmt / (metrics.overdueAmt || 1)) * 100}%` }}
                className="bg-indigo-500"
                title={`เอกชนรายย่อย: ฿${formatTHB(metrics.privSmallAmt)}`}
              />
              <div
                style={{ width: `${(metrics.privLargeAmt / (metrics.overdueAmt || 1)) * 100}%` }}
                className="bg-slate-500"
                title={`เอกชนรายใหญ่: ฿${formatTHB(metrics.privLargeAmt)}`}
              />
              <div
                style={{ width: `${(metrics.stateEntAmt / (metrics.overdueAmt || 1)) * 100}%` }}
                className="bg-purple-400"
                title={`รัฐวิสาหกิจ: ฿${formatTHB(metrics.stateEntAmt)}`}
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-violet-800 shrink-0" />
                ราชการ{' '}
                <strong className="text-slate-900 tabular-nums">
                  {formatPct(metrics.govAmt, metrics.overdueAmt)}
                </strong>
              </span>
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 shrink-0" />
                เอกชนรายย่อย{' '}
                <strong className="text-slate-900 tabular-nums">
                  {formatPct(metrics.privSmallAmt, metrics.overdueAmt)}
                </strong>
              </span>
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-500 shrink-0" />
                เอกชนรายใหญ่{' '}
                <strong className="text-slate-900 tabular-nums">
                  {formatPct(metrics.privLargeAmt, metrics.overdueAmt)}
                </strong>
              </span>
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-400 shrink-0" />
                รัฐวิสาหกิจ{' '}
                <strong className="text-slate-900 tabular-nums">
                  {formatPct(metrics.stateEntAmt, metrics.overdueAmt)}
                </strong>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 4 MAIN COHESIVE BENTO CARDS (4 ประเภทลูกหนี้ค่าไฟฟ้า) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 animate-fade-up-delay-2">
        {/* 1. เอกชนรายย่อย */}
        <button
          type="button"
          onClick={() => jump('zcanr030', 'priv_small')}
          style={{ '--card-accent': '#5B21B6' } as React.CSSProperties}
          className="flood-card p-5 text-left flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="card-icon-badge w-11 h-11 rounded-2xl bg-violet-50 text-violet-800 border border-violet-200/60 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <span className="card-muted text-[11px] font-bold text-violet-800">เอกชนรายย่อย</span>
            </div>
            <h3 className="card-title mt-4 text-sm font-bold text-slate-900">
              ลูกหนี้ค่าไฟฟ้าค้างชำระ เอกชนรายย่อย
            </h3>
            <div className="card-value mt-1 text-2xl font-extrabold text-slate-900">
              <AnimatedNumber value={metrics.privSmallAmt} format="compact" prefix="฿" />
            </div>
            <p className="card-muted mt-1 text-xs text-slate-500 tabular-nums">
              {formatInt(metrics.privSmallCount)} ราย ({formatPct(metrics.privSmallAmt, metrics.overdueAmt)})
            </p>
          </div>
          <div className="mt-4 card-link flex items-center justify-between text-xs font-bold text-violet-800">
            <span>เจาะลึกรายชื่อ CA</span>
            <span className="inline-flex items-center gap-1">เปิดดู <ArrowRight className="w-3.5 h-3.5" /></span>
          </div>
        </button>

        {/* 2. เอกชนรายใหญ่ */}
        <button
          type="button"
          onClick={() => jump('zcanr030', 'priv_large')}
          style={{ '--card-accent': '#4338CA' } as React.CSSProperties}
          className="flood-card p-5 text-left flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="card-icon-badge w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-800 border border-indigo-200/60 flex items-center justify-center">
                <Factory className="w-5 h-5" />
              </div>
              <span className="card-muted text-[11px] font-bold text-indigo-800">เอกชนรายใหญ่</span>
            </div>
            <h3 className="card-title mt-4 text-sm font-bold text-slate-900">
              ลูกหนี้ค่าไฟฟ้า เอกชนรายใหญ่
            </h3>
            <div className="card-value mt-1 text-2xl font-extrabold text-slate-900">
              <AnimatedNumber value={metrics.privLargeAmt} format="compact" prefix="฿" />
            </div>
            <p className="card-muted mt-1 text-xs text-slate-500 tabular-nums">
              {formatInt(metrics.privLargeCount)} ราย ({formatPct(metrics.privLargeAmt, metrics.overdueAmt)})
            </p>
          </div>
          <div className="mt-4 card-link flex items-center justify-between text-xs font-bold text-indigo-800">
            <span>ตรวจสอบผู้ใช้ไฟรายใหญ่</span>
            <span className="inline-flex items-center gap-1">เปิดดู <ArrowRight className="w-3.5 h-3.5" /></span>
          </div>
        </button>

        {/* 3. หน่วยงานราชการ */}
        <button
          type="button"
          onClick={() => jump('zcanr030', 'gov')}
          style={{ '--card-accent': '#334155' } as React.CSSProperties}
          className="flood-card p-5 text-left flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="card-icon-badge w-11 h-11 rounded-2xl bg-slate-100 text-slate-800 border border-slate-200 flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
              <span className="card-muted text-[11px] font-bold text-slate-700">ราชการ</span>
            </div>
            <h3 className="card-title mt-4 text-sm font-bold text-slate-900">
              ลูกหนี้หน่วยงานราชการ
            </h3>
            <div className="card-value mt-1 text-2xl font-extrabold text-slate-900">
              <AnimatedNumber value={metrics.govAmt} format="compact" prefix="฿" />
            </div>
            <p className="card-muted mt-1 text-xs text-slate-500 tabular-nums">
              {formatInt(metrics.govCount)} ราย ({formatPct(metrics.govAmt, metrics.overdueAmt)})
            </p>
          </div>
          <div className="mt-4 card-link flex items-center justify-between text-xs font-bold text-slate-800">
            <span>ติดตามหน่วยงานราชการ</span>
            <span className="inline-flex items-center gap-1">เปิดดู <ArrowRight className="w-3.5 h-3.5" /></span>
          </div>
        </button>

        {/* 4. รัฐวิสาหกิจ */}
        <button
          type="button"
          onClick={() => jump('zcanr030', 'state_ent')}
          style={{ '--card-accent': '#6D28D9' } as React.CSSProperties}
          className="flood-card p-5 text-left flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="card-icon-badge w-11 h-11 rounded-2xl bg-purple-50 text-purple-800 border border-purple-200/60 flex items-center justify-center">
                <Landmark className="w-5 h-5" />
              </div>
              <span className="card-muted text-[11px] font-bold text-purple-800">รัฐวิสาหกิจ</span>
            </div>
            <h3 className="card-title mt-4 text-sm font-bold text-slate-900">
              ลูกหนี้รัฐวิสาหกิจ
            </h3>
            <div className="card-value mt-1 text-2xl font-extrabold text-slate-900">
              <AnimatedNumber value={metrics.stateEntAmt} format="compact" prefix="฿" />
            </div>
            <p className="card-muted mt-1 text-xs text-slate-500 tabular-nums">
              {formatInt(metrics.stateEntCount)} ราย ({formatPct(metrics.stateEntAmt, metrics.overdueAmt)})
            </p>
          </div>
          <div className="mt-4 card-link flex items-center justify-between text-xs font-bold text-purple-800">
            <span>ติดตามรัฐวิสาหกิจ</span>
            <span className="inline-flex items-center gap-1">เปิดดู <ArrowRight className="w-3.5 h-3.5" /></span>
          </div>
        </button>
      </section>

      {/* 3 COMPACT ACTION CARDS (การ์ดเล็ก) */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-fade-up-delay-2">
        {/* 1. ครบ 30 วัน พร้อมโอนหัก */}
        <button
          type="button"
          onClick={() => jump('zcair019', 'eligible30')}
          className="glass-card rounded-2xl px-5 py-4 text-left flex items-center justify-between gap-4 hover:border-violet-300 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-800 border border-violet-200/60 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">
                ครบ 30 วัน พร้อมโอนหัก
              </div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="text-lg font-extrabold text-violet-800 tabular-nums">
                  <AnimatedNumber value={metrics.i19Eligible30Count} format="int" suffix=" ราย" />
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums truncate">
                  เงินประกัน ฿{formatCompactTHB(metrics.i19Eligible30Dep)} (รอ {formatInt(metrics.i19Waiting30Count)})
                </span>
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-violet-700 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>

        {/* 2. บริหารจัดการงานผ่อนชำระหนี้ค่าไฟฟ้า */}
        <button
          type="button"
          onClick={() => jump('zcajr001')}
          className="glass-card rounded-2xl px-5 py-4 text-left flex items-center justify-between gap-4 hover:border-indigo-300 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-800 border border-indigo-200/60 flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">
                บริหารจัดการงานผ่อนชำระหนี้ค่าไฟฟ้า
              </div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="text-lg font-extrabold text-indigo-800 tabular-nums">
                  <AnimatedNumber value={metrics.j01Amt} format="compact" prefix="฿" />
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums truncate">
                  {formatInt(metrics.j01PlanCount)} แผน (เลยกำหนด {formatInt(metrics.j01OverduePlans)})
                </span>
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-700 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>

        {/* 3. ลูกหนี้บัญชี 121 (ล็อค x) */}
        <button
          type="button"
          onClick={() => jump('zcanr030', 'post121')}
          className="glass-card rounded-2xl px-5 py-4 text-left flex items-center justify-between gap-4 hover:border-slate-400 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 border border-slate-200 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">
                ลูกหนี้บัญชี 121 (ล็อค x)
              </div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="text-lg font-extrabold text-slate-900 tabular-nums">
                  <AnimatedNumber value={metrics.post121Count} format="int" suffix=" ราย" />
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums truncate">
                  ยอดคงค้าง ฿{formatCompactTHB(metrics.post121Amt)}
                </span>
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-slate-800 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>
      </section>

      {/* DEDICATED D051 / D052 / D053 COMPARISON CHART */}
      <section className="glass-card rounded-3xl p-6">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-violet-800" />
            เปรียบเทียบลูกหนี้ค่าไฟฟ้าค้างชำระ แยก กฟฟ. D051 / D052 / D053 (4 ประเภทผู้ใช้ไฟ)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            แสดงยอดค้างชำระแยกชัดเจนระหว่าง D051 (กฟจ.สกลนคร), D052 (อากาศอำนวย) และ D053 (พรรณานิคม) — ไม่รวมบัญชี 121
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
              <Bar dataKey="gov" name="ราชการ" fill="#5B21B6" radius={[6, 6, 0, 0]} />
              <Bar dataKey="privS" name="เอกชนรายย่อย" fill="#6366F1" radius={[6, 6, 0, 0]} />
              <Bar dataKey="privL" name="เอกชนรายใหญ่" fill="#64748B" radius={[6, 6, 0, 0]} />
              <Bar dataKey="stateEnt" name="รัฐวิสาหกิจ" fill="#A855F7" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* SNAPSHOT PROGRESS PANEL */}
      <SnapshotProgressPanel
        title="วิเคราะห์ความคืบหน้าลูกหนี้ค่าไฟฟ้ารายรอบ (เข้าใหม่ / ปิดจบ / เปลี่ยนแปลง)"
        accentColor="violet"
        hasPrevious={Boolean(store.previous)}
        isDemoMode={isDemoMode}
        onToggleDemo={onToggleDemo}
        currDateLabel={cur.reportDateThai}
        prevDateLabel={store.previous?.reportDateThai || ''}
        waterfall={waterfall}
        history={store.history}
        historyMetricKey="elecOverdueAmt"
        historyCountKey="elecOverdueCA"
        exportPrefix="Electricity_ZCANR030"
      />

      {/* RECENT FOLLOW-UPS SUMMARY CARD */}
      <RecentFollowupsCard
        category="electricity"
        notes={followupNotes}
        onOpenTarget={onOpenFollowup}
      />

      {/* GROUPED-HEADER OFFICE SUMMARY TABLE */}
      <section className="glass-card rounded-3xl overflow-hidden">
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              ตารางสรุปลูกหนี้ค่าไฟฟ้ารายสาขา กฟฟ. (9 สาขา)
            </h2>
            <p className="text-xs text-slate-500">
              เปรียบเทียบยอดค้างชำระ ZCANR030, เงินประกันครบ 30 วัน ZCAIR019 และผ่อนชำระค่าไฟฟ้า
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              exportRowsToExcel(
                officeRows.map((r) => ({
                  'รหัส กฟฟ.': r.code,
                  'ชื่อสาขา กฟฟ.': r.name,
                  'ค้างชำระ (ราย)': r.r030Count,
                  'ยอดค้างชำระ (บาท)': r.r030Amt,
                  'ราชการและรัฐวิสาหกิจ (บาท)': r.r030GovAmt,
                  'ค้างเกิน 1 ปี (บาท)': r.r030Over1Y,
                  'เงินประกันหักหนี้ (บาท)': r.i19Dep,
                  'ครบ 30 วันพร้อมโอนหัก (ราย)': r.i19Eligible30,
                  'ผ่อนชำระค่าไฟ (บาท)': r.j01Amt,
                  'ผ่อนเลยกำหนด (บาท)': r.j01Overdue,
                })),
                'Electricity_Summary',
                `PEA_SKK_Electricity_Summary_${cur.reportDate}.xlsx`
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
                <th rowSpan={2} className="py-3 px-4 text-left font-semibold border-r border-slate-700/80">สาขา กฟฟ.</th>
                <th colSpan={4} className="py-2 px-3 text-center font-semibold border-r border-slate-700/80 bg-violet-950/60">
                  ลูกหนี้ค่าไฟฟ้าค้างชำระ (ZCANR030)
                </th>
                <th colSpan={2} className="py-2 px-3 text-center font-semibold border-r border-slate-700/80 bg-slate-800">
                  เงินประกัน (019)
                </th>
                <th colSpan={2} className="py-2 px-3 text-center font-semibold bg-indigo-950/50">
                  ผ่อนชำระค่าไฟ (001)
                </th>
              </tr>
              <tr className="bg-slate-800 text-slate-200 text-[11px]">
                <th className="py-2 px-3 text-right font-medium">จำนวนราย</th>
                <th className="py-2 px-3 text-right font-medium">ยอดค้างรวม (฿)</th>
                <th className="py-2 px-3 text-right font-medium">ราชการ/รัฐวิสาหกิจ (฿)</th>
                <th className="py-2 px-3 text-right font-medium border-r border-slate-700/80">ค้าง &gt;1 ปี (฿)</th>
                <th className="py-2 px-3 text-right font-medium">เงินประกัน (฿)</th>
                <th className="py-2 px-3 text-center font-medium border-r border-slate-700/80">ครบ 30 วันพร้อมหัก</th>
                <th className="py-2 px-3 text-right font-medium">คงเหลือ (฿)</th>
                <th className="py-2 px-3 text-right font-medium">เลยกำหนด (฿)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 bg-white/80">
              {officeRows.map((row) => (
                <tr key={row.code} className="hover:bg-violet-50/50">
                  <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] mr-2">
                      {row.code}
                    </span>
                    {row.name}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                    {formatInt(row.r030Count)}
                    {store.previous && (
                      <div className="text-[10px] font-semibold">
                        <span className="text-rose-600">+{row.officeNew}</span> /{' '}
                        <span className="text-emerald-600">-{row.officeCleared}</span>
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-bold text-slate-900">{formatTHB(row.r030Amt)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-violet-800 font-semibold">{formatTHB(row.r030GovAmt)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-rose-700 font-semibold border-r border-slate-100">
                    {formatTHB(row.r030Over1Y)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-slate-800 font-semibold">{formatTHB(row.i19Dep)}</td>
                  <td className="py-2.5 px-3 text-center tabular-nums font-semibold text-violet-800 border-r border-slate-100">
                    {formatInt(row.i19Eligible30)} ราย
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-slate-800">{formatTHB(row.j01Amt)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-rose-700 font-semibold">
                    {row.j01Overdue > 0 ? formatTHB(row.j01Overdue) : '-'}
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
