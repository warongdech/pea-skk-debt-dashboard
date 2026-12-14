import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  Clock,
  FileText,
  Lock,
  MessageSquarePlus,
  Send,
  User,
  X,
} from 'lucide-react';
import type { DebtStore } from '../types/debt';
import type {
  EmployeeSession,
  FollowupNote,
  FollowupStatus,
  FollowupTarget,
} from '../types/followup';
import { FOLLOWUP_STATUSES } from '../types/followup';
import { canEditCustomerByArea } from '../utils/authService';
import { formatInt, formatTHB } from '../utils/format';
import { classifyN054Activity, N054_ACTIVITY_META } from '../utils/n054Classifier';

interface FollowupTimelineModalProps {
  target: FollowupTarget | null;
  store?: DebtStore | null;
  timeline: FollowupNote[];
  employee: EmployeeSession | null;
  onClose: () => void;
  onRequestLogin: () => void;
  onAddNote: (payload: {
    status: FollowupStatus;
    note: string;
    promiseDate: string;
    targetRecordKeys?: string[];
  }) => Promise<void>;
}

const STATUS_LIST: FollowupStatus[] = [
  'contacted',
  'promised',
  'notice_sent',
  'deposit_offset',
  'legal',
  'closed',
  'other',
];

function formatThaiDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('th-TH', {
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

function DetailField({ label, value, mono = false }: { label: string; value: string | number; mono?: boolean }) {
  return (
    <div className="rounded-xl bg-white border border-slate-200/80 px-3 py-2">
      <div className="text-[10px] font-semibold text-slate-500">{label}</div>
      <div className={`mt-0.5 text-xs font-bold text-slate-900 break-words ${mono ? 'font-mono' : ''}`}>
        {value || '-'}
      </div>
    </div>
  );
}

export function FollowupTimelineModal({
  target,
  store,
  timeline,
  employee,
  onClose,
  onRequestLogin,
  onAddNote,
}: FollowupTimelineModalProps) {
  const [status, setStatus] = useState<FollowupStatus>('contacted');
  const [note, setNote] = useState('');
  const [promiseDate, setPromiseDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [scopeChoice, setScopeChoice] = useState<'single' | 'all' | null>(null);
  const [confirmingSave, setConfirmingSave] = useState(false);

  useEffect(() => {
    setScopeChoice(null);
    setConfirmingSave(false);
  }, [target]);

  const detailInfo = useMemo(() => {
    if (!target || !store) return null;
    const cur = store.current;
    if (target.reportType === 'ZCANR030') {
      const r030 = cur.zcanr030Overdue.find((r) => r.ca === target.ca);
      if (r030) return { kind: 'r030' as const, item: r030 };
    }
    if (target.reportType === 'ZCANR054') {
      const docKey = target.recordKey.replace(/^N054:/, '');
      const n054 =
        cur.zcanr054.find((r) => (r.docNo || r.id) === docKey) ||
        cur.zcanr054.find((r) => r.ca === target.ca);
      if (n054) return { kind: 'n054' as const, item: n054 };
    }
    if (target.reportType === 'ZCAIR019') {
      const i019 = cur.zcair019.find((r) => r.ca === target.ca);
      if (i019) return { kind: 'i019' as const, item: i019 };
    }
    if (target.reportType === 'ZCAJR001') {
      const planDoc = target.recordKey.replace(/^J001:/, '');
      const j001 =
        cur.zcajr001Plans.find((p) => p.planDoc === planDoc) ||
        cur.zcajr001Plans.find((p) => p.ca === target.ca);
      if (j001) return { kind: 'j001' as const, item: j001 };
    }
    return null;
  }, [target, store]);

  if (!target) return null;

  const todayKey = new Date().toISOString().slice(0, 10);
  const todayNote = timeline.find((n) => (n.createdAt || '').slice(0, 10) === todayKey);
  const canEditArea = canEditCustomerByArea(employee, target.officeCode);
  const empArea = employee?.businessArea || employee?.officeCode?.slice(0, 4) || '-';

  const hasMultipleDocs = Boolean(target.relatedRecordKeys && target.relatedRecordKeys.length > 1);

  const executeSave = async () => {
    if (!note.trim()) return;
    if (hasMultipleDocs && !scopeChoice) return;
    setSaving(true);
    try {
      const targetRecordKeys =
        hasMultipleDocs && scopeChoice === 'all' && target.relatedRecordKeys
          ? target.relatedRecordKeys.map((k) => k.recordKey)
          : [target.recordKey];
      await onAddNote({ status, note: note.trim(), promiseDate, targetRecordKeys });
      setNote('');
      setPromiseDate('');
      setScopeChoice(null);
      setConfirmingSave(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    if (hasMultipleDocs && !scopeChoice) return;
    if (hasMultipleDocs && !confirmingSave) {
      setConfirmingSave(true);
      return;
    }
    await executeSave();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[88vh] rounded-3xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-violet-900 to-indigo-900 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider bg-white/15 px-2.5 py-0.5 rounded-full">
              {target.reportType} • {target.officeName}
            </div>
            <h2 className="mt-1.5 text-xl font-extrabold leading-snug tracking-tight break-words">
              {target.customerName}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center rounded-lg bg-white/15 px-2.5 py-0.5 text-sm font-mono font-bold text-white">
                CA: {target.ca}
              </span>
              {target.amount > 0 && (
                <span className="inline-flex items-center rounded-lg bg-amber-400/25 border border-amber-300/40 px-3 py-0.5 text-lg font-extrabold text-amber-200 tabular-nums">
                  {formatTHB(target.amount)} บาท
                </span>
              )}
              {target.subLabel && (
                <span className="text-xs text-violet-100">{target.subLabel}</span>
              )}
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

        {/* Split-Screen Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* LEFT PANE: Debt Details */}
          <div className="lg:col-span-5 bg-slate-50/90 border-b lg:border-b-0 lg:border-r border-slate-200 p-5 overflow-y-auto space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <FileText className="w-4 h-4 text-violet-700" />
              รายละเอียดข้อมูลหนี้ ({target.reportType})
            </div>

            {detailInfo?.kind === 'r030' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                <DetailField label="สาขา กฟฟ." value={`${detailInfo.item.officeCode} — ${detailInfo.item.officeName}`} />
                <DetailField label="สายจดหน่วย / อัตรา" value={`${detailInfo.item.route || '-'} • อัตรา ${detailInfo.item.rateType || '-'}`} mono />
                <DetailField label="ประเภทผู้ใช้ไฟฟ้า" value={detailInfo.item.acctClass} />
                <DetailField label="วิธีชำระเงิน" value={detailInfo.item.paymentMethod || '-'} />
                <DetailField label="จำนวนบิล / เดือนที่ค้าง" value={`${detailInfo.item.billCount} บิล (${detailInfo.item.billMonths || detailInfo.item.oldestDueDate || '-'})`} />
                <DetailField label="วันครบกำหนดเก่าสุด / อายุหนี้" value={`${detailInfo.item.oldestDueDate || '-'} (${formatInt(detailInfo.item.maxDaysOverdue)} วัน • ${detailInfo.item.agingBucket})`} />
                <DetailField label="บัญชีแยกประเภท (GL)" value={detailInfo.item.glAccount || '-'} mono />
                <DetailField
                  label="ยอดปกติ / ปรับปรุง"
                  value={`ปกติ ${formatTHB(detailInfo.item.normalAmount || 0)} บาท • ปรับปรุง ${formatTHB(detailInfo.item.adjustedAmount || 0)} บาท`}
                />
                <DetailField
                  label="ล็อค X / แผนผ่อน"
                  value={`${detailInfo.item.dunningLocked || detailInfo.item.isPostOffset121 ? 'ล็อค X / บัญชี 121' : 'ปกติ'} • ${detailInfo.item.hasInstallment ? 'มีแผนผ่อน' : 'ไม่มีแผนผ่อน'}`}
                />
              </div>
            )}

            {detailInfo?.kind === 'n054' && (() => {
              const n = detailInfo.item;
              const act = N054_ACTIVITY_META[classifyN054Activity(n)];
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                  <DetailField label="สาขา กฟฟ." value={`${n.officeCode} — ${n.officeName}`} />
                  <DetailField label="ประเภทกิจกรรม" value={`${act.label} (${act.ruleLabel})`} />
                  <DetailField label="รหัสบัญชีคุม" value={`${n.controlAcctCode} — ${n.controlAcctName}`} />
                  <DetailField label="คำอธิบายรายการ" value={n.description || '-'} />
                  <DetailField label="เลขที่เอกสาร (Doc No.)" value={`${n.docNo || '-'} (${n.docType || '-'})`} mono />
                  <DetailField label="เลขที่คำร้อง / Invoice" value={`คำร้อง: ${n.requestNo || '-'} • Inv: ${n.invoiceNo || '-'}`} mono />
                  <DetailField label="วันที่เอกสาร / วันครบกำหนด" value={`${n.docDate || '-'} / ${n.dueDate || '-'} (${n.daysOverdue > 0 ? `เกิน ${formatInt(n.daysOverdue)} วัน` : 'ยังไม่ครบกำหนด'})`} />
                  <DetailField label="แผนผ่อนพ่วง / ล็อค X" value={`${n.installmentDoc || 'ไม่มีแผนผ่อน'} • ${n.dunningLocked ? 'ล็อค X' : 'ปกติ'}`} />
                </div>
              );
            })()}

            {detailInfo?.kind === 'i019' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                <DetailField label="สาขา กฟฟ." value={`${detailInfo.item.officeCode} — ${detailInfo.item.officeName}`} />
                <DetailField label="ประเภทผู้ใช้ไฟ / ขนาดมิเตอร์" value={`${detailInfo.item.acctClass} • ${detailInfo.item.meterSize || '-'}`} />
                <DetailField label="วันงดจ่ายไฟ / จำนวนวัน" value={`${detailInfo.item.dmDate || '-'} (${formatInt(detailInfo.item.daysDisconnected)} วัน)`} />
                <DetailField label="ยอดเงินประกัน / ยอดหนี้รวม" value={`ประกัน ${formatTHB(detailInfo.item.depositAmount)} บาท • หนี้ ${formatTHB(detailInfo.item.debtTotal)} บาท`} />
                <DetailField label="ยอดสุทธิหลังหักประกัน" value={`${formatTHB(detailInfo.item.netBalance)} บาท`} />
              </div>
            )}

            {detailInfo?.kind === 'j001' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                <DetailField label="เลขที่แผนผ่อนชำระ" value={detailInfo.item.planDoc} mono />
                <DetailField label="ประเภทรายการ" value={detailInfo.item.itemType || '-'} />
                <DetailField label="ยอดตั้งต้น / คงเหลือ" value={`${formatTHB(detailInfo.item.originalAmount)} / ${formatTHB(detailInfo.item.remainingAmount)} บาท`} />
                <DetailField label="ยอดเลยกำหนด / จำนวนงวดค้าง" value={`${formatTHB(detailInfo.item.overdueAmount)} บาท (ค้าง ${detailInfo.item.totalUnpaidCount} งวด)`} />
                <DetailField label="ผู้จัดทำแผน" value={detailInfo.item.createdBy || '-'} />
              </div>
            )}

            {!detailInfo && (
              <div className="grid grid-cols-1 gap-2.5">
                <DetailField label="รหัสอ้างอิง (Record Key)" value={target.recordKey} mono />
                <DetailField label="สาขา กฟฟ." value={`${target.officeCode} — ${target.officeName}`} />
                <DetailField label="รายละเอียดเพิ่มเติม" value={target.subLabel || '-'} />
              </div>
            )}
          </div>

          {/* RIGHT PANE: Add Note Form + Timeline */}
          <div className="lg:col-span-7 flex flex-col min-h-0 overflow-hidden">
            {/* Add Note Form */}
            <div className="p-4 sm:p-5 border-b border-slate-200 bg-white shrink-0">
              {!employee ? (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-xs">
                    <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-amber-900">กรุณาเข้าสู่ระบบพนักงานเพื่อบันทึกผลการติดตาม</div>
                      <div className="text-amber-700 mt-0.5">
                        ระบบจะแนบชื่อ-รหัสพนักงานและเวลาบันทึกให้อัตโนมัติเพื่อความโปร่งใส
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onRequestLogin}
                    className="shrink-0 rounded-full bg-violet-700 hover:bg-violet-800 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    เข้าสู่ระบบพนักงาน
                  </button>
                </div>
              ) : !canEditArea ? (
                <div className="rounded-2xl bg-slate-100 border border-slate-200 p-4 flex items-start gap-3 text-xs">
                  <Lock className="w-5 h-5 text-slate-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-slate-800">โหมดดูประวัติอย่างเดียว (จำกัดสิทธิ์ตาม Business Area)</div>
                    <div className="text-slate-600 mt-0.5">
                      คุณสังกัดพื้นที่ <strong className="font-mono text-slate-900">{empArea}</strong> จึงสามารถดูประวัติของ{' '}
                      <strong className="font-mono text-slate-900">{target.officeCode}</strong> ได้เท่านั้น (ไม่สามารถบันทึกแก้ไขข้ามพื้นที่ได้)
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <MessageSquarePlus className="w-4 h-4 text-violet-700" />
                      เพิ่มบันทึกการติดตามหนี้ใหม่
                    </span>
                    <span className="text-[11px] text-slate-500">
                      ผู้บันทึก: <strong className="text-slate-700">{employee.fullName}</strong> ({employee.employeeId})
                      {employee.position && employee.position !== 'พนักงาน กฟภ.' && (
                        <span className="ml-1 text-violet-700 font-semibold">• {employee.position}</span>
                      )}
                    </span>
                  </div>

                  {todayNote && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900">
                      <strong>แจ้งเตือนกันบันทึกซ้ำ:</strong> รายนี้มีการติดตามแล้ววันนี้โดย{' '}
                      <strong>{todayNote.employeeName}</strong> ({formatThaiDateTime(todayNote.createdAt)}) — โปรดตรวจสอบประวัติด้านล่างก่อนบันทึกเพิ่ม
                    </div>
                  )}

                  {/* Status Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {STATUS_LIST.map((st) => {
                      const meta = FOLLOWUP_STATUSES[st];
                      const active = status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStatus(st)}
                          className={`rounded-full px-3 py-1 text-[11px] font-semibold border transition-all cursor-pointer ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                              : 'bg-white text-slate-600 border-slate-200 hover:border-violet-300'
                          }`}
                        >
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>

                  <textarea
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="บันทึกรายละเอียดผลการติดตาม เช่น โทรติดต่อคุณสมชายแล้ว แจ้งว่าจะเข้ามาชำระที่สำนักงานวันศุกร์นี้..."
                    className="w-full rounded-2xl bg-slate-50 border border-slate-200 p-3 text-xs focus:bg-white focus:outline-none focus:border-violet-500 resize-none"
                  />

                  {/* Scope Selector placed above Submit button — user must explicitly choose */}
                  {hasMultipleDocs && target.relatedRecordKeys && (
                    <div className="rounded-xl bg-slate-50 border border-violet-200/90 p-3 space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-800">
                        เลือกขอบเขตการบันทึก (CA นี้มี {target.relatedRecordKeys.length} รายการ) <span className="text-rose-600">*</span>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-3">
                        <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-800">
                          <input
                            type="radio"
                            name="followupScope"
                            checked={scopeChoice === 'single'}
                            onChange={() => {
                              setScopeChoice('single');
                              setConfirmingSave(false);
                            }}
                            className="accent-violet-800"
                          />
                          <span>เฉพาะรายการนี้ ({target.subLabel || target.recordKey})</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-violet-900">
                          <input
                            type="radio"
                            name="followupScope"
                            checked={scopeChoice === 'all'}
                            onChange={() => {
                              setScopeChoice('all');
                              setConfirmingSave(false);
                            }}
                            className="accent-violet-800"
                          />
                          <span>ทุกรายการของ CA นี้ (ทั้ง {target.relatedRecordKeys.length} รายการ)</span>
                        </label>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-slate-600">
                      <Calendar className="w-3.5 h-3.5 text-amber-600" />
                      <span>วันนัดชำระ (ถ้ามี):</span>
                      <input
                        type="date"
                        value={promiseDate}
                        onChange={(e) => setPromiseDate(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs focus:outline-none focus:border-violet-500"
                      />
                    </label>

                    {confirmingSave ? (
                      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 border border-amber-300 px-3 py-1.5">
                        <span className="text-[11px] font-bold text-amber-900">
                          ยืนยันบันทึกให้:{' '}
                          {scopeChoice === 'all'
                            ? `ทุกรายการ (${target.relatedRecordKeys?.length || 1} รายการ)`
                            : `เฉพาะรายการนี้ (${target.subLabel || target.recordKey})`}
                        </span>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={executeSave}
                          className="rounded-full bg-violet-800 hover:bg-violet-900 text-white px-3.5 py-1 text-[11px] font-bold cursor-pointer"
                        >
                          {saving ? 'กำลังบันทึก...' : 'ยืนยันบันทึก'}
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setConfirmingSave(false)}
                          className="rounded-full bg-white border border-slate-300 text-slate-700 px-3 py-1 text-[11px] font-semibold cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                      </div>
                    ) : (
                      <button
                        type="submit"
                        disabled={saving || !note.trim() || (hasMultipleDocs && !scopeChoice)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-slate-900 via-violet-900 to-indigo-900 hover:opacity-95 text-white px-5 py-2 text-xs font-semibold shadow-sm disabled:opacity-40 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {saving ? 'กำลังบันทึก...' : 'บันทึกผลการติดตาม'}
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>

            {/* Chronological Timeline Log */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-white">
              <div className="flex items-center justify-between text-xs">
                <h3 className="font-bold text-slate-800">ประวัติการติดตามหนี้ ({timeline.length} รายการ)</h3>
              </div>

              {timeline.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400">
                  ยังไม่มีบันทึกการติดตามหนี้สำหรับรายการนี้
                </div>
              ) : (
                <div className="relative pl-5 space-y-3 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                  {timeline.map((item) => {
                    const meta = FOLLOWUP_STATUSES[item.status] || FOLLOWUP_STATUSES.contacted;
                    return (
                      <div key={item.id} className="relative rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                        <span
                          className={`absolute -left-[19px] top-4 w-3 h-3 rounded-full ring-4 ring-white ${meta.dotCls}`}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeCls}`}>
                              {meta.label}
                            </span>
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-slate-100 text-slate-600">
                              {item.reportType}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 tabular-nums">
                            <Clock className="w-3 h-3" />
                            {formatThaiDateTime(item.createdAt)}
                          </span>
                        </div>

                        <p className="mt-2 text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
                          {item.note}
                        </p>

                        {item.promiseDate && (
                          <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                            <Calendar className="w-3 h-3" />
                            วันนัดชำระ: {item.promiseDate}
                          </div>
                        )}

                        <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center gap-1.5 text-[11px] text-slate-500">
                          <User className="w-3 h-3 text-slate-400" />
                          <strong className="text-slate-700">{item.employeeName}</strong>
                          <span className="font-mono text-slate-400">({item.employeeId})</span>
                          <span>•</span>
                          <span>{item.department}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
