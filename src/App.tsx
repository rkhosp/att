import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import {
  AttendanceLog,
  AttendanceMode,
  Employee,
  NavSection,
  RawPunchLog,
  ScannerDevice,
  ShiftSchedule,
} from './types/attendance';
import {
  INITIAL_DEVICES,
  INITIAL_EMPLOYEES,
  INITIAL_LOGS,
  INITIAL_RAW_PUNCHES,
  INITIAL_SHIFTS,
} from './data/mockData';
import { TopHeader } from './components/TopHeader';
import { Sidebar } from './components/Sidebar';
import { LoginView } from './components/LoginView';
import { DashboardView } from './components/DashboardView';
import { ReportsView } from './components/ReportsView';
import { EmployeesView } from './components/EmployeesView';
import { ImportView } from './components/ImportView';
import { SettingsView } from './components/SettingsView';
import { TableDefaultsProvider } from './context/TableDefaultsContext';
import {
  getDeviceDefaultFontPx,
  MAX_SYSTEM_FONT_PX,
  MIN_SYSTEM_FONT_PX,
} from './utils/deviceFont';

export default function App() {
  const [mode, setMode] = useState<AttendanceMode>('morning');
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [employees, setEmployees] = useState<Employee[]>(INITIAL_EMPLOYEES);
  const [devices, setDevices] = useState<ScannerDevice[]>(INITIAL_DEVICES);
  const [shifts, setShifts] = useState<ShiftSchedule[]>(INITIAL_SHIFTS);
  const [logs] = useState<AttendanceLog[]>(INITIAL_LOGS);
  const [rawPunches] = useState<RawPunchLog[]>(INITIAL_RAW_PUNCHES);

  // Authenticated User State (null shows LoginView)
  const [loggedInUserId, setLoggedInUserId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Light / Dark Mode: Default Light Mode, syncs with device color-scheme changes unless manually pinned
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('rk_theme_mode');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage errors
    }
    return 'light';
  });
  const [hasManualTheme, setHasManualTheme] = useState<boolean>(() => {
    try {
      return localStorage.getItem('rk_theme_manual') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleOsChange = (e: MediaQueryListEvent) => {
      if (!hasManualTheme) {
        setTheme(e.matches ? 'dark' : 'light');
      }
    };
    mq.addEventListener('change', handleOsChange);
    return () => mq.removeEventListener('change', handleOsChange);
  }, [hasManualTheme]);

  const handleToggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    setHasManualTheme(true);
    try {
      localStorage.setItem('rk_theme_mode', next);
      localStorage.setItem('rk_theme_manual', '1');
    } catch {
      // ignore storage errors
    }
  };

  // Global System Font Size (Desktop default 16px, Mobile default 10px; range 10px..22px)
  const [defaultSystemFontPx, setDefaultSystemFontPx] = useState<number>(() =>
    getDeviceDefaultFontPx()
  );
  const [hasManualSystemFont, setHasManualSystemFont] = useState<boolean>(() => {
    try {
      return localStorage.getItem('rk_system_font_manual_v2') === '1';
    } catch {
      return false;
    }
  });
  const [systemFontPx, setSystemFontPx] = useState<number>(() => {
    try {
      const isManual = localStorage.getItem('rk_system_font_manual_v2') === '1';
      if (isManual) {
        const saved = Number(localStorage.getItem('rk_system_font_px'));
        if (
          !Number.isNaN(saved) &&
          saved >= MIN_SYSTEM_FONT_PX &&
          saved <= MAX_SYSTEM_FONT_PX
        ) {
          return saved;
        }
      }
    } catch {
      // ignore storage errors
    }
    return getDeviceDefaultFontPx();
  });

  useEffect(() => {
    const syncDeviceDefault = () => {
      const nextDefault = getDeviceDefaultFontPx();
      setDefaultSystemFontPx(nextDefault);
      if (!hasManualSystemFont) {
        setSystemFontPx(nextDefault);
      }
    };
    window.addEventListener('resize', syncDeviceDefault);
    window.addEventListener('orientationchange', syncDeviceDefault);
    return () => {
      window.removeEventListener('resize', syncDeviceDefault);
      window.removeEventListener('orientationchange', syncDeviceDefault);
    };
  }, [hasManualSystemFont]);

  useEffect(() => {
    document.documentElement.style.fontSize = `${systemFontPx}px`;
    if (hasManualSystemFont) {
      try {
        localStorage.setItem('rk_system_font_px', String(systemFontPx));
      } catch {
        // ignore
      }
    }
  }, [systemFontPx, hasManualSystemFont]);

  const handleChangeSystemFontPx = useCallback((nextPx: number) => {
    const clamped = Math.min(MAX_SYSTEM_FONT_PX, Math.max(MIN_SYSTEM_FONT_PX, nextPx));
    setHasManualSystemFont(true);
    setSystemFontPx(clamped);
    try {
      localStorage.setItem('rk_system_font_manual_v2', '1');
      localStorage.setItem('rk_system_font_px', String(clamped));
    } catch {
      // ignore
    }
  }, []);

  const handleResetSystemFontPx = useCallback(() => {
    const nextDefault = getDeviceDefaultFontPx();
    setDefaultSystemFontPx(nextDefault);
    setHasManualSystemFont(false);
    setSystemFontPx(nextDefault);
    try {
      localStorage.removeItem('rk_system_font_manual_v2');
      localStorage.removeItem('rk_system_font_px');
    } catch {
      // ignore
    }
  }, []);

  // Liquid Glass Transparency (0% = opaque -> 100% = fully see-through, default 70%)
  const [glassTransparency, setGlassTransparency] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('rk_glass_transparency'));
      if (!Number.isNaN(saved) && saved >= 0 && saved <= 100) return saved;
    } catch {
      // ignore storage errors
    }
    return 70;
  });

  useEffect(() => {
    const t = Math.min(1, Math.max(0, glassTransparency / 100));
    const rootStyle = document.documentElement.style;
    const panelAlpha = Math.max(0, 1 - t);
    const subtleAlpha = Math.max(0, (1 - t) * 0.85);
    const modalAlpha = glassTransparency >= 98 ? Math.max(0, 1 - t) : Math.max(0.08, 1 - t * 0.86);
    const blurPx =
      glassTransparency === 0 || glassTransparency === 100
        ? 0
        : Math.round(6 + Math.sin(t * Math.PI) * 14);

    rootStyle.setProperty('--glass-alpha', panelAlpha.toFixed(3));
    rootStyle.setProperty('--glass-subtle-alpha', subtleAlpha.toFixed(3));
    rootStyle.setProperty('--glass-modal-alpha', modalAlpha.toFixed(3));
    rootStyle.setProperty('--glass-blur', `${blurPx}px`);
    try {
      localStorage.setItem('rk_glass_transparency', String(glassTransparency));
    } catch {
      // ignore
    }
  }, [glassTransparency]);

  // Track Header Height for Sticky Viewport Sidebar & notify tables on sidebar toggle
  const headerRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const syncHeight = () => {
      document.documentElement.style.setProperty(
        '--rk-header-h',
        `${Math.ceil(el.getBoundingClientRect().height)}px`
      );
    };
    syncHeight();
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loggedInUserId, systemFontPx]);

  useEffect(() => {
    const timer = window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('rk-layout-change'));
    });
    return () => window.cancelAnimationFrame(timer);
  }, [desktopSidebarOpen]);

  const currentUser = useMemo(
    () => employees.find((e) => e.user_id === loggedInUserId) ?? null,
    [employees, loggedInUserId]
  );

  const pendingCount = useMemo(
    () => employees.filter((e) => e.approvalStatus === 'pending').length,
    [employees]
  );

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((current) => (current === message ? null : current));
    }, 4500);
  }, []);

  const handleLoginSuccess = (emp: Employee) => {
    setLoggedInUserId(emp.user_id);
    const firstAllowed =
      emp.role === 'admin'
        ? 'dashboard'
        : emp.permissions.allowedMenus[0] ?? 'reports';
    setActiveSection(firstAllowed);
    showToast(`ยินดีต้อนรับ ${emp.prefix}${emp.firstName} ${emp.lastName}`);
  };

  const handleRegisterPendingUser = (newUser: Employee) => {
    setEmployees((prev) => [newUser, ...prev]);
    showToast('ส่งคำขอสมัครสมาชิกสำเร็จ กรุณารอแอดมินกดอนุมัติ');
  };

  const handleLogout = () => {
    setLoggedInUserId(null);
    setMobileMenuOpen(false);
    showToast('ออกจากระบบเรียบร้อยแล้ว');
  };

  const handleModeChange = (nextMode: AttendanceMode) => {
    setMode(nextMode);
    showToast(
      nextMode === 'morning'
        ? 'สลับเป็นโหมด Morning (กะเช้า) · ดึงข้อมูลจากเครื่องกลุ่ม Morning'
        : 'สลับเป็นโหมด Alltime (กะบ่าย-ดึก) · ดึงข้อมูลรวมทุกเครื่องในกลุ่ม'
    );
  };

  const handleAddEmployee = (emp: Employee) => {
    setEmployees((prev) => [emp, ...prev]);
  };

  const handleUpdateEmployee = (updated: Employee) => {
    setEmployees((prev) =>
      prev.map((emp) => (emp.user_id === updated.user_id ? updated : emp))
    );
  };

  const handleToggleEmployeeStatus = (userId: string) => {
    setEmployees((prev) =>
      prev.map((emp) =>
        emp.user_id === userId
          ? { ...emp, status: emp.status === 'ปกติ' ? 'ลาออก' : 'ปกติ' }
          : emp
      )
    );
  };

  const handleApproveUser = (userId: string, approved: boolean) => {
    setEmployees((prev) =>
      prev.map((emp) => {
        if (emp.user_id !== userId) return emp;
        return {
          ...emp,
          approvalStatus: approved ? 'approved' : 'rejected',
          shiftAssignments:
            approved && emp.shiftAssignments.length === 0
              ? [
                  {
                    id: `sa-${emp.user_id}-init`,
                    shiftId: shifts[0]?.id ?? 'shift-normal',
                    startDate: '2026-01-01',
                    endDate: '2026-12-31',
                  },
                ]
              : emp.shiftAssignments,
        };
      })
    );
  };

  const handleUpsertEmployees = (records: Employee[]) => {
    let inserted = 0;
    let updated = 0;

    const next = [...employees];
    const newEntries: Employee[] = [];

    records.forEach((rec) => {
      const existingIndex = next.findIndex((e) => e.user_id === rec.user_id);
      if (existingIndex !== -1) {
        next[existingIndex] = {
          ...next[existingIndex],
          prefix: rec.prefix,
          firstName: rec.firstName,
          lastName: rec.lastName,
          department: rec.department,
          position: rec.position,
          phone: rec.phone,
        };
        updated += 1;
      } else {
        newEntries.push({
          ...rec,
          username: rec.username || rec.user_id,
          password: rec.password || '1234',
          email: rec.email || `${rec.user_id}@rongkwang.go.th`,
          role: 'user',
          approvalStatus: 'approved',
          permissions: rec.permissions ?? {
            allowedMenus: ['reports'],
            canViewDepartmentReport: false,
          },
          shiftAssignments: rec.shiftAssignments ?? [],
        });
        inserted += 1;
      }
    });

    setEmployees([...newEntries, ...next]);
    return { inserted, updated };
  };

  const handleToggleDeviceGroup = (deviceId: string, group: 'morning' | 'alltime') => {
    setDevices((prev) =>
      prev.map((dev) => {
        if (dev.id !== deviceId) return dev;
        return group === 'morning'
          ? { ...dev, inMorning: !dev.inMorning }
          : { ...dev, inAlltime: !dev.inAlltime };
      })
    );
  };

  const handleResetDevices = () => {
    setDevices(INITIAL_DEVICES);
  };

  const handleAddShift = (shift: ShiftSchedule) => {
    setShifts((prev) => [...prev, shift]);
  };

  const handleUpdateShift = (updatedShift: ShiftSchedule) => {
    setShifts((prev) =>
      prev.map((s) => (s.id === updatedShift.id ? updatedShift : s))
    );
  };

  const handleDeleteShift = (shiftId: string) => {
    setShifts((prev) => prev.filter((s) => s.id !== shiftId));
  };

  // Show LoginView when not signed in
  if (!currentUser) {
    return (
      <>
        <LoginView
          employees={employees}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onLoginSuccess={handleLoginSuccess}
          onRegisterPendingUser={handleRegisterPendingUser}
        />
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-3 glass-modal text-slate-900 dark:text-white text-sm rounded-xl max-w-md"
          >
            <CheckCircle2 className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span className="leading-snug">{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              aria-label="ปิดการแจ้งเตือน"
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </>
    );
  }

  // Fallback section if user's current section was revoked
  const effectiveSection: NavSection =
    currentUser.role === 'admin' ||
    currentUser.permissions.allowedMenus.includes(activeSection)
      ? activeSection
      : currentUser.permissions.allowedMenus[0] ?? 'reports';

  const handleToggleSidebar = () => {
    if (window.innerWidth >= 1024) {
      setDesktopSidebarOpen((v) => !v);
    } else {
      setMobileMenuOpen((v) => !v);
    }
  };

  return (
    <TableDefaultsProvider
      isAdmin={currentUser.role === 'admin'}
      onNotify={showToast}
    >
      <div className="min-h-screen flex flex-col rk-ambient-bg text-slate-900 dark:text-slate-100">
        <TopHeader
          ref={headerRef}
          mode={mode}
          onModeChange={handleModeChange}
          devices={devices}
          currentUser={currentUser}
          desktopSidebarOpen={desktopSidebarOpen}
          onToggleSidebar={handleToggleSidebar}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          systemFontPx={systemFontPx}
          defaultSystemFontPx={defaultSystemFontPx}
          onChangeSystemFontPx={handleChangeSystemFontPx}
          onResetSystemFontPx={handleResetSystemFontPx}
          glassTransparency={glassTransparency}
          onChangeGlassTransparency={setGlassTransparency}
        />

        <div className="flex flex-1 min-h-0">
          <Sidebar
            activeSection={effectiveSection}
            onSelectSection={setActiveSection}
            currentUser={currentUser}
            pendingCount={pendingCount}
            mode={mode}
            devices={devices}
            employeeCount={employees.filter((e) => e.approvalStatus === 'approved').length}
            desktopOpen={desktopSidebarOpen}
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
            onLogout={handleLogout}
          />

          <main
            className={`flex-1 min-w-0 p-4 sm:p-6 lg:p-8 ${
              desktopSidebarOpen ? 'max-w-[1440px]' : 'w-full'
            }`}
          >
            {effectiveSection === 'dashboard' && (
              <DashboardView
                mode={mode}
                currentUser={currentUser}
                employees={employees}
                devices={devices}
                logs={logs}
                shifts={shifts}
                onNotify={showToast}
              />
            )}

            {effectiveSection === 'reports' && (
              <ReportsView
                mode={mode}
                currentUser={currentUser}
                employees={employees}
                devices={devices}
                shifts={shifts}
                rawPunches={rawPunches}
                onNotify={showToast}
              />
            )}

            {effectiveSection === 'employees' && (
              <EmployeesView
                employees={employees}
                shifts={shifts}
                currentUser={currentUser}
                onAddEmployee={handleAddEmployee}
                onUpdateEmployee={handleUpdateEmployee}
                onToggleStatus={handleToggleEmployeeStatus}
                onApproveUser={handleApproveUser}
                onNotify={showToast}
              />
            )}

            {effectiveSection === 'import' && (
              <ImportView
                existingEmployees={employees}
                onUpsertEmployees={handleUpsertEmployees}
                onGoToEmployees={() => setActiveSection('employees')}
                onNotify={showToast}
              />
            )}

            {effectiveSection === 'settings' && (
              <SettingsView
                currentUser={currentUser}
                devices={devices}
                shifts={shifts}
                onToggleDeviceGroup={handleToggleDeviceGroup}
                onResetDevices={handleResetDevices}
                onAddShift={handleAddShift}
                onUpdateShift={handleUpdateShift}
                onDeleteShift={handleDeleteShift}
                onNotify={showToast}
              />
            )}
          </main>
        </div>

        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed top-20 right-5 z-50 flex items-center gap-3 px-4 py-3 glass-modal text-slate-900 dark:text-white text-sm rounded-xl max-w-md"
          >
            <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" />
            <span className="leading-snug">{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              aria-label="ปิดการแจ้งเตือน"
              className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </TableDefaultsProvider>
  );
}
