import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import type { DebtStore, MainOfficeCode } from './types/debt';
import type {
  EmployeeSession,
  FollowupNote,
  FollowupStatus,
  FollowupTarget,
} from './types/followup';
import { FloatingNavbar, type MainPage } from './components/FloatingNavbar';
import { ElectricityDashboard } from './components/ElectricityDashboard';
import { OtherDebtDashboard } from './components/OtherDebtDashboard';
import { GoogleSheetsModal } from './components/GoogleSheetsModal';
import { SapUploadModal } from './components/SapUploadModal';
import { EmployeeLoginModal } from './components/EmployeeLoginModal';
import { SystemSettingsModal } from './components/SystemSettingsModal';
import { LoginPage } from './components/LoginPage';
import { FollowupTimelineModal } from './components/FollowupTimelineModal';
import { buildSimulatedPreviousStore } from './utils/deltaEngine';
import {
  clearEmployeeSession,
  getUserRole,
  hasPermission,
  loadEmployeeSession,
} from './utils/authService';
import {
  fetchFollowupNotesFromSheet,
  getLatestNoteMap,
  getTimelineForKey,
  loadLocalFollowupNotes,
  pushFollowupNoteToSheet,
  saveLocalFollowupNotes,
} from './utils/followupService';
import {
  fetchStoreFromGoogleSheet,
  loadSheetConfig,
  type GoogleSheetConfig,
} from './utils/googleSheets';

