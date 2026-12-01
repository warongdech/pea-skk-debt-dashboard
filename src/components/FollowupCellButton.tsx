import { Calendar, MessageSquarePlus } from 'lucide-react';
import type { FollowupNote } from '../types/followup';
import { FOLLOWUP_STATUSES } from '../types/followup';

interface FollowupCellButtonProps {
  latestNote?: FollowupNote;
  onClick: (e: React.MouseEvent) => void;
}

export function FollowupCellButton({ latestNote, onClick }: FollowupCellButtonProps) {
  if (!latestNote) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white hover:border-violet-400 hover:text-violet-700 px-2.5 py-1 text-[10px] font-semibold text-slate-500 transition-colors cursor-pointer whitespace-nowrap"
      >
        <MessageSquarePlus className="w-3 h-3" />
        บันทึกติดตาม
      </button>
    );
  }

  const meta = FOLLOWUP_STATUSES[latestNote.status] || FOLLOWUP_STATUSES.contacted;

  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left group cursor-pointer max-w-[180px]"
      title={`${meta.label}: ${latestNote.note} (โดย ${latestNote.employeeName})`}
    >
      <div className="flex items-center gap-1">
        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeCls}`}>
          {meta.label}
        </span>
        {latestNote.promiseDate && (
          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700">
            <Calendar className="w-2.5 h-2.5" />
            {latestNote.promiseDate.slice(5)}
          </span>
        )}
      </div>
      <div className="mt-0.5 text-[10px] text-slate-600 truncate group-hover:text-violet-700">
        {latestNote.note}
      </div>
    </button>
  );
}
