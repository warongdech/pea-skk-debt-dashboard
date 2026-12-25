import { useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Clock,
  Download,
  History,
  MessageSquare,
  Search,
  User,
} from 'lucide-react';
import type { DebtStore } from '../types/debt';
import type { FollowupNote, FollowupStatus, FollowupTarget } from '../types/followup';
import { FOLLOWUP_STATUSES } from '../types/followup';
import { exportRowsToExcel } from '../utils/exportExcel';
import { PaginationBar } from './PaginationBar';

interface FollowupHistoryViewProps {
  notes: FollowupNote[];
  store: DebtStore;
  onOpenFollowup: (target: FollowupTarget) => void;
}

function formatThaiDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function FollowupHistoryView({
  notes,
  store,
  onOpenFollowup,
}: FollowupHistoryViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | FollowupStatus>('ALL');
  const [presenceFilter, setPresenceFilter] = useState<'ALL' | 'ACTIVE' | 'CLEARED'>('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  // Build active CA set from current round to detect cleared/disappeared debts
  const activeCaSet = useMemo(() => {
    const set = new Set<string>();
    const addCa = (ca: unknown) => {
      const normalized = String(ca ?? '').trim();
      if (normalized) set.add(normalized);
    };
    for (const r of store.current.zcanr030Overdue) addCa(r.ca);
    for (const r of store.current.zcair019) addCa(r.ca);
    for (const r of store.current.zcanr054) addCa(r.ca);
    for (const p of store.current.zcajr001Plans) addCa(p.ca);
    return set;
  }, [store]);

  const sortedNotes = useMemo(
    () => [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [notes]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedNotes.filter((n) => {
      const isCleared = !activeCaSet.has(String(n.ca ?? '').trim());
      if (presenceFilter === 'ACTIVE' && isCleared) return false;
      if (presenceFilter === 'CLEARED' && !isCleared) return false;
      if (statusFilter !== 'ALL' && n.status !== statusFilter) return false;
      if (q) {
        const hay = `${n.ca} ${n.customerName} ${n.recordKey} ${n.officeName} ${n.note} ${n.employeeName} ${n.employeeId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sortedNotes, activeCaSet, presenceFilter, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const clearedCount = useMemo(
    () => notes.filter((n) => !activeCaSet.has(String(n.ca ?? '').trim())).length,
    [notes, activeCaSet]
  );

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <History className="w-6 h-6 text-violet-800" />
            ประวัติการติดตามหนี้ทั้งหมด
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            ค้นหาประวัติการติดตามย้อนหลังด้วย CA, เลขที่เอกสาร, ชื่อลูกค้า หรือผู้บันทึก (รวมรายการที่ชำระปิดจบและหายไปจากรอบปัจจุบันแล้ว)
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            exportRowsToExcel(
              filtered.map((n) => ({
                'วันเวลาบันทึก': formatThaiDateTime(n.createdAt),
                'สถานะหนี้ปัจจุบัน': activeCaSet.has(String(n.ca ?? '').trim()) ? 'ยังค้างในรอบปัจจุบัน' : 'หนี้ปิดจบ/หายไปแล้ว',
                'รายงาน': n.reportType,
                'อ้างอิง (Key/Doc)': n.recordKey,
                'CA': n.ca,
                'ชื่อลูกค้า': n.customerName,
                'สาขา กฟฟ.': n.officeName,
                'ผลการติดตาม': FOLLOWUP_STATUSES[n.status]?.label || n.status,
                'รายละเอียด': n.note,
                'วันนัดชำระ': n.promiseDate || '-',
                'ผู้บันทึก': `${n.employeeName} (${n.employeeId})`,
              })),
              'Followup_History',
              `PEA_SKK_Followup_History.xlsx`
            )
          }
          className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-semibold cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" /> ส่งออก Excel ({filtered.length})
        </button>
      </div>

      {/* Summary Gray Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-slate-100 border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4 text-slate-500" /> บันทึกติดตามทั้งหมด
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
            {notes.length.toLocaleString('th-TH')} <span className="text-xs font-semibold text-slate-500">รายการ</span>
          </div>
        </div>
        <div className="rounded-2xl bg-slate-100 border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-amber-600" /> ยังค้างชำระในรอบปัจจุบัน
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
            {(notes.length - clearedCount).toLocaleString('th-TH')} <span className="text-xs font-semibold text-slate-500">รายการ</span>
          </div>
        </div>
        <div className="rounded-2xl bg-slate-100 border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
            <Archive className="w-4 h-4 text-emerald-700" /> หนี้หายไป/ปิดจบแล้ว (ย้อนหลัง)
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-emerald-700 tabular-nums">
            {clearedCount.toLocaleString('th-TH')} <span className="text-xs font-semibold text-slate-500">รายการ</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-card rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="ค้นหา CA, ชื่อลูกค้า, เลขที่เอกสาร, ข้อความ หรือผู้บันทึก..."
            className="w-full rounded-full border border-slate-200 bg-white pl-10 pr-4 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-violet-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-slate-100 p-0.5 border border-slate-200 text-xs">
            {(
              [
                ['ALL', 'ทั้งหมด'],
                ['ACTIVE', 'ยังค้างอยู่'],
                ['CLEARED', 'หนี้หายไปแล้ว'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setPresenceFilter(k);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-full font-semibold transition-all cursor-pointer ${
                  presenceFilter === k ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'ALL' | FollowupStatus);
              setPage(1);
            }}
            className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-violet-500"
          >
            <option value="ALL">ทุกสถานะการติดตาม</option>
            {(Object.keys(FOLLOWUP_STATUSES) as FollowupStatus[]).map((st) => (
              <option key={st} value={st}>
                {FOLLOWUP_STATUSES[st].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="glass-card rounded-3xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#1E293B] text-white">
                <th className="py-3 px-4 text-left font-semibold">วันเวลา</th>
                <th className="py-3 px-3 text-left font-semibold">CA / ลูกค้า / เอกสาร</th>
                <th className="py-3 px-3 text-left font-semibold">สถานะหนี้</th>
                <th className="py-3 px-3 text-left font-semibold">ผลการติดตาม</th>
                <th className="py-3 px-3 text-left font-semibold">รายละเอียดบันทึก</th>
                <th className="py-3 px-3 text-left font-semibold">ผู้บันทึก</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 bg-white/85">
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    ไม่พบประวัติการติดตามที่ตรงกับเงื่อนไข
                  </td>
                </tr>
              ) : (
                paged.map((n) => {
                  const isCleared = !activeCaSet.has(String(n.ca ?? '').trim());
                  const stMeta = FOLLOWUP_STATUSES[n.status] || FOLLOWUP_STATUSES.other;
                  return (
                    <tr
                      key={n.id}
                      onClick={() =>
                        onOpenFollowup({
                          recordKey: n.recordKey,
                          reportType: n.reportType,
                          category: n.category,
                          ca: n.ca,
                          customerName: n.customerName,
                          officeCode: n.officeCode,
                          officeName: n.officeName,
                          amount: 0,
                          subLabel: n.recordKey,
                        })
                      }
                      className="hover:bg-violet-50/40 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 whitespace-nowrap text-slate-500 font-mono text-[11px]">
                        {formatThaiDateTime(n.createdAt)}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{n.customerName}</div>
                        <div className="text-[10px] font-mono text-slate-500">
                          CA: {n.ca} • {n.reportType} • {n.officeName}
                        </div>
                        <div className="text-[10px] font-mono text-violet-700">{n.recordKey}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {isCleared ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" /> หนี้หายไปแล้ว
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                            <Clock className="w-3 h-3" /> ยังค้างชำระ
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${stMeta.badgeCls}`}>
                          {stMeta.label}
                        </span>
                        {n.promiseDate && (
                          <div className="text-[10px] text-slate-500 mt-0.5">นัด: {n.promiseDate}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 max-w-xs text-slate-700 whitespace-pre-wrap">{n.note}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                        <div className="inline-flex items-center gap-1 font-semibold text-slate-800">
                          <User className="w-3 h-3 text-slate-400" /> {n.employeeName}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">{n.employeeId}</div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={page}
          totalPages={totalPages}
          showingCount={paged.length}
          totalCount={filtered.length}
          unitLabel="รายการ"
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}
