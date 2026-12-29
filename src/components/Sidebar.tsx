import {
  LayoutDashboard,
  ClipboardList,
  Users,
  FileSpreadsheet,
  SlidersHorizontal,
  X,
  Building2,
  LogOut,
  UserCircle2,
} from 'lucide-react';
import {
  AttendanceMode,
  Employee,
  NavSection,
  ScannerDevice,
} from '../types/attendance';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  currentUser: Employee;
  pendingCount: number;
  mode: AttendanceMode;
  devices: ScannerDevice[];
  employeeCount: number;
  desktopOpen: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  sublabel: string;
  icon: typeof LayoutDashboard;
}[] = [
  {
    id: 'dashboard',
    label: 'ภาพรวมและรายงานเวลา',
    sublabel: 'Dashboard & Attendance Logs',
    icon: LayoutDashboard,
  },
  {
    id: 'reports',
    label: 'รายงานการเข้าออกงาน',
    sublabel: 'Vertical & Horizontal Reports',
    icon: ClipboardList,
  },
  {
    id: 'employees',
    label: 'จัดการข้อมูลบุคลากร',
    sublabel: 'Users, Permissions & Shifts',
    icon: Users,
  },
  {
    id: 'import',
    label: 'นำเข้าข้อมูลจากไฟล์',
    sublabel: 'Custom Template Import',
    icon: FileSpreadsheet,
  },
  {
    id: 'settings',
    label: 'จัดการกะและเครื่องสแกน',
    sublabel: 'Shifts & Devices',
    icon: SlidersHorizontal,
  },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  currentUser,
  pendingCount,
  mode,
  devices,
  employeeCount,
  desktopOpen,
  mobileOpen,
  onCloseMobile,
  onLogout,
}: SidebarProps) {
  const isAdmin = currentUser.role === 'admin';
  const activeDeviceCount = devices.filter((d) =>
    mode === 'morning' ? d.inMorning : d.inAlltime
  ).length;

  const visibleNavItems = NAV_ITEMS.filter(
    (item) =>
      isAdmin ||
      currentUser.permissions.allowedMenus.includes(item.id)
  );

  const navContent = (
    <div className="flex flex-col h-full glass-panel border-y-0 border-l-0 w-72">
      {/* Mobile Drawer Close Header */}
      <div className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-blue-100/70 dark:border-slate-700/60">
        <span className="text-sm font-semibold text-slate-900 dark:text-white">เมนูหลักระบบ</span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="ปิดเมนู"
          className="p-1.5 rounded-lg text-slate-500 hover:bg-white/60 dark:hover:bg-slate-800"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto" aria-label="เมนูหลัก">
        <p className="px-3 pb-2 text-xs font-semibold text-blue-700/80 dark:text-sky-300/80">
          เมนูการทำงานตามสิทธิ์
        </p>
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          const showPendingCount =
            item.id === 'employees' && isAdmin && pendingCount > 0;
          const itemLabel =
            item.id === 'settings' && !isAdmin
              ? 'จัดการกะการทำงาน'
              : item.label;
          const itemSublabel =
            item.id === 'settings' && !isAdmin
              ? 'Work Shifts Schedule'
              : item.sublabel;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-start gap-3 px-3.5 py-3 rounded-xl text-left transition-all duration-150 cursor-pointer ${
                isActive
                  ? 'bg-gradient-to-r from-blue-700 via-blue-600 to-sky-500 text-white shadow-md shadow-blue-600/20 border border-blue-500/30'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white/65 dark:hover:bg-slate-800/60 border border-transparent'
              }`}
            >
              <Icon
                className={`w-5 h-5 mt-0.5 shrink-0 ${
                  isActive ? 'text-white' : 'text-blue-600/75 dark:text-sky-400/80'
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-sm leading-snug ${
                      isActive
                        ? 'font-semibold text-white'
                        : 'font-medium text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {itemLabel}
                  </span>
                  {showPendingCount && (
                    <span
                      className={`text-[11px] font-mono-tabular font-bold ${
                        isActive ? 'text-amber-200' : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      ({pendingCount} รออนุมัติ)
                    </span>
                  )}
                </div>
                <div
                  className={`text-xs mt-0.5 truncate ${
                    isActive ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {itemSublabel}
                </div>
              </div>
            </button>
          );
        })}
      </nav>

      {/* Bottom User Session & Hospital Context */}
      <div className="p-4 border-t border-blue-100/70 dark:border-slate-700/60 bg-white/35 dark:bg-slate-900/40 space-y-3">
        {/* Logged-in User Card */}
        <div className="p-3 rounded-xl glass-subtle space-y-2">
          <div className="flex items-start gap-2.5">
            <UserCircle2 className="w-5 h-5 text-blue-700 dark:text-sky-400 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {currentUser.prefix}
                {currentUser.firstName} {currentUser.lastName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {isAdmin ? 'ผู้ดูแลระบบ (Admin)' : currentUser.position}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50/80 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800/60 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>ออกจากระบบ / สลับบัญชี</span>
          </button>
        </div>

        <div className="space-y-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
          <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200 pb-0.5">
            <Building2 className="w-3.5 h-3.5 text-blue-700 dark:text-sky-400 shrink-0" />
            <span>งานสารสนเทศ รพ.ร้องกวาง</span>
          </div>
          <div className="flex items-center justify-between">
            <span>โหมดปัจจุบัน</span>
            <span
              className={`font-semibold ${
                mode === 'morning'
                  ? 'text-blue-700 dark:text-sky-300'
                  : 'text-indigo-700 dark:text-indigo-300'
              }`}
            >
              {mode === 'morning' ? 'Morning (กะเช้า)' : 'Alltime (กะบ่าย-ดึก)'}
            </span>
          </div>
          {isAdmin && (
            <div className="flex items-center justify-between">
              <span>เครื่องสแกนที่ดึงข้อมูล</span>
              <span className="font-mono-tabular font-medium text-slate-800 dark:text-slate-200">
                {activeDeviceCount} / {devices.length} เครื่อง
              </span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span>บุคลากรในระบบ</span>
            <span className="font-mono-tabular font-medium text-slate-800 dark:text-slate-200">
              {employeeCount} คน
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {desktopOpen && (
        <aside
          className="hidden lg:block shrink-0 sticky self-start z-30"
          style={{
            top: 'var(--rk-header-h, 82px)',
            height: 'calc(100vh - var(--rk-header-h, 82px))',
          }}
        >
          {navContent}
        </aside>
      )}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 flex h-full">{navContent}</div>
        </div>
      )}
    </>
  );
}
