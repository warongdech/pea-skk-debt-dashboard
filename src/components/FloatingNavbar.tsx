import { useEffect, useState } from 'react';
import {
  Cloud,
  FileSpreadsheet,
  History,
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

export type MainPage = 'electricity' | 'normal' | 'adjusted' | 'other' | 'other1291' | 'history';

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
          className={`pointer-events-auto flex items-center gap-3 rounded-full bg-white/85 backdrop-blur-md border border-slate-200/80 shadow-sm transition-all duration-300 ${
            compact ? 'px-3 py-1.5 shadow-md' : 'w-full justify-between px-3.5 py-2'
          }`}
        >
          {/* Brand */}
          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center gap-2.5 text-left group cursor-pointer shrink-0"
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-700 to-indigo-600 flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            {!compact && (
              <div className="leading-tight whitespace-nowrap">
                <div className="text-sm font-bold text-slate-900 tracking-tight">
                  PEA สกลนคร <span className="text-violet-700">Debt Hub</span>
                </div>
                <div className="text-[11px] text-slate-500 font-medium">
                  แผนกบริหารรายได้ค่าไฟฟ้า
                </div>
              </div>
            )}
          </button>

          {/* 5 Main Reports Switcher */}
          <div className="hidden md:flex items-center gap-1 bg-slate-100/90 p-1 rounded-full border border-slate-200/60 shrink-0">
            <button
              type="button"
              onClick={() => onPageChange('electricity')}
              title="หน้าแรกแดชบอร์ดภาพรวมลูกหนี้ค่าไฟฟ้า"
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activePage === 'electricity'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Home className={`w-3.5 h-3.5 ${activePage === 'electricity' ? 'text-violet-600' : ''}`} />
              <span>ภาพรวมค่าไฟฟ้า</span>
            </button>

            <button
              type="button"
              onClick={() => onPageChange('normal')}
              title="รายละเอียดลูกหนี้ค่าไฟฟ้าปกติ (ZCANR030)"
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activePage === 'normal'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Zap className={`w-3.5 h-3.5 ${activePage === 'normal' ? 'text-violet-600' : ''}`} />
              <span>ค่าไฟฟ้าปกติ</span>
            </button>

            <button
              type="button"
              onClick={() => onPageChange('adjusted')}
              title="ลูกหนี้ค่าไฟฟ้าปรับปรุง (AJ / AA / AQ / AZ / 12010020)"
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activePage === 'adjusted'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Zap className={`w-3.5 h-3.5 ${activePage === 'adjusted' ? 'text-amber-600' : ''}`} />
              <span>ค่าไฟฟ้าปรับปรุง</span>
            </button>

            <button
              type="button"
              onClick={() => onPageChange('other')}
              title="ลูกหนี้อื่นตามคำร้อง Y1–Y4 / ละเมิด / ไม่มีคำร้อง (054 • 001)"
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activePage === 'other'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <FileSpreadsheet className={`w-3.5 h-3.5 ${activePage === 'other' ? 'text-indigo-600' : ''}`} />
              <span>ลูกหนี้อื่น (Y1–Y4)</span>
            </button>

            <button
              type="button"
              onClick={() => onPageChange('other1291')}
              title="บัญชี 12910030 ลูกหนี้อื่นจากการใช้กระแสไฟฟ้า"
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activePage === 'other1291'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <FileSpreadsheet className={`w-3.5 h-3.5 ${activePage === 'other1291' ? 'text-sky-600' : ''}`} />
              <span>12910030</span>
            </button>

            <button
              type="button"
              onClick={() => onPageChange('history')}
              title="ค้นหาประวัติการติดตามหนี้ทั้งหมด (รวมหนี้ที่ปิดจบ/หายไปแล้ว)"
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activePage === 'history'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <History className={`w-3.5 h-3.5 ${activePage === 'history' ? 'text-emerald-600' : ''}`} />
              <span>ประวัติติดตาม</span>
            </button>
          </div>

          {/* Right Actions */}
          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onGoHome}
              title="กลับหน้าแรก"
              aria-label="กลับหน้าแรก"
              className="w-8 h-8 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Home className="w-4 h-4" />
            </button>

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={onOpenSheetModal}
                  title={dataSourceLabel}
                  className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium bg-white text-slate-700 border border-slate-200/80 hover:border-slate-300 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isSheetConnected ? 'bg-emerald-500' : 'bg-slate-300'
                    }`}
                  />
                  <Cloud className="w-3.5 h-3.5 text-slate-500" />
                  <span>Sheet</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenUploadModal}
                  className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{compact ? 'อัปเดต' : 'อัปเดต SAP'}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenSettingsModal}
                  title="ตั้งค่าระบบและสิทธิ์ผู้ใช้งาน"
                  aria-label="ตั้งค่าระบบและสิทธิ์ผู้ใช้งาน"
                  className="w-8 h-8 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </>
            )}

            {employee ? (
              <div className="flex items-center gap-1 rounded-full bg-slate-100/80 border border-slate-200/70 pl-2.5 pr-1 py-1 text-xs font-medium text-slate-700 whitespace-nowrap">
                <UserCheck className="w-3.5 h-3.5 text-violet-600" />
                <span className="font-mono">{employee.employeeId}</span>
                <button
                  type="button"
                  onClick={onLogout}
                  title="ออกจากระบบ"
                  aria-label="ออกจากระบบ"
                  className="p-1 rounded-full hover:bg-slate-200/80 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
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
