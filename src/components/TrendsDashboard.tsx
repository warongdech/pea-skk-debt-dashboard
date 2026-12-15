import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DebtStore } from '../types/debt';
import { formatCompactTHB, formatInt, formatTHB } from '../utils/format';
import { RoundHistoryTrendCard } from './RoundHistoryTrendCard';

interface TrendsDashboardProps {
  store: DebtStore;
}

export function TrendsDashboard({ store }: TrendsDashboardProps) {
  const history = store.history;
  const latest = history[history.length - 1];
  const prev = history.length >= 2 ? history[history.length - 2] : null;

  const elecDelta = latest && prev ? latest.elecOverdueAmt - prev.elecOverdueAmt : null;
  const otherLatestAmt = latest ? (latest.otherGeneralAmt ?? latest.otherDebtAmt) : 0;
  const otherPrevAmt = prev ? (prev.otherGeneralAmt ?? prev.otherDebtAmt) : null;
  const otherDelta = otherPrevAmt !== null ? otherLatestAmt - otherPrevAmt : null;

  const fullMetricHistory = history.filter(
    (h) => (h.elecPrivSmallAmt || 0) > 0 || (h.other1291Amt || 0) > 0
  );
  const hasEnoughRoundsForTrends = fullMetricHistory.length >= 2;

  const over1yChartData = fullMetricHistory.map((h) => ({
    roundLabel: h.roundLabel,
    elecOver1Y: h.elecOver1YAmt || 0,
    otherOver1Y: h.otherOver1YAmt || 0,
  }));

  const group4ChartData = fullMetricHistory.map((h) => ({
    roundLabel: h.roundLabel,
    privSmall: h.elecPrivSmallAmt || 0,
    privLarge: h.elecPrivLargeAmt || 0,
    gov: h.elecGovAmt || 0,
    stateEnt: h.elecStateEntAmt || 0,
  }));

  const otherSplitChartData = fullMetricHistory.map((h) => ({
    roundLabel: h.roundLabel,
    generalY1Y4: h.otherGeneralAmt ?? h.otherDebtAmt,
    acct1291: h.other1291Amt || 0,
  }));

  const opsChartData = fullMetricHistory.map((h) => ({
    roundLabel: h.roundLabel,
    deposit019: h.elecDepositAmt || 0,
    elecInst001: h.elecInstallmentAmt || 0,
    otherInst001: h.otherInstallmentAmt || 0,
  }));

  return (
    <div className="space-y-6 pb-16 pt-4 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <TrendingUp className="w-6 h-6 text-violet-800" />
            ศูนย์วิเคราะห์แนวโน้มและผลงานลดหนี้รายรอบ
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            ติดตามแนวโน้มลูกหนี้ค่าไฟฟ้า, หนี้ค้างเกิน 1 ปี, ผลงานปิดจบรายรอบ และลูกหนี้อื่นแยกจากบัญชี 12910030 ({history.length} รอบข้อมูล)
          </p>
        </div>
      </div>

      {/* 4 Executive Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-100 border border-slate-200 p-4">
          <div className="text-xs font-bold text-slate-600 flex items-center justify-between">
            <span>ผลงานปิดจบค่าไฟฟ้ารอบล่าสุด</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-emerald-700 tabular-nums">
            {formatCompactTHB(latest?.elecClearedAmt || 0)} บาท
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            ปิดจบ {formatInt(latest?.elecClearedCA || 0)} ราย (เทียบกับรอบก่อน)
          </div>
        </div>

        <div className="rounded-2xl bg-slate-100 border border-slate-200 p-4">
          <div className="text-xs font-bold text-slate-600 flex items-center justify-between">
            <span>เปลี่ยนแปลงสุทธิค่าไฟฟ้า</span>
            {elecDelta !== null && elecDelta <= 0 ? (
              <ArrowDownRight className="w-4 h-4 text-emerald-600" />
            ) : (
              <ArrowUpRight className="w-4 h-4 text-rose-600" />
            )}
          </div>
          <div
            className={`mt-1.5 text-2xl font-extrabold tabular-nums ${
              elecDelta === null
                ? 'text-slate-800'
                : elecDelta <= 0
                  ? 'text-emerald-700'
                  : 'text-rose-700'
            }`}
          >
            {elecDelta === null
              ? '-'
              : `${elecDelta > 0 ? '+' : ''}${formatCompactTHB(elecDelta)} บาท`}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            ยอดคงค้างล่าสุด {formatCompactTHB(latest?.elecOverdueAmt || 0)} บาท
          </div>
        </div>

        <div className="rounded-2xl bg-slate-100 border border-slate-200 p-4">
          <div className="text-xs font-bold text-slate-600 flex items-center justify-between">
            <span>หนี้ค้างนานเกิน 1 ปี (ล่าสุด)</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-rose-700 tabular-nums">
            {formatCompactTHB((latest?.elecOver1YAmt || 0) + (latest?.otherOver1YAmt || 0))} บาท
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            ค่าไฟ {formatCompactTHB(latest?.elecOver1YAmt || 0)} • อื่น {formatCompactTHB(latest?.otherOver1YAmt || 0)}
          </div>
        </div>

        <div className="rounded-2xl bg-slate-100 border border-slate-200 p-4">
          <div className="text-xs font-bold text-slate-600 flex items-center justify-between">
            <span>ลูกหนี้อื่น Y1–Y4 / ละเมิด (ล่าสุด)</span>
            <TrendingUp className="w-4 h-4 text-indigo-700" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatCompactTHB(otherLatestAmt)} บาท
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            {otherDelta !== null
              ? `เทียบรอบก่อน ${otherDelta > 0 ? '+' : ''}${formatCompactTHB(otherDelta)} บาท`
              : `ไม่รวมบัญชี 12910030`}
          </div>
        </div>
      </div>

      {!hasEnoughRoundsForTrends ? (
        <section className="glass-card rounded-3xl p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-violet-100 text-violet-800 flex items-center justify-center mx-auto">
            <TrendingUp className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            รอข้อมูลรอบถัดไปเพื่อเริ่มแสดงผลกราฟแนวโน้มเปรียบเทียบ
          </h2>
          <p className="text-xs text-slate-600 max-w-lg mx-auto leading-relaxed">
            ระบบได้เตรียมโครงสร้างเก็บสถิติแนวโน้มแบบละเอียดครบทุกมิติไว้แล้ว (ผลงานปิดจบ, หนี้เกิน 1 ปี, 4 กลุ่มลูกค้า และแยกบัญชี 12910030)
            เมื่อมีการอัปโหลดไฟล์ SAP ในรอบถัดไปจนครบอย่างน้อย <strong>2 รอบมาตรฐานเดียวกัน</strong> กราฟวิเคราะห์แนวโน้มจะแสดงผลอัตโนมัติทันทีครับ
          </p>
          <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 border border-slate-200 px-4 py-1.5 text-xs font-semibold text-slate-700">
            เก็บสถิติมาตรฐานใหม่แล้ว {fullMetricHistory.length} / 2 รอบ
          </div>
        </section>
      ) : (
        <>
          {/* 1. Electricity Existing vs New */}
          <RoundHistoryTrendCard
            title="1. แนวโน้มลูกหนี้ค่าไฟฟ้าค้างชำระรายรอบ (ลูกหนี้เดิม vs ลูกหนี้ใหม่)"
            accentColor="violet"
            history={fullMetricHistory}
            amountKey="elecOverdueAmt"
            countKey="elecOverdueCA"
            unitLabel="ราย"
          />

      {/* 2 & 3. Two-column Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 2. Over 1 Year Trend */}
        <section className="glass-card rounded-3xl p-6 space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              2. แนวโน้มหนี้ค้างนานเกิน 1 ปี (&gt;365 วัน)
            </h2>
            <p className="text-xs text-slate-500">
              ติดตามประสิทธิภาพการลดหนี้เสียเรื้อรังแยกค่าไฟฟ้า vs ลูกหนี้อื่น
            </p>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={over1yChartData} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="roundLabel" tick={{ fontSize: 11, fill: '#475569' }} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCompactTHB(v)} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v) => `${formatTHB(Number(v ?? 0))} บาท`} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line type="monotone" dataKey="elecOver1Y" name="ค่าไฟฟ้าค้าง >1 ปี" stroke="#E11D48" strokeWidth={2.5} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="otherOver1Y" name="ลูกหนี้อื่นค้าง >1 ปี" stroke="#4F46E5" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* 3. 4 Customer Groups Trend */}
        <section className="glass-card rounded-3xl p-6 space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              3. แนวโน้มค่าไฟฟ้าค้างชำระแยก 4 ประเภทลูกค้า
            </h2>
            <p className="text-xs text-slate-500">
              เอกชนรายย่อย / เอกชนรายใหญ่ / ราชการ / รัฐวิสาหกิจ
            </p>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={group4ChartData} margin={{ top: 8, right: 16, left: 4, bottom: 4 }} maxBarSize={44}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="roundLabel" tick={{ fontSize: 11, fill: '#475569' }} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCompactTHB(v)} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v) => `${formatTHB(Number(v ?? 0))} บาท`} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="privSmall" name="เอกชนรายย่อย" stackId="g4" fill="#5B21B6" />
                <Bar dataKey="privLarge" name="เอกชนรายใหญ่" stackId="g4" fill="#4338CA" />
                <Bar dataKey="gov" name="ราชการ" stackId="g4" fill="#334155" />
                <Bar dataKey="stateEnt" name="รัฐวิสาหกิจ" stackId="g4" fill="#A855F7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* 4 & 5. Other Debt Split & Operational Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 4. Other Debt Y1-Y4 vs 12910030 */}
        <section className="glass-card rounded-3xl p-6 space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              4. แนวโน้มลูกหนี้อื่น (Y1–Y4 / ละเมิด) แยกจากบัญชี 12910030
            </h2>
            <p className="text-xs text-slate-500">
              แสดงยอดแยกกันชัดเจนเพื่อไม่ให้บัญชี 12910030 กลบยอดคำร้อง Y1–Y4
            </p>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={otherSplitChartData} margin={{ top: 8, right: 16, left: 4, bottom: 4 }} maxBarSize={36}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="roundLabel" tick={{ fontSize: 11, fill: '#475569' }} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCompactTHB(v)} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v) => `${formatTHB(Number(v ?? 0))} บาท`} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="generalY1Y4" name="ลูกหนี้อื่น (Y1–Y4 / ละเมิด)" fill="#312E81" radius={[6, 6, 0, 0]} />
                <Bar dataKey="acct1291" name="บัญชี 12910030" fill="#0284C7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* 5. Deposit Offset & Installment Plans */}
        <section className="glass-card rounded-3xl p-6 space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              5. แนวโน้มเงินประกันรอโอนหัก (019) และผ่อนชำระคงเหลือ (001)
            </h2>
            <p className="text-xs text-slate-500">
              ติดตามความคืบหน้าการโอนหักเงินประกันและการบริหารจัดการแผนผ่อน
            </p>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={opsChartData} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="roundLabel" tick={{ fontSize: 11, fill: '#475569' }} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCompactTHB(v)} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v) => `${formatTHB(Number(v ?? 0))} บาท`} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line type="monotone" dataKey="deposit019" name="เงินประกันรอโอนหัก (019)" stroke="#0D9488" strokeWidth={2.5} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="elecInst001" name="ผ่อนชำระค่าไฟ (001)" stroke="#7C3AED" strokeWidth={2.5} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="otherInst001" name="ผ่อนชำระลูกหนี้อื่น (001)" stroke="#F59E0B" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
        </>
      )}
    </div>
  );
}
