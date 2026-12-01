import { ArrowDownRight, ArrowUpRight, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SnapshotHistoryPoint } from '../types/debt';
import { formatCompactTHB, formatInt, formatTHB } from '../utils/format';

interface RoundHistoryTrendCardProps {
  title: string;
  subtitle: string;
  accentColor: 'violet' | 'indigo';
  history: SnapshotHistoryPoint[];
  amountKey: 'elecOverdueAmt' | 'otherDebtAmt';
  countKey: 'elecOverdueCA' | 'otherDebtCount';
  unitLabel: string;
}

export function RoundHistoryTrendCard({
  title,
  subtitle,
  accentColor,
  history,
  amountKey,
  countKey,
  unitLabel,
}: RoundHistoryTrendCardProps) {
  const latest = history[history.length - 1];
  const prev = history.length >= 2 ? history[history.length - 2] : null;
  const deltaAmt = latest && prev ? latest[amountKey] - prev[amountKey] : null;
  const deltaCnt = latest && prev ? latest[countKey] - prev[countKey] : null;
  const stroke = accentColor === 'violet' ? '#5B21B6' : '#312E81';

  return (
    <section className="glass-card rounded-3xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-violet-800" />
            {title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>

        {deltaAmt !== null && deltaCnt !== null ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-bold tabular-nums ${
                deltaAmt <= 0
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              {deltaAmt <= 0 ? (
                <ArrowDownRight className="w-3.5 h-3.5" />
              ) : (
                <ArrowUpRight className="w-3.5 h-3.5" />
              )}
              เทียบรอบก่อน: {deltaAmt > 0 ? '+' : ''}฿{formatCompactTHB(deltaAmt)} (
              {deltaCnt > 0 ? '+' : ''}
              {formatInt(deltaCnt)} {unitLabel})
            </span>
          </div>
        ) : (
          <span className="rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-[11px] font-semibold text-slate-600">
            บันทึกแล้ว {history.length} รอบ (กราฟจะเทียบแนวโน้มอัตโนมัติในรอบถัดไป)
          </span>
        )}
      </div>

      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={history} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
            <defs>
              <linearGradient id={`hist-${accentColor}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={stroke} stopOpacity={0.28} />
                <stop offset="95%" stopColor={stroke} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="roundLabel" tick={{ fontSize: 11, fill: '#475569' }} tickLine={false} />
            <YAxis
              tickFormatter={(v) => formatCompactTHB(v)}
              tick={{ fontSize: 11, fill: '#64748b' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip formatter={(v) => `฿${formatTHB(Number(v ?? 0))}`} />
            <Area
              type="monotone"
              dataKey={amountKey}
              name="ยอดหนี้คงค้าง (บาท)"
              stroke={stroke}
              strokeWidth={2.5}
              fill={`url(#hist-${accentColor})`}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
