import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarClock,
  Download,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { DebtStore, MainOfficeCode } from '../types/debt';
import type { FollowupNote, FollowupTarget } from '../types/followup';
import { OFFICE_MAP } from '../types/debt';
import { computeElectricityDelta } from '../utils/deltaEngine';
import { formatCompactTHB, formatInt, formatPct, formatTHB } from '../utils/format';
import { exportRowsToExcel } from '../utils/exportExcel';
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
    const r030 =
      selectedMainOffice === 'ALL'
        ? cur.zcanr030Overdue
        : cur.zcanr030Overdue.filter((r) => r.mainCode === selectedMainOffice);
    const r030Sum =
      selectedMainOffice === 'ALL'
        ? cur.zcanr030Summary
        : cur.zcanr030Summary.filter((r) => r.mainCode === selectedMainOffice);
    const i19 =
      selectedMainOffice === 'ALL'
        ? cur.zcair019
        : cur.zcair019.filter((r) => r.mainCode === selectedMainOffice);
    const j01 =
      selectedMainOffice === 'ALL'
        ? elecPlans
        : elecPlans.filter((p) => p.mainCode === selectedMainOffice);

    const allBilledAmt = r030Sum.reduce((s, r) => s + r.amount, 0);
    const overdueAmt = r030.reduce((s, r) => s + r.overdueAmount, 0);
    const govLargeAmt = r030
      .filter((r) => r.acctClass === 'ราชการ - รายใหญ่')
      .reduce((s, r) => s + r.overdueAmount, 0);
    const privLargeAmt = r030
      .filter((r) => r.acctClass === 'เอกชน - รายใหญ่')
      .reduce((s, r) => s + r.overdueAmount, 0);
    const govSmallAmt = r030
      .filter((r) => r.acctClass === 'ราชการ - รายย่อย' || r.acctClass.includes('รัฐวิสาหกิจ'))
      .reduce((s, r) => s + r.overdueAmount, 0);
    const privSmallAmt = Math.max(0, overdueAmt - govLargeAmt - privLargeAmt - govSmallAmt);
    const over1y = r030.filter((r) => r.maxDaysOverdue > 365);
    const over1yAmt = over1y.reduce((s, r) => s + r.overdueAmount, 0);

    const i19Debt = i19.reduce((s, r) => s + r.debtTotal, 0);
    const i19Dep = i19.reduce((s, r) => s + r.depositAmount, 0);
    const i19Ready = i19.filter((r) => r.actionGroup === 'ready_full_offset').length;

    const j01Amt = j01.reduce((s, p) => s + p.remainingAmount, 0);
    const j01OverdueAmt = j01.reduce((s, p) => s + p.overdueAmount, 0);
    const j01OverduePlans = j01.filter((p) => p.planStatus === 'overdue').length;

    const overdueRatio = allBilledAmt > 0 ? (overdueAmt / allBilledAmt) * 100 : 0;

    return {
      allBilledAmt,
      overdueAmt,
      overdueCount: r030.length,
      govLargeAmt,
      govLargeCount: r030.filter((r) => r.acctClass === 'ราชการ - รายใหญ่').length,
      privLargeAmt,
      govSmallAmt,
      privSmallAmt,
      over1yCount: over1y.length,
      over1yAmt,
      i19Count: i19.length,
      i19Debt,
      i19Dep,
      i19Ready,
      j01PlanCount: j01.length,
      j01Amt,
      j01OverdueAmt,
      j01OverduePlans,
      overdueRatio,
    };
  }, [cur, elecPlans, selectedMainOffice]);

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
        .filter((r) => r.acctClass.includes('ราชการ'))
        .reduce((s, r) => s + r.overdueAmount, 0);
      const r030Over1Y = r030
        .filter((r) => r.maxDaysOverdue > 365)
        .reduce((s, r) => s + r.overdueAmount, 0);
      const i19Dep = i19.reduce((s, r) => s + r.depositAmount, 0);
      const i19Ready = i19.filter((r) => r.actionGroup === 'ready_full_offset').length;
      const j01Amt = j01.reduce((s, p) => s + p.remainingAmount, 0);
      const j01Overdue = j01.reduce((s, p) => s + p.overdueAmount, 0);

      // Delta from waterfall items for this office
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
        i19Ready,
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
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full bg-white/85 backdrop-blur-md border border-violet-200/70 px-3.5 py-1.5 text-xs font-semibold text-violet-800 shadow-xs">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
              </span>
              <span>รายงานที่ 1: ลูกหนี้ค่าไฟฟ้า</span>
              <span className="text-slate-300">•</span>
              <span>ข้อมูล ณ {cur.reportDateThai}</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[2.55rem] leading-[1.15] tracking-tight">
              <span className="block font-extrabold bg-gradient-to-r from-violet-800 via-purple-600 to-teal-600 bg-clip-text text-transparent">
                ติดตามลูกหนี้ค่าไฟฟ้าค้างชำระ
              </span>
              <span className="block font-extrabold text-slate-900 mt-1">
                กฟจ.สกลนคร (D051 • D052 • D053)
              </span>
            </h1>

            <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
              บูรณาการ <strong className="text-slate-800">ZCANR030</strong> (ลูกหนี้ค่าไฟฟ้าค้างชำระ),{' '}
              <strong className="text-slate-800">ZCAIR019</strong> (เงินประกันโอนหักหนี้) และ{' '}
              <strong className="text-slate-800">ZCAJR001</strong> (ผ่อนชำระค่าไฟฟ้า)
              พร้อมติดตามรายที่เข้าใหม่และปิดจบได้ในแต่ละรอบการอัปเดต
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 mr-1">ขอบเขต กฟฟ.:</span>
              {(
                [
                  { id: 'ALL', label: 'ทั้งหมด (D051–D053)' },
                  { id: 'D051', label: 'D051 กฟจ.สกลนคร (6)' },
                  { id: 'D052', label: 'D052 อากาศอำนวย (1)' },
                  { id: 'D053', label: 'D053 พรรณานิคม (2)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectMainOffice(opt.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    selectedMainOffice === opt.id
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-white/85 text-slate-600 border border-slate-200 hover:border-violet-300 hover:text-violet-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => jump('zcanr030', 'gov_large')}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-700 to-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:-translate-y-0.5 transition-all cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5" />
                ราชการ/รายใหญ่ ({formatInt(metrics.govLargeCount)} หน่วยงาน)
              </button>
              <button
                type="button"
                onClick={() => jump('zcanr030', 'over1y')}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-rose-600 to-pink-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:-translate-y-0.5 transition-all cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                ค้างเกิน 1 ปี ({formatInt(metrics.over1yCount)} ราย)
              </button>
              <button
                type="button"
                onClick={() => jump('zcair019', 'ready_full_offset')}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:-translate-y-0.5 transition-all cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                พร้อมโอนหักเงินประกัน ({formatInt(metrics.i19Ready)} ราย)
              </button>
            </div>
          </div>
        </div>

        {/* KPI HERO CARD */}
        <div className="lg:col-span-5 glass-card rounded-3xl p-6 flex flex-col justify-between animate-fade-up-delay-1">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 bg-violet-50 border border-violet-100 rounded-full px-2.5 py-0.5 mb-2">
                <Sparkles className="w-3 h-3" />
                ยอดค่าไฟฟ้าค้างชำระเกินกำหนด (ZCANR030)
              </div>
              <div className="text-3xl sm:text-4xl font-extrabold text-slate-900 tabular-nums tracking-tight">
                ฿{formatCompactTHB(metrics.overdueAmt)}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500 tabular-nums">
                  {formatInt(metrics.overdueCount)} ราย (จากบิลรวม ฿{formatCompactTHB(metrics.allBilledAmt)})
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
                    <stop offset="0%" stopColor="#7C3AED" />
                    <stop offset="100%" stopColor="#0D9488" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                  {metrics.overdueRatio.toFixed(1)}%
                </span>
                <span className="text-[10px] text-slate-500 font-semibold">ค้างชำระ</span>
              </div>
            </div>
          </div>

          {/* Stacked Progress Bar by Account Class */}
          <div className="mt-5 space-y-2">
            <div className="text-xs font-semibold text-slate-600">สัดส่วนหนี้ค่าไฟฟ้าค้างชำระแยกตามกลุ่มผู้ใช้ไฟ</div>
            <div className="h-3.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
              <div
                style={{ width: `${(metrics.govLargeAmt / (metrics.overdueAmt || 1)) * 100}%` }}
                className="bg-sky-600"
                title={`ราชการ-รายใหญ่: ฿${formatTHB(metrics.govLargeAmt)}`}
              />
              <div
                style={{ width: `${(metrics.privSmallAmt / (metrics.overdueAmt || 1)) * 100}%` }}
                className="bg-violet-600"
                title={`เอกชน-รายย่อย: ฿${formatTHB(metrics.privSmallAmt)}`}
              />
              <div
                style={{ width: `${(metrics.privLargeAmt / (metrics.overdueAmt || 1)) * 100}%` }}
                className="bg-rose-500"
                title={`เอกชน-รายใหญ่: ฿${formatTHB(metrics.privLargeAmt)}`}
              />
              <div
                style={{ width: `${(metrics.govSmallAmt / (metrics.overdueAmt || 1)) * 100}%` }}
                className="bg-teal-500"
                title={`ราชการ/รัฐวิสาหกิจ-รายย่อย: ฿${formatTHB(metrics.govSmallAmt)}`}
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />
                ราชการรายใหญ่ <strong className="text-slate-900 tabular-nums">{formatPct(metrics.govLargeAmt, metrics.overdueAmt)}</strong>
              </span>
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-violet-600" />
                เอกชนรายย่อย <strong className="text-slate-900 tabular-nums">{formatPct(metrics.privSmallAmt, metrics.overdueAmt)}</strong>
              </span>
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                เอกชนรายใหญ่ <strong className="text-slate-900 tabular-nums">{formatPct(metrics.privLargeAmt, metrics.overdueAmt)}</strong>
              </span>
              <span className="flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-500" />
                ราชการรายย่อย <strong className="text-slate-900 tabular-nums">{formatPct(metrics.govSmallAmt, metrics.overdueAmt)}</strong>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 4 COLOR-FLOOD BENTO CARDS */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 animate-fade-up-delay-2">
        <button
          type="button"
          onClick={() => jump('zcanr030')}
          style={{ '--card-accent': '#7C3AED' } as React.CSSProperties}
          className="flood-card p-5 text-left flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="card-icon-badge w-11 h-11 rounded-2xl bg-violet-50 text-violet-700 border border-violet-100 flex items-center justify-center">
                <Zap className="w-5 h-5" />
              </div>
              <span className="card-muted text-[11px] font-bold text-violet-700">ZCANR030</span>
            </div>
            <h3 className="card-title mt-4 text-sm font-bold text-slate-900">ลูกหนี้ค่าไฟฟ้าค้างชำระ</h3>
            <div className="card-value mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              ฿{formatCompactTHB(metrics.overdueAmt)}
            </div>
            <p className="card-muted mt-1 text-xs text-slate-500 tabular-nums">
              {formatInt(metrics.overdueCount)} ราย • ค้าง &gt;1 ปี ฿{formatCompactTHB(metrics.over1yAmt)}
            </p>
          </div>
          <div className="mt-4 card-link flex items-center justify-between text-xs font-bold text-violet-700">
            <span>เจาะลึกรายชื่อ CA</span>
            <span className="inline-flex items-center gap-1">เปิดดู <ArrowRight className="w-3.5 h-3.5" /></span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => jump('zcanr030', 'gov_large')}
          style={{ '--card-accent': '#0284C7' } as React.CSSProperties}
          className="flood-card p-5 text-left flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="card-icon-badge w-11 h-11 rounded-2xl bg-sky-50 text-sky-700 border border-sky-100 flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
              <span className="card-muted text-[11px] font-bold text-sky-700">KEY ACCOUNTS</span>
            </div>
            <h3 className="card-title mt-4 text-sm font-bold text-slate-900">ราชการ & รายใหญ่ค้างชำระ</h3>
            <div className="card-value mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              ฿{formatCompactTHB(metrics.govLargeAmt + metrics.privLargeAmt)}
            </div>
            <p className="card-muted mt-1 text-xs text-slate-500 tabular-nums">
              คิดเป็น {formatPct(metrics.govLargeAmt + metrics.privLargeAmt, metrics.overdueAmt)} ของหนี้ค้างทั้งหมด
            </p>
          </div>
          <div className="mt-4 card-link flex items-center justify-between text-xs font-bold text-sky-700">
            <span>ติดตามหน่วยงานสำคัญ</span>
            <span className="inline-flex items-center gap-1">เปิดดู <ArrowRight className="w-3.5 h-3.5" /></span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => jump('zcair019')}
          style={{ '--card-accent': '#0D9488' } as React.CSSProperties}
          className="flood-card p-5 text-left flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="card-icon-badge w-11 h-11 rounded-2xl bg-teal-50 text-teal-700 border border-teal-100 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <span className="card-muted text-[11px] font-bold text-teal-700">ZCAIR019</span>
            </div>
            <h3 className="card-title mt-4 text-sm font-bold text-slate-900">เงินประกันโอนหักหนี้ค่าไฟ</h3>
            <div className="card-value mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              ฿{formatCompactTHB(metrics.i19Dep)}
            </div>
            <p className="card-muted mt-1 text-xs text-slate-500 tabular-nums">
              ปลดสาย {formatInt(metrics.i19Count)} ราย • ปิดบัญชีได้ทันที {formatInt(metrics.i19Ready)} ราย
            </p>
          </div>
          <div className="mt-4 card-link flex items-center justify-between text-xs font-bold text-teal-700">
            <span>จัดการโอนหักเงินประกัน</span>
            <span className="inline-flex items-center gap-1">เปิดดู <ArrowRight className="w-3.5 h-3.5" /></span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => jump('zcajr001')}
          style={{ '--card-accent': '#E11D48' } as React.CSSProperties}
          className="flood-card p-5 text-left flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="card-icon-badge w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center">
                <CalendarClock className="w-5 h-5" />
              </div>
              <span className="card-muted text-[11px] font-bold text-rose-600">ZCAJR001 (ค่าไฟ)</span>
            </div>
            <h3 className="card-title mt-4 text-sm font-bold text-slate-900">ผ่อนชำระหนี้ค่าไฟฟ้า</h3>
            <div className="card-value mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              ฿{formatCompactTHB(metrics.j01Amt)}
            </div>
            <p className="card-muted mt-1 text-xs text-slate-500 tabular-nums">
              {formatInt(metrics.j01PlanCount)} แผน • เลยกำหนด {formatInt(metrics.j01OverduePlans)} แผน
            </p>
          </div>
          <div className="mt-4 card-link flex items-center justify-between text-xs font-bold text-rose-600">
            <span>เลยกำหนด ฿{formatCompactTHB(metrics.j01OverdueAmt)}</span>
            <span className="inline-flex items-center gap-1">เปิดดู <ArrowRight className="w-3.5 h-3.5" /></span>
          </div>
        </button>
      </section>

      {/* SNAPSHOT PROGRESS PANEL (WATERFALL + TREND + NEW/CLEARED DIFF) */}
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
              ตารางสรุปลูกหนี้ค่าไฟฟ้ารายหน่วย กฟฟ. (9 หน่วย)
            </h2>
            <p className="text-xs text-slate-500">เปรียบเทียบยอดค้างชำระ ZCANR030, เงินประกัน ZCAIR019 และผ่อนชำระค่าไฟฟ้า</p>
          </div>
          <button
            type="button"
            onClick={() =>
              exportRowsToExcel(
                officeRows.map((r) => ({
                  'รหัส กฟฟ.': r.code,
                  'ชื่อ กฟฟ.': r.name,
                  'ค้างชำระ (ราย)': r.r030Count,
                  'ยอดค้างชำระ (บาท)': r.r030Amt,
                  'ราชการค้างชำระ (บาท)': r.r030GovAmt,
                  'ค้างเกิน 1 ปี (บาท)': r.r030Over1Y,
                  'เงินประกันหักหนี้ (บาท)': r.i19Dep,
                  'พร้อมปิดบัญชี (ราย)': r.i19Ready,
                  'ผ่อนชำระค่าไฟ (บาท)': r.j01Amt,
                  'ผ่อนเลยกำหนด (บาท)': r.j01Overdue,
                })),
                'Electricity_Summary',
                `PEA_SKK_Electricity_Summary_${cur.reportDate}.xlsx`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            ส่งออก Excel
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#1E293B] text-white">
                <th rowSpan={2} className="py-3 px-4 text-left font-semibold border-r border-slate-700/80">กฟฟ.</th>
                <th colSpan={4} className="py-2 px-3 text-center font-semibold border-r border-slate-700/80 bg-violet-950/60">
                  ลูกหนี้ค่าไฟฟ้าค้างชำระ (ZCANR030)
                </th>
                <th colSpan={2} className="py-2 px-3 text-center font-semibold border-r border-slate-700/80 bg-teal-950/50">
                  เงินประกัน (019)
                </th>
                <th colSpan={2} className="py-2 px-3 text-center font-semibold bg-rose-950/50">
                  ผ่อนชำระค่าไฟ (001)
                </th>
              </tr>
              <tr className="bg-slate-800 text-slate-200 text-[11px]">
                <th className="py-2 px-3 text-right font-medium">จำนวนราย</th>
                <th className="py-2 px-3 text-right font-medium">ยอดค้างรวม (฿)</th>
                <th className="py-2 px-3 text-right font-medium">ราชการ (฿)</th>
                <th className="py-2 px-3 text-right font-medium border-r border-slate-700/80">ค้าง &gt;1 ปี (฿)</th>
                <th className="py-2 px-3 text-right font-medium">เงินประกัน (฿)</th>
                <th className="py-2 px-3 text-center font-medium border-r border-slate-700/80">ปิดบัญชีทันที</th>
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
                  <td className="py-2.5 px-3 text-right tabular-nums text-sky-700 font-semibold">{formatTHB(row.r030GovAmt)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-rose-600 font-semibold border-r border-slate-100">
                    {formatTHB(row.r030Over1Y)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-teal-700 font-semibold">{formatTHB(row.i19Dep)}</td>
                  <td className="py-2.5 px-3 text-center tabular-nums border-r border-slate-100">{formatInt(row.i19Ready)} ราย</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-slate-800">{formatTHB(row.j01Amt)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-rose-600 font-semibold">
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
