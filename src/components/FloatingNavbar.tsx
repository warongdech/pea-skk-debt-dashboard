import { useEffect, useState } from 'react';
import {
  Cloud,
  FileSpreadsheet,
  Home,
  LogIn,
  LogOut,
  Menu,
  Settings,
  Upload,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import type { EmployeeSession } from '../types/followup';

export type MainPage = 'electricity' | 'other';

interface FloatingNavbarProps {
  activePage: MainPage;
  onPageChange: (page: MainPage) => void;
  onGoHome: () => void;
  onOpenSheetModal: () => void;
  onOpenUploadModal: () => void;
  onOpenSettingsModal: () => void;
  onOpenLoginModal: () => void;
  onLogout: () => void;
  employee: EmployeeSession | null;
  isAdmin: boolean;
  dataSourceLabel: string;
  isSheetConnected: boolean;
}

export function FloatingNavbar({
  activePage,
  onPageChange,
  onGoHome,
  onOpenSheetModal,
  onOpenUploadModal,
  onOpenSettingsModal,
  onOpenLoginModal,
  onLogout,
  employee,
  isAdmin,
  dataSourceLabel,
  isSheetConnected,
}: FloatingNavbarProps) {
  const [compact, setCompact] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 120);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className="sticky top-4 z-40 px-4 sm:px-6 lg:px-8 pointer-events-none">
      <div
        className={`mx-auto max-w-7xl flex transition-all duration-300 ${
          compact ? 'justify-end' : 'justify-between'
        }`}
      >
        <nav
          className={`pointer-events-auto flex items-center gap-2 rounded-full bg-white/80 backdrop-blur-md border border-slate-200/70 shadow-sm transition-all duration-300 ${
            compact ? 'px-3 py-2 shadow-md' : 'w-full justify-between px-4 py-2.5'
          }`}
        >
          {/* Brand */}
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center gap-2.5 text-left group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-violet-700 via-purple-600 to-teal-500 flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform">
              <Zap className="w-4.5 h-4.5" />
            </div>
            {!compact && (
              <div className="leading-tight">
                <div className="text-sm font-bold text-slate-900 tracking-tight">
                  PEA สกลนคร <span className="text-violet-800">Debt Hub</span>
                </div>
                <div className="text-[11px] text-slate-500 font-medium">
                  แผนกบริหารรายได้ค่าไฟฟ้า
                </div>
              </div>
            )}
          </button>

          {/* 2 Main Reports Switcher */}
          <div className="hidden md:flex items-center gap-1 bg-slate-100/85 p-1 rounded-full border border-slate-200/60">
            <button
              type="button"
              onClick={() => onPageChange('electricity')}
              className={`flex items-center gap-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                compact ? 'px-3 py-1.5' : 'px-4 py-2'
              } ${
                activePage === 'electricity'
                  ? 'bg-gradient-to-r from-violet-700 to-purple-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{compact ? 'ลูกหนี้ค่าไฟฟ้า' : 'รายงาน 1: ลูกหนี้ค่าไฟฟ้า (030 • 019 • 001)'}</span>
            </button>

            <button
              type="button"
              onClick={() => onPageChange('other')}
              className={`flex items-center gap-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                compact ? 'px-3 py-1.5' : 'px-4 py-2'
              } ${
                activePage === 'other'
                  ? 'bg-gradient-to-r from-indigo-700 to-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{compact ? 'ลูกหนี้อื่น' : 'รายงาน 2: ลูกหนี้อื่น (054 • 001)'}</span>
            </button>
          </div>

          {/* Right Actions */}
          <div className="hidden sm:flex items-center gap-1.5">
            <button
              type="button"
              onClick={onGoHome}
              title="กลับหน้าแรก"
              className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:border-violet-300 hover:text-violet-800 transition-colors cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              {!compact && <span>หน้าแรก</span>}
            </button>

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={onOpenSheetModal}
                  title={dataSourceLabel}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border transition-all cursor-pointer ${
                    isSheetConnected
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-violet-300 hover:text-violet-800'
                  }`}
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span>{compact ? 'Sheet' : isSheetConnected ? 'Sheet ออนไลน์' : 'Google Sheet'}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenUploadModal}
                  className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white hover:bg-violet-800 transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{compact ? 'อัปเดต' : 'อัปเดต SAP'}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenSettingsModal}
                  title="ตั้งค่าระบบและสิทธิ์ผู้ใช้งาน"
                  className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:border-violet-300 hover:text-violet-800 transition-colors cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  {!compact && <span>ตั้งค่าระบบ</span>}
                </button>
              </>
            )}

            {employee ? (
              <div className="flex items-center gap-1 rounded-full bg-violet-50 border border-violet-200 pl-2.5 pr-1.5 py-1 text-xs font-semibold text-violet-800">
                <UserCheck className="w-3.5 h-3.5 text-violet-600" />
                <span className="font-mono">{employee.employeeId}</span>
                <button
                  type="button"
                  onClick={onLogout}
                  title="ออกจากระบบ"
                  className="p-1 rounded-full hover:bg-violet-200/70 text-violet-700 cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenLoginModal}
                className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold bg-violet-50 text-violet-800 border border-violet-200 hover:bg-violet-100 transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{compact ? 'Login' : 'เข้าสู่ระบบพนักงาน'}</span>
              </button>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-2 rounded-full text-slate-600 hover:bg-slate-100 cursor-pointer"
            aria-label="เปิดเมนู"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </nav>
      </div>

      {mobileMenuOpen && (
        <div className="pointer-events-auto md:hidden mt-2 mx-auto max-w-7xl rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-xl p-3 space-y-1.5">
          <button
            type="button"
            onClick={() => {
              onPageChange('electricity');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold ${
              activePage === 'electricity'
                ? 'bg-gradient-to-r from-violet-700 to-purple-600 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Zap className="w-4 h-4" />
            รายงาน 1: ลูกหนี้ค่าไฟฟ้า
          </button>
          <button
            type="button"
            onClick={() => {
              onPageChange('other');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold ${
              activePage === 'other'
                ? 'bg-gradient-to-r from-indigo-700 to-blue-600 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            รายงาน 2: ลูกหนี้อื่น
          </button>
          {isAdmin && (
            <div className="pt-2 border-t border-slate-100 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onOpenSheetModal();
                  setMobileMenuOpen(false);
                }}
                className="flex-1 py-2 rounded-xl text-xs font-semibold bg-violet-50 text-violet-800 border border-violet-200"
              >
                Google Sheets
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenUploadModal();
                  setMobileMenuOpen(false);
                }}
                className="flex-1 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white"
              >
                อัปเดตรอบใหม่
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
