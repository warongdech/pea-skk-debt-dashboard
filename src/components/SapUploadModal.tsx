import { useState } from 'react';
import { CheckCircle2, FileSpreadsheet, GitCompareArrows, Upload, UploadCloud, X } from 'lucide-react';
import type { DebtStore } from '../types/debt';
import { parseUploadedSapRound } from '../utils/sapParser';
import { pushStoreToAppsScript, type GoogleSheetConfig } from '../utils/googleSheets';

interface SapUploadModalProps {
  open: boolean;
  onClose: () => void;
  store: DebtStore;
  sheetConfig: GoogleSheetConfig;
  onStoreUpdated: (next: DebtStore, label: string) => void;
}

export function SapUploadModal({
  open,
  onClose,
  store,
  sheetConfig,
  onStoreUpdated,
}: SapUploadModalProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [processing, setProcessing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [rotatePrevious, setRotatePrevious] = useState(true);
  const [syncToSheet, setSyncToSheet] = useState(
    Boolean(sheetConfig.mode === 'apps_script' && sheetConfig.appsScriptUrl)
  );
  const [resultLog, setResultLog] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  if (!open) return null;

  const handleFilePick = (fileList: FileList | null) => {
    if (!fileList) return;
    setFiles(Array.from(fileList));
    setResultLog([]);
    setErrorMsg('');
  };

  const handleImport = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setErrorMsg('');
    setProgressText('กำลังอ่านและกรองข้อมูล กฟฟ. D051–D053 จากไฟล์ SAP...');
    try {
      const { store: nextStore, summary } = await parseUploadedSapRound(files, store, rotatePrevious);
      onStoreUpdated(nextStore, `อัปเดตรอบใหม่ (${files.length} ไฟล์)`);
      const logs = [...summary];
      if (rotatePrevious) {
        logs.push('ย้ายข้อมูลรอบก่อนหน้าเป็นฐานเปรียบเทียบ (PREV) เพื่อวิเคราะห์รายเข้าใหม่/ปิดจบแล้ว');
      }

      if (syncToSheet && sheetConfig.appsScriptUrl.trim()) {
        await pushStoreToAppsScript(sheetConfig.appsScriptUrl, nextStore, (msg) => setProgressText(msg));
        logs.push('ซิงค์ข้อมูลรอบใหม่ขึ้น Google Sheets เรียบร้อยแล้ว');
      }
      setProgressText('');
      setResultLog(logs);
      setFiles([]);
    } catch (err) {
      setProgressText('');
      setErrorMsg(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการอ่านไฟล์ Excel');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-xl rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden animate-fade-up">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Upload className="w-5 h-5 text-violet-400" />
            <div>
              <h2 className="text-base font-bold">อัปเดตรอบข้อมูลใหม่จากไฟล์ SAP (.xlsx)</h2>
              <p className="text-[11px] text-slate-300">
                รองรับครบทั้ง 6 ไฟล์ (ZCANR030, ZCANR054, ZCAJR001, ZCAIR019_D051–D053)
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-white/15 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs">
          <label className="block border-2 border-dashed border-violet-300 hover:border-violet-500 rounded-2xl p-6 text-center bg-violet-50/40 transition-colors cursor-pointer">
            <FileSpreadsheet className="w-9 h-9 text-violet-600 mx-auto mb-2" />
            <div className="font-bold text-slate-800 text-sm">คลิกเลือกไฟล์ หรือวางไฟล์ SAP (.xlsx) รอบใหม่ที่นี่</div>
            <p className="text-slate-500 mt-1">
              ระบบจะกรองเฉพาะ กฟฟ. D051, D052, D053 และยุบ ZCANR030 เป็นระดับรายบุคคลให้อัตโนมัติ
            </p>
            <input type="file" accept=".xlsx,.xls" multiple onChange={(e) => handleFilePick(e.target.files)} className="hidden" />
          </label>

          {files.length > 0 && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
              <div className="font-semibold text-slate-700">ไฟล์ที่เลือก ({files.length} ไฟล์):</div>
              {files.map((f) => (
                <div key={f.name} className="flex items-center justify-between text-slate-600">
                  <span className="truncate font-mono">{f.name}</span>
                  <span className="tabular-nums text-slate-400">{(f.size / (1024 * 1024)).toFixed(2)} MB</span>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={rotatePrevious}
                onChange={(e) => setRotatePrevious(e.target.checked)}
                className="rounded border-slate-300 text-violet-600"
              />
              <span className="inline-flex items-center gap-1 font-medium">
                <GitCompareArrows className="w-3.5 h-3.5 text-violet-600" />
                เก็บข้อมูลรอบปัจจุบันไว้เป็น "รอบก่อนหน้า (PREV)" เพื่อเปรียบเทียบรายเข้าใหม่/ปิดจบ
              </span>
            </label>

            {sheetConfig.appsScriptUrl && (
              <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncToSheet}
                  onChange={(e) => setSyncToSheet(e.target.checked)}
                  className="rounded border-slate-300 text-violet-600"
                />
                <span className="inline-flex items-center gap-1 font-medium">
                  <UploadCloud className="w-3.5 h-3.5 text-teal-600" />
                  ส่งข้อมูลรอบใหม่ขึ้น Google Sheets อัตโนมัติ (แบบแบ่งชุดไม่ Timeout)
                </span>
              </label>
            )}
          </div>

          {progressText && (
            <div className="rounded-xl bg-violet-50 border border-violet-200 text-violet-800 p-3 font-medium">
              {progressText}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 p-3 font-medium">
              {errorMsg}
            </div>
          )}

          {resultLog.length > 0 && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 space-y-1">
              {resultLog.map((line, i) => (
                <div key={i} className="flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{line}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer"
          >
            ปิด
          </button>
          <button
            type="button"
            disabled={files.length === 0 || processing}
            onClick={handleImport}
            className="rounded-full bg-gradient-to-r from-violet-700 to-purple-600 text-white px-5 py-2 text-xs font-semibold shadow-sm disabled:opacity-40 cursor-pointer"
          >
            {processing ? 'กำลังประมวลผล...' : 'อัปเดตรอบข้อมูลทันที'}
          </button>
        </div>
      </div>
    </div>
  );
}
