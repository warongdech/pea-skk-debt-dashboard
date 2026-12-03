import { useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  Database,
  ExternalLink,
  Loader2,
  Plus,
  RotateCcw,
  Settings,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import {
  getRoleLabel,
  loadRoleAssignments,
  ROOT_SUPER_ADMIN_ID,
  saveRoleAssignments,
  type RoleAssignment,
  type UserRole,
} from '../utils/authService';
import { extractSpreadsheetId, pushStoreToAppsScript, type GoogleSheetConfig } from '../utils/googleSheets';
import { clearCachedDebtStore } from '../utils/localCache';
import type { DebtStore } from '../types/debt';

interface SystemSettingsModalProps {
  open: boolean;
  onClose: () => void;
  currentUserRole: UserRole;
  sheetConfig: GoogleSheetConfig;
  onOpenSheetConfig: () => void;
  onRolesChanged: () => void;
  onDataReset?: (emptyStore: DebtStore) => void;
}

export function SystemSettingsModal({
  open,
  onClose,
  currentUserRole,
  sheetConfig,
  onOpenSheetConfig,
  onRolesChanged,
  onDataReset,
}: SystemSettingsModalProps) {
  const [tab, setTab] = useState<'roles' | 'database'>('roles');
  const [roles, setRoles] = useState<RoleAssignment[]>(() => loadRoleAssignments());
  const [newEmpId, setNewEmpId] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('admin');
  const [newNote, setNewNote] = useState('');
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetText, setResetText] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState('');
  const [ssoUser, setSsoUser] = useState('');
  const [ssoPass, setSsoPass] = useState('');
  const [ssoTesting, setSsoTesting] = useState(false);
  const [ssoResult, setSsoResult] = useState<string>('');
  const [ssoError, setSsoError] = useState<string>('');

  if (!open) return null;

  const isSuperAdmin = currentUserRole === 'super_admin';
  const sheetId = extractSpreadsheetId(sheetConfig.sheetUrlOrId || '');
  const sheetWebUrl = sheetId
    ? `https://docs.google.com/spreadsheets/d/${sheetId}/edit`
    : '';

  const handleAddOrUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    const empId = newEmpId.trim();
    if (!empId) return;
    if (!isSuperAdmin && newRole === 'super_admin') return;

    const entry: RoleAssignment = {
      employeeId: empId,
      role: empId === ROOT_SUPER_ADMIN_ID ? 'super_admin' : newRole,
      note: newNote.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };

    const next = [...roles.filter((r) => r.employeeId !== empId), entry];
    setRoles(next);
    saveRoleAssignments(next);
    onRolesChanged();
    setNewEmpId('');
    setNewNote('');
  };

  const handleDelete = (empId: string) => {
    if (empId === ROOT_SUPER_ADMIN_ID) return;
    const next = roles.filter((r) => r.employeeId !== empId);
    setRoles(next);
    saveRoleAssignments(next);
    onRolesChanged();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden animate-fade-up max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-violet-900 to-indigo-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Settings className="w-5 h-5 text-violet-300" />
            <div>
              <h2 className="text-base font-bold">ตั้งค่าระบบและสิทธิ์ผู้ใช้งาน</h2>
              <p className="text-[11px] text-slate-300">
                สิทธิ์ของคุณ: <strong className="text-white">{getRoleLabel(currentUserRole)}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-4 pb-2 border-b border-slate-100 flex gap-2">
          <button
            type="button"
            onClick={() => setTab('roles')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              tab === 'roles'
                ? 'bg-violet-800 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            กำหนดสิทธิ์รหัสพนักงาน
          </button>

          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setTab('database')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                tab === 'database'
                  ? 'bg-violet-800 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              ลิงก์ฐานข้อมูล (Super Admin)
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          {tab === 'roles' ? (
            <>
              <form
                onSubmit={handleAddOrUpdate}
                className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3"
              >
                <div className="font-bold text-slate-800">เพิ่ม / แก้ไขสิทธิ์รหัสพนักงาน</div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <input
                    type="text"
                    value={newEmpId}
                    onChange={(e) => setNewEmpId(e.target.value)}
                    placeholder="รหัสพนักงาน เช่น 500123"
                    className="sm:col-span-4 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono focus:outline-none focus:border-violet-500"
                  />
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                    className="sm:col-span-4 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold focus:outline-none focus:border-violet-500"
                  >
                    {isSuperAdmin && <option value="super_admin">Super Admin (สิทธิ์สูงสุด + ลิงก์ DB)</option>}
                    <option value="admin">Admin (จัดการสิทธิ์ + อัปเดตไฟล์ SAP)</option>
                    <option value="staff">พนักงาน (ดูข้อมูล + บันทึกติดตามหนี้)</option>
                  </select>
                  <input
                    type="text"
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="หมายเหตุ/ตำแหน่ง (ไม่บังคับ)"
                    className="sm:col-span-4 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:outline-none focus:border-violet-500"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-500">
                    * พนักงานทั่วไปที่ไม่ได้กำหนดในรายการนี้ จะได้สิทธิ์ "พนักงาน (Staff)" อัตโนมัติ
                  </span>
                  <button
                    type="submit"
                    disabled={!newEmpId.trim()}
                    className="inline-flex items-center gap-1 rounded-full bg-violet-800 hover:bg-violet-900 text-white px-4 py-1.5 font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    บันทึกสิทธิ์
                  </button>
                </div>
              </form>

              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-800 text-white text-[11px]">
                      <th className="py-2.5 px-3 text-left font-semibold">รหัสพนักงาน</th>
                      <th className="py-2.5 px-3 text-left font-semibold">ระดับสิทธิ์</th>
                      <th className="py-2.5 px-3 text-left font-semibold">หมายเหตุ</th>
                      <th className="py-2.5 px-3 text-center font-semibold">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {roles.map((r) => (
                      <tr key={r.employeeId} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{r.employeeId}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              r.role === 'super_admin'
                                ? 'bg-violet-100 text-violet-900'
                                : r.role === 'admin'
                                  ? 'bg-indigo-100 text-indigo-900'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {getRoleLabel(r.role)}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{r.note || '-'}</td>
                        <td className="py-2.5 px-3 text-center">
                          {r.employeeId === ROOT_SUPER_ADMIN_ID ? (
                            <span className="text-[10px] text-slate-400">หลัก (ลบไม่ได้)</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleDelete(r.employeeId)}
                              className="p-1.5 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="ลบสิทธิ์"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 space-y-3">
                <div className="font-bold text-violet-950 text-sm flex items-center gap-2">
                  <Database className="w-4 h-4 text-violet-700" />
                  ลิงก์ไปยังฐานข้อมูลระบบ (สำหรับ Super Admin)
                </div>

                <div className="space-y-2.5">
                  <div className="rounded-xl bg-white border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 overflow-hidden">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-slate-800">1. Google Sheets Database</div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">
                        {sheetWebUrl || 'ยังไม่ได้ผูก Google Sheet URL'}
                      </div>
                    </div>
                    {sheetWebUrl ? (
                      <a
                        href={sheetWebUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-violet-800 hover:bg-violet-900 text-white px-3.5 py-1.5 font-semibold shrink-0"
                      >
                        เปิด Google Sheet <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenSheetConfig();
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-slate-800 text-white px-3.5 py-1.5 font-semibold cursor-pointer shrink-0"
                      >
                        <Cloud className="w-3 h-3" /> ตั้งค่าเชื่อมต่อ
                      </button>
                    )}
                  </div>

                  <div className="rounded-xl bg-white border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 overflow-hidden">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-slate-800">2. Google Apps Script Web App Endpoint</div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">
                        {sheetConfig.appsScriptUrl || 'ยังไม่ได้ตั้งค่า Apps Script URL'}
                      </div>
                    </div>
                    {sheetConfig.appsScriptUrl && (
                      <a
                        href={sheetConfig.appsScriptUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-indigo-700 hover:bg-indigo-800 text-white px-3.5 py-1.5 font-semibold shrink-0"
                      >
                        เปิด Endpoint <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  <div className="rounded-xl bg-white border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 overflow-hidden">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-slate-800">3. Static Snapshot JSON (ข้อมูลตั้งต้นในเว็บ)</div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">/data/debt-data.json</div>
                    </div>
                    <a
                      href="/data/debt-data.json"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-slate-700 hover:bg-slate-800 text-white px-3.5 py-1.5 font-semibold shrink-0"
                    >
                      เปิดไฟล์ JSON <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>

              {currentUserRole === 'super_admin' && (
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 space-y-3">
                  <div>
                    <div className="font-bold text-indigo-950 flex items-center gap-1.5">
                      <Shield className="w-4 h-4 text-indigo-700" />
                      ทดสอบดูค่าจาก API Login SSO (d1-aed.com/v1/auth/verify)
                    </div>
                    <p className="text-[11px] text-indigo-800 mt-0.5">
                      กรอกรหัสพนักงานและรหัสผ่านเพื่อดูโครงสร้าง JSON ทั้งหมดที่ API ส่งกลับมา (ไม่บันทึกรหัสผ่านและไม่เปลี่ยน Session ปัจจุบัน)
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={ssoUser}
                      onChange={(e) => setSsoUser(e.target.value)}
                      placeholder="รหัสพนักงาน (เช่น 495199)"
                      className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <input
                      type="password"
                      value={ssoPass}
                      onChange={(e) => setSsoPass(e.target.value)}
                      placeholder="รหัสผ่าน SSO"
                      className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      disabled={ssoTesting || !ssoUser.trim() || !ssoPass}
                      onClick={async () => {
                        setSsoTesting(true);
                        setSsoError('');
                        setSsoResult('');
                        try {
                          const res = await fetch('/api/auth/verify', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              username: ssoUser.trim(),
                              password: ssoPass,
                              inspect: true,
                            }),
                          });
                          const data = await res.json();
                          if (!res.ok) {
                            setSsoError(data?.error || `HTTP ${res.status}`);
                          }
                          setSsoResult(JSON.stringify(data, null, 2));
                        } catch (err) {
                          setSsoError(err instanceof Error ? err.message : 'เชื่อมต่อ API ไม่สำเร็จ');
                        } finally {
                          setSsoTesting(false);
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-40 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                    >
                      {ssoTesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Shield className="w-3.5 h-3.5" />}
                      {ssoTesting ? 'กำลังตรวจสอบ...' : 'เรียกดูค่าจาก API'}
                    </button>
                  </div>

                  {ssoError && (
                    <div className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                      {ssoError}
                    </div>
                  )}

                  {ssoResult && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-indigo-900">
                        <span>ผลลัพธ์ JSON จาก API:</span>
                        <button
                          type="button"
                          onClick={() => navigator.clipboard?.writeText(ssoResult)}
                          className="text-indigo-700 hover:underline cursor-pointer"
                        >
                          คัดลอก JSON
                        </button>
                      </div>
                      <pre className="rounded-xl bg-slate-900 text-emerald-300 p-3 text-[11px] font-mono overflow-x-auto max-h-56">
                        {ssoResult}
                      </pre>
                    </div>
                  )}
                </div>
              )}

              {currentUserRole === 'super_admin' && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-bold text-rose-900 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-rose-600" />
                        ล้างข้อมูลทั้งหมดเพื่อเริ่มต้นใช้งาน (Reset Database)
                      </div>
                      <p className="text-[11px] text-rose-800 mt-1">
                        ล้างข้อมูลหนี้, ประวัติ HISTORY และแคชในเครื่องทั้งหมด (ไม่กระทบสิทธิ์พนักงานและการตั้งค่าเชื่อมต่อ Google Sheets)
                      </p>
                    </div>
                    {!resetConfirmOpen && (
                      <button
                        type="button"
                        onClick={() => {
                          setResetConfirmOpen(true);
                          setResetText('');
                          setResetError('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 font-semibold cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> ล้างข้อมูลทั้งหมด
                      </button>
                    )}
                  </div>

                  {resetConfirmOpen && (
                    <div className="rounded-xl bg-white border border-rose-200 p-3.5 space-y-3">
                      <p className="text-[11px] font-semibold text-rose-800">
                        พิมพ์คำว่า <span className="font-mono font-bold bg-rose-100 px-1.5 py-0.5 rounded">RESET</span> เพื่อยืนยันการล้างข้อมูลทั้งหมด:
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={resetText}
                          onChange={(e) => setResetText(e.target.value)}
                          placeholder="พิมพ์ RESET"
                          className="flex-1 rounded-xl border border-rose-300 px-3 py-2 text-xs font-mono uppercase focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                        <button
                          type="button"
                          disabled={resetting || resetText.trim().toUpperCase() !== 'RESET'}
                          onClick={async () => {
                            setResetting(true);
                            setResetError('');
                            try {
                              const emptyStore: DebtStore = {
                                current: {
                                  reportDate: '',
                                  reportDateThai: 'ยังไม่มีข้อมูล',
                                  generatedAt: new Date().toISOString(),
                                  zcanr030Summary: [],
                                  zcanr030Overdue: [],
                                  zcair019: [],
                                  zcanr054: [],
                                  zcajr001Plans: [],
                                },
                                previous: null,
                                history: [],
                              };
                              if (sheetConfig.mode === 'apps_script' && sheetConfig.appsScriptUrl.trim()) {
                                await pushStoreToAppsScript(sheetConfig.appsScriptUrl, emptyStore);
                              }
                              await clearCachedDebtStore();
                              onDataReset?.(emptyStore);
                              setResetConfirmOpen(false);
                              onClose();
                            } catch (err) {
                              setResetError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการล้างข้อมูล');
                            } finally {
                              setResetting(false);
                            }
                          }}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white px-4 py-2 font-semibold cursor-pointer"
                        >
                          {resetting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                          {resetting ? 'กำลังล้างข้อมูล...' : 'ยืนยันล้างข้อมูล'}
                        </button>
                        <button
                          type="button"
                          disabled={resetting}
                          onClick={() => setResetConfirmOpen(false)}
                          className="rounded-xl border border-slate-200 px-3 py-2 font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                      </div>
                      {resetError && (
                        <p className="text-[11px] font-semibold text-rose-700">{resetError}</p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-5 py-2 text-xs font-semibold bg-slate-900 text-white hover:bg-violet-800 cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
