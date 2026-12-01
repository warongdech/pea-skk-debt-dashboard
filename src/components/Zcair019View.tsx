import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  PlugZap,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { MainOfficeCode, Zcair019Record } from '../types/debt';
import type { FollowupNote, FollowupTarget } from '../types/followup';
import { OFFICE_MAP } from '../types/debt';
import { formatInt, formatTHB } from '../utils/format';
import { exportRowsToExcel } from '../utils/exportExcel';
import { FollowupCellButton } from './FollowupCellButton';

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
    'ALL' | 'ready_full_offset' | 'partial_offset' | 'no_deposit' | 'over60'
  >('ALL');
  const [wmsFilter, setWmsFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  useEffect(() => {
    if (initialPreset === 'ready_full_offset') setGroupFilter('ready_full_offset');
    else if (initialPreset === 'over60') setGroupFilter('over60');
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records
      .filter((r) => {
        if (selectedMainOffice !== 'ALL' && r.mainCode !== selectedMainOffice) return false;
        if (subOffice !== 'ALL' && r.officeCode !== subOffice) return false;
        if (wmsFilter !== 'ALL' && r.wmsStatus !== wmsFilter) return false;
        if (groupFilter === 'over60' && r.daysDisconnected <= 60) return false;
        if (
          groupFilter !== 'ALL' &&
          groupFilter !== 'over60' &&
          r.actionGroup !== groupFilter
        ) {
          return false;
        }
        if (q) {
          const hay = `${r.ca} ${r.contractNo} ${r.customerName} ${r.route} ${r.depositNo}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.debtTotal - a.debtTotal);
  }, [records, selectedMainOffice, subOffice, wmsFilter, groupFilter, search]);

  const stats = useMemo(() => {
    const debtTotal = filtered.reduce((s, r) => s + r.debtTotal, 0);
    const depositTotal = filtered.reduce((s, r) => s + r.depositAmount, 0);
    const readyFull = filtered.filter((r) => r.actionGroup === 'ready_full_offset');
    const over60 = filtered.filter((r) => r.daysDisconnected > 60);
    return {
      debtTotal,
      depositTotal,
      netTotal: debtTotal - depositTotal,
      readyFullCount: readyFull.length,
      readyFullDebt: readyFull.reduce((s, r) => s + r.debtTotal, 0),
      over60Count: over60.length,
    };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const handleExport = () => {
    exportRowsToExcel(
      filtered.map((r) => ({
        'กลุ่ม กฟฟ.': r.mainCode,
        'รหัส กฟฟ.': r.officeCode,
        'ชื่อ กฟฟ.': r.officeName,
        'สายจดหน่วย': r.route,
        'CA': r.ca,
        'เลขที่สัญญา': r.contractNo,
        'ชื่อผู้ใช้ไฟฟ้า': r.customerName,
        'คลาสสัญญา': r.contractClass,
        'ขนาดมิเตอร์': r.meterSize,
        'สถานะงดจ่ายไฟ-WMS': r.wmsStatus,
        'วันที่งดจ่ายไฟ': r.wmsDate,
        'สถานะมิเตอร์-DM': r.dmStatus,
        'จำนวนวันที่เกิน': r.daysDisconnected,
        'เลขที่เงินประกัน': r.depositNo,
        'เงินประกัน (บาท)': r.depositAmount,
        'หนี้คงค้างรวมภาษี (บาท)': r.debtTotal,
        'คงเหลือสุทธิ (บาท)': r.netBalance,
        'กลุ่มดำเนินการ':
          r.actionGroup === 'ready_full_offset'
            ? 'พร้อมโอนหักปิดบัญชี'
            : r.actionGroup === 'partial_offset'
              ? 'หักได้บางส่วน'
              : 'ไม่มีเงินประกัน',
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
              { id: 'ready_full_offset', label: 'พร้อมหักปิดบัญชี' },
              { id: 'partial_offset', label: 'หักได้บางส่วน' },
              { id: 'no_deposit', label: 'ไม่มีเงินประกัน' },
              { id: 'over60', label: 'ปลดสาย >60 วัน' },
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
                  ? 'bg-teal-600 text-white shadow-xs'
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
        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-teal-600 to-emerald-600 shadow-md">
          <div className="flex items-center justify-between text-teal-100 text-xs font-semibold">
            <span>เงินประกันพร้อมโอนหักหนี้</span>
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums">฿{formatTHB(stats.depositTotal)}</div>
          <div className="mt-1 text-xs text-teal-100 tabular-nums">
            จากทั้งหมด {formatInt(filtered.length)} ราย
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-violet-700 to-purple-600 shadow-md">
          <div className="flex items-center justify-between text-violet-100 text-xs font-semibold">
            <span>หนี้คงค้างรวมภาษี (กลุ่มปลดสาย)</span>
            <PlugZap className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums">฿{formatTHB(stats.debtTotal)}</div>
          <div className="mt-1 text-xs text-violet-100 tabular-nums">
            ส่วนต่างสุทธิ ฿{formatTHB(stats.netTotal)}
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-sky-600 to-blue-600 shadow-md">
          <div className="flex items-center justify-between text-sky-100 text-xs font-semibold">
            <span>พร้อมโอนหักปิดบัญชีทันที (Net ≤ 0)</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums">{formatInt(stats.readyFullCount)} ราย</div>
          <div className="mt-1 text-xs text-sky-100 tabular-nums">
            ล้างหนี้ได้ทันที ฿{formatTHB(stats.readyFullDebt)}
          </div>
        </div>

        <div className="rounded-2xl p-5 text-white bg-gradient-to-br from-rose-600 to-pink-600 shadow-md">
          <div className="flex items-center justify-between text-rose-100 text-xs font-semibold">
            <span>ปลดสายค้างเกิน 60 วัน</span>
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums">{formatInt(stats.over60Count)} ราย</div>
          <div className="mt-1 text-xs text-rose-100">เร่งตรวจสอบถอดมิเตอร์และตัดบัญชี</div>
        </div>
      </div>

      {/* GROUPED-HEADER TABLE */}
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
              className="w-full rounded-full bg-slate-50 border border-slate-200 pl-9 pr-4 py-2 text-xs focus:bg-white focus:outline-none focus:border-teal-500"
            />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 tabular-nums">
              พบ <strong>{formatInt(filtered.length)}</strong> ราย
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
                <th rowSpan={2} className="py-3 px-2.5 w-8" />
                <th rowSpan={2} className="py-3 px-3 text-left font-semibold border-r border-slate-700/80">กฟฟ. / สาย</th>
                <th colSpan={2} className="py-2 px-3 text-center font-semibold border-r border-slate-700/80 bg-violet-950/60">
                  ข้อมูลผู้ใช้ไฟฟ้าและมิเตอร์
                </th>
                <th colSpan={3} className="py-2 px-3 text-center font-semibold border-r border-slate-700/80 bg-teal-950/50">
                  การหักกลบเงินประกัน (฿)
                </th>
                <th rowSpan={2} className="py-3 px-3 text-center font-semibold border-r border-slate-700/80">แนวทางดำเนินการ</th>
                <th rowSpan={2} className="py-3 px-3 text-left font-semibold">ผลการติดตามล่าสุด</th>
              </tr>
              <tr className="bg-slate-800 text-slate-200 text-[11px]">
                <th className="py-2 px-3 text-left font-medium">CA / ชื่อผู้ใช้ไฟ</th>
                <th className="py-2 px-3 text-center font-medium border-r border-slate-700/80">WMS / DM / เกินกำหนด</th>
                <th className="py-2 px-3 text-right font-medium">เงินประกัน</th>
                <th className="py-2 px-3 text-right font-medium">หนี้คงค้าง</th>
                <th className="py-2 px-3 text-right font-medium border-r border-slate-700/80">คงเหลือสุทธิ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 bg-white/80">
              {paged.map((r) => {
                const isOpen = expandedId === r.id;
                return (
                  <Fragment key={r.id}>
                    <tr
                      onClick={() => setExpandedId(isOpen ? null : r.id)}
                      className="hover:bg-teal-50/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-2.5 text-slate-400">
                        {r.bills.length > 0 ? (
                          isOpen ? (
                            <ChevronDown className="w-4 h-4 text-teal-600" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )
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
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                            {r.wmsStatus}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-semibold text-[10px] ${
                              r.dmStatus === 'ติดตั้ง'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            DM: {r.dmStatus}
                          </span>
                        </div>
                        <div
                          className={`mt-1 text-[11px] font-semibold tabular-nums ${
                            r.daysDisconnected > 90
                              ? 'text-rose-600'
                              : r.daysDisconnected > 60
                                ? 'text-amber-700'
                                : 'text-slate-500'
                          }`}
                        >
                          เกิน {formatInt(r.daysDisconnected)} วัน ({r.wmsDate})
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-semibold text-teal-700 whitespace-nowrap">
                        {r.depositAmount > 0 ? formatTHB(r.depositAmount) : '-'}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        {formatTHB(r.debtTotal)}
                        <div className="text-[10px] font-normal text-slate-400">{r.billCount} บิล</div>
                      </td>
                      <td
                        className={`py-3 px-3 text-right tabular-nums font-bold whitespace-nowrap ${
                          r.netBalance <= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatTHB(r.netBalance)}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {r.actionGroup === 'ready_full_offset' ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-semibold">
                            โอนหักปิดบัญชีได้ทันที
                          </span>
                        ) : r.actionGroup === 'partial_offset' ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[10px] font-semibold">
                            โอนหักได้บางส่วน
                          </span>
                        ) : (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-semibold">
                            ไม่มีเงินประกัน (เร่งติดตาม)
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
                              subLabel: `${r.wmsStatus} / DM: ${r.dmStatus}`,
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
                                <div className="text-teal-700 font-semibold">
                                  หลักประกันเลขที่ {r.depositNo} ({r.depositType} • {r.depositStatus})
                                </div>
                              )}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                              {r.bills.map((b, idx) => (
                                <div
                                  key={`${r.id}-b-${idx}`}
                                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-xs"
                                >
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

        <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
          <span className="tabular-nums">
            หน้า {page} จาก {totalPages} (แสดง {paged.length} จาก {formatInt(filtered.length)} ราย)
          </span>
          <div className="flex items-center gap-2">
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
