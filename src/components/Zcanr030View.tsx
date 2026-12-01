import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Download,
  Lock,
  Search,
  Users,
  Zap,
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
import type { AgingBucket, MainOfficeCode, Zcanr030OverdueCustomer } from '../types/debt';
import type { FollowupNote, FollowupTarget } from '../types/followup';
import { FOLLOWUP_STATUSES } from '../types/followup';
import { OFFICE_MAP } from '../types/debt';
import { formatCompactTHB, formatInt, formatTHB } from '../utils/format';
import { exportRowsToExcel } from '../utils/exportExcel';
import { FollowupCellButton } from './FollowupCellButton';

interface Zcanr030ViewProps {
  customers: Zcanr030OverdueCustomer[];
  reportDate: string;
  initialPreset?: string;
  selectedMainOffice: 'ALL' | MainOfficeCode;
  onSelectMainOffice: (code: 'ALL' | MainOfficeCode) => void;
  onBack: () => void;
  latestNoteMap: Map<string, FollowupNote>;
  onOpenFollowup: (target: FollowupTarget) => void;
}

const OVERDUE_BUCKETS: AgingBucket[] = [
  '1-30 วัน',
  '31-60 วัน',
  '61-90 วัน',
  '91-180 วัน',
  '181-365 วัน',
  'เกิน 1 ปี',
];

const BUCKET_COLORS: Record<string, string> = {
  '1-30 วัน': '#0EA5E9',
  '31-60 วัน': '#6366F1',
  '61-90 วัน': '#8B5CF6',
  '91-180 วัน': '#F59E0B',
  '181-365 วัน': '#F97316',
  'เกิน 1 ปี': '#E11D48',
};

