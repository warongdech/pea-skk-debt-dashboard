import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  PlugZap,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { MainOfficeCode, Zcair019Record } from '../types/debt';
import type { FollowupNote, FollowupTarget } from '../types/followup';
import { OFFICE_MAP } from '../types/debt';
import { formatInt, formatTHB } from '../utils/format';
import { exportRowsToExcel } from '../utils/exportExcel';
import { AnimatedNumber } from './AnimatedNumber';
import { FollowupCellButton } from './FollowupCellButton';
import { PaginationBar } from './PaginationBar';

interface Zcair019ViewProps {
  records: Zcair019Record[];
  reportDate: string;
  initialPreset?: string;
  selectedMainOffice: 'ALL' | MainOfficeCode;
  onSelectMainOffice: (code: 'ALL' | MainOfficeCode) => void;
  onBack: () => void;
  latestNoteMap: Map<string, FollowupNote>;
  onOpenFollowup: (target: FollowupTarget) => void;
}

type SortKey = 'officeName' | 'customerName' | 'daysDisconnected' | 'depositAmount' | 'debtTotal' | 'netBalance';

export function Zcair019View({
  records,
  reportDate,
  initialPreset,
  selectedMainOffice,
  onSelectMainOffice,
  onBack,
  latestNoteMap,
  onOpenFollowup,
}: Zcair019ViewProps) {
  const [subOffice, setSubOffice] = useState('ALL');
  const [groupFilter, setGroupFilter] = useState<
    'ALL' | 'eligible30' | 'waiting30' | 'ready_full_offset' | 'no_deposit'
  >('ALL');
  const [wmsFilter, setWmsFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('daysDisconnected');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  useEffect(() => {
    if (initialPreset === 'eligible30') setGroupFilter('eligible30');
    else if (initialPreset === 'ready_full_offset') setGroupFilter('ready_full_offset');
    setPage(1);
  }, [initialPreset]);

  useEffect(() => {
    setSubOffice('ALL');
    setPage(1);
  }, [selectedMainOffice]);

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = records.filter((r) => {
      // เฉพาะเอกชนเท่านั้นที่สามารถโอนหักเงินประกันได้
      if (r.acctClass.includes('ราชการ') || r.acctClass.includes('รัฐวิสาหกิจ')) return false;
      if (selectedMainOffice !== 'ALL' && r.mainCode !== selectedMainOffice) return false;
      if (subOffice !== 'ALL' && r.officeCode !== subOffice) return false;
      if (wmsFilter !== 'ALL' && r.wmsStatus !== wmsFilter) return false;
      if (groupFilter === 'eligible30' && !(r.daysDisconnected >= 30 && r.depositAmount > 0)) return false;
      if (groupFilter === 'waiting30' && !(r.daysDisconnected < 30 && r.depositAmount > 0)) return false;
      if (groupFilter === 'ready_full_offset' && r.actionGroup !== 'ready_full_offset') return false;
      if (groupFilter === 'no_deposit' && r.actionGroup !== 'no_deposit') return false;
      if (q) {
        const hay = `${r.ca} ${r.contractNo} ${r.customerName} ${r.route} ${r.depositNo}`.toLowerCase();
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
  }, [records, selectedMainOffice, subOffice, wmsFilter, groupFilter, search, sortKey, sortDir]);

  const stats = useMemo(() => {
    const debtTotal = filtered.reduce((s, r) => s + r.debtTotal, 0);
    const depositTotal = filtered.reduce((s, r) => s + r.depositAmount, 0);
    const eligible30 = filtered.filter((r) => r.daysDisconnected >= 30 && r.depositAmount > 0);
    const waiting30 = filtered.filter((r) => r.daysDisconnected < 30 && r.depositAmount > 0);
    return {
      debtTotal,
      depositTotal,
      eligible30Count: eligible30.length,
      eligible30Dep: eligible30.reduce((s, r) => s + r.depositAmount, 0),
      waiting30Count: waiting30.length,
      waiting30Dep: waiting30.reduce((s, r) => s + r.depositAmount, 0),
    };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleExport = () => {
    exportRowsToExcel(
      filtered.map((r) => ({
        'กลุ่ม กฟฟ.': r.mainCode,
        'รหัสสาขา กฟฟ.': r.officeCode,
        'ชื่อสาขา กฟฟ.': r.officeName,
        'สายจดหน่วย': r.route,
        'CA': r.ca,
        'เลขที่สัญญา': r.contractNo,
        'ชื่อผู้ใช้ไฟฟ้า': r.customerName,
        'สถานะงดจ่ายไฟ-WMS': r.wmsStatus,
        'วันที่งดจ่ายไฟ': r.wmsDate,
        'สถานะมิเตอร์-DM': r.dmStatus,
        'ปลดสายมาแล้ว (วัน)': r.daysDisconnected,
        'เกณฑ์ 30 วันโอนหัก':
          r.depositAmount <= 0
            ? 'ไม่มีเงินประกัน'
            : r.daysDisconnected >= 30
              ? 'ครบ 30 วัน (ดำเนินการโอนหักได้)'
              : `รอครบ 30 วัน (เหลืออีก ${30 - r.daysDisconnected} วัน)`,
        'เงินประกัน (บาท)': r.depositAmount,
        'หนี้คงค้างรวมภาษี (บาท)': r.debtTotal,
        'คงเหลือสุทธิ (บาท)': r.netBalance,
      })),
      'ZCAIR019_DepositOffset',
      `ZCAIR019_DepositOffset_${reportDate}.xlsx`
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
            value={wmsFilter}
            onChange={(e) => {
              setWmsFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-full bg-white border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">ทุกสถานะ WMS</option>
            <option value="ปลดสาย">ปลดสาย</option>
            <option value="ถอดมิเตอร์">ถอดมิเตอร์</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-slate-100/90 p-1 rounded-full">
          {(
            [
              { id: 'ALL', label: 'ทั้งหมด' },
              { id: 'eligible30', label: 'ครบ 30 วันพร้อมโอนหัก' },
              { id: 'waiting30', label: 'รอครบ 30 วัน (<30 วัน)' },
              { id: 'ready_full_offset', label: 'เงินประกันคุ้มหนี้' },
              { id: 'no_deposit', label: 'ไม่มีเงินประกัน' },
            ] as const
          ).map((seg) => (
            <button
              key={seg.id}
              type="button"
              onClick={() => {
                setGroupFilter(seg.id);
                setPage(1);
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                groupFilter === seg.id
                  ? 'bg-violet-800 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {seg.label}
            </button>
          ))}
        </div>
      </div>

      {/* COHESIVE GRADIENT KPI CARDS (30-DAY RULE) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-violet-900 to-violet-700 shadow-md">
          <div className="flex items-center justify-between text-violet-200 text-xs font-semibold">
            <span>ครบ 30 วันพร้อมโอนหัก (≥30 วัน)</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            <AnimatedNumber value={stats.eligible30Count} format="int" suffix=" ราย" />
          </div>
          <div className="mt-1 text-xs text-violet-200 tabular-nums">
            เงินประกัน ฿{formatTHB(stats.eligible30Dep)} (ดำเนินการได้เลย)
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-indigo-900 to-indigo-700 shadow-md">
          <div className="flex items-center justify-between text-indigo-200 text-xs font-semibold">
            <span>รอครบเกณฑ์ 30 วัน (&lt;30 วัน)</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            <AnimatedNumber value={stats.waiting30Count} format="int" suffix=" ราย" />
          </div>
          <div className="mt-1 text-xs text-indigo-200 tabular-nums">
            เงินประกัน ฿{formatTHB(stats.waiting30Dep)}
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-slate-900 to-slate-700 shadow-md">
          <div className="flex items-center justify-between text-slate-300 text-xs font-semibold">
            <span>หนี้คงค้างรวมภาษี (กลุ่มปลดสาย)</span>
            <PlugZap className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            <AnimatedNumber value={stats.debtTotal} format="thb" prefix="฿" />
          </div>
          <div className="mt-1 text-xs text-slate-300 tabular-nums">
            ทั้งหมด {formatInt(filtered.length)} ราย
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-purple-900 to-purple-700 shadow-md">
          <div className="flex items-center justify-between text-purple-200 text-xs font-semibold">
            <span>เงินประกันสะสมทั้งหมด</span>
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            <AnimatedNumber value={stats.depositTotal} format="thb" prefix="฿" />
          </div>
          <div className="mt-1 text-xs text-purple-200 tabular-nums">
            ส่วนต่างสุทธิ ฿{formatTHB(stats.debtTotal - stats.depositTotal)}
          </div>
        </div>
      </div>

      {/* SORTABLE TABLE */}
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
              placeholder="ค้นหา CA, ชื่อผู้ใช้ไฟฟ้า, สายจดหน่วย, เลขที่เงินประกัน..."
              className="w-full rounded-full bg-slate-50 border border-slate-200 pl-9 pr-4 py-2 text-xs focus:bg-white focus:outline-none focus:border-violet-500"
            />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 tabular-nums">
              พบ <strong>{formatInt(filtered.length)}</strong> ราย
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
                <th rowSpan={2} className="py-3 px-2.5 w-8" />
                <th rowSpan={2} className="py-3 px-3 text-left font-semibold border-r border-slate-700/80">
                  <button type="button" onClick={() => toggleSort('officeName')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    สาขา กฟฟ. <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th colSpan={2} className="py-2 px-3 text-center font-semibold border-r border-slate-700/80 bg-violet-950/60">
                  ข้อมูลผู้ใช้ไฟฟ้าและระยะเวลาปลดสาย
                </th>
                <th colSpan={3} className="py-2 px-3 text-center font-semibold border-r border-slate-700/80 bg-slate-800">
                  การหักกลบเงินประกัน (฿)
                </th>
                <th rowSpan={2} className="py-3 px-3 text-center font-semibold border-r border-slate-700/80">เกณฑ์ 30 วันโอนหัก</th>
                <th rowSpan={2} className="py-3 px-3 text-left font-semibold">ผลการติดตามล่าสุด</th>
              </tr>
              <tr className="bg-slate-800 text-slate-200 text-[11px]">
                <th className="py-2 px-3 text-left font-medium">
                  <button type="button" onClick={() => toggleSort('customerName')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    CA / ชื่อผู้ใช้ไฟ <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2 px-3 text-center font-medium border-r border-slate-700/80">
                  <button type="button" onClick={() => toggleSort('daysDisconnected')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    WMS / DM / วันปลดสาย <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2 px-3 text-right font-medium">
                  <button type="button" onClick={() => toggleSort('depositAmount')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    เงินประกัน <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2 px-3 text-right font-medium">
                  <button type="button" onClick={() => toggleSort('debtTotal')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    หนี้คงค้าง <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2 px-3 text-right font-medium border-r border-slate-700/80">
                  <button type="button" onClick={() => toggleSort('netBalance')} className="inline-flex items-center gap-1 hover:text-violet-300 cursor-pointer">
                    คงเหลือสุทธิ <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 bg-white/80">
              {paged.map((r) => {
                const isOpen = expandedId === r.id;
                const isEligible30 = r.daysDisconnected >= 30 && r.depositAmount > 0;
                const isWaiting30 = r.daysDisconnected < 30 && r.depositAmount > 0;
                return (
                  <Fragment key={r.id}>
                    <tr
                      onClick={() => setExpandedId(isOpen ? null : r.id)}
                      className="hover:bg-violet-50/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-2.5 text-slate-400">
                        {r.bills.length > 0 ? (
                          isOpen ? <ChevronDown className="w-4 h-4 text-violet-700" /> : <ChevronRight className="w-4 h-4" />
                        ) : null}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{r.officeName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{r.route || r.officeCode}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{r.customerName}</div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          CA: {r.ca} • {r.contractClass} ({r.meterSize})
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">{r.wmsStatus}</span>
                          <span className={`px-2 py-0.5 rounded font-semibold text-[10px] ${r.dmStatus === 'ติดตั้ง' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>
                            DM: {r.dmStatus}
                          </span>
                        </div>
                        <div className={`mt-1 text-[11px] font-semibold tabular-nums ${r.daysDisconnected >= 30 ? 'text-violet-800' : 'text-slate-500'}`}>
                          {formatInt(r.daysDisconnected)} วัน ({r.wmsDate})
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-semibold text-slate-800 whitespace-nowrap">
                        {r.depositAmount > 0 ? formatTHB(r.depositAmount) : '-'}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        {formatTHB(r.debtTotal)}
                        <div className="text-[10px] font-normal text-slate-400">{r.billCount} บิล</div>
                      </td>
                      <td className={`py-3 px-3 text-right tabular-nums font-bold whitespace-nowrap ${r.netBalance <= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {formatTHB(r.netBalance)}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {isEligible30 ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-900 text-[10px] font-bold">
                            ครบ 30 วัน (พร้อมโอนหัก)
                          </span>
                        ) : isWaiting30 ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold">
                            รออีก {30 - r.daysDisconnected} วัน
                          </span>
                        ) : (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-semibold">
                            ไม่มีเงินประกัน
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <FollowupCellButton
                          latestNote={latestNoteMap.get(`I019:${r.ca}`)}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenFollowup({
                              recordKey: `I019:${r.ca}`,
                              reportType: 'ZCAIR019',
                              category: 'electricity',
                              ca: r.ca,
                              customerName: r.customerName,
                              officeCode: r.officeCode,
                              officeName: r.officeName,
                              amount: r.debtTotal,
                              subLabel: `${r.wmsStatus} (${r.daysDisconnected} วัน)`,
                            });
                          }}
                        />
                      </td>
                    </tr>
                    {isOpen && r.bills.length > 0 && (
                      <tr className="bg-slate-50/90">
                        <td colSpan={9} className="p-4">
                          <div className="rounded-2xl border border-slate-200 bg-white p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
                              <div className="font-bold text-slate-800">
                                รายละเอียดบิลคงค้าง ({r.bills.length} บิล) • สัญญา {r.contractNo}
                              </div>
                              {r.depositNo && (
                                <div className="text-violet-800 font-semibold">
                                  หลักประกันเลขที่ {r.depositNo} ({r.depositType} • {r.depositStatus})
                                </div>
                              )}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                              {r.bills.map((b, idx) => (
                                <div key={`${r.id}-b-${idx}`} className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-xs">
                                  <div className="flex items-center justify-between font-semibold text-slate-800">
                                    <span>{b.itemType || 'ค่าไฟฟ้า'}</span>
                                    <span className="tabular-nums">฿{formatTHB(b.totalAmount)}</span>
                                  </div>
                                  <div className="mt-1 text-[10px] text-slate-500 font-mono">
                                    วันที่ {b.docDate} • {b.docNo}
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
          unitLabel="ราย"
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}
