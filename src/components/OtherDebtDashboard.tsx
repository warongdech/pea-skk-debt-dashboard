import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Download,
  FileSpreadsheet,
  Lock,
  Sparkles,
} from 'lucide-react';
import type { DebtStore, MainOfficeCode } from '../types/debt';
import type { FollowupNote, FollowupTarget } from '../types/followup';
import { OFFICE_MAP } from '../types/debt';
import { computeOtherDebtDelta } from '../utils/deltaEngine';
import { formatCompactTHB, formatInt, formatPct, formatTHB } from '../utils/format';
import { exportRowsToExcel } from '../utils/exportExcel';
import { SnapshotProgressPanel } from './SnapshotProgressPanel';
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
}

type SubView = 'overview' | 'zcanr054' | 'zcajr001';

export function OtherDebtDashboard({
  store,
  isDemoMode,
  onToggleDemo,
  selectedMainOffice,
  onSelectMainOffice,
  followupNotes,
  latestNoteMap,
  onOpenFollowup,
}: OtherDebtDashboardProps) {
  const [subView, setSubView] = useState<SubView>('overview');
  const [preset, setPreset] = useState<string | undefined>(undefined);

  const cur = store.current;
  const otherPlans = useMemo(
    () => cur.zcajr001Plans.filter((p) => p.category === 'other'),
    [cur.zcajr001Plans]
  );

  const waterfall = useMemo(
    () =>
      computeOtherDebtDelta(
        cur.zcanr054,
        store.previous ? store.previous.zcanr054 : null,
        selectedMainOffice
      ),
    [cur.zcanr054, store.previous, selectedMainOffice]
  );

  const metrics = useMemo(() => {
    const n54 =
      selectedMainOffice === 'ALL'
        ? cur.zcanr054
        : cur.zcanr054.filter((r) => r.mainCode === selectedMainOffice);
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

    // Top 3 control accounts for stacked bar
    const tradeOther = n54.filter((r) => r.controlAcctCode === '12010110').reduce((s, r) => s + r.amount, 0);
    const violation = n54.filter((r) => r.controlAcctCode === '12010030').reduce((s, r) => s + r.amount, 0);
    const miscOther = Math.max(0, n54Total - tradeOther - violation);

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
    };
  }, [cur.zcanr054, otherPlans, selectedMainOffice]);

  const officeRows = useMemo(() => {
    const codes = Object.keys(OFFICE_MAP).filter(
      (c) => selectedMainOffice === 'ALL' || OFFICE_MAP[c].mainCode === selectedMainOffice
    );
    return codes.map((code) => {
      const meta = OFFICE_MAP[code];
      const n54 = cur.zcanr054.filter((r) => r.officeCode === code);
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

  const jump = (v: SubView, p?: string) => {
    setSubView(v);
    setPreset(p);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (subView === 'zcanr054') {
    return (
      <Zcanr054View
        items={cur.zcanr054}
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
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full bg-white/85 backdrop-blur-md border border-indigo-200/70 px-3.5 py-1.5 text-xs font-semibold text-indigo-800 shadow-xs">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-indigo-600" />
              </span>
              <span>รายงานที่ 2: ลูกหนี้อื่น / ลูกหนี้การค้าอื่น</span>
              <span className="text-slate-300">•</span>
              <span>ข้อมูล ณ {cur.reportDateThai}</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[2.55rem] leading-[1.15] tracking-tight">
              <span className="block font-extrabold bg-gradient-to-r from-indigo-800 via-blue-600 to-teal-600 bg-clip-text text-transparent">
                ติดตามลูกหนี้อื่นและลูกหนี้การค้าอื่น
              </span>
              <span className="block font-extrabold text-slate-900 mt-1">
                กฟจ.สกลนคร (D051 • D052 • D053)
              </span>
            </h1>

            <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
              แยกติดตามเฉพาะ <strong className="text-slate-800">ZCANR054</strong> (7 รหัสบัญชีคุม: ลูกหนี้การค้าอื่น,
              ละเมิดสิทธิ, ขายอุปกรณ์/ให้เช่า, ค่าติดตั้ง, ภาระผูกพันก่อสร้าง) และแผนผ่อนชำระหมวดลูกหนี้อื่นจาก{' '}
              <strong className="text-slate-800">ZCAJR001</strong> (ละเมิดสิทธิ / รถชนเสา / ชดเชยค่าเสียหาย)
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
                      : 'bg-white/85 text-slate-600 border border-slate-200 hover:border-indigo-300 hover:text-indigo-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => jump('zcanr054', 'over1y')}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-rose-600 to-pink-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:-translate-y-0.5 transition-all cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                ลูกหนี้อื่นค้างเกิน 1 ปี ({formatInt(metrics.over1yCount)} รายการ)
              </button>
              <button
                type="button"
                onClick={() => jump('zcanr054', 'locked')}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 transition-all cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                รายการล็อคติดตามหนี้ ({formatInt(metrics.lockedCount)})
              </button>
              <button
                type="button"
                onClick={() => jump('zcajr001')}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-700 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:-translate-y-0.5 transition-all cursor-pointer"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                ผ่อนชำระละเมิดสิทธิ/ชนเสา ({formatInt(metrics.j01PlanCount)} แผน)
              </button>
            </div>
          </div>
        </div>

        {/* KPI HERO CARD */}
        <div className="lg:col-span-5 glass-card rounded-3xl p-6 flex flex-col justify-between animate-fade-up-delay-1">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-full px-2.5 py-0.5 mb-2">
                <Sparkles className="w-3 h-3" />
                ยอดลูกหนี้อื่นคงค้างรวม (ZCANR054)
              </div>
              <div className="text-3xl sm:text-4xl font-extrabold text-slate-900 tabular-nums tracking-tight">
                ฿{formatTHB(metrics.n54Total, 2)}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500 tabular-nums">{formatInt(metrics.n54Count)} รายการ</span>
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
                    <stop offset="0%" stopColor="#4F46E5" />
                    <stop offset="100%" stopColor="#E11D48" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                  {metrics.over1yPct.toFixed(1)}%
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
                className="bg-indigo-600"
              />
              <div
                style={{ width: `${(metrics.violation / (metrics.n54Total || 1)) * 100}%` }}
                className="bg-rose-500"
              />
              <div
                style={{ width: `${(metrics.miscOther / (metrics.n54Total || 1)) * 100}%` }}
                className="bg-teal-500"
              />
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              <span className="flex items-center gap-1 text-slate-600 truncate">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 shrink-0" />
                การค้าอื่น <strong className="text-slate-900">{formatPct(metrics.tradeOther, metrics.n54Total)}</strong>
              </span>
              <span className="flex items-center gap-1 text-slate-600 truncate">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                ละเมิดสิทธิ <strong className="text-slate-900">{formatPct(metrics.violation, metrics.n54Total)}</strong>
              </span>
              <span className="flex items-center gap-1 text-slate-600 truncate">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-500 shrink-0" />
                บัญชีอื่นฯ <strong className="text-slate-900">{formatPct(metrics.miscOther, metrics.n54Total)}</strong>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 4 COLOR-FLOOD BENTO CARDS */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 animate-fade-up-delay-2">
        <button
          type="button"
          onClick={() => jump('zcanr054')}
          style={{ '--card-accent': '#4F46E5' } as React.CSSProperties}
          className="flood-card p-5 text-left flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="card-icon-badge w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-700 border border-indigo-100 flex items-center justify-center">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <span className="card-muted text-[11px] font-bold text-indigo-700">ZCANR054</span>
            </div>
            <h3 className="card-title mt-4 text-sm font-bold text-slate-900">ลูกหนี้อื่นทั้งหมด (7 บัญชีคุม)</h3>
            <div className="card-value mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              ฿{formatCompactTHB(metrics.n54Total)}
            </div>
            <p className="card-muted mt-1 text-xs text-slate-500 tabular-nums">{formatInt(metrics.n54Count)} รายการ</p>
          </div>
          <div className="mt-4 card-link flex items-center justify-between text-xs font-bold text-indigo-700">
            <span>ตรวจสอบทุกรายการ</span>
            <span className="inline-flex items-center gap-1">เปิดดู <ArrowRight className="w-3.5 h-3.5" /></span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => jump('zcanr054', 'over1y')}
          style={{ '--card-accent': '#E11D48' } as React.CSSProperties}
          className="flood-card p-5 text-left flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="card-icon-badge w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <span className="card-muted text-[11px] font-bold text-rose-600">AGING &gt; 1Y</span>
            </div>
            <h3 className="card-title mt-4 text-sm font-bold text-slate-900">ลูกหนี้อื่นค้างนานเกิน 1 ปี</h3>
            <div className="card-value mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              ฿{formatCompactTHB(metrics.over1yAmt)}
            </div>
            <p className="card-muted mt-1 text-xs text-slate-500 tabular-nums">
              {formatInt(metrics.over1yCount)} รายการ ({metrics.over1yPct.toFixed(1)}% ของยอดรวม)
            </p>
          </div>
          <div className="mt-4 card-link flex items-center justify-between text-xs font-bold text-rose-600">
            <span>เร่งรัด/ดำเนินการทางกฎหมาย</span>
            <span className="inline-flex items-center gap-1">เปิดดู <ArrowRight className="w-3.5 h-3.5" /></span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => jump('zcajr001')}
          style={{ '--card-accent': '#0D9488' } as React.CSSProperties}
          className="flood-card p-5 text-left flex flex-col justify-between cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="card-icon-badge w-11 h-11 rounded-2xl bg-teal-50 text-teal-700 border border-teal-100 flex items-center justify-center">
                <CalendarClock className="w-5 h-5" />
              </div>
              <span className="card-muted text-[11px] font-bold text-teal-700">ZCAJR001 (อื่น)</span>
            </div>
            <h3 className="card-title mt-4 text-sm font-bold text-slate-900">ผ่อนชำระละเมิดสิทธิ/ชนเสา</h3>
            <div className="card-value mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              ฿{formatCompactTHB(metrics.j01Total)}
            </div>
            <p className="card-muted mt-1 text-xs text-slate-500 tabular-nums">
              {formatInt(metrics.j01PlanCount)} แผน • เลยกำหนด {formatInt(metrics.j01OverduePlans)} แผน
            </p>
          </div>
          <div className="mt-4 card-link flex items-center justify-between text-xs font-bold text-teal-700">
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
              <div className="card-icon-badge w-11 h-11 rounded-2xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <span className="card-muted text-[11px] font-bold text-slate-600">DUNNING LOCK</span>
            </div>
            <h3 className="card-title mt-4 text-sm font-bold text-slate-900">รายการถูกล็อคการติดตามหนี้</h3>
            <div className="card-value mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatInt(metrics.lockedCount)} รายการ
            </div>
            <p className="card-muted mt-1 text-xs text-slate-500 tabular-nums">
              ตรวจสอบสาเหตุการล็อค (X) ในระบบ SAP
            </p>
          </div>
          <div className="mt-4 card-link flex items-center justify-between text-xs font-bold text-slate-700">
            <span>ดูรายการที่ถูกล็อค</span>
            <span className="inline-flex items-center gap-1">เปิดดู <ArrowRight className="w-3.5 h-3.5" /></span>
          </div>
        </button>
      </section>

      {/* SNAPSHOT PROGRESS PANEL */}
      <SnapshotProgressPanel
        title="วิเคราะห์ความคืบหน้าลูกหนี้อื่นรายรอบ (เข้าใหม่ / ปิดจบ / เปลี่ยนแปลง)"
        accentColor="indigo"
        hasPrevious={Boolean(store.previous)}
        isDemoMode={isDemoMode}
        onToggleDemo={onToggleDemo}
        currDateLabel={cur.reportDateThai}
        prevDateLabel={store.previous?.reportDateThai || ''}
        waterfall={waterfall}
        history={store.history}
        historyMetricKey="otherDebtAmt"
        historyCountKey="otherDebtCount"
        exportPrefix="OtherDebt_ZCANR054"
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
              ตารางสรุปลูกหนี้อื่นรายหน่วย กฟฟ. (9 หน่วย)
            </h2>
            <p className="text-xs text-slate-500">สรุปยอดลูกหนี้อื่น ZCANR054, หนี้ละเมิดสิทธิ, ค้างเกิน 1 ปี และผ่อนชำระลูกหนี้อื่น</p>
          </div>
          <button
            type="button"
            onClick={() =>
              exportRowsToExcel(
                officeRows.map((r) => ({
                  'รหัส กฟฟ.': r.code,
                  'ชื่อ กฟฟ.': r.name,
                  'จำนวนรายการ': r.n54Count,
                  'ยอดลูกหนี้อื่นรวม (บาท)': r.n54Amt,
                  'หนี้ละเมิดสิทธิ (บาท)': r.violationAmt,
                  'ค้างเกิน 1 ปี (บาท)': r.over1yAmt,
                  'ล็อคติดตามหนี้ (รายการ)': r.locked,
                  'ผ่อนชำระลูกหนี้อื่น (บาท)': r.j01Amt,
                })),
                'OtherDebt_Summary',
                `PEA_SKK_OtherDebt_Summary_${cur.reportDate}.xlsx`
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
                <th className="py-3 px-4 text-left font-semibold">กฟฟ.</th>
                <th className="py-3 px-3 text-right font-semibold">รายการ</th>
                <th className="py-3 px-3 text-right font-semibold">ยอดลูกหนี้อื่น (฿)</th>
                <th className="py-3 px-3 text-right font-semibold">ละเมิดสิทธิ (฿)</th>
                <th className="py-3 px-3 text-right font-semibold">ค้าง &gt;1 ปี (฿)</th>
                <th className="py-3 px-3 text-right font-semibold">ล็อคติดตาม</th>
                <th className="py-3 px-3 text-right font-semibold">ผ่อนชำระอื่น (฿)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 bg-white/80">
              {officeRows.map((row) => (
                <tr key={row.code} className="hover:bg-indigo-50/40">
                  <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] mr-2">
                      {row.code}
                    </span>
                    {row.name}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">{formatInt(row.n54Count)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-bold text-slate-900">{formatTHB(row.n54Amt)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-indigo-700 font-semibold">
                    {row.violationAmt > 0 ? formatTHB(row.violationAmt) : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-rose-600 font-semibold">
                    {row.over1yAmt > 0 ? formatTHB(row.over1yAmt) : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">{formatInt(row.locked)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-teal-700 font-semibold">
                    {row.j01Amt > 0 ? formatTHB(row.j01Amt) : '-'}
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