export function Zcanr030View({
  customers,
  reportDate,
  initialPreset,
  selectedMainOffice,
  onSelectMainOffice,
  onBack,
  latestNoteMap,
  onOpenFollowup,
}: Zcanr030ViewProps) {
  const [subOffice, setSubOffice] = useState('ALL');
  const [acctClass, setAcctClass] = useState('ALL');
  const [quickFilter, setQuickFilter] = useState<'ALL' | 'GOV_LARGE' | 'MULTI2' | 'OVER1Y'>('ALL');
  const [followupFilter, setFollowupFilter] = useState<'ALL' | 'TRACKED' | 'UNTRACKED' | 'PROMISED'>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  useEffect(() => {
    if (initialPreset === 'gov_large') setQuickFilter('GOV_LARGE');
    else if (initialPreset === 'multi2') setQuickFilter('MULTI2');
    else if (initialPreset === 'over1y') setQuickFilter('OVER1Y');
    setPage(1);
  }, [initialPreset]);

  useEffect(() => {
    setSubOffice('ALL');
    setPage(1);
  }, [selectedMainOffice]);

  const acctClasses = useMemo(
    () => Array.from(new Set(customers.map((c) => c.acctClass).filter(Boolean))).sort(),
    [customers]
  );

  const officeOptions = useMemo(
    () =>
      Object.values(OFFICE_MAP).filter(
        (o) => selectedMainOffice === 'ALL' || o.mainCode === selectedMainOffice
      ),
    [selectedMainOffice]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (selectedMainOffice !== 'ALL' && c.mainCode !== selectedMainOffice) return false;
      if (subOffice !== 'ALL' && c.officeCode !== subOffice) return false;
      if (acctClass !== 'ALL' && c.acctClass !== acctClass) return false;
      if (quickFilter === 'GOV_LARGE' && !c.acctClass.includes('รายใหญ่')) return false;
      if (quickFilter === 'MULTI2' && c.billCount < 2) return false;
      if (quickFilter === 'OVER1Y' && c.maxDaysOverdue <= 365) return false;
      const note = latestNoteMap.get(`R030:${c.ca}`);
      if (followupFilter === 'TRACKED' && !note) return false;
      if (followupFilter === 'UNTRACKED' && note) return false;
      if (followupFilter === 'PROMISED' && (!note || (note.status !== 'promised' && !note.promiseDate))) return false;
      if (q) {
        const hay = `${c.ca} ${c.customerName} ${c.route} ${c.officeName} ${note?.note || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [customers, selectedMainOffice, subOffice, acctClass, quickFilter, followupFilter, search, latestNoteMap]);

  const stats = useMemo(() => {
    const totalAmt = filtered.reduce((s, c) => s + c.overdueAmount, 0);
    const totalBills = filtered.reduce((s, c) => s + c.billCount, 0);
    const govLarge = filtered.filter((c) => c.acctClass === 'ราชการ - รายใหญ่');
    const over1y = filtered.filter((c) => c.maxDaysOverdue > 365);
    return {
      totalAmt,
      totalBills,
      govLargeAmt: govLarge.reduce((s, c) => s + c.overdueAmount, 0),
      govLargeCount: govLarge.length,
      over1yAmt: over1y.reduce((s, c) => s + c.overdueAmount, 0),
      over1yCount: over1y.length,
    };
  }, [filtered]);

  const agingChart = useMemo(
    () =>
      OVERDUE_BUCKETS.map((b) => {
        const sub = filtered.filter((c) => c.agingBucket === b);
        return {
          bucket: b,
          amount: Math.round(sub.reduce((s, c) => s + c.overdueAmount, 0) * 100) / 100,
          count: sub.length,
          color: BUCKET_COLORS[b],
        };
      }),
    [filtered]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleExport = () => {
    exportRowsToExcel(
      filtered.slice(0, 15000).map((c) => ({
        'กลุ่ม กฟฟ.': c.mainCode,
        'รหัส กฟฟ.': c.officeCode,
        'ชื่อ กฟฟ.': c.officeName,
        'สายจดหน่วย': c.route,
        'หมายเลขผู้ใช้ไฟฟ้า (CA)': c.ca,
        'ชื่อ-สกุล': c.customerName,
        'คลาสบัญชี': c.acctClass,
        'ประเภทอัตรา': c.rateType,
        'จำนวนบิลค้าง': c.billCount,
        'ยอดค้างชำระ (บาท)': c.overdueAmount,
        'ครบกำหนดเก่าสุด': c.oldestDueDate,
        'ค้างสูงสุด (วัน)': c.maxDaysOverdue,
        'ช่วงอายุหนี้': c.agingBucket,
        'ล็อคติดตามหนี้': c.dunningLocked ? 'X' : '',
        'มีแผนผ่อน': c.hasInstallment ? 'มี' : '',
        'สถานะติดตามล่าสุด': latestNoteMap.get(`R030:${c.ca}`)
          ? FOLLOWUP_STATUSES[latestNoteMap.get(`R030:${c.ca}`)!.status]?.label
          : '',
        'บันทึกติดตามล่าสุด': latestNoteMap.get(`R030:${c.ca}`)?.note || '',
        'วันนัดชำระ': latestNoteMap.get(`R030:${c.ca}`)?.promiseDate || '',
        'ผู้บันทึก': latestNoteMap.get(`R030:${c.ca}`)?.employeeName || '',
      })),
      'ZCANR030_Overdue',
      `ZCANR030_Overdue_${reportDate}.xlsx`
    );
  };

  return (
    <div className="space-y-6 pb-16 pt-2 animate-fade-up">
      {/* PILL FILTER BAR */}
      <div className="glass-card rounded-3xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 hover:bg-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            กลับภาพรวมลูกหนี้ค่าไฟ
          </button>

          <select
            value={selectedMainOffice}
            onChange={(e) => onSelectMainOffice(e.target.value as 'ALL' | MainOfficeCode)}
            className="rounded-full bg-white border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">ทุก กฟฟ. (D051–D053)</option>
            <option value="D051">D051 กฟจ.สกลนคร (6 หน่วย)</option>
            <option value="D052">D052 กฟอ.อากาศอำนวย (1 หน่วย)</option>
            <option value="D053">D053 กฟอ.พรรณานิคม (2 หน่วย)</option>
          </select>

          <select
            value={subOffice}
            onChange={(e) => {
              setSubOffice(e.target.value);
              setPage(1);
            }}
            className="rounded-full bg-white border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">ทุกหน่วยในกลุ่ม</option>
            {officeOptions.map((o) => (
              <option key={o.code} value={o.code}>
                {o.code} {o.name}
              </option>
            ))}
          </select>

          <select
            value={acctClass}
            onChange={(e) => {
              setAcctClass(e.target.value);
              setPage(1);
            }}
            className="rounded-full bg-white border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">ทุกคลาสบัญชี</option>
            {acctClasses.map((ac) => (
              <option key={ac} value={ac}>
                {ac}
              </option>
            ))}
          </select>

          <select
            value={followupFilter}
            onChange={(e) => {
              setFollowupFilter(e.target.value as 'ALL' | 'TRACKED' | 'UNTRACKED' | 'PROMISED');
              setPage(1);
            }}
            className="rounded-full bg-white border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">ทุกสถานะบันทึกติดตาม</option>
            <option value="TRACKED">มีบันทึกติดตามแล้ว</option>
            <option value="UNTRACKED">ยังไม่เคยบันทึกติดตาม</option>
            <option value="PROMISED">นัดชำระ</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-slate-100/90 p-1 rounded-full">
          {(
            [
              { id: 'ALL', label: 'ค้างชำระทั้งหมด' },
              { id: 'GOV_LARGE', label: 'รายใหญ่ (ราชการ+เอกชน)' },
              { id: 'MULTI2', label: 'ค้าง ≥2 บิล' },
              { id: 'OVER1Y', label: 'ค้าง >1 ปี' },
            ] as const
          ).map((seg) => (
            <button
              key={seg.id}
              type="button"
              onClick={() => {
                setQuickFilter(seg.id);
                setPage(1);
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                quickFilter === seg.id
                  ? 'bg-violet-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {seg.label}
            </button>
          ))}
        </div>
      </div>

      {/* SOLID GRADIENT KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-violet-700 to-purple-600 shadow-md">
          <div className="flex items-center justify-between text-violet-100 text-xs font-semibold">
            <span>ยอดค่าไฟฟ้าค้างชำระ (ZCANR030)</span>
            <Zap className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums">฿{formatCompactTHB(stats.totalAmt)}</div>
          <div className="mt-1 text-xs text-violet-100 tabular-nums">
            {formatInt(filtered.length)} ราย ({formatInt(stats.totalBills)} บิล)
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-sky-600 to-indigo-600 shadow-md">
          <div className="flex items-center justify-between text-sky-100 text-xs font-semibold">
            <span>ราชการ - รายใหญ่ค้างชำระ</span>
            <Building2 className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums">฿{formatCompactTHB(stats.govLargeAmt)}</div>
          <div className="mt-1 text-xs text-sky-100 tabular-nums">
            {formatInt(stats.govLargeCount)} หน่วยงาน
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-rose-600 to-pink-600 shadow-md">
          <div className="flex items-center justify-between text-rose-100 text-xs font-semibold">
            <span>ค่าไฟฟ้าค้างเกิน 1 ปี</span>
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums">฿{formatCompactTHB(stats.over1yAmt)}</div>
          <div className="mt-1 text-xs text-rose-100 tabular-nums">
            {formatInt(stats.over1yCount)} ราย
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-teal-600 to-emerald-600 shadow-md">
          <div className="flex items-center justify-between text-teal-100 text-xs font-semibold">
            <span>เฉลี่ยยอดค้างต่อราย</span>
            <Users className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums">
            ฿{formatTHB(stats.totalAmt / (filtered.length || 1), 0)}
          </div>
          <div className="mt-1 text-xs text-teal-100 tabular-nums">
            เฉลี่ย {(stats.totalBills / (filtered.length || 1)).toFixed(1)} บิล/ราย
          </div>
        </div>
      </div>

      {/* AGING BAR CHART */}
      <div className="glass-card rounded-3xl p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">การกระจายยอดค่าไฟฟ้าค้างชำระตามช่วงอายุหนี้</h3>
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={agingChart} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#475569' }} tickLine={false} />
              <YAxis tickFormatter={(v) => formatCompactTHB(v)} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v) => `฿${formatTHB(Number(v ?? 0))}`} />
              <Bar dataKey="amount" name="ยอดค้างชำระ (บาท)" radius={[8, 8, 0, 0]}>
                {agingChart.map((entry) => (
                  <Cell key={entry.bucket} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* CUSTOMER-LEVEL TABLE */}
      <div className="glass-card rounded-3xl overflow-hidden">
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="ค้นหา CA, ชื่อ-สกุล, สายจดหน่วย, กฟฟ..."
              className="w-full rounded-full bg-slate-50 border border-slate-200 pl-9 pr-4 py-2 text-xs focus:bg-white focus:outline-none focus:border-violet-500"
            />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 tabular-nums">
              พบ <strong>{formatInt(filtered.length)}</strong> ราย (เรียงจากยอดค้างสูงสุด)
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
                <th className="py-3 px-3 text-left font-semibold">กฟฟ. / สาย</th>
                <th className="py-3 px-3 text-left font-semibold">CA / ชื่อผู้ใช้ไฟฟ้า</th>
                <th className="py-3 px-3 text-left font-semibold">คลาสบัญชี</th>
                <th className="py-3 px-3 text-center font-semibold">จำนวนบิล</th>
                <th className="py-3 px-3 text-right font-semibold">ยอดค้างชำระ (฿)</th>
                <th className="py-3 px-3 text-center font-semibold">อายุหนี้สูงสุด</th>
                <th className="py-3 px-3 text-center font-semibold">หมายเหตุ</th>
                <th className="py-3 px-3 text-left font-semibold">ผลการติดตามล่าสุด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 bg-white/80">
              {paged.map((c) => (
                <tr key={c.ca} className="hover:bg-violet-50/50 transition-colors">
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="font-semibold text-slate-800">{c.officeName}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{c.route || c.officeCode}</div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-slate-900">{c.customerName}</div>
                    <div className="text-[10px] text-slate-500 font-mono">CA: {c.ca} • อัตรา {c.rateType}</div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        c.acctClass.includes('ราชการ')
                          ? 'bg-sky-100 text-sky-800'
                          : c.acctClass.includes('รายใหญ่')
                            ? 'bg-violet-100 text-violet-800'
                            : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {c.acctClass}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center tabular-nums font-semibold text-slate-700">
                    {c.billCount}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-bold text-slate-900 whitespace-nowrap">
                    {formatTHB(c.overdueAmount)}
                  </td>
                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        c.maxDaysOverdue > 365
                          ? 'bg-rose-100 text-rose-700'
                          : c.maxDaysOverdue > 90
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {formatInt(c.maxDaysOverdue)} วัน ({c.agingBucket})
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center whitespace-nowrap space-x-1">
                    {c.dunningLocked && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-slate-800 text-white text-[10px] font-semibold">
                        <Lock className="w-2.5 h-2.5" /> ล็อค
                      </span>
                    )}
                    {c.hasInstallment && (
                      <span className="inline-flex px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[10px] font-semibold">
                        ผ่อนชำระ
                      </span>
                    )}
                    {!c.dunningLocked && !c.hasInstallment && <span className="text-slate-300">-</span>}
                  </td>
                  <td className="py-2.5 px-3">
                    <FollowupCellButton
                      latestNote={latestNoteMap.get(`R030:${c.ca}`)}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenFollowup({
                          recordKey: `R030:${c.ca}`,
                          reportType: 'ZCANR030',
                          category: 'electricity',
                          ca: c.ca,
                          customerName: c.customerName,
                          officeCode: c.officeCode,
                          officeName: c.officeName,
                          amount: c.overdueAmount,
                          subLabel: c.acctClass,
                        });
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
          <span className="tabular-nums">
            หน้า {page} จาก {totalPages} (แสดง {paged.length} จาก {formatInt(filtered.length)} ราย)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-full border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
            >
              ก่อนหน้า
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-full border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
            >
              ถัดไป
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
