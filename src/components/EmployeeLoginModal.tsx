import { useState } from 'react';
import { Eye, EyeOff, KeyRound, ShieldCheck, UserCheck, X } from 'lucide-react';
import type { EmployeeSession } from '../types/followup';
import { loginEmployee } from '../utils/authService';

interface EmployeeLoginModalProps {
  open: boolean;
  onClose: () => void;
  onLoggedIn: (session: EmployeeSession) => void;
}

export function EmployeeLoginModal({ open, onClose, onLoggedIn }: EmployeeLoginModalProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const session = await loginEmployee(username, password);
      onLoggedIn(session);
      setUsername('');
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden animate-fade-up">
        <div className="px-6 py-4 bg-gradient-to-r from-violet-700 to-purple-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5" />
            <div>
              <h2 className="text-base font-bold">เข้าสู่ระบบพนักงาน PEA</h2>
              <p className="text-[11px] text-violet-100">
                ยืนยันตัวตนผ่านระบบกลางองค์กรเพื่อบันทึกการติดตามหนี้
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-white/20 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="block font-semibold text-slate-700">รหัสพนักงาน (Username)</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="กรอกรหัสพนักงาน"
              autoFocus
              autoComplete="username"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-violet-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-semibold text-slate-700">รหัสผ่าน (Password)</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="กรอกรหัสผ่าน"
                autoComplete="current-password"
                className="w-full rounded-xl border border-slate-200 pl-3.5 pr-10 py-2.5 text-sm focus:outline-none focus:border-violet-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-violet-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600">
            <div className="font-semibold text-slate-700 flex items-center gap-1">
              <KeyRound className="w-3.5 h-3.5 text-violet-600" /> การเชื่อมต่อปลอดภัยฝั่ง Backend
            </div>
            <p className="mt-0.5">
              ระบบส่งคำขอตรวจสอบสิทธิ์ผ่าน Netlify Function ไปยัง{' '}
              <span className="font-mono">d1-aed.com/v1/auth/verify</span> โดยไม่เก็บรหัสผ่านและไม่เปิดเผย API Key บนเบราว์เซอร์
            </p>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 p-3 font-medium">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={loading || !username.trim() || !password}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-700 to-purple-600 text-white px-5 py-2 font-semibold shadow-sm disabled:opacity-40 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              {loading ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
