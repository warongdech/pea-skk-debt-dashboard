import { useState } from 'react';
import { Check, Cloud, Code2, Copy, Download, RefreshCw, UploadCloud, X } from 'lucide-react';
import type { DebtStore } from '../types/debt';
import {
  APPS_SCRIPT_CODE,
  exportGoogleSheetsTemplate,
  fetchStoreFromGoogleSheet,
  pushStoreToAppsScript,
  saveSheetConfig,
  type GoogleSheetConfig,
} from '../utils/googleSheets';

interface GoogleSheetsModalProps {
  open: boolean;
  onClose: () => void;
  config: GoogleSheetConfig;
  store: DebtStore;
  onConfigSaved: (cfg: GoogleSheetConfig) => void;
  onStoreSynced: (next: DebtStore, label: string) => void;
}

export function GoogleSheetsModal({
  open,
  onClose,
  config,
  store,
  onConfigSaved,
  onStoreSynced,
}: GoogleSheetsModalProps) {
  const [draft, setDraft] = useState<GoogleSheetConfig>(config);
  const [loading, setLoading] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showScript, setShowScript] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleSync = async () => {
    setLoading(true);
    setStatusMsg(null);
    try {
      saveSheetConfig(draft);
      onConfigSaved(draft);
      const fresh = await fetchStoreFromGoogleSheet(draft);
      onStoreSynced(
        fresh,
        draft.mode === 'apps_script' ? 'Google Apps Script (ออนไลน์)' : 'Google Sheets (ออนไลน์)'
      );
      setStatusMsg({
        type: 'ok',
        text: `ดึงข้อมูลสำเร็จ! (030 ค้างชำระ: ${fresh.current.zcanr030Overdue.length.toLocaleString('th-TH')} ราย | 054: ${fresh.current.zcanr054.length.toLocaleString('th-TH')} รายการ | ประวัติ ${fresh.history.length} รอบ)`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อ Google Sheets ได้',
      });
    } finally {
      setLoading(false);
    }
  };

  const handlePushToSheet = async () => {
    if (!draft.appsScriptUrl.trim()) {
      setStatusMsg({ type: 'err', text: 'กรุณากรอก Apps Script Web App URL ก่อนส่งข้อมูลขึ้น Google Sheets' });
      return;
    }
    setPushing(true);
    setStatusMsg(null);
    setProgressText('');
    try {
      saveSheetConfig(draft);
      onConfigSaved(draft);
      await pushStoreToAppsScript(draft.appsScriptUrl, store, (msg) => setProgressText(msg));
      setProgressText('');
      setStatusMsg({
        type: 'ok',
        text: 'ส่งข้อมูลชุดปัจจุบันขึ้น Google Sheets (แบบ Hybrid + หมุนรอบ PREV) เรียบร้อยแล้ว!',
      });
    } catch (err) {
      setProgressText('');
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'ส่งข้อมูลไม่สำเร็จ',
      });
    } finally {
      setPushing(false);
    }
  };

  const handleCopyScript = () => {
    navigator.clipboard.writeText(APPS_SCRIPT_CODE);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden animate-fade-up max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 bg-gradient-to-r from-violet-700 via-purple-600 to-teal-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Cloud className="w-5 h-5" />
            <div>
              <h2 className="text-base font-bold">เชื่อมต่อฐานข้อมูล Google Sheets (โครงสร้าง Hybrid)</h2>
              <p className="text-[11px] text-violet-100">
                เก็บ 2 รอบล่าสุด (CUR + PREV) เพื่อเทียบเข้าใหม่/ปิดจบ + เก็บ HISTORY ย้อนหลังตลอดปี
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-white/20 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto text-xs">
          <div className="rounded-2xl bg-teal-50/70 border border-teal-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-bold text-teal-900 text-sm">
                ขั้นที่ 1: ดาวน์โหลดไฟล์ฐานข้อมูลตั้งต้น (7 แท็บ) เพื่อนำเข้า Google Sheets
              </div>
              <p className="text-teal-800/80 mt-0.5">
                รวมแท็บ META, HISTORY, R030_SUMMARY, R030_CUR, I019_CUR, N054_CUR, J001_CUR พร้อมใช้งานทันที
              </p>
            </div>
            <button
              type="button"
              onClick={() => exportGoogleSheetsTemplate(store)}
              className="inline-flex items-center gap-1.5 shrink-0 rounded-full bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 font-semibold shadow-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              ดาวน์โหลดไฟล์นำเข้า Sheet
            </button>
          </div>

          <div className="space-y-3">
            <div className="font-bold text-slate-800 text-sm">ขั้นที่ 2: เลือกรูปแบบการเชื่อมต่อ</div>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100">
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, mode: 'sheet_id' }))}
                className={`py-2 px-3 rounded-xl font-semibold transition-all cursor-pointer ${
                  draft.mode === 'sheet_id' ? 'bg-white text-violet-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                1) ใส่ลิงก์ Google Sheet (อ่านสด)
              </button>
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, mode: 'apps_script' }))}
                className={`py-2 px-3 rounded-xl font-semibold transition-all cursor-pointer ${
                  draft.mode === 'apps_script' ? 'bg-white text-violet-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                2) ผ่าน Apps Script (อ่าน + ซิงค์รอบใหม่)
              </button>
            </div>

            {draft.mode === 'sheet_id' ? (
              <div className="space-y-1.5">
                <label className="block font-semibold text-slate-700">Google Sheet URL หรือ Spreadsheet ID</label>
                <input
                  type="text"
                  value={draft.sheetUrlOrId}
                  onChange={(e) => setDraft((d) => ({ ...d, sheetUrlOrId: e.target.value }))}
                  placeholder="https://docs.google.com/spreadsheets/d/xxxxxxxxxxxx/edit"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs focus:outline-none focus:border-violet-500"
                />
                <p className="text-[11px] text-slate-500">
                  * ตั้งค่าแชร์ Google Sheet เป็น "ทุกคนที่มีลิงก์ → ผู้มีสิทธิ์อ่าน"
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                <label className="block font-semibold text-slate-700">Google Apps Script Web App URL</label>
                <input
                  type="text"
                  value={draft.appsScriptUrl}
                  onChange={(e) => setDraft((d) => ({ ...d, appsScriptUrl: e.target.value }))}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs focus:outline-none focus:border-violet-500"
                />
                <button
                  type="button"
                  onClick={() => setShowScript((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-violet-700 font-semibold hover:underline cursor-pointer"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  {showScript ? 'ซ่อนโค้ด Apps Script (Code.gs)' : 'ดูโค้ด Apps Script (Code.gs) รุ่น Hybrid + แบ่งชุดไม่ Timeout'}
                </button>
                {showScript && (
                  <div className="relative rounded-2xl bg-slate-900 text-slate-100 p-3 font-mono text-[11px] max-h-48 overflow-auto">
                    <button
                      type="button"
                      onClick={handleCopyScript}
                      className="sticky top-0 float-right inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-white/25 px-2.5 py-1 text-[10px] font-sans font-semibold text-white cursor-pointer"
                    >
                      {copied ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                      {copied ? 'คัดลอกแล้ว' : 'คัดลอกโค้ด'}
                    </button>
                    <pre className="whitespace-pre-wrap">{APPS_SCRIPT_CODE}</pre>
                  </div>
                )}
              </div>
            )}

            <label className="flex items-center gap-2 pt-1 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.autoSync}
                onChange={(e) => setDraft((d) => ({ ...d, autoSync: e.target.checked }))}
                className="rounded border-slate-300 text-violet-600"
              />
              <span>ดึงข้อมูลจาก Google Sheets อัตโนมัติทุกครั้งที่เปิดหน้า Dashboard</span>
            </label>
          </div>

          {progressText && (
            <div className="rounded-xl bg-violet-50 border border-violet-200 text-violet-800 p-3 font-medium">
              {progressText}
            </div>
          )}

          {statusMsg && (
            <div
              className={`rounded-xl p-3 font-medium ${
                statusMsg.type === 'ok'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {statusMsg.text}
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          {draft.mode === 'apps_script' ? (
            <button
              type="button"
              disabled={pushing}
              onClick={handlePushToSheet}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              {pushing ? 'กำลังส่งขึ้น Sheet...' : 'ส่งข้อมูลชุดปัจจุบันขึ้น Sheet'}
            </button>
          ) : (
            <span className="text-[11px] text-slate-500">การตั้งค่าจะถูกบันทึกไว้ในเบราว์เซอร์</span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer"
            >
              ปิด
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={handleSync}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-700 to-purple-600 text-white px-5 py-2 text-xs font-semibold shadow-sm disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'กำลังซิงค์ข้อมูล...' : 'บันทึกและดึงข้อมูลสด'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
