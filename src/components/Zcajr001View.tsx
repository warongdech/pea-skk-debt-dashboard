import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  FileCheck2,
  Search,
} from 'lucide-react';
import type { MainOfficeCode, Zcajr001Plan } from '../types/debt';
import type { FollowupNote, FollowupTarget } from '../types/followup';
import { OFFICE_MAP } from '../types/debt';
import { formatInt, formatTHB } from '../utils/format';
import { exportRowsToExcel } from '../utils/exportExcel';
import { AnimatedNumber } from './AnimatedNumber';
import { FollowupCellButton } from './FollowupCellButton';
import { PaginationBar } from './PaginationBar';

interface Zcajr001ViewProps {
  plans: Zcajr001Plan[];
  reportDate: string;
  initialPreset?: string;
  selectedMainOffice: 'ALL' | MainOfficeCode;
  onSelectMainOffice: (code: 'ALL' | MainOfficeCode) => void;
  onBack: () => void;
  latestNoteMap: Map<string, FollowupNote>;
  onOpenFollowup: (target: FollowupTarget) => void;
}

export function Zcajr001View({
  plans,
  reportDate,
  initialPreset,
  selectedMainOffice,
  onSelectMainOffice,
  onBack,
  latestNoteMap,
  onOpenFollowup,
}: Zcajr001ViewProps) {
  const [subOffice, setSubOffice] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'overdue' | 'due30' | 'future'>('ALL');
  const [itemTypeFilter, setItemTypeFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<'officeName' | 'customerName' | 'remainingAmount' | 'overdueAmount'>('overdueAmount');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [expandedPlan, setExpandedPlan] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const toggleSort = (key: 'officeName' | 'customerName' | 'remainingAmount' | 'overdueAmount') => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'officeName' || key === 'customerName' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  useEffect(() => {
    if (initialPreset === 'overdue') setStatusFilter('overdue');
    else if (initialPreset === 'due30') setStatusFilter('due30');
    setPage(1);
  }, [initialPreset]);

  useEffect(() => {
    setSubOffice('ALL');
    setPage(1);
  }, [selectedMainOffice]);

  const itemTypes = useMemo(() => {
    return Array.from(new Set(plans.map((p) => p.itemType).filter(Boolean))).sort();
  }, [plans]);

  const officeOptions = useMemo(
    () =>
      Object.values(OFFICE_MAP).filter(
        (o) => selectedMainOffice === 'ALL' || o.mainCode === selectedMainOffice
      ),
    [selectedMainOffice]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plans.filter((p) => {
      if (selectedMainOffice !== 'ALL' && p.mainCode !== selectedMainOffice) return false;
      if (subOffice !== 'ALL' && p.officeCode !== subOffice) return false;
      if (statusFilter !== 'ALL' && p.planStatus !== statusFilter) return false;
      if (itemTypeFilter !== 'ALL' && p.itemType !== itemTypeFilter) return false;
      if (q) {
        const hay = `${p.ca} ${p.customerName} ${p.planDoc} ${p.invoiceNo} ${p.itemType} ${p.createdBy}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      const mult = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'officeName') return a.officeName.localeCompare(b.officeName, 'th') * mult;
      if (sortKey === 'customerName') return a.customerName.localeCompare(b.customerName, 'th') * mult;
      return ((a[sortKey] as number) - (b[sortKey] as number)) * mult;
    });
  }, [plans, selectedMainOffice, subOffice, statusFilter, itemTypeFilter, search, sortKey, sortDir]);

  const stats = useMemo(() => {
    const totalRemaining = filtered.reduce((s, p) => s + p.remainingAmount, 0);
    const overduePlans = filtered.filter((p) => p.planStatus === 'overdue');
    const overdueAmt = filtered.reduce((s, p) => s + p.overdueAmount, 0);
    const due30Amt = filtered.reduce((s, p) => s + p.due30Amount, 0);
    const totalUnpaidInst = filtered.reduce((s, p) => s + p.totalUnpaidCount, 0);
    return {
      totalRemaining,
      overduePlanCount: overduePlans.length,
      overdueAmt,
      due30Amt,
      totalUnpaidInst,
    };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleExport = () => {
    exportRowsToExcel(
      filtered.map((p) => ({
        'กลุ่ม กฟฟ.': p.mainCode,
        'รหัส กฟฟ.': p.officeCode,
        'ชื่อ กฟฟ.': p.officeName,
        'เลขที่แผนผ่อนชำระ': p.planDoc,
        'CA': p.ca,
        'ชื่อผู้ใช้ไฟฟ้า': p.customerName,
        'ประเภทรายการ': p.itemType,
        'ยอดหนี้ตั้งต้น (บาท)': p.originalAmount,
        'ยอดผ่อนคงเหลือ (บาท)': p.remainingAmount,
        'ยอดเลยกำหนดชำระ (บาท)': p.overdueAmount,
        'จำนวนงวดเลยกำหนด': p.overdueCount,
        'จำนวนงวดค้างทั้งหมด': p.totalUnpaidCount,
        'เกินกำหนดสูงสุด (วัน)': p.maxDaysOverdue > 0 ? p.maxDaysOverdue : 0,
        'ผู้สร้างแผน': p.createdBy,
        'สถานะแผน': p.planStatus === 'overdue' ? 'เลยกำหนดชำระ' : p.planStatus === 'due30' ? 'ครบกำหนดใน 30 วัน' : 'ปกติ (งวดอนาคต)',
      })),
      'ZCAJR001_Installments',
      `ZCAJR001_Installments_${reportDate}.xlsx`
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
            กลับภาพรวม
          </button>

          <select
            value={selectedMainOffice}
            onChange={(e) => onSelectMainOffice(e.target.value as 'ALL' | MainOfficeCode)}
            className="rounded-full bg-white border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">ทุก กฟฟ. (D051–D053)</option>
            <option value="D051">D051 กฟจ.สกลนคร (6 สาขา)</option>
            <option value="D052">D052 กฟอ.อากาศอำนวย (1 สาขา)</option>
            <option value="D053">D053 กฟอ.พรรณานิคม (2 สาขา)</option>
          </select>

          <select
            value={subOffice}
            onChange={(e) => {
              setSubOffice(e.target.value);
              setPage(1);
            }}
            className="rounded-full bg-white border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">ทุกสาขาในกลุ่ม</option>
            {officeOptions.map((o) => (
              <option key={o.code} value={o.code}>
                {o.code} {o.name}
              </option>
            ))}
          </select>

          <select
            value={itemTypeFilter}
            onChange={(e) => {
              setItemTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-full bg-white border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">ทุกประเภทรายการ</option>
            {itemTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-slate-100/90 p-1 rounded-full">
          {(
            [
              { id: 'ALL', label: 'ทั้งหมด' },
              { id: 'overdue', label: 'เลยกำหนดชำระ' },
              { id: 'due30', label: 'ครบกำหนด ≤30 วัน' },
              { id: 'future', label: 'งวดอนาคต' },
            ] as const
          ).map((seg) => (
            <button
              key={seg.id}
              type="button"
              onClick={() => {
                setStatusFilter(seg.id);
                setPage(1);
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                statusFilter === seg.id
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {seg.label}
            </button>
          ))}
        </div>
      </div>

      {/* COHESIVE GRADIENT KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-violet-900 to-violet-700 shadow-md">
          <div className="flex items-center justify-between text-violet-200 text-xs font-semibold">
            <span>ยอดผ่อนชำระเลยกำหนดแล้ว</span>
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            <AnimatedNumber value={stats.overdueAmt} format="thb" prefix="฿" />
          </div>
          <div className="mt-1 text-xs text-violet-200 tabular-nums">
            {formatInt(stats.overduePlanCount)} แผนผ่อนที่ต้องเร่งติดตาม
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-indigo-900 to-indigo-700 shadow-md">
          <div className="flex items-center justify-between text-indigo-200 text-xs font-semibold">
            <span>ใกล้ครบกำหนดภายใน 30 วัน</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            <AnimatedNumber value={stats.due30Amt} format="thb" prefix="฿" />
          </div>
          <div className="mt-1 text-xs text-indigo-200">แนะนำแจ้งเตือนลูกหนี้ล่วงหน้า</div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-slate-900 to-slate-700 shadow-md">
          <div className="flex items-center justify-between text-slate-300 text-xs font-semibold">
            <span>ยอดผ่อนคงเหลือทั้งหมด</span>
            <CalendarClock className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            <AnimatedNumber value={stats.totalRemaining} format="thb" prefix="฿" />
          </div>
          <div className="mt-1 text-xs text-slate-300 tabular-nums">
            {formatInt(filtered.length)} แผน • {formatInt(stats.totalUnpaidInst)} งวดค้างชำระ
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-purple-900 to-purple-700 shadow-md">
          <div className="flex items-center justify-between text-purple-200 text-xs font-semibold">
            <span>อัตราแผนผ่อนปกติ (ไม่ค้างงวด)</span>
            <FileCheck2 className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            <AnimatedNumber
              value={filtered.length > 0 ? ((filtered.length - stats.overduePlanCount) / filtered.length) * 100 : 0}
              format="pct"
              decimals={1}
              suffix="%"
            />
          </div>
          <div className="mt-1 text-xs text-purple-200 tabular-nums">
            {formatInt(filtered.length - stats.overduePlanCount)} จาก {formatInt(filtered.length)} แผน
          </div>
        </div>
      </div>

      {/* INSTALLMENT PLANS TABLE WITH EXPANDABLE SCHEDULE */}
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
              placeholder="ค้นหา CA, ชื่อผู้ใช้ไฟ, เลขที่แผนผ่อน, ผู้สร้างแผน..."
              className="w-full rounded-full bg-slate-50 border border-slate-200 pl-9 pr-4 py-2 text-xs focus:bg-white focus:outline-none focus:border-rose-500"
            />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500">คลิกแถวเพื่อดูตารางงวดผ่อนชำระรายงวด</span>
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
                <th rowSpan={2} className="py-3 px-3 w-8" />
                <th rowSpan={2} className="py-3 px-3 text-left font-semibold border-r border-slate-700/80">
                  <button type="button" onClick={() => toggleSort('officeName')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    สาขา กฟฟ. <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th colSpan={2} className="py-2 px-3 text-center font-semibold border-r border-slate-700/80 bg-violet-950/60">
                  ข้อมูลแผนผ่อนชำระ (พ่วงเอกสารหนี้ตั้งต้น)
                </th>
                <th colSpan={3} className="py-2 px-3 text-center font-semibold border-r border-slate-700/80 bg-slate-800">
                  ยอดเงินและงวดคงค้าง (฿)
                </th>
                <th rowSpan={2} className="py-3 px-3 text-center font-semibold border-r border-slate-700/80">สถานะ</th>
                <th rowSpan={2} className="py-3 px-3 text-left font-semibold">ผลการติดตามล่าสุด</th>
              </tr>
              <tr className="bg-slate-800 text-slate-200 text-[11px]">
                <th className="py-2 px-3 text-left font-medium">
                  <button type="button" onClick={() => toggleSort('customerName')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    CA / ชื่อลูกหนี้ <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2 px-3 text-left font-medium border-r border-slate-700/80">เลขที่แผน / ประเภท / เอกสารตั้งต้น</th>
                <th className="py-2 px-3 text-right font-medium">
                  <button type="button" onClick={() => toggleSort('remainingAmount')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    คงเหลือรวม <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2 px-3 text-right font-medium">
                  <button type="button" onClick={() => toggleSort('overdueAmount')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    เลยกำหนด <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2 px-3 text-center font-medium border-r border-slate-700/80">งวดเลยกำหนด / ทั้งหมด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 bg-white/80">
              {paged.map((p) => {
                const isOpen = expandedPlan === p.planDoc;
                return (
                  <Fragment key={p.planDoc}>
                    <tr
                      onClick={() => setExpandedPlan(isOpen ? null : p.planDoc)}
                      className="hover:bg-rose-50/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-3 text-slate-400">
                        {isOpen ? <ChevronDown className="w-4 h-4 text-rose-600" /> : <ChevronRight className="w-4 h-4" />}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{p.officeName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{p.officeCode}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{p.customerName}</div>
                        <div className="text-[10px] text-slate-500 font-mono">CA: {p.ca}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-mono font-semibold text-violet-700">{p.planDoc}</div>
                        <div className="text-[11px] text-slate-600">{p.itemType} • โดย {p.createdBy || '-'}</div>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        {formatTHB(p.remainingAmount)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-bold text-rose-600 whitespace-nowrap">
                        {p.overdueAmount > 0 ? formatTHB(p.overdueAmount) : '-'}
                      </td>
                      <td className="py-3 px-3 text-center tabular-nums whitespace-nowrap">
                        <span className={p.overdueCount > 0 ? 'font-bold text-rose-600' : 'text-slate-600'}>
                          {p.overdueCount}
                        </span>{' '}
                        / {p.totalUnpaidCount} งวด
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {p.planStatus === 'overdue' ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-semibold">
                            เลยกำหนด ({formatInt(p.maxDaysOverdue)} วัน)
                          </span>
                        ) : p.planStatus === 'due30' ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-semibold">
                            ครบกำหนด ≤30 วัน
                          </span>
                        ) : (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-semibold">
                            ปกติ
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <FollowupCellButton
                          latestNote={latestNoteMap.get(`J001:${p.planDoc}`)}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenFollowup({
                              recordKey: `J001:${p.planDoc}`,
                              reportType: 'ZCAJR001',
                              category: p.category,
                              ca: p.ca,
                              customerName: p.customerName,
                              officeCode: p.officeCode,
                              officeName: p.officeName,
                              amount: p.remainingAmount,
                              subLabel: `แผน ${p.planDoc} (${p.itemType})`,
                            });
                          }}
                        />
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-slate-50/90">
                        <td colSpan={9} className="p-4">
                          <div className="rounded-2xl border border-slate-200 bg-white p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
                              <div className="font-bold text-slate-800">
                                ตารางงวดผ่อนชำระ • แผน {p.planDoc} (ยอดตั้งต้น ฿{formatTHB(p.originalAmount)})
                              </div>
                              <div className="text-slate-500 font-mono">
                                เอกสารตั้งต้น: {p.sourceDoc} | ใบแจ้งหนี้: {p.invoiceNo}
                              </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                              {p.installments.map((inst) => (
                                <div
                                  key={`${p.planDoc}-${inst.installmentNo}-${inst.dueDate}`}
                                  className={`rounded-xl p-2.5 border text-xs ${
                                    inst.status === 'overdue'
                                      ? 'bg-rose-50/70 border-rose-200'
                                      : inst.status === 'due30'
                                        ? 'bg-amber-50/70 border-amber-200'
                                        : 'bg-slate-50 border-slate-200'
                                  }`}
                                >
                                  <div className="flex items-center justify-between font-semibold">
                                    <span>งวดที่ {inst.installmentNo}</span>
                                    <span className="tabular-nums">฿{formatTHB(inst.amount)}</span>
                                  </div>
                                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                                    <span>ครบกำหนด {inst.dueDate}</span>
                                    {inst.status === 'overdue' && (
                                      <span className="text-rose-600 font-semibold">เกิน {inst.daysOverdue} วัน</span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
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
          unitLabel="แผน"
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}
