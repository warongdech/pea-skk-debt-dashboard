import { createPortal } from 'react-dom';
import { FileText, Lock, X, Zap } from 'lucide-react';
import type { Zcanr030OverdueCustomer, Zcanr054Item } from '../types/debt';
import { formatInt, formatTHB } from '../utils/format';
import { classifyN054Activity, N054_ACTIVITY_META } from '../utils/n054Classifier';

export type DebtDetailTarget =
  | { kind: 'r030'; item: Zcanr030OverdueCustomer; displayAmount?: number }
  | { kind: 'n054'; item: Zcanr054Item };

interface DebtDetailModalProps {
  target: DebtDetailTarget | null;
  onClose: () => void;
}

function InfoRow({ label, value, mono = false }: { label: string; value: string | number; mono?: boolean }) {
  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5">
      <div className="text-[11px] font-semibold text-slate-500">{label}</div>
      <div className={`mt-0.5 text-sm font-bold text-slate-900 break-words ${mono ? 'font-mono' : ''}`}>
        {value || '-'}
      </div>
    </div>
  );
}

export function DebtDetailModal({ target, onClose }: DebtDetailModalProps) {
  if (!target) return null;

  const isR030 = target.kind === 'r030';
  const r030 = isR030 ? target.item : null;
  const n054 = !isR030 ? target.item : null;
  const n054Act = n054 ? N054_ACTIVITY_META[classifyN054Activity(n054)] : null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden animate-fade-up max-h-[82vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-violet-900 to-indigo-900 text-white flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0 mt-0.5">
              {isR030 ? <Zap className="w-5 h-5 text-violet-200" /> : <FileText className="w-5 h-5 text-indigo-200" />}
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-white/15 px-2.5 py-0.5 rounded-full">
                {isR030 ? 'รายละเอียดลูกหนี้ค่าไฟฟ้า (ZCANR030)' : 'รายละเอียดลูกหนี้อื่น (ZCANR054)'}
                <span>•</span>
                <span>{isR030 ? r030!.officeName : n054!.officeName}</span>
              </div>
              <h2 className="mt-1.5 text-lg font-extrabold leading-snug">
                {isR030 ? r030!.customerName : n054!.customerName}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                <span className="font-mono text-violet-200 font-semibold">
                  CA: {isR030 ? r030!.ca : n054!.ca}
                </span>
                <span className="text-white/40">•</span>
                <span className="font-extrabold text-amber-300 tabular-nums text-base">
                  {formatTHB(isR030 ? (target.displayAmount ?? r030!.overdueAmount) : n054!.amount)} บาท
                </span>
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {isR030 && r030 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoRow label="สาขา กฟฟ." value={`${r030.officeCode} — ${r030.officeName}`} />
              <InfoRow label="สายจดหน่วย / อัตรา" value={`${r030.route || '-'} • อัตรา ${r030.rateType || '-'}`} mono />
              <InfoRow label="ประเภทผู้ใช้ไฟฟ้า" value={r030.acctClass} />
              <InfoRow label="วิธีชำระเงิน" value={r030.paymentMethod || '-'} />
              <InfoRow label="จำนวนบิลค้าง / เดือนที่ค้าง" value={`${r030.billCount} บิล (${r030.billMonths || r030.oldestDueDate || '-'})`} />
              <InfoRow label="วันครบกำหนดเก่าสุด / อายุหนี้" value={`${r030.oldestDueDate || '-'} (${formatInt(r030.maxDaysOverdue)} วัน • ${r030.agingBucket})`} />
              <InfoRow label="บัญชีแยกประเภท (GL)" value={r030.glAccount || '-'} mono />
              <InfoRow
                label="ประเภทบิล (ปกติ / ปรับปรุง)"
                value={`ปกติ ${formatTHB(r030.normalAmount || 0)} บาท • ปรับปรุง ${formatTHB(r030.adjustedAmount || 0)} บาท`}
              />
              <InfoRow
                label="สถานะล็อค X / บัญชี 121"
                value={r030.dunningLocked || r030.isPostOffset121 ? 'ล็อค X / บัญชี 121' : 'ปกติ'}
              />
              <InfoRow label="แผนผ่อนชำระพ่วง" value={r030.hasInstallment ? 'มีแผนผ่อนชำระ' : 'ไม่มี'} />
            </div>
          ) : n054 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoRow label="สาขา กฟฟ." value={`${n054.officeCode} — ${n054.officeName}`} />
              <InfoRow label="ประเภทกิจกรรม" value={n054Act ? `${n054Act.label} (${n054Act.ruleLabel})` : '-'} />
              <InfoRow label="รหัสบัญชีคุม" value={`${n054.controlAcctCode} — ${n054.controlAcctName}`} />
              <InfoRow label="ประเภทผู้ใช้ไฟฟ้า" value={n054.acctClass || '-'} />
              <div className="sm:col-span-2">
                <InfoRow label="คำอธิบายรายการ" value={n054.description || '-'} />
              </div>
              <InfoRow label="เลขที่เอกสาร (Doc No.)" value={`${n054.docNo || '-'} (ประเภท ${n054.docType || '-'})`} mono />
              <InfoRow label="เลขที่ใบแจ้งหนี้ (Invoice No.)" value={n054.invoiceNo || '-'} mono />
              <InfoRow label="เลขที่คำร้อง (Request No.)" value={n054.requestNo || '-'} mono />
              <InfoRow label="Sales Order No." value={n054.salesOrderNo || '-'} mono />
              <InfoRow label="วันที่เอกสาร / วันที่ผ่านรายการ" value={`${n054.docDate || '-'} / ${n054.postingDate || '-'}`} mono />
              <InfoRow
                label="วันครบกำหนด / อายุหนี้"
                value={`${n054.dueDate || '-'} (${n054.daysOverdue > 0 ? `เกิน ${formatInt(n054.daysOverdue)} วัน` : 'ยังไม่ครบกำหนด'})`}
              />
              <InfoRow label="เลขที่แผนผ่อนพ่วง" value={n054.installmentDoc || 'ไม่มี'} mono />
              <InfoRow label="สถานะล็อค X" value={n054.dunningLocked ? 'ล็อค X' : 'ปกติ'} />
            </div>
          ) : null}

          {((isR030 && r030?.dunningLocked) || (!isR030 && n054?.dunningLocked)) && (
            <div className="rounded-xl bg-slate-900 text-white px-4 py-2.5 text-xs flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-300 shrink-0" />
              รายการนี้มีการตั้งสถานะ <strong>ล็อค X</strong> ในระบบ SAP
            </div>
          )}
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
