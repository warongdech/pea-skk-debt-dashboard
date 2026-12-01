import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  GitCompareArrows,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DeltaStatus, SnapshotHistoryPoint } from '../types/debt';
import type { WaterfallSummary } from '../utils/deltaEngine';
import { formatCompactTHB, formatInt, formatTHB } from '../utils/format';
import { exportRowsToExcel } from '../utils/exportExcel';

interface SnapshotProgressPanelProps {
  title: string;
  accentColor: 'violet' | 'indigo';
  hasPrevious: boolean;
  isDemoMode: boolean;
  onToggleDemo: () => void;
  currDateLabel: string;
  prevDateLabel: string;
  waterfall: WaterfallSummary;
  history: SnapshotHistoryPoint[];
  historyMetricKey: 'elecOverdueAmt' | 'otherDebtAmt';
  historyCountKey: 'elecOverdueCA' | 'otherDebtCount';
  exportPrefix: string;
}

export function SnapshotProgressPanel({
  title,
  accentColor,
  hasPrevious,
  isDemoMode,
  onToggleDemo,
  currDateLabel,
  prevDateLabel,
  waterfall,
  history,
  historyMetricKey,
  exportPrefix,
}: SnapshotProgressPanelProps) {
  const [statusFilter, setStatusFilter] = useState<'new' | 'cleared' | 'increased' | 'decreased'>('new');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const waterfallChartData = useMemo(
    () => [
      { name: 'ยอดยกมา', value: waterfall.openingAmt, color: '#64748B' },
      { name: '+ เข้าใหม่', value: waterfall.newAmt, color: '#E11D48' },
      { name: '+ ยอดเพิ่ม', value: waterfall.increasedAmt, color: '#F59E0B' },
      { name: '- ปิดจบแล้ว', value: -waterfall.clearedAmt, color: '#10B981' },
      { name: '- ทยอยลด', value: -waterfall.decreasedAmt, color: '#0D9488' },
      { name: 'คงเหลือรอบนี้', value: waterfall.closingAmt, color: accentColor === 'violet' ? '#7C3AED' : '#4F46E5' },
    ],
    [waterfall, accentColor]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return waterfall.items.filter((it) => {
      if (it.status !== statusFilter) return false;
      if (q) {
        const hay = `${it.ca} ${it.customerName} ${it.officeName} ${it.subLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [waterfall.items, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const paged = filteredItems.slice((page - 1) * pageSize, page * pageSize);

  const handleExportDiff = () => {
    const statusMap: Record<DeltaStatus, string> = {
      new: 'เข้าใหม่รอบนี้',
      cleared: 'ปิดจบ/ลดลงแล้ว',
      increased: 'ค้างเดิมยอดเพิ่ม',
      decreased: 'ค้างเดิมทยอยลด',
      unchanged: 'คงเดิม',
    };
    exportRowsToExcel(
      filteredItems.map((it) => ({
        'สถานะความคืบหน้า': statusMap[it.status],
        'กฟฟ.': `${it.officeCode} ${it.officeName}`,
        'CA': it.ca,
        'ชื่อลูกหนี้': it.customerName,
        'กลุ่ม/บัญชีคุม': it.subLabel,
        'ยอดรอบก่อน (บาท)': it.prevAmount,
        'ยอดรอบนี้ (บาท)': it.currAmount,
        'เปลี่ยนแปลง (บาท)': it.deltaAmount,
        'ค้าง (วัน)': it.daysOverdue,
      })),
      'Progress_Diff',
      `${exportPrefix}_Progress_${statusFilter}.xlsx`
    );
  };

  return (
    <section className="glass-card rounded-3xl p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <GitCompareArrows className="w-5 h-5 text-violet-700" />
              {title}
            </h2>
            {isDemoMode && (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                โหมดตัวอย่างจำลอง 2 รอบ
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {hasPrevious
              ? `เปรียบเทียบความคืบหน้า: รอบล่าสุด (${currDateLabel}) เทียบกับ รอบก่อนหน้า (${prevDateLabel})`
              : 'ขณะนี้มีข้อมูล 1 รอบ — เมื่ออัปเดตไฟล์ SAP รอบถัดไป ระบบจะคำนวณรายที่เพิ่มเข้า/ปิดจบให้อัตโนมัติ'}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleDemo}
          className={`inline-flex items-center gap-1.5 self-start sm:self-auto rounded-full px-4 py-2 text-xs font-semibold border transition-all cursor-pointer ${
            isDemoMode
              ? 'bg-amber-500 text-white border-amber-500 hover:bg-amber-600'
              : 'bg-white text-violet-700 border-violet-200 hover:bg-violet-50'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          {isDemoMode ? 'ปิดโหมดจำลอง (กลับข้อมูลจริง)' : 'ทดลองดูตัวอย่างเทียบ 2 รอบ'}
        </button>
      </div>

      {!hasPrevious ? (
        <div className="rounded-2xl bg-slate-50/90 border border-dashed border-slate-300 p-6 text-center space-y-2">
          <div className="text-sm font-bold text-slate-800">
            พร้อมวิเคราะห์ความคืบหน้าทันทีในรอบอัปเดตถัดไป
          </div>
          <p className="text-xs text-slate-500 max-w-xl mx-auto">
            เมื่อคุณกดปุ่ม <strong>"อัปเดตไฟล์ SAP"</strong> เพื่อนำเข้าไฟล์รอบใหม่ ระบบจะย้ายข้อมูลรอบปัจจุบัน ({currDateLabel})
            ไปเก็บเป็นรอบก่อนหน้า (PREV) อัตโนมัติ แล้วแสดงกราฟ Waterfall, แนวโน้มรายรอบ และรายชื่อเข้าใหม่/ปิดจบแล้วทันที
          </p>
          <button
            type="button"
            onClick={onToggleDemo}
            className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-violet-700 hover:bg-violet-800 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            กดเพื่อพรีวิวตัวอย่าง Waterfall และรายชื่อเข้าใหม่/ปิดจบ
          </button>
        </div>
      ) : (
        <>
          {/* 4 Delta Summary Pills */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => {
                setStatusFilter('new');
                setPage(1);
              }}
              className={`rounded-2xl p-4 text-left border transition-all cursor-pointer ${
                statusFilter === 'new'
                  ? 'bg-rose-50 border-rose-300 ring-2 ring-rose-200'
                  : 'bg-white/80 border-slate-200 hover:border-rose-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold text-rose-700">
                <span>รายที่เข้าใหม่ (New)</span>
                <ArrowUpRight className="w-4 h-4" />
              </div>
              <div className="mt-1.5 text-xl font-extrabold text-slate-900 tabular-nums">
                +฿{formatCompactTHB(waterfall.newAmt)}
              </div>
              <div className="text-[11px] text-rose-600 font-semibold tabular-nums">
                +{formatInt(waterfall.newCount)} ราย/รายการ
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusFilter('cleared');
                setPage(1);
              }}
              className={`rounded-2xl p-4 text-left border transition-all cursor-pointer ${
                statusFilter === 'cleared'
                  ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-200'
                  : 'bg-white/80 border-slate-200 hover:border-emerald-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-700">
                <span>ปิดจบ/ลดลงแล้ว (Cleared)</span>
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div className="mt-1.5 text-xl font-extrabold text-slate-900 tabular-nums">
                -฿{formatCompactTHB(waterfall.clearedAmt)}
              </div>
              <div className="text-[11px] text-emerald-700 font-semibold tabular-nums">
                -{formatInt(waterfall.clearedCount)} ราย/รายการ
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusFilter('increased');
                setPage(1);
              }}
              className={`rounded-2xl p-4 text-left border transition-all cursor-pointer ${
                statusFilter === 'increased'
                  ? 'bg-amber-50 border-amber-300 ring-2 ring-amber-200'
                  : 'bg-white/80 border-slate-200 hover:border-amber-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold text-amber-800">
                <span>ค้างเดิมแต่ยอดเพิ่ม</span>
                <TrendingUp className="w-4 h-4" />
              </div>
              <div className="mt-1.5 text-xl font-extrabold text-slate-900 tabular-nums">
                +฿{formatCompactTHB(waterfall.increasedAmt)}
              </div>
              <div className="text-[11px] text-amber-700 font-semibold tabular-nums">
                {formatInt(waterfall.increasedCount)} ราย/รายการ
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusFilter('decreased');
                setPage(1);
              }}
              className={`rounded-2xl p-4 text-left border transition-all cursor-pointer ${
                statusFilter === 'decreased'
                  ? 'bg-teal-50 border-teal-300 ring-2 ring-teal-200'
                  : 'bg-white/80 border-slate-200 hover:border-teal-200'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold text-teal-700">
                <span>ค้างเดิมทยอยจ่ายลด</span>
                <TrendingDown className="w-4 h-4" />
              </div>
              <div className="mt-1.5 text-xl font-extrabold text-slate-900 tabular-nums">
                -฿{formatCompactTHB(waterfall.decreasedAmt)}
              </div>
              <div className="text-[11px] text-teal-700 font-semibold tabular-nums">
                {formatInt(waterfall.decreasedCount)} ราย/รายการ
              </div>
            </button>
          </div>

          {/* Charts: Waterfall + Multi-Round Trend */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-2xl bg-white/80 border border-slate-200/80 p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-slate-800">
                  Waterfall การเปลี่ยนแปลงยอดหนี้ (ยกมา + เข้าใหม่ - ปิดจบ = คงเหลือ)
                </h3>
                <span
                  className={`inline-flex items-center gap-0.5 text-xs font-bold tabular-nums ${
                    waterfall.netDeltaAmt <= 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {waterfall.netDeltaAmt <= 0 ? (
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  )}
                  สุทธิ {waterfall.netDeltaAmt > 0 ? '+' : ''}
                  ฿{formatCompactTHB(waterfall.netDeltaAmt)}
                </span>
              </div>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={waterfallChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475569' }} tickLine={false} />
                    <YAxis
                      tickFormatter={(v) => formatCompactTHB(v)}
                      tick={{ fontSize: 10, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip formatter={(v) => `฿${formatTHB(Number(v ?? 0))}`} />
                    <Bar dataKey="value" name="มูลค่า (บาท)" radius={[6, 6, 0, 0]}>
                      {waterfallChartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-white/80 border border-slate-200/80 p-4">
              <h3 className="text-xs font-bold text-slate-800 mb-3">
                กราฟแนวโน้มยอดหนี้รายรอบ (History Trend)
              </h3>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={history} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id={`trend-${accentColor}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={accentColor === 'violet' ? '#7C3AED' : '#4F46E5'} stopOpacity={0.35} />
                        <stop offset="95%" stopColor={accentColor === 'violet' ? '#7C3AED' : '#4F46E5'} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="roundLabel" tick={{ fontSize: 10, fill: '#475569' }} tickLine={false} />
                    <YAxis
                      tickFormatter={(v) => formatCompactTHB(v)}
                      tick={{ fontSize: 10, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip formatter={(v) => `฿${formatTHB(Number(v ?? 0))}`} />
                    <Area
                      type="monotone"
                      dataKey={historyMetricKey}
                      name="ยอดหนี้คงค้าง"
                      stroke={accentColor === 'violet' ? '#7C3AED' : '#4F46E5'}
                      strokeWidth={2.5}
                      fill={`url(#trend-${accentColor})`}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Drill-down Diff Table */}
          <div className="rounded-2xl border border-slate-200/80 overflow-hidden bg-white">
            <div className="p-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="ค้นหารายชื่อ CA, กฟฟ. ในกลุ่มนี้..."
                  className="w-full rounded-full bg-slate-50 border border-slate-200 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:outline-none focus:border-violet-500"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 tabular-nums">
                  พบ <strong>{formatInt(filteredItems.length)}</strong> รายการ
                </span>
                <button
                  type="button"
                  onClick={handleExportDiff}
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  ส่งออก Excel
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#1E293B] text-white text-[11px]">
                    <th className="py-2.5 px-3 text-left font-semibold">กฟฟ.</th>
                    <th className="py-2.5 px-3 text-left font-semibold">CA / ชื่อลูกหนี้</th>
                    <th className="py-2.5 px-3 text-left font-semibold">กลุ่ม / บัญชีคุม</th>
                    <th className="py-2.5 px-3 text-right font-semibold">ยอดรอบก่อน (฿)</th>
                    <th className="py-2.5 px-3 text-right font-semibold">ยอดรอบนี้ (฿)</th>
                    <th className="py-2.5 px-3 text-right font-semibold">เปลี่ยนแปลง (฿)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paged.map((it) => (
                    <tr key={`${it.status}-${it.key}`} className="hover:bg-slate-50">
                      <td className="py-2 px-3 whitespace-nowrap font-medium text-slate-700">
                        {it.officeName}
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900">{it.customerName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{it.ca}</div>
                      </td>
                      <td className="py-2 px-3 text-slate-600 max-w-[180px] truncate">{it.subLabel}</td>
                      <td className="py-2 px-3 text-right tabular-nums text-slate-500">
                        {it.prevAmount > 0 ? formatTHB(it.prevAmount) : '-'}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums font-semibold text-slate-900">
                        {it.currAmount > 0 ? formatTHB(it.currAmount) : '-'}
                      </td>
                      <td
                        className={`py-2 px-3 text-right tabular-nums font-bold ${
                          it.deltaAmount <= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {it.deltaAmount > 0 ? '+' : ''}
                        {formatTHB(it.deltaAmount)}
                      </td>
                    </tr>
                  ))}
                  {paged.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        ไม่พบรายการในกลุ่มนี้
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span className="tabular-nums">
                  หน้า {page} / {totalPages}
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded-full border border-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    ก่อนหน้า
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-2.5 py-1 rounded-full border border-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    ถัดไป
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
