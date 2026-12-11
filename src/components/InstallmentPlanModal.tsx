import { createPortal } from 'react-dom';
import { CalendarClock, CheckCircle2, Clock, AlertTriangle, X } from 'lucide-react';
import type { Zcajr001Plan } from '../types/debt';
import { formatInt, formatTHB } from '../utils/format';

interface InstallmentPlanModalProps {
  plan: Zcajr001Plan | null;
  onClose: () => void;
}

export function InstallmentPlanModal({ plan, onClose }: InstallmentPlanModalProps) {
  if (!plan) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden animate-fade-up max-h-[82vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-indigo-900 to-violet-900 text-white flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0 mt-0.5">
              <CalendarClock className="w-5 h-5 text-violet-200" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider bg-white/15 px-2.5 py-0.5 rounded-full">
                แผนผ่อนชำระ (ZCAJR001) • {plan.officeName}
              </div>
              <h2 className="mt-1 text-base font-bold leading-snug">{plan.customerName}</h2>
              <div className="text-xs text-indigo-100 font-mono flex flex-wrap gap-2 mt-0.5">
                <span>เลขที่แผน: <strong className="text-white">{plan.planDoc}</strong></span>
                <span>•</span>
                <span>CA: {plan.ca}</span>
                {plan.itemType && (
                  <>
                    <span>•</span>
                    <span className="font-sans">{plan.itemType}</span>
                  </>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/15 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* KPI Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-6 py-4 bg-slate-50 border-b border-slate-200/80 text-xs">
          <div className="rounded-xl bg-white border border-slate-200 p-3">
            <div className="text-[11px] text-slate-500">ยอดหนี้ตั้งต้น (บาท)</div>
            <div className="mt-0.5 text-base font-extrabold text-slate-900 tabular-nums">
              {formatTHB(plan.originalAmount)}
            </div>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-3">
            <div className="text-[11px] text-slate-500">คงเหลือทั้งหมด (บาท)</div>
            <div className="mt-0.5 text-base font-extrabold text-indigo-800 tabular-nums">
              {formatTHB(plan.remainingAmount)}
            </div>
            <div className="text-[10px] text-slate-500">ค้าง {formatInt(plan.totalUnpaidCount)} งวด</div>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-3">
            <div className="text-[11px] text-slate-500">ยอดเลยกำหนดชำระ (บาท)</div>
            <div className={`mt-0.5 text-base font-extrabold tabular-nums ${plan.overdueAmount > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
              {formatTHB(plan.overdueAmount)}
            </div>
            <div className="text-[10px] text-slate-500">เลยกำหนด {formatInt(plan.overdueCount)} งวด</div>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-3">
            <div className="text-[11px] text-slate-500">ผู้จัดทำแผน / เอกสารเดิม</div>
            <div className="mt-0.5 text-xs font-bold text-slate-800 truncate">{plan.createdBy || '-'}</div>
            <div className="text-[10px] font-mono text-slate-500 truncate">{plan.sourceDoc || plan.invoiceNo || '-'}</div>
          </div>
        </div>

        {/* Installment Schedule Table */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          <div className="text-xs font-bold text-slate-800 mb-2.5">
            ตารางงวดการผ่อนชำระ ({plan.installments.length} งวด)
          </div>
          <div className="rounded-2xl border border-slate-200 overflow-hidden">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-800 text-white">
                <tr>
                  <th className="py-2.5 px-3 text-center font-semibold">งวดที่</th>
                  <th className="py-2.5 px-3 text-center font-semibold">วันครบกำหนด</th>
                  <th className="py-2.5 px-3 text-right font-semibold">จำนวนเงิน (฿)</th>
                  <th className="py-2.5 px-3 text-center font-semibold">วันที่ชำระ</th>
                  <th className="py-2.5 px-3 text-center font-semibold">สถานะ</th>
                  <th className="py-2.5 px-3 text-left font-semibold">หมายเหตุ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {plan.installments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      ไม่พบรายละเอียดงวดผ่อนชำระ
                    </td>
                  </tr>
                ) : (
                  plan.installments.map((inst, idx) => (
                    <tr
                      key={`${plan.planDoc}-${inst.installmentNo}-${idx}`}
                      className={inst.status === 'overdue' ? 'bg-rose-50/40' : 'hover:bg-slate-50'}
                    >
                      <td className="py-2 px-3 text-center font-mono font-bold text-slate-700">
                        {inst.installmentNo}
                      </td>
                      <td className="py-2 px-3 text-center font-mono text-slate-700">
                        {inst.dueDate || '-'}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums font-bold text-slate-900">
                        {formatTHB(inst.amount)}
                      </td>
                      <td className="py-2 px-3 text-center font-mono text-slate-500">
                        {inst.payDate || '-'}
                      </td>
                      <td className="py-2 px-3 text-center whitespace-nowrap">
                        {inst.status === 'overdue' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                            <AlertTriangle className="w-3 h-3" /> เลยกำหนด {formatInt(inst.daysOverdue)} วัน
                          </span>
                        ) : inst.status === 'due30' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                            <Clock className="w-3 h-3" /> ครบกำหนดใน 30 วัน
                          </span>
                        ) : inst.status === 'paid' || inst.payDate ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" /> ชำระแล้ว
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold">
                            ยังไม่ครบกำหนด
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-slate-500 text-[11px]">{inst.note || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200/80 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-slate-900 hover:bg-slate-800 text-white px-5 py-2 text-xs font-semibold cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
