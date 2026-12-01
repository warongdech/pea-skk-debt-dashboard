import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { formatInt } from '../utils/format';

interface PaginationBarProps {
  page: number;
  totalPages: number;
  showingCount: number;
  totalCount: number;
  unitLabel?: string;
  onPageChange: (nextPage: number) => void;
}

export function PaginationBar({
  page,
  totalPages,
  showingCount,
  totalCount,
  unitLabel = 'รายการ',
  onPageChange,
}: PaginationBarProps) {
  return (
    <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
      <span className="tabular-nums">
        หน้า <strong>{formatInt(page)}</strong> จาก <strong>{formatInt(totalPages)}</strong> (แสดง{' '}
        {formatInt(showingCount)} จาก {formatInt(totalCount)} {unitLabel})
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(1)}
          title="หน้าแรก"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
        >
          <ChevronsLeft className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">หน้าแรก</span>
        </button>
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          ก่อนหน้า
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
        >
          ถัดไป
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(totalPages)}
          title="หน้าสุดท้าย"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
        >
          <span className="hidden sm:inline">หน้าสุดท้าย</span>
          <ChevronsRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