export default function App() {
  const [store, setStore] = useState<DebtStore | null>(null);
  const [loading, setLoading] = useState(true);
  const [activePage, setActivePage] = useState<MainPage>('electricity');
  const [selectedMainOffice, setSelectedMainOffice] = useState<'ALL' | MainOfficeCode>('ALL');
  const [demoMode, setDemoMode] = useState(false);

  const [sheetConfig, setSheetConfig] = useState<GoogleSheetConfig>(() => loadSheetConfig());
  const [sheetModalOpen, setSheetModalOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [homeKey, setHomeKey] = useState(0);
  const [, setRoleTick] = useState(0);
  const [dataSourceLabel, setDataSourceLabel] = useState('ข้อมูลชุดตั้งต้น SAP 6 ไฟล์ (D051–D053)');
  const [isSheetConnected, setIsSheetConnected] = useState(false);

  const [employee, setEmployee] = useState<EmployeeSession | null>(() => loadEmployeeSession());
  const [followupNotes, setFollowupNotes] = useState<FollowupNote[]>(() => loadLocalFollowupNotes());
  const [activeFollowupTarget, setActiveFollowupTarget] = useState<FollowupTarget | null>(null);
  const [toastMsg, setToastMsg] = useState<string>('');

  const isAdmin = hasPermission(employee, 'admin_sync');
  const currentUserRole = getUserRole(employee);

  const handleGoHome = () => {
    setActivePage('electricity');
    setHomeKey((k) => k + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 5000);
  };

  useEffect(() => {
    let mounted = true;

    async function init() {
      try {
        const res = await fetch('/data/debt-data.json');
        const initial: DebtStore = await res.json();
        if (mounted) {
          setStore(initial);
          setLoading(false);
        }

        const cfg = loadSheetConfig();
        const hasTarget =
          (cfg.mode === 'sheet_id' && cfg.sheetUrlOrId.trim()) ||
          (cfg.mode === 'apps_script' && cfg.appsScriptUrl.trim());
        if (cfg.autoSync && hasTarget) {
          try {
            const [live, remoteNotes] = await Promise.all([
              fetchStoreFromGoogleSheet(cfg),
              fetchFollowupNotesFromSheet(cfg).catch(() => []),
            ]);
            if (mounted && (live.current.zcanr030Overdue.length > 0 || live.current.zcanr054.length > 0)) {
              setStore(live);
              setIsSheetConnected(true);
              setDataSourceLabel('Google Sheets (ซิงค์ออนไลน์แล้ว)');
            }
            if (mounted && remoteNotes.length > 0) {
              setFollowupNotes((prev) => {
                const byId = new Map(prev.map((n) => [n.id, n]));
                for (const rn of remoteNotes) byId.set(rn.id, rn);
                const merged = Array.from(byId.values());
                saveLocalFollowupNotes(merged);
                return merged;
              });
            }
          } catch {
            // keep local snapshot
          }
        }
      } catch {
        if (mounted) setLoading(false);
      }
    }

    init();
    return () => {
      mounted = false;
    };
  }, []);

  const effectiveStore = useMemo(() => {
    if (!store) return null;
    if (demoMode && !store.previous) {
      return buildSimulatedPreviousStore(store);
    }
    return store;
  }, [store, demoMode]);

  const latestNoteMap = useMemo(() => getLatestNoteMap(followupNotes), [followupNotes]);

  const activeTimeline = useMemo(
    () => (activeFollowupTarget ? getTimelineForKey(followupNotes, activeFollowupTarget.recordKey) : []),
    [followupNotes, activeFollowupTarget]
  );

  const handleAddFollowupNote = async (payload: {
    status: FollowupStatus;
    note: string;
    promiseDate: string;
  }) => {
    if (!activeFollowupTarget || !employee) return;
    const newNote: FollowupNote = {
      id: `FN-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      recordKey: activeFollowupTarget.recordKey,
      reportType: activeFollowupTarget.reportType,
      category: activeFollowupTarget.category,
      ca: activeFollowupTarget.ca,
      customerName: activeFollowupTarget.customerName,
      officeCode: activeFollowupTarget.officeCode,
      officeName: activeFollowupTarget.officeName,
      status: payload.status,
      note: payload.note,
      promiseDate: payload.promiseDate,
      employeeId: employee.employeeId,
      employeeName: employee.fullName,
      department: employee.department,
      createdAt: new Date().toISOString(),
    };

    const next = [...followupNotes, newNote];
    setFollowupNotes(next);
    saveLocalFollowupNotes(next);

    // Sync to Google Sheets FOLLOWUP_NOTES tab in background if Apps Script URL is configured
    pushFollowupNoteToSheet(sheetConfig, newNote).catch(() => {
      // Local copy is already safely persisted
    });
  };

  if (!employee) {
    return <LoginPage onLoggedIn={setEmployee} />;
  }

  if (loading || !effectiveStore || !store) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-slate-600">
        <Loader2 className="w-8 h-8 animate-spin text-violet-700" />
        <p className="text-sm font-semibold">กำลังโหลดข้อมูลลูกหนี้ กฟจ.สกลนคร (D051–D053)...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <FloatingNavbar
        activePage={activePage}
        onPageChange={(p) => {
          setActivePage(p);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onGoHome={handleGoHome}
        onOpenSheetModal={() => isAdmin && setSheetModalOpen(true)}
        onOpenUploadModal={() => isAdmin && setUploadModalOpen(true)}
        onOpenSettingsModal={() => isAdmin && setSettingsModalOpen(true)}
        onOpenLoginModal={() => setLoginModalOpen(true)}
        onLogout={() => {
          clearEmployeeSession();
          setEmployee(null);
        }}
        employee={employee}
        isAdmin={isAdmin}
        dataSourceLabel={dataSourceLabel}
        isSheetConnected={isSheetConnected}
      />

      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-2xl bg-slate-900 text-white px-4 py-3 text-xs font-semibold shadow-xl border border-slate-700 animate-fade-up">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pt-4">
        {activePage === 'electricity' ? (
          <ElectricityDashboard
            key={`elec-${homeKey}`}
            store={effectiveStore}
            isDemoMode={demoMode && !store.previous}
            onToggleDemo={() => setDemoMode((v) => !v)}
            selectedMainOffice={selectedMainOffice}
            onSelectMainOffice={setSelectedMainOffice}
            followupNotes={followupNotes}
            latestNoteMap={latestNoteMap}
            onOpenFollowup={setActiveFollowupTarget}
          />
        ) : (
          <OtherDebtDashboard
            key={`other-${homeKey}`}
            store={effectiveStore}
            isDemoMode={demoMode && !store.previous}
            onToggleDemo={() => setDemoMode((v) => !v)}
            selectedMainOffice={selectedMainOffice}
            onSelectMainOffice={setSelectedMainOffice}
            followupNotes={followupNotes}
            latestNoteMap={latestNoteMap}
            onOpenFollowup={setActiveFollowupTarget}
          />
        )}
      </main>

      <footer className="border-t border-slate-200/70 bg-white/60 backdrop-blur-sm py-5 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div>
            <strong className="text-slate-700">PEA Debt Hub สกลนคร</strong> • แผนกบริหารรายได้ค่าไฟฟ้า • <span className="font-mono">v1.4.2</span>
          </div>
          <div className="flex items-center gap-3">
            <span>แหล่งข้อมูล: {dataSourceLabel}</span>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setSheetModalOpen(true)}
                className="inline-flex items-center gap-1 text-violet-800 font-semibold hover:underline cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> ตั้งค่าซิงค์
              </button>
            )}
          </div>
        </div>
      </footer>

      {isAdmin && (
        <>
          <GoogleSheetsModal
            open={sheetModalOpen}
            onClose={() => setSheetModalOpen(false)}
            config={sheetConfig}
            store={store}
            onConfigSaved={setSheetConfig}
            onStoreSynced={(fresh, label) => {
              setStore(fresh);
              setDemoMode(false);
              setDataSourceLabel(label);
              setIsSheetConnected(true);
              showToast('ซิงค์ข้อมูลจาก Google Sheets สำเร็จเรียบร้อยแล้ว');
            }}
          />

          <SapUploadModal
            open={uploadModalOpen}
            onClose={() => setUploadModalOpen(false)}
            store={store}
            sheetConfig={sheetConfig}
            onStoreUpdated={(next, label) => {
              setStore(next);
              setDemoMode(false);
              setDataSourceLabel(label);
              showToast('อัปเดตรอบข้อมูลไฟล์ SAP สำเร็จเรียบร้อยแล้ว');
            }}
          />

          <SystemSettingsModal
            open={settingsModalOpen}
            onClose={() => setSettingsModalOpen(false)}
            currentUserRole={currentUserRole}
            sheetConfig={sheetConfig}
            onOpenSheetConfig={() => setSheetModalOpen(true)}
            onRolesChanged={() => {
              setRoleTick((t) => t + 1);
              showToast('บันทึกการกำหนดสิทธิ์พนักงานเรียบร้อยแล้ว');
            }}
          />
        </>
      )}

      <EmployeeLoginModal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onLoggedIn={setEmployee}
      />

      <FollowupTimelineModal
        target={activeFollowupTarget}
        timeline={activeTimeline}
        employee={employee}
        onClose={() => setActiveFollowupTarget(null)}
        onRequestLogin={() => setLoginModalOpen(true)}
        onAddNote={handleAddFollowupNote}
      />
    </div>
  );
}
