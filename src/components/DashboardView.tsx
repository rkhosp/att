import { useEffect, useMemo, useState } from 'react';
import {
  Users,
  UserCheck,
  Clock,
  Wifi,
  WifiOff,
  Search,
  Download,
  CheckCircle2,
  AlertTriangle,
  FilterX,
  Calendar,
  Fingerprint,
  FileSpreadsheet,
  X,
} from 'lucide-react';
import {
  AttendanceLog,
  AttendanceMode,
  AttendanceStatus,
  Employee,
  ScannerDevice,
  ShiftSchedule,
} from '../types/attendance';
import { DEPARTMENTS } from '../data/mockData';
import { InteractiveTable, InteractiveTableColumn, TableActionItem } from './InteractiveTable';
import { getAllowedDepartmentsForUser } from '../utils/permissions';
import { formatDateDDMMYYYY, formatTimeHHMM } from '../utils/formatters';
import { A4ReportSpec, exportA4Csv, exportA4Xls } from '../utils/a4ExportEngine';

interface DashboardViewProps {
  mode: AttendanceMode;
  currentUser: Employee;
  employees: Employee[];
  devices: ScannerDevice[];
  logs: AttendanceLog[];
  shifts: ShiftSchedule[];
  onNotify: (message: string) => void;
}

function getTodayISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function DashboardView({
  mode,
  currentUser,
  employees,
  devices,
  logs,
  shifts,
  onNotify,
}: DashboardViewProps) {
  const isAdmin = currentUser.role === 'admin';
  const canViewDept = isAdmin || currentUser.permissions.canViewDepartmentReport;
  const allowedDepartments = useMemo(
    () => getAllowedDepartmentsForUser(currentUser),
    [currentUser]
  );
  const allowedDeptSet = useMemo(
    () => new Set(allowedDepartments),
    [allowedDepartments]
  );

  const todayISO = useMemo(() => getTodayISO(), []);
  const [selectedDate, setSelectedDate] = useState<string>('2026-12-17');
  const [selectedDepartment, setSelectedDepartment] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AttendanceStatus>('ALL');
  const [selectedDeviceFilter, setSelectedDeviceFilter] = useState<string>('ALL');
  const [selectedLogIds, setSelectedLogIds] = useState<string[]>([]);

  useEffect(() => {
    if (selectedDepartment !== 'ALL' && !allowedDeptSet.has(selectedDepartment)) {
      setSelectedDepartment('ALL');
    }
  }, [selectedDepartment, allowedDeptSet]);

  const employeeMap = useMemo(() => {
    const map = new Map<string, Employee>();
    employees.forEach((emp) => map.set(emp.user_id, emp));
    return map;
  }, [employees]);

  const deviceMap = useMemo(() => {
    const map = new Map<string, ScannerDevice>();
    devices.forEach((dev) => map.set(dev.id, dev));
    return map;
  }, [devices]);

  const shiftMap = useMemo(() => {
    const map = new Map<string, ShiftSchedule>();
    shifts.forEach((s) => map.set(s.id, s));
    return map;
  }, [shifts]);

  const activeModeDeviceIds = useMemo(() => {
    return new Set(
      devices
        .filter((d) => (mode === 'morning' ? d.inMorning : d.inAlltime))
        .map((d) => d.id)
    );
  }, [devices, mode]);

  // Logs filtered by date + mode + RBAC (admin: all, dept-permission: allowed departments only, else: self only)
  const modeScopedLogs = useMemo(() => {
    return logs.filter((log) => {
      if (log.date !== selectedDate) return false;
      if (!activeModeDeviceIds.has(log.deviceId)) return false;
      if (
        mode === 'morning' &&
        (log.shiftId === 'shift-afternoon' || log.shiftId === 'shift-night')
      ) {
        return false;
      }
      if (!isAdmin) {
        if (!canViewDept) {
          if (log.user_id !== currentUser.user_id) return false;
        } else {
          const emp = employeeMap.get(log.user_id);
          if (!emp || !allowedDeptSet.has(emp.department)) return false;
        }
      }
      return true;
    });
  }, [
    logs,
    selectedDate,
    activeModeDeviceIds,
    mode,
    isAdmin,
    canViewDept,
    currentUser.user_id,
    employeeMap,
    allowedDeptSet,
  ]);

  // Recompute late status dynamically against current ShiftSchedule settings
  const enrichedLogs = useMemo(() => {
    return modeScopedLogs.map((log) => {
      const emp = employeeMap.get(log.user_id);
      const dev = deviceMap.get(log.deviceId);
      const shift = shiftMap.get(log.shiftId);

      let computedStatus: AttendanceStatus = log.status;
      let computedLateMinutes = log.lateMinutes;

      if (shift) {
        const [inH, inM] = log.checkIn.split(':').map(Number);
        const [startH, startM] = shift.startTime.split(':').map(Number);
        const lateThreshold = startH * 60 + startM + shift.lateGraceMinutes;

        if (shift.startTime === '00:00' && inH >= 22) {
          computedStatus = 'ปกติ';
          computedLateMinutes = 0;
        } else {
          const checkInTotal = inH * 60 + inM;
          if (checkInTotal > lateThreshold) {
            computedStatus = 'สาย';
            computedLateMinutes = checkInTotal - lateThreshold;
          } else {
            computedStatus = 'ปกติ';
            computedLateMinutes = 0;
          }
        }
      }

      const fullName = emp
        ? `${emp.prefix}${emp.firstName} ${emp.lastName}`
        : `บุคลากร (${log.user_id})`;

      return {
        ...log,
        employee: emp,
        fullName,
        department: emp?.department ?? 'ไม่ระบุแผนก',
        deviceName: dev?.shortLabel ?? 'ไม่ทราบเครื่อง',
        deviceIp: dev?.ip ?? '-',
        shiftName: shift?.name ?? log.shiftId,
        computedStatus,
        computedLateMinutes,
      };
    });
  }, [modeScopedLogs, employeeMap, deviceMap, shiftMap]);

  // Apply interactive user filters (Department, Search, Status, Device)
  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedLogs.filter((row) => {
      if (selectedDepartment !== 'ALL' && row.department !== selectedDepartment) {
        return false;
      }
      if (statusFilter !== 'ALL' && row.computedStatus !== statusFilter) {
        return false;
      }
      if (selectedDeviceFilter !== 'ALL' && row.deviceId !== selectedDeviceFilter) {
        return false;
      }
      if (q) {
        const matchId = row.user_id.toLowerCase().includes(q);
        const matchName = row.fullName.toLowerCase().includes(q);
        const matchDept = row.department.toLowerCase().includes(q);
        if (!matchId && !matchName && !matchDept) return false;
      }
      return true;
    });
  }, [enrichedLogs, selectedDepartment, statusFilter, selectedDeviceFilter, searchQuery]);

  type EnrichedRow = (typeof filteredLogs)[number];
  const [detailRow, setDetailRow] = useState<EnrichedRow | null>(null);

  // KPI metrics scoped strictly to permitted departments (or self only)
  const scopedEmployees = useMemo(() => {
    if (isAdmin) return employees;
    if (!canViewDept) return employees.filter((e) => e.user_id === currentUser.user_id);
    return employees.filter((e) => allowedDeptSet.has(e.department));
  }, [employees, isAdmin, canViewDept, currentUser.user_id, allowedDeptSet]);

  const activeEmployeesCount = scopedEmployees.filter((e) => e.status === 'ปกติ').length;
  const totalEmployeesCount = scopedEmployees.length;
  const presentTodayCount = enrichedLogs.length;
  const lateTodayCount = enrichedLogs.filter((l) => l.computedStatus === 'สาย').length;
  const onTimeCount = presentTodayCount - lateTodayCount;
  const connectedCount = devices.filter((d) => d.connected).length;

  const hasActiveFilters =
    selectedDepartment !== 'ALL' ||
    searchQuery.trim() !== '' ||
    statusFilter !== 'ALL' ||
    selectedDeviceFilter !== 'ALL';

  const handleResetFilters = () => {
    setSelectedDepartment('ALL');
    setSearchQuery('');
    setStatusFilter('ALL');
    setSelectedDeviceFilter('ALL');
    setSelectedLogIds([]);
  };

  const getTargetRowsForExport = (overrideRows?: EnrichedRow[]) => {
    if (overrideRows) return overrideRows;
    if (selectedLogIds.length === 0) return filteredLogs;
    const set = new Set(selectedLogIds);
    return filteredLogs.filter((r) => set.has(r.id));
  };

  const buildDashboardReportSpec = (overrideRows?: EnrichedRow[]): A4ReportSpec => {
    const targetRows = getTargetRowsForExport(overrideRows);
    const headers = isAdmin
      ? [
          'วันที่',
          'รหัสสแกนนิ้ว',
          'คำนำหน้า-ชื่อ-นามสกุล',
          'แผนก',
          'กะงาน',
          'เครื่องที่สแกน',
          'IP เครื่อง',
          'เวลาเข้า',
          'เวลาออก',
          'สถานะ',
        ]
      : [
          'วันที่',
          'รหัสสแกนนิ้ว',
          'คำนำหน้า-ชื่อ-นามสกุล',
          'แผนก',
          'กะงาน',
          'เวลาเข้า',
          'เวลาออก',
          'สถานะ',
        ];

    const rows = targetRows.map((r) =>
      isAdmin
        ? [
            formatDateDDMMYYYY(r.date),
            r.user_id,
            r.fullName,
            r.department,
            r.shiftName,
            r.deviceName,
            r.deviceIp,
            formatTimeHHMM(r.checkIn, ''),
            r.checkOut ? formatTimeHHMM(r.checkOut, '') : 'ยังไม่สแกนออก',
            r.computedStatus === 'สาย' ? `สาย (${r.computedLateMinutes} นาที)` : 'ปกติ',
          ]
        : [
            formatDateDDMMYYYY(r.date),
            r.user_id,
            r.fullName,
            r.department,
            r.shiftName,
            formatTimeHHMM(r.checkIn, ''),
            r.checkOut ? formatTimeHHMM(r.checkOut, '') : 'ยังไม่สแกนออก',
            r.computedStatus === 'สาย' ? `สาย (${r.computedLateMinutes} นาที)` : 'ปกติ',
          ]
    );

    return {
      title: 'รายงานการเข้าออก',
      subtitle: `วันที่ ${formatDateDDMMYYYY(selectedDate)} · โหมด ${
        mode === 'morning' ? 'Morning (กะเช้า)' : 'Alltime (ทุกกะ)'
      }`,
      orientation: 'portrait',
      headers,
      rows,
      headerBgColor: '#EFF6FF',
    };
  };

  const handleExport = (format: 'xls' | 'csv', overrideRows?: EnrichedRow[]) => {
    const spec = buildDashboardReportSpec(overrideRows);
    const baseName = `dashboard_attendance_${selectedDate}_${mode}`;
    if (format === 'xls') {
      exportA4Xls(spec, `${baseName}.xls`);
    } else {
      exportA4Csv(spec, `${baseName}.csv`);
    }
    onNotify(
      `ส่งออกไฟล์ .${format.toUpperCase()} (${spec.rows.length} รายการ) สำเร็จ`
    );
  };

  const columns: InteractiveTableColumn<EnrichedRow>[] = useMemo(() => {
    const cols: InteractiveTableColumn<EnrichedRow>[] = [
      {
        key: 'date',
        label: 'วันที่',
        sticky: true,
        render: (row) => (
          <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
            {formatDateDDMMYYYY(row.date)}
          </span>
        ),
      },
      {
        key: 'user_id',
        label: 'รหัสสแกนนิ้ว',
        sticky: true,
        render: (row) => (
          <span className="font-mono-tabular font-semibold text-blue-800 dark:text-sky-300">
            {row.user_id}
          </span>
        ),
      },
      {
        key: 'fullName',
        label: 'คำนำหน้า-ชื่อ-นามสกุลเต็ม',
        sticky: true,
        render: (row) => (
          <div>
            <div className="font-semibold text-slate-900 dark:text-white">{row.fullName}</div>
            {row.employee?.position && (
              <div className="text-[0.85em] text-slate-500 dark:text-slate-400">
                {row.employee.position}
              </div>
            )}
          </div>
        ),
      },
      {
        key: 'department',
        label: 'แผนก',
        render: (row) => (
          <span className="text-slate-700 dark:text-slate-300">{row.department}</span>
        ),
      },
    ];

    if (isAdmin) {
      cols.push({
        key: 'device',
        label: 'เครื่องที่สแกน',
        render: (row) => (
          <div>
            <div className="text-slate-800 dark:text-slate-200 font-medium">{row.deviceName}</div>
            <div className="text-[0.85em] font-mono-tabular text-slate-500 dark:text-slate-400">
              {row.deviceIp}
            </div>
          </div>
        ),
      });
    }

    cols.push(
      {
        key: 'shiftName',
        label: 'กะงาน',
        render: (row) => (
          <span className="text-slate-600 dark:text-slate-300">{row.shiftName}</span>
        ),
      },
      {
        key: 'checkIn',
        label: 'เวลาเข้า',
        align: 'right',
        render: (row) => (
          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
            {formatTimeHHMM(row.checkIn)}
          </span>
        ),
      },
      {
        key: 'checkOut',
        label: 'เวลาออก',
        align: 'right',
        render: (row) => (
          <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
            {formatTimeHHMM(row.checkOut)}
          </span>
        ),
      },
      {
        key: 'status',
        label: 'สถานะ',
        render: (row) =>
          row.computedStatus === 'ปกติ' ? (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>ปกติ</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>สาย (+{row.computedLateMinutes} น.)</span>
            </span>
          ),
      }
    );

    return cols;
  }, [isAdmin]);

  const tableActions: TableActionItem[] = [
    {
      id: 'export-xls',
      label:
        selectedLogIds.length > 0
          ? `ส่งออก XLS (${selectedLogIds.length})`
          : 'ส่งออก XLS',
      icon: <FileSpreadsheet className="w-3.5 h-3.5" />,
      variant: 'primary',
      onClick: () => handleExport('xls'),
    },
    {
      id: 'export-csv',
      label:
        selectedLogIds.length > 0
          ? `ส่งออก CSV (${selectedLogIds.length})`
          : 'ส่งออก CSV',
      icon: <Download className="w-3.5 h-3.5" />,
      variant: 'secondary',
      onClick: () => handleExport('csv'),
    },
    ...(hasActiveFilters
      ? [
          {
            id: 'reset-filters',
            label: 'ล้างตัวกรอง',
            icon: <FilterX className="w-3.5 h-3.5" />,
            variant: 'amber' as const,
            onClick: handleResetFilters,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Mode Context Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-1">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            ภาพรวมและรายงานเวลาเข้า-ออกงาน
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {mode === 'morning'
              ? isAdmin
                ? `กำลังแสดงข้อมูลโหมด Morning (กะเช้า) · ดึงข้อมูลจาก ${activeModeDeviceIds.size} เครื่องหลัก`
                : 'กำลังแสดงข้อมูลโหมด Morning (กะเช้า)'
              : isAdmin
                ? `กำลังแสดงข้อมูลโหมด Alltime (กะเช้า-บ่าย-ดึก) · ดึงข้อมูลรวม ${activeModeDeviceIds.size} เครื่อง`
                : 'กำลังแสดงข้อมูลโหมด Alltime (กะเช้า-บ่าย-ดึก)'}
            {!isAdmin && (
              <span className="ml-2 text-blue-700 dark:text-sky-300 font-medium">
                ·{' '}
                {!canViewDept
                  ? 'สิทธิ์ดูข้อมูลเฉพาะตนเอง'
                  : allowedDepartments.length === 1
                    ? `สิทธิ์แผนก ${allowedDepartments[0]}`
                    : `สิทธิ์ดูได้ ${allowedDepartments.length} แผนก`}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums glass-subtle px-3.5 py-2 rounded-xl self-start sm:self-auto">
          <span>ข้อมูลประจำวันที่</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular font-semibold text-blue-800 dark:text-sky-300">
            {formatDateDDMMYYYY(selectedDate)}
          </span>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          isAdmin ? 'xl:grid-cols-4' : 'xl:grid-cols-3'
        } gap-4`}
      >
        <div className="glass-panel rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
              จำนวนบุคลากรทั้งหมด
            </span>
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-sky-500 text-white flex items-center justify-center shadow-sm">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900 dark:text-white font-mono-tabular">
              {activeEmployeesCount}
            </span>
            <span className="text-sm text-slate-500 dark:text-slate-400">
              คน (ปฏิบัติงานปกติ)
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            รวมทั้งหมดในระบบ {totalEmployeesCount} คน · ลาออก{' '}
            {totalEmployeesCount - activeEmployeesCount} คน
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
              มาทำงานวันนี้
            </span>
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-sm ${
                mode === 'morning'
                  ? 'bg-gradient-to-br from-sky-500 to-cyan-500'
                  : 'bg-gradient-to-br from-blue-700 to-indigo-600'
              }`}
            >
              <UserCheck className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span
              className={`text-3xl font-bold font-mono-tabular ${
                mode === 'morning'
                  ? 'text-sky-700 dark:text-sky-400'
                  : 'text-blue-700 dark:text-indigo-300'
              }`}
            >
              {presentTodayCount}
            </span>
            <span className="text-sm text-slate-500 dark:text-slate-400">รายการสแกน</span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            ตรงเวลา {onTimeCount} คน · โหมด{' '}
            {mode === 'morning' ? 'Morning (กะเช้า)' : 'Alltime (ทุกกะ)'}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
              มาสาย
            </span>
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shadow-sm">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-amber-600 dark:text-amber-400 font-mono-tabular">
              {lateTodayCount}
            </span>
            <span className="text-sm text-slate-500 dark:text-slate-400">คน</span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {presentTodayCount > 0
              ? `คิดเป็น ${Math.round((lateTodayCount / presentTodayCount) * 100)}% ของผู้มาปฏิบัติงาน`
              : 'ยังไม่มีข้อมูลการสแกนในวันที่เลือก'}
          </p>
        </div>

        {isAdmin && (
          <div className="glass-panel rounded-2xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
                สถานะเครื่องสแกนนิ้ว
              </span>
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-sm">
                <Fingerprint className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-bold text-emerald-700 dark:text-emerald-400 font-mono-tabular">
                {connectedCount}/{devices.length}
              </span>
              <span className="text-sm text-slate-500 dark:text-slate-400">Connected</span>
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              กำลังดึงข้อมูล {activeModeDeviceIds.size} เครื่องตามโหมดที่เลือก
            </p>
          </div>
        )}
      </div>

      {/* 5 Biometric Scanner Connection Strip (Admin Only) */}
      {isAdmin && (
        <section className="glass-panel rounded-2xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                สถานะการเชื่อมต่อเครื่องสแกนลายนิ้วมือ (5 จุดติดตั้ง)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                คลิกที่เครื่องสแกนเพื่อกรองรายการสแกนเฉพาะเครื่องนั้น (คลิกซ้ำเพื่อแสดงทั้งหมด)
              </p>
            </div>
            {selectedDeviceFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedDeviceFilter('ALL')}
                className="text-xs font-semibold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer self-start sm:self-auto"
              >
                แสดงข้อมูลทุกเครื่องในโหมด
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {devices.map((device) => {
              const isIncludedInMode = activeModeDeviceIds.has(device.id);
              const isSelected = selectedDeviceFilter === device.id;
              const scanCount = enrichedLogs.filter((l) => l.deviceId === device.id).length;

              return (
                <button
                  key={device.id}
                  type="button"
                  disabled={!isIncludedInMode}
                  onClick={() =>
                    setSelectedDeviceFilter((prev) =>
                      prev === device.id ? 'ALL' : device.id
                    )
                  }
                  className={`text-left p-3.5 rounded-xl border transition-all duration-150 ${
                    !isIncludedInMode
                      ? 'glass-subtle opacity-55 cursor-not-allowed'
                      : isSelected
                        ? 'bg-blue-50/90 dark:bg-blue-950/70 border-blue-600 ring-1 ring-blue-500 cursor-pointer shadow-sm'
                        : 'glass-subtle hover:bg-white/80 dark:hover:bg-slate-800/80 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {device.shortLabel}
                    </span>
                    {device.connected ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        Connected
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 dark:text-rose-400 shrink-0">
                        <WifiOff className="w-3 h-3" />
                        Offline
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex items-center gap-1.5 text-xs font-mono-tabular text-slate-600 dark:text-slate-400">
                    <Wifi className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{device.ip}</span>
                  </div>

                  <div className="mt-2 pt-2 border-t border-blue-100/70 dark:border-slate-700/60 flex items-center justify-between text-xs">
                    <span
                      className={
                        isIncludedInMode
                          ? 'text-slate-600 dark:text-slate-300'
                          : 'text-slate-400'
                      }
                    >
                      {isIncludedInMode ? 'ดึงข้อมูลในโหมดนี้' : 'ไม่รวมใน Morning'}
                    </span>
                    <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
                      {isIncludedInMode ? `${scanCount} คน` : '—'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Filter Bar */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            {/* Date Picker + Current Date Button */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 min-w-0 w-full sm:w-auto">
              <div className="relative flex-1 min-w-[155px]">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  aria-label="เลือกวันที่"
                  value={selectedDate}
                  onChange={(e) => {
                    setSelectedDate(e.target.value);
                    setSelectedLogIds([]);
                  }}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70 focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-mono-tabular"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(todayISO);
                  setSelectedLogIds([]);
                }}
                title={`เลือกวันที่ปัจจุบัน (${formatDateDDMMYYYY(todayISO)})`}
                className={`px-3 py-2 text-xs font-mono-tabular font-semibold rounded-xl border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedDate === todayISO
                    ? 'bg-gradient-to-r from-blue-700 to-sky-500 text-white border-transparent shadow-sm'
                    : 'glass-subtle text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/80'
                }`}
              >
                {formatDateDDMMYYYY(todayISO)}
              </button>
            </div>

            {/* Department Filter */}
            <div className="flex-1 min-w-[200px] w-full sm:w-auto">
              <select
                aria-label="เลือกแผนก"
                value={selectedDepartment}
                disabled={!canViewDept || allowedDepartments.length <= 1}
                onChange={(e) => setSelectedDepartment(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {isAdmin ? (
                  <option value="ALL">ทุกแผนก / หน่วยงานทั้งหมด</option>
                ) : !canViewDept ? (
                  <option value="ALL">เฉพาะตนเอง ({currentUser.department})</option>
                ) : allowedDepartments.length > 1 ? (
                  <option value="ALL">
                    ทุกแผนกที่ได้รับสิทธิ์ ({allowedDepartments.length} แผนก)
                  </option>
                ) : null}
                {canViewDept &&
                  DEPARTMENTS.filter((dept) => allowedDeptSet.has(dept.fullLabel)).map((dept) => (
                    <option key={dept.code} value={dept.fullLabel}>
                      {dept.fullLabel}
                    </option>
                  ))}
              </select>
            </div>

            {/* Search Box */}
            <div className="relative flex-1 min-w-[200px] w-full sm:w-auto">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อ-สกุล หรือ รหัสสแกนนิ้ว..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            {/* Right Status Filter */}
            <div className="flex items-center gap-1 p-1 glass-subtle rounded-xl shrink-0 ml-auto">
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                  statusFilter === 'ALL'
                    ? 'bg-gradient-to-r from-blue-700 to-sky-500 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/60'
                }`}
              >
                ทั้งหมด ({enrichedLogs.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('ปกติ')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                  statusFilter === 'ปกติ'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/60'
                }`}
              >
                ปกติ ({onTimeCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('สาย')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                  statusFilter === 'สาย'
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/60'
                }`}
              >
                สาย ({lateTodayCount})
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Attendance Data Table */}
      <InteractiveTable
        title={`บันทึกเวลาเข้า-ออกงาน ประจำวันที่ ${formatDateDDMMYYYY(selectedDate)}`}
        subtitle={`แสดง ${filteredLogs.length} จาก ${enrichedLogs.length} รายการ · ดับเบิลคลิกแถวเพื่อดูรายละเอียด`}
        rows={filteredLogs}
        getRowId={(r) => r.id}
        columns={columns}
        selectedIds={selectedLogIds}
        onSelectionChange={setSelectedLogIds}
        onRowDoubleClick={(row) => setDetailRow(row)}
        actions={tableActions}
        emptyState={
          <div className="max-w-sm mx-auto space-y-2">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              ไม่พบข้อมูลบันทึกเวลาที่ตรงกับเงื่อนไข
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ลองเปลี่ยนวันที่ ล้างตัวกรองแผนก หรือสลับเป็นโหมด Alltime เพื่อดูข้อมูลเพิ่มเติม
            </p>
          </div>
        }
      />

      {/* Row Double-Click Detail & Actions Popup */}
      {detailRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-modal rounded-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-blue-100/70 dark:border-slate-700/60 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-700 to-sky-500 text-white flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {detailRow.fullName}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    รหัสสแกน {detailRow.user_id} · {detailRow.department}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 p-4 rounded-xl glass-subtle">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">วันที่สแกน</span>
                  <div className="font-mono-tabular font-bold text-slate-900 dark:text-white mt-0.5">
                    {formatDateDDMMYYYY(detailRow.date)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">กะงาน</span>
                  <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                    {detailRow.shiftName}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">เวลาเข้า – ออก</span>
                  <div className="font-mono-tabular font-bold text-blue-800 dark:text-sky-300 mt-0.5">
                    {formatTimeHHMM(detailRow.checkIn)} –{' '}
                    {detailRow.checkOut ? formatTimeHHMM(detailRow.checkOut) : 'ยังไม่สแกนออก'}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">สถานะ</span>
                  <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                    {detailRow.computedStatus === 'สาย'
                      ? `สาย (+${detailRow.computedLateMinutes} นาที)`
                      : 'ปกติ'}
                  </div>
                </div>
                {isAdmin && (
                  <div className="col-span-2 pt-2 border-t border-blue-100/70 dark:border-slate-700/60">
                    <span className="text-slate-500 dark:text-slate-400">เครื่องสแกนนิ้ว</span>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5 font-mono-tabular">
                      {detailRow.deviceName} ({detailRow.deviceIp})
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-blue-100/70 dark:border-slate-700/60 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDepartment(detailRow.department);
                    setDetailRow(null);
                    onNotify(`กรองรายการตามแผนก ${detailRow.department} แล้ว`);
                  }}
                  className="px-3.5 py-2 font-semibold text-blue-800 dark:text-sky-200 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-xl cursor-pointer"
                >
                  กรองทั้งแผนกนี้
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery(detailRow.user_id);
                    setDetailRow(null);
                  }}
                  className="px-3.5 py-2 font-semibold text-slate-700 dark:text-slate-200 glass-subtle rounded-xl cursor-pointer"
                >
                  กรองเฉพาะบุคคลนี้
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleExport('xls', [detailRow]);
                    setDetailRow(null);
                  }}
                  className="px-4 py-2 font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl cursor-pointer"
                >
                  ส่งออก XLS รายการนี้
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
