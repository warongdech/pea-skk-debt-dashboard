import { useState } from 'react';
import {
  Calendar,
  Clock,
  Lock,
  MessageSquarePlus,
  Send,
  User,
  X,
} from 'lucide-react';
import type {
  EmployeeSession,
  FollowupNote,
  FollowupStatus,
  FollowupTarget,
} from '../types/followup';
import { FOLLOWUP_STATUSES } from '../types/followup';
import { canEditCustomerByArea } from '../utils/authService';
import { formatTHB } from '../utils/format';

interface FollowupTimelineModalProps {
  target: FollowupTarget | null;
  timeline: FollowupNote[];
  employee: EmployeeSession | null;
  onClose: () => void;
  onRequestLogin: () => void;
  onAddNote: (payload: {
    status: FollowupStatus;
    note: string;
    promiseDate: string;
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

export function FollowupTimelineModal({
  target,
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

  if (!target) return null;

  const todayKey = new Date().toISOString().slice(0, 10);
  const todayNote = timeline.find((n) => (n.createdAt || '').slice(0, 10) === todayKey);
  const canEditArea = canEditCustomerByArea(employee, target.officeCode);
  const empArea = employee?.businessArea || employee?.officeCode?.slice(0, 4) || '-';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    setSaving(true);
    try {
      await onAddNote({ status, note: note.trim(), promiseDate });
      setNote('');
      setPromiseDate('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-end bg-slate-900/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-violet-800 via-purple-700 to-teal-700 text-white flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider bg-white/15 px-2.5 py-0.5 rounded-full">
              {target.reportType} • {target.officeName}
            </div>
            <h2 className="mt-2 text-xl font-extrabold leading-snug tracking-tight break-words">
              {target.customerName}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center rounded-lg bg-white/15 px-2.5 py-1 text-sm font-mono font-bold text-white">
                CA: {target.ca}
              </span>
              {target.amount > 0 && (
                <span className="inline-flex items-center rounded-lg bg-amber-400/25 border border-amber-300/40 px-3 py-1 text-lg font-extrabold text-amber-200 tabular-nums">
                  {formatTHB(target.amount)} บาท
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/20 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Add Note Form or Read-only Prompt */}
        <div className="p-5 border-b border-slate-200 bg-slate-50/70">
          {!employee ? (
            <div className="rounded-2xl bg-white border border-violet-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs">
                <Lock className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-slate-800">โหมดอ่านข้อมูล (สำหรับผู้บริหาร/ผู้ชม)</div>
                  <p className="text-slate-500 mt-0.5">
                    เข้าสู่ระบบด้วยรหัสพนักงานเพื่อเพิ่มบันทึกการติดตามหนี้ลง Timeline
                  </p>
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
              <div className="flex items-center justify-between">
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
                className="w-full rounded-2xl bg-white border border-slate-200 p-3 text-xs focus:outline-none focus:border-violet-500 resize-none"
              />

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

                <button
                  type="submit"
                  disabled={saving || !note.trim()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-700 to-purple-600 text-white px-5 py-2 text-xs font-semibold shadow-sm disabled:opacity-40 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {saving ? 'กำลังบันทึก...' : 'บันทึกผลการติดตาม'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Chronological Timeline Log */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex items-center justify-between text-xs">
            <h3 className="font-bold text-slate-800">ประวัติการติดตามหนี้ ({timeline.length} รายการ)</h3>
          </div>

          {timeline.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400">
              ยังไม่มีบันทึกการติดตามหนี้สำหรับรายการนี้
            </div>
          ) : (
            <div className="relative pl-5 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
              {timeline.map((item) => {
                const meta = FOLLOWUP_STATUSES[item.status] || FOLLOWUP_STATUSES.contacted;
                return (
                  <div key={item.id} className="relative rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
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

                    <p className="mt-2.5 text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
                      {item.note}
                    </p>

                    {item.promiseDate && (
                      <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                        <Calendar className="w-3 h-3" />
                        วันนัดชำระ: {item.promiseDate}
                      </div>
                    )}

                    <div className="mt-3 pt-2 border-t border-slate-100 flex items-center gap-1.5 text-[11px] text-slate-500">
                      <User className="w-3 h-3 text-slate-400" />
                      <span className="font-semibold text-slate-700">{item.employeeName}</span>
                      <span className="font-mono text-slate-400">({item.employeeId})</span>
                      <span>• {item.department}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
