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
import { FollowupHistoryView } from './components/FollowupHistoryView';
import { Zcanr030View } from './components/Zcanr030View';
import { Zcanr054View } from './components/Zcanr054View';
import { TrendsDashboard } from './components/TrendsDashboard';
import { GoogleSheetsModal } from './components/GoogleSheetsModal';
import { SapUploadModal } from './components/SapUploadModal';
import { EmployeeLoginModal } from './components/EmployeeLoginModal';
import { SystemSettingsModal } from './components/SystemSettingsModal';
import { LoginPage } from './components/LoginPage';
import { FollowupTimelineModal } from './components/FollowupTimelineModal';
import { buildSimulatedPreviousStore } from './utils/deltaEngine';
import { loadCachedDebtStore, saveCachedDebtStore } from './utils/localCache';
import { recordAccessLog } from './utils/accessLogService';
import {
  clearEmployeeSession,
  canEditCustomerByArea,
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
      const cfg = loadSheetConfig();
      const hasTarget =
        (cfg.mode === 'sheet_id' && cfg.sheetUrlOrId.trim()) ||
        (cfg.mode === 'apps_script' && cfg.appsScriptUrl.trim());

      // 1. Load from IndexedDB cache first for instant (< 1s) render
      const cached = await loadCachedDebtStore();
      if (mounted && cached && (cached.current.zcanr030Overdue.length > 0 || cached.current.zcanr054.length > 0)) {
        setStore(cached);
        setLoading(false);
        setDataSourceLabel(
          cfg.autoSync && hasTarget
            ? 'แคชล่าสุดในเครื่อง (กำลังตรวจสอบอัปเดต...)'
            : 'แคชล่าสุดในเครื่อง'
        );
      }

      if (cfg.autoSync && hasTarget) {
        try {
          const [live, remoteNotes] = await Promise.all([
            fetchStoreFromGoogleSheet(cfg),
            fetchFollowupNotesFromSheet(cfg).catch(() => []),
          ]);
          if (mounted && remoteNotes.length > 0) {
            setFollowupNotes((prev) => {
              const byId = new Map(prev.map((n) => [n.id, n]));
              for (const rn of remoteNotes) byId.set(rn.id, rn);
              const merged = Array.from(byId.values());
              saveLocalFollowupNotes(merged);
              return merged;
            });
          }
          if (mounted && (live.current.zcanr030Overdue.length > 0 || live.current.zcanr054.length > 0)) {
            setStore(live);
            saveCachedDebtStore(live);
            setIsSheetConnected(true);
            setDataSourceLabel('Google Sheets (ซิงค์ออนไลน์แล้ว)');
            setLoading(false);
            return;
          }
        } catch {
          // Fallback to cached or local snapshot below
        }
      }

      if (mounted && cached) {
        setLoading(false);
        return;
      }

      try {
        const res = await fetch('/data/debt-data.json');
        const initial: DebtStore = await res.json();
        if (mounted) {
          setStore(initial);
          setLoading(false);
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
    () =>
      activeFollowupTarget
        ? getTimelineForKey(followupNotes, activeFollowupTarget.recordKey, activeFollowupTarget.ca)
        : [],
    [followupNotes, activeFollowupTarget]
  );

  const syncFollowupNotesFromSheet = async () => {
    const cfg = loadSheetConfig();
    const hasTarget =
      (cfg.mode === 'sheet_id' && cfg.sheetUrlOrId.trim()) ||
      (cfg.mode === 'apps_script' && cfg.appsScriptUrl.trim());
    if (!hasTarget) return;
    try {
      const remoteNotes = await fetchFollowupNotesFromSheet(cfg);
      if (remoteNotes.length > 0) {
        setFollowupNotes((prev) => {
          const byId = new Map(prev.map((n) => [n.id, n]));
          for (const rn of remoteNotes) byId.set(rn.id, rn);
          const merged = Array.from(byId.values());
          saveLocalFollowupNotes(merged);
          return merged;
        });
      }
    } catch {
      // ignore transient network errors during background poll
    }
  };

  // Auto-poll FOLLOWUP_NOTES every 25s when tab is visible so all users see updates near real-time
  useEffect(() => {
    if (!employee) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncFollowupNotesFromSheet();
      }
    }, 25000);
    return () => clearInterval(timer);
  }, [employee, sheetConfig]);

  const handleOpenFollowup = (target: FollowupTarget) => {
    setActiveFollowupTarget(target);
    // Just-in-time refresh from Google Sheets so user sees colleagues' latest notes before typing
    syncFollowupNotesFromSheet();
  };

  const handleAddFollowupNote = async (payload: {
    status: FollowupStatus;
    note: string;
    promiseDate: string;
    targetRecordKeys?: string[];
  }) => {
    if (!activeFollowupTarget || !employee) return;
    if (!canEditCustomerByArea(employee, activeFollowupTarget.officeCode)) {
      showToast('ไม่สามารถบันทึกข้าม Business Area ได้');
      return;
    }
    const keysToSave =
      payload.targetRecordKeys && payload.targetRecordKeys.length > 0
        ? Array.from(new Set(payload.targetRecordKeys))
        : [activeFollowupTarget.recordKey];

    const nowIso = new Date().toISOString();
    const deptText =
      employee.position && employee.position !== 'พนักงาน กฟภ.'
        ? `${employee.position} (${employee.department})`
        : employee.department;

    const newNotes: FollowupNote[] = keysToSave.map((rk, idx) => ({
      id: `FN-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      recordKey: rk,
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
      department: deptText,
      createdAt: nowIso,
    }));

    const next = [...followupNotes, ...newNotes];
    setFollowupNotes(next);
    saveLocalFollowupNotes(next);

    // Confirmed sync to Google Sheets FOLLOWUP_NOTES tab
    try {
      await Promise.all(newNotes.map((n) => pushFollowupNoteToSheet(sheetConfig, n)));
      showToast(
        newNotes.length > 1
          ? `บันทึกและซิงค์ผลการติดตามครบทั้ง ${newNotes.length} เอกสารขึ้น Google Sheets เรียบร้อยแล้ว`
          : 'บันทึกและซิงค์ผลการติดตามขึ้น Google Sheets เรียบร้อยแล้ว'
      );
    } catch {
      showToast('บันทึกในเครื่องแล้ว (แต่ซิงค์ขึ้น Google Sheets ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ต)');
    }
  };

  if (!employee) {
    return (
      <LoginPage
        onLoggedIn={(emp) => {
          setEmployee(emp);
          recordAccessLog(emp, 'LOGIN', 'เข้าสู่ระบบผ่าน SSO', sheetConfig);
        }}
      />
    );
  }

  if (loading || !effectiveStore || !store) {
    return (
      <div className="min-h-screen flex flex-col">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 pt-4">
          <div className="glass-card rounded-2xl h-16 px-5 flex items-center justify-between animate-pulse">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-violet-200/70" />
              <div className="space-y-1.5">
                <div className="h-3.5 w-36 rounded bg-slate-200" />
                <div className="h-2.5 w-24 rounded bg-slate-200/80" />
              </div>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full bg-violet-50 border border-violet-200 px-3.5 py-1.5 text-xs font-semibold text-violet-800">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              กำลังซิงค์ข้อมูลล่าสุดจาก Google Sheets...
            </div>
          </div>
        </div>

        <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-6 animate-pulse">
          <div className="glass-card rounded-3xl p-6 h-36 flex flex-col justify-between">
            <div className="h-5 w-64 rounded bg-slate-200" />
            <div className="h-8 w-48 rounded bg-violet-200/70" />
            <div className="h-3 w-80 rounded bg-slate-200/80" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="glass-card rounded-3xl p-5 h-44 flex flex-col justify-between">
                <div className="flex justify-between items-center">
                  <div className="w-11 h-11 rounded-2xl bg-slate-200" />
                  <div className="h-3 w-16 rounded bg-slate-200" />
                </div>
                <div className="space-y-2">
                  <div className="h-3.5 w-24 rounded bg-slate-200" />
                  <div className="h-7 w-32 rounded bg-slate-200" />
                  <div className="h-3 w-20 rounded bg-slate-200/80" />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="glass-card rounded-2xl p-5 h-20 bg-white/60" />
            ))}
          </div>

          <div className="glass-card rounded-3xl p-6 h-64 flex items-center justify-center">
            <div className="flex flex-col items-center gap-2 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-violet-600" />
              <span className="text-xs font-medium">กำลังโหลดข้อมูลลูกหนี้ กฟจ.สกลนคร (D051–D053)...</span>
            </div>
          </div>
        </main>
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
            onOpenFollowup={handleOpenFollowup}
          />
        ) : activePage === 'normal' ? (
          <div className="pt-4">
            <Zcanr030View
              key="r030-normal"
              customers={effectiveStore.current.zcanr030Overdue}
              installmentPlans={effectiveStore.current.zcajr001Plans.filter((p) => p.category === 'electricity')}
              reportDate={effectiveStore.current.reportDate}
              initialPreset="normal"
              selectedMainOffice={selectedMainOffice}
              onSelectMainOffice={setSelectedMainOffice}
              onBack={() => setActivePage('electricity')}
              latestNoteMap={latestNoteMap}
              onOpenFollowup={handleOpenFollowup}
            />
          </div>
        ) : activePage === 'adjusted' ? (
          <div className="pt-4">
            <Zcanr030View
              key="r030-adjusted"
              customers={effectiveStore.current.zcanr030Overdue}
              installmentPlans={effectiveStore.current.zcajr001Plans.filter((p) => p.category === 'electricity')}
              reportDate={effectiveStore.current.reportDate}
              initialPreset="adjusted"
              selectedMainOffice={selectedMainOffice}
              onSelectMainOffice={setSelectedMainOffice}
              onBack={() => setActivePage('electricity')}
              latestNoteMap={latestNoteMap}
              onOpenFollowup={handleOpenFollowup}
            />
          </div>
        ) : activePage === 'other' ? (
          <OtherDebtDashboard
            key={`other-${homeKey}`}
            store={effectiveStore}
            isDemoMode={demoMode && !store.previous}
            onToggleDemo={() => setDemoMode((v) => !v)}
            selectedMainOffice={selectedMainOffice}
            onSelectMainOffice={setSelectedMainOffice}
            followupNotes={followupNotes}
            latestNoteMap={latestNoteMap}
            onOpenFollowup={handleOpenFollowup}
            onOpen1291={() => setActivePage('other1291')}
          />
        ) : activePage === 'other1291' ? (
          <div className="pt-4">
            <Zcanr054View
              key="n054-12910030"
              scope="12910030"
              items={effectiveStore.current.zcanr054}
              installmentPlans={effectiveStore.current.zcajr001Plans.filter((p) => p.category === 'other')}
              reportDate={effectiveStore.current.reportDate}
              selectedMainOffice={selectedMainOffice}
              onSelectMainOffice={setSelectedMainOffice}
              onBack={() => setActivePage('other')}
              latestNoteMap={latestNoteMap}
              onOpenFollowup={handleOpenFollowup}
            />
          </div>
        ) : activePage === 'trends' ? (
          <TrendsDashboard store={effectiveStore} />
        ) : (
          <FollowupHistoryView
            notes={followupNotes}
            store={effectiveStore}
            onOpenFollowup={handleOpenFollowup}
          />
        )}
      </main>

      <footer className="border-t border-slate-200/70 bg-white/60 backdrop-blur-sm py-5 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div>
            <strong className="text-slate-700">PEA Debt Hub สกลนคร</strong> • แผนกบริหารรายได้ค่าไฟฟ้า • <span className="font-mono">v1.14.2</span>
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
              saveCachedDebtStore(fresh);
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
              saveCachedDebtStore(next);
              setDemoMode(false);
              setDataSourceLabel(label);
              recordAccessLog(employee, 'UPLOAD_SAP', label, sheetConfig);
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
              recordAccessLog(employee, 'CHANGE_ROLE', 'ปรับปรุงสิทธิ์พนักงาน', sheetConfig);
              showToast('บันทึกการกำหนดสิทธิ์พนักงานเรียบร้อยแล้ว');
            }}
            onDataReset={(emptyStore) => {
              setStore(emptyStore);
              setFollowupNotes([]);
              saveLocalFollowupNotes([]);
              setDemoMode(false);
              setDataSourceLabel('ล้างข้อมูลแล้ว (พร้อมอัปโหลดรอบแรก)');
              recordAccessLog(employee, 'RESET_DB', 'ล้างข้อมูลทั้งหมดเพื่อเริ่มต้นใช้งาน', sheetConfig);
              showToast('ล้างข้อมูลทั้งหมดเรียบร้อยแล้ว พร้อมเริ่มต้นใช้งาน');
            }}
          />
        </>
      )}

      <EmployeeLoginModal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onLoggedIn={(emp) => {
          setEmployee(emp);
          recordAccessLog(emp, 'LOGIN', 'เข้าสู่ระบบผ่าน SSO', sheetConfig);
        }}
      />

      <FollowupTimelineModal
        target={activeFollowupTarget}
        store={effectiveStore}
        timeline={activeTimeline}
        employee={employee}
        onClose={() => setActiveFollowupTarget(null)}
        onRequestLogin={() => setLoginModalOpen(true)}
        onAddNote={handleAddFollowupNote}
      />
    </div>
  );
}
