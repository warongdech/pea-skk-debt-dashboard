import { useMemo } from 'react';
import { Calendar, MessageSquareText, User } from 'lucide-react';
import type { FollowupNote, FollowupTarget } from '../types/followup';
import { FOLLOWUP_STATUSES } from '../types/followup';
import { formatInt } from '../utils/format';

interface RecentFollowupsCardProps {
  category: 'electricity' | 'other';
  notes: FollowupNote[];
  onOpenTarget: (target: FollowupTarget) => void;
}

export function RecentFollowupsCard({
  category,
  notes,
  onOpenTarget,
}: RecentFollowupsCardProps) {
  const stats = useMemo(() => {
    const catNotes = notes
      .filter((n) => n.category === category)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const latestByKey = new Map<string, FollowupNote>();
    for (const n of catNotes) {
      if (!latestByKey.has(n.recordKey)) latestByKey.set(n.recordKey, n);
    }

    const latestList = Array.from(latestByKey.values());
    const promised = latestList.filter((n) => n.status === 'promised' || Boolean(n.promiseDate));

    return {
      trackedCount: latestByKey.size,
      totalEntries: catNotes.length,
      promisedCount: promised.length,
      recent: latestList.slice(0, 6),
    };
  }, [notes, category]);

  return (
    <section className="glass-card rounded-3xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <MessageSquareText className="w-5 h-5 text-violet-700" />
            ความเคลื่อนไหวการติดตามหนี้ล่าสุด ({category === 'electricity' ? 'ลูกหนี้ค่าไฟฟ้า' : 'ลูกหนี้อื่น'})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            บันทึกการติดตามจากเจ้าหน้าที่แผนกบริหารรายได้ฯ และ กฟอ. ในสังกัด (ผูกกับรหัส CA/เอกสาร อัตโนมัติข้ามรอบอัปเดต)
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-full bg-violet-50 border border-violet-200 px-3 py-1 font-semibold text-violet-800 tabular-nums">
            ติดตามแล้ว {formatInt(stats.trackedCount)} ราย
          </span>
          <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 font-semibold text-amber-800 tabular-nums">
            นัดชำระ {formatInt(stats.promisedCount)} ราย
          </span>
        </div>
      </div>

      {stats.recent.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
          ยังไม่มีบันทึกการติดตามหนี้ในหมวดนี้ — คลิกเข้าไปในตารางรายลูกหนี้แล้วกดปุ่ม <strong>"บันทึกติดตาม"</strong> ที่แถวใดก็ได้เพื่อเริ่มต้น
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {stats.recent.map((item) => {
            const meta = FOLLOWUP_STATUSES[item.status] || FOLLOWUP_STATUSES.contacted;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  onOpenTarget({
                    recordKey: item.recordKey,
                    reportType: item.reportType,
                    category: item.category,
                    ca: item.ca,
                    customerName: item.customerName,
                    officeCode: item.officeCode,
                    officeName: item.officeName,
                    amount: 0,
                  })
                }
                className="rounded-2xl border border-slate-200/80 bg-white/85 hover:border-violet-300 hover:shadow-md p-4 text-left transition-all cursor-pointer flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeCls}`}>
                      {meta.label}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">{item.reportType}</span>
                  </div>
                  <div className="mt-2 font-bold text-xs text-slate-900 truncate">{item.customerName}</div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    CA: {item.ca} • {item.officeName}
                  </div>
                  <p className="mt-2 text-xs text-slate-600 line-clamp-2">{item.note}</p>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500">
                  <span className="inline-flex items-center gap-1 truncate">
                    <User className="w-3 h-3" /> {item.employeeName}
                  </span>
                  {item.promiseDate && (
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-700 shrink-0">
                      <Calendar className="w-3 h-3" /> {item.promiseDate}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
