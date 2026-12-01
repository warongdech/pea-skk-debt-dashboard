import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, UserCheck, Zap } from 'lucide-react';
import type { EmployeeSession } from '../types/followup';
import { loginEmployee } from '../utils/authService';

interface LoginPageProps {
  onLoggedIn: (session: EmployeeSession) => void;
}

export function LoginPage({ onLoggedIn }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const session = await loginEmployee(username, password);
      onLoggedIn(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'รหัสพนักงานหรือรหัสผ่านไม่ถูกต้อง');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md glass-card rounded-3xl overflow-hidden shadow-2xl border border-slate-200/80 animate-fade-up">
        {/* Top Gradient Header */}
        <div className="px-7 py-6 bg-gradient-to-br from-violet-800 via-purple-700 to-teal-600 text-white relative overflow-hidden">
          <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/10 blur-xl pointer-events-none" />
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shadow-sm">
              <Zap className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="text-xs font-semibold text-violet-100">
                การไฟฟ้าส่วนภูมิภาคจังหวัดสกลนคร
              </div>
              <h1 className="text-lg font-extrabold tracking-tight">
                PEA Debt Hub
              </h1>
            </div>
          </div>
          <p className="mt-3 text-xs text-violet-100/90 leading-relaxed">
            ระบบติดตามลูกหนี้ค่าไฟฟ้าและลูกหนี้อื่น (D051–D053)
            กรุณายืนยันตัวตนด้วยรหัสพนักงาน กฟภ. ก่อนเข้าใช้งาน
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-7 space-y-4 text-xs bg-white/90">
          <div className="space-y-1.5">
            <label className="block font-semibold text-slate-700">
              รหัสพนักงาน (Username)
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="กรอกรหัสพนักงาน"
              autoFocus
              autoComplete="username"
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-mono focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-semibold text-slate-700">
              รหัสผ่าน (Password)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="กรอกรหัสผ่าน"
                autoComplete="current-password"
                className="w-full rounded-xl border border-slate-200 bg-white pl-4 pr-11 py-3 text-sm focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                title={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-violet-700 hover:bg-violet-50 transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 p-3 font-medium flex items-start gap-2">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !username.trim() || !password}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-700 via-purple-600 to-teal-600 text-white py-3 px-5 text-sm font-bold shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all disabled:opacity-45 disabled:hover:translate-y-0 cursor-pointer"
          >
            <UserCheck className="w-4 h-4" />
            {loading ? 'กำลังตรวจสอบสิทธิ์...' : 'เข้าสู่ระบบ'}
          </button>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
              ตรวจสอบสิทธิ์ผ่านระบบกลาง กฟภ.
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-slate-400">
              <KeyRound className="w-3 h-3" /> HTTPS
            </span>
          </div>
        </form>
      </div>

      <p className="mt-5 text-[11px] text-slate-500 text-center">
        แผนกบริหารรายได้ค่าไฟฟ้า • การไฟฟ้าส่วนภูมิภาคจังหวัดสกลนคร
      </p>
    </div>
  );
}
