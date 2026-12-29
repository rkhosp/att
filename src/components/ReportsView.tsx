import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Lock,
  ShieldCheck,
  Calendar,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  X,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  UserCheck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

function HorizontalTableIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <line x1="2" y1="10" x2="22" y2="10" />
      <line x1="2" y1="14.5" x2="22" y2="14.5" />
      <line x1="7.5" y1="5" x2="7.5" y2="19" />
      <line x1="13" y1="5" x2="13" y2="19" />
      <line x1="17.5" y1="5" x2="17.5" y2="19" />
    </svg>
  );
}

function VerticalTableIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="5" y="2" width="14" height="20" rx="2" />
      <line x1="5" y1="7" x2="19" y2="7" />
      <line x1="5" y1="12" x2="19" y2="12" />
      <line x1="5" y1="17" x2="19" y2="17" />
      <line x1="10.5" y1="2" x2="10.5" y2="22" />
    </svg>
  );
}
import {
  AttendanceMode,
  Employee,
  RawPunchLog,
  ScannerDevice,
  ShiftSchedule,
  WeekdayKey,
} from '../types/attendance';
import { DEPARTMENTS } from '../data/mockData';
import { InteractiveTable, InteractiveTableColumn, TableActionItem } from './InteractiveTable';
import { getAllowedDepartmentsForUser } from '../utils/permissions';
import { A4ImagePreviewModal } from './A4ImagePreviewModal';
import { formatDateDDMMYYYY, formatTimeHHMM } from '../utils/formatters';
import {
  A4ReportSpec,
  exportA4Csv,
  exportA4Pdf,
  exportA4Xls,
} from '../utils/a4ExportEngine';

interface ReportsViewProps {
  mode: AttendanceMode;
  currentUser: Employee;
  employees: Employee[];
  devices: ScannerDevice[];
  shifts: ShiftSchedule[];
  rawPunches: RawPunchLog[];
  onNotify: (message: string) => void;
}

type ReportLayout = 'vertical' | 'horizontal';
type SortBy = 'date_time_dept_name' | 'user_id' | 'name' | 'department';

function toMinutes(hhmm: string): number {
  const parts = hhmm.split(':').map(Number);
  return (parts[0] || 0) * 60 + (parts[1] || 0);
}

function formatDuration(mins: number): string {
  if (mins <= 0) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function getWeekdayKey(dateStr: string): WeekdayKey {
  const d = new Date(`${dateStr}T00:00:00`);
  const dayIdx = d.getDay();
  const map: WeekdayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return map[dayIdx] ?? 'mon';
}

function enumerateDates(fromDate: string, toDate: string): string[] {
  if (!fromDate || !toDate || fromDate > toDate) return [];
  const result: string[] = [];
  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);
  const cursor = new Date(start);
  let guard = 0;
  while (cursor <= end && guard < 31) {
    const yyyy = cursor.getFullYear();
    const mm = String(cursor.getMonth() + 1).padStart(2, '0');
    const dd = String(cursor.getDate()).padStart(2, '0');
    result.push(`${yyyy}-${mm}-${dd}`);
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }
  return result;
}

export function ReportsView({
  mode,
  currentUser,
  employees,
  devices,
  shifts,
  rawPunches,
  onNotify,
}: ReportsViewProps) {
  const canViewAll =
    currentUser.role === 'admin' || currentUser.permissions.canViewDepartmentReport;

  const [reportLayout, setReportLayout] = useState<ReportLayout>('horizontal');
  const [fromDate, setFromDate] = useState<string>('2026-12-16');
  const [toDate, setToDate] = useState<string>('2026-12-17');
  const [sortBy, setSortBy] = useState<SortBy>('date_time_dept_name');

  // Row selection checkboxes for reports table
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);

  // Checkbox Multi-Select Dropdowns: Departments & Employees
  const allDeptLabels = useMemo(
    () => getAllowedDepartmentsForUser(currentUser),
    [currentUser]
  );
  const allDeptSig = allDeptLabels.join('|');

  const [checkedDepts, setCheckedDepts] = useState<string[]>(() =>
    canViewAll ? allDeptLabels : [currentUser.department]
  );
  const [deptDropdownOpen, setDeptDropdownOpen] = useState(false);

  // Re-sync selected departments whenever user or admin-granted department permissions change
  useEffect(() => {
    setCheckedDepts(canViewAll ? allDeptLabels : [currentUser.department]);
  }, [canViewAll, currentUser.user_id, currentUser.department, allDeptSig]); // eslint-disable-line react-hooks/exhaustive-deps

  const eligibleEmployees = useMemo(() => {
    if (!canViewAll) return [currentUser];
    const allowedSet = new Set(allDeptLabels);
    return employees.filter(
      (e) =>
        e.approvalStatus === 'approved' &&
        e.status === 'ปกติ' &&
        allowedSet.has(e.department) &&
        checkedDepts.includes(e.department)
    );
  }, [canViewAll, currentUser, employees, allDeptLabels, checkedDepts]);

  const [checkedUserIds, setCheckedUserIds] = useState<string[]>(() =>
    canViewAll
      ? employees
          .filter(
            (e) =>
              e.approvalStatus === 'approved' &&
              e.status === 'ปกติ' &&
              allDeptLabels.includes(e.department)
          )
          .map((e) => e.user_id)
      : [currentUser.user_id]
  );

  // Re-sync checked employee IDs strictly within permitted departments
  useEffect(() => {
    if (!canViewAll) {
      setCheckedUserIds([currentUser.user_id]);
      return;
    }
    const allowedSet = new Set(allDeptLabels);
    setCheckedUserIds(
      employees
        .filter(
          (e) =>
            e.approvalStatus === 'approved' &&
            e.status === 'ปกติ' &&
            allowedSet.has(e.department)
        )
        .map((e) => e.user_id)
    );
  }, [canViewAll, currentUser.user_id, allDeptSig, employees]); // eslint-disable-line react-hooks/exhaustive-deps
  const [empDropdownOpen, setEmpDropdownOpen] = useState(false);
  const [empSearchInDropdown, setEmpSearchInDropdown] = useState('');

  // Close dropdowns on outside click
  const deptDropdownRef = useRef<HTMLDivElement>(null);
  const empDropdownRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        deptDropdownRef.current &&
        !deptDropdownRef.current.contains(event.target as Node)
      ) {
        setDeptDropdownOpen(false);
      }
      if (
        empDropdownRef.current &&
        !empDropdownRef.current.contains(event.target as Node)
      ) {
        setEmpDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Export Preview Modal, Zoom/4-Way Scroll & PNG/JPG Page-Selector Modal State
  const [exportPreviewOpen, setExportPreviewOpen] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(100);
  const previewViewportRef = useRef<HTMLDivElement>(null);
  const previewTopScrollRef = useRef<HTMLDivElement>(null);
  const previewSyncingRef = useRef(false);
  const [previewScrollWidth, setPreviewScrollWidth] = useState(800);
  const [canScrollPreviewLeft, setCanScrollPreviewLeft] = useState(false);
  const [canScrollPreviewRight, setCanScrollPreviewRight] = useState(false);
  const [canScrollPreviewUp, setCanScrollPreviewUp] = useState(false);
  const [canScrollPreviewDown, setCanScrollPreviewDown] = useState(false);

  const updatePreviewScrollState = () => {
    const el = previewViewportRef.current;
    if (!el) return;
    setPreviewScrollWidth(el.scrollWidth);
    setCanScrollPreviewLeft(el.scrollLeft > 2);
    setCanScrollPreviewRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    setCanScrollPreviewUp(el.scrollTop > 2);
    setCanScrollPreviewDown(el.scrollTop + el.clientHeight < el.scrollHeight - 2);
  };

  useEffect(() => {
    if (!exportPreviewOpen) return;
    const raf = window.requestAnimationFrame(updatePreviewScrollState);
    return () => window.cancelAnimationFrame(raf);
  }, [exportPreviewOpen, previewZoom, reportLayout]);

  const [imageModalState, setImageModalState] = useState<{
    open: boolean;
    format: 'png' | 'jpeg';
  }>({ open: false, format: 'png' });
  const [pdfBusy, setPdfBusy] = useState(false);

  // Double-click detail popup state
  const [detailModal, setDetailModal] = useState<
    | { type: 'vertical'; row: { id: string; user_id: string; fullName: string; plainName: string; date: string; time: string; department: string; punchType: string; exception: string; deviceName: string } }
    | { type: 'horizontal'; row: { key: string; user_id: string; fullName: string; plainName: string; department: string; date: string; shiftName: string; shiftColor: string; scheduledIn: string; scheduledOut: string; actualIn: string | null; actualOut: string | null; lateText: string; earlyOutText: string; absent: boolean; otText: string; totalText: string; statusCode: string; statusLabel: string; allPunchesText: string } }
    | null
  >(null);

  const employeeMap = useMemo(() => {
    const map = new Map<string, Employee>();
    employees.forEach((e) => map.set(e.user_id, e));
    return map;
  }, [employees]);

  const deviceMap = useMemo(() => {
    const map = new Map<string, ScannerDevice>();
    devices.forEach((d) => map.set(d.id, d));
    return map;
  }, [devices]);

  const shiftMap = useMemo(() => {
    const map = new Map<string, ShiftSchedule>();
    shifts.forEach((s) => map.set(s.id, s));
    return map;
  }, [shifts]);

  const activeDeviceIds = useMemo(
    () =>
      new Set(
        devices
          .filter((d) => (mode === 'morning' ? d.inMorning : d.inAlltime))
          .map((d) => d.id)
      ),
    [devices, mode]
  );

  // Sync department checkbox toggle
  const handleToggleAllDepts = () => {
    if (!canViewAll) return;
    if (checkedDepts.length === allDeptLabels.length) {
      setCheckedDepts([]);
      setCheckedUserIds([]);
    } else {
      setCheckedDepts(allDeptLabels);
      setCheckedUserIds(
        employees
          .filter(
            (e) =>
              e.approvalStatus === 'approved' &&
              e.status === 'ปกติ' &&
              allDeptLabels.includes(e.department)
          )
          .map((e) => e.user_id)
      );
    }
  };

  const handleToggleSingleDept = (deptLabel: string) => {
    if (!canViewAll || !allDeptLabels.includes(deptLabel)) return;
    const isCurrentlyChecked = checkedDepts.includes(deptLabel);
    const nextDepts = isCurrentlyChecked
      ? checkedDepts.filter((d) => d !== deptLabel)
      : [...checkedDepts, deptLabel];
    setCheckedDepts(nextDepts);

    const deptEmpIds = employees
      .filter(
        (e) =>
          e.approvalStatus === 'approved' &&
          e.status === 'ปกติ' &&
          e.department === deptLabel
      )
      .map((e) => e.user_id);

    if (isCurrentlyChecked) {
      const removeSet = new Set(deptEmpIds);
      setCheckedUserIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      setCheckedUserIds((prev) => Array.from(new Set([...prev, ...deptEmpIds])));
    }
  };

  const allEligibleChecked =
    eligibleEmployees.length > 0 &&
    eligibleEmployees.every((e) => checkedUserIds.includes(e.user_id));

  const handleToggleAllEmployees = () => {
    if (!canViewAll) return;
    if (allEligibleChecked) {
      setCheckedUserIds([]);
    } else {
      setCheckedUserIds(eligibleEmployees.map((e) => e.user_id));
    }
  };

  const handleToggleSingleEmployee = (userId: string) => {
    if (!canViewAll) return;
    setCheckedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const scopedEmployees = useMemo(() => {
    if (!canViewAll) return [currentUser];
    const selectedSet = new Set(checkedUserIds);
    return eligibleEmployees.filter((e) => selectedSet.has(e.user_id));
  }, [canViewAll, currentUser, eligibleEmployees, checkedUserIds]);

  const scopedUserIds = useMemo(
    () => new Set(scopedEmployees.map((e) => e.user_id)),
    [scopedEmployees]
  );

  // 1. VERTICAL REPORT ROWS (No employeeCode, No IP)
  const verticalRows = useMemo(() => {
    const filtered = rawPunches
      .filter((p) => {
        if (!scopedUserIds.has(p.user_id)) return false;
        if (!activeDeviceIds.has(p.deviceId)) return false;
        if (p.date < fromDate || p.date > toDate) return false;
        return true;
      })
      .map((p) => {
        const emp = employeeMap.get(p.user_id);
        const dev = deviceMap.get(p.deviceId);
        return {
          ...p,
          fullName: emp
            ? `${emp.prefix}${emp.firstName} ${emp.lastName}`
            : `รหัส ${p.user_id}`,
          plainName: emp ? `${emp.firstName} ${emp.lastName}` : `รหัส ${p.user_id}`,
          department: emp?.department ?? '-',
          deviceName: dev?.shortLabel ?? '-',
        };
      });

    filtered.sort((a, b) => {
      if (sortBy === 'date_time_dept_name') {
        return (
          a.date.localeCompare(b.date) ||
          a.time.localeCompare(b.time) ||
          a.department.localeCompare(b.department, 'th') ||
          a.fullName.localeCompare(b.fullName, 'th')
        );
      }
      if (sortBy === 'user_id') {
        const cmp = a.user_id.localeCompare(b.user_id, undefined, { numeric: true });
        return cmp !== 0 ? cmp : `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
      }
      if (sortBy === 'name') {
        const cmp = a.fullName.localeCompare(b.fullName, 'th');
        return cmp !== 0 ? cmp : `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
      }
      const cmp = a.department.localeCompare(b.department, 'th');
      return cmp !== 0 ? cmp : `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
    });

    return filtered;
  }, [rawPunches, scopedUserIds, activeDeviceIds, fromDate, toDate, employeeMap, deviceMap, sortBy]);

  type VerticalRow = (typeof verticalRows)[number];

  // 2. HORIZONTAL REPORT ROWS (With "การเข้าออกทั้งหมด" column & exact column sequence)
  const horizontalRows = useMemo(() => {
    const dates = enumerateDates(fromDate, toDate);
    const rows: {
      key: string;
      user_id: string;
      fullName: string;
      plainName: string;
      department: string;
      date: string;
      shiftName: string;
      shiftColor: string;
      scheduledIn: string;
      scheduledOut: string;
      actualIn: string | null;
      actualOut: string | null;
      lateText: string;
      earlyOutText: string;
      absent: boolean;
      otText: string;
      totalText: string;
      statusCode: string;
      statusLabel: string;
      allPunchesText: string;
      firstPunchTime: string;
    }[] = [];

    dates.forEach((dateStr) => {
      const weekday = getWeekdayKey(dateStr);

      scopedEmployees.forEach((emp) => {
        const assignment = emp.shiftAssignments.find(
          (sa) => dateStr >= sa.startDate && dateStr <= sa.endDate
        );
        if (!assignment) return;

        const shift = shiftMap.get(assignment.shiftId);
        if (!shift || !shift.days[weekday]) return;

        const dayPunches = rawPunches
          .filter(
            (p) =>
              p.user_id === emp.user_id &&
              p.date === dateStr &&
              p.exception === 'OK' &&
              activeDeviceIds.has(p.deviceId)
          )
          .sort((a, b) => a.time.localeCompare(b.time));

        const allPunchesText = dayPunches.map((p) => formatTimeHHMM(p.time, '')).join(' ');
        const firstPunchTime = dayPunches[0]?.time ?? '99:99:99';

        const inFromMin = toMinutes(shift.checkInFrom);
        const inUntilMin = toMinutes(shift.checkInUntil);
        const outFromMin = toMinutes(shift.checkOutFrom);
        const outUntilMin = toMinutes(shift.checkOutUntil);

        const checkInPunch = dayPunches.find((p) => {
          const m = toMinutes(p.time);
          return p.punchType === 'Check In' && m >= inFromMin && m <= inUntilMin;
        });

        const checkOutPunch = [...dayPunches].reverse().find((p) => {
          const m = toMinutes(p.time);
          return p.punchType === 'Check Out' && m >= outFromMin && m <= outUntilMin;
        });

        const actualIn = checkInPunch ? formatTimeHHMM(checkInPunch.time, '') : null;
        const actualOut = checkOutPunch ? formatTimeHHMM(checkOutPunch.time, '') : null;

        const absent = !actualIn && !actualOut;
        const schedInMin = toMinutes(shift.startTime);
        const schedOutMin = toMinutes(shift.endTime);

        let lateMins = 0;
        if (actualIn) {
          const inMin = toMinutes(actualIn);
          if (inMin > schedInMin + shift.lateGraceMinutes) {
            lateMins = inMin - schedInMin;
          }
        }

        let earlyMins = 0;
        if (actualOut) {
          const outMin = toMinutes(actualOut);
          if (outMin < schedOutMin - shift.earlyLeaveGraceMinutes) {
            earlyMins = schedOutMin - outMin;
          }
        }

        let otMins = 0;
        if (actualOut) {
          const outMin = toMinutes(actualOut);
          if (outMin > schedOutMin + 30) {
            otMins = outMin - schedOutMin;
          }
        }

        let totalMins = 0;
        if (actualIn && actualOut) {
          totalMins = Math.max(0, toMinutes(actualOut) - toMinutes(actualIn));
        } else if (actualIn || actualOut) {
          totalMins = actualIn
            ? Math.max(0, schedOutMin - toMinutes(actualIn))
            : Math.max(0, toMinutes(actualOut!) - schedInMin);
        }

        let statusCode = 'N';
        let statusLabel = 'ปกติ';
        if (absent) {
          statusCode = 'A';
          statusLabel = 'ขาดงาน';
        } else if (!actualIn && actualOut) {
          statusCode = '[';
          statusLabel = 'ไม่ลงเวลาเข้า';
        } else if (actualIn && !actualOut) {
          statusCode = ']';
          statusLabel = 'ไม่ลงเวลาออก';
        } else if (earlyMins > 0) {
          statusCode = '<';
          statusLabel = 'ออกก่อนเวลา';
        } else if (lateMins > 0) {
          statusCode = '>';
          statusLabel = 'มาสาย';
        }

        rows.push({
          key: `${emp.user_id}-${dateStr}`,
          user_id: emp.user_id,
          fullName: `${emp.prefix}${emp.firstName} ${emp.lastName}`,
          plainName: `${emp.firstName} ${emp.lastName}`,
          department: emp.department,
          date: dateStr,
          shiftName: shift.name,
          shiftColor: shift.color,
          scheduledIn: formatTimeHHMM(shift.startTime, ''),
          scheduledOut: formatTimeHHMM(shift.endTime, ''),
          actualIn,
          actualOut,
          lateText: formatDuration(lateMins),
          earlyOutText: formatDuration(earlyMins),
          absent,
          otText: formatDuration(otMins),
          totalText: absent ? '' : formatDuration(totalMins),
          statusCode,
          statusLabel,
          allPunchesText,
          firstPunchTime,
        });
      });
    });

    rows.sort((a, b) => {
      if (sortBy === 'date_time_dept_name') {
        return (
          a.date.localeCompare(b.date) ||
          a.firstPunchTime.localeCompare(b.firstPunchTime) ||
          a.department.localeCompare(b.department, 'th') ||
          a.fullName.localeCompare(b.fullName, 'th')
        );
      }
      if (sortBy === 'user_id') {
        const cmp = a.user_id.localeCompare(b.user_id, undefined, { numeric: true });
        return cmp !== 0 ? cmp : a.date.localeCompare(b.date);
      }
      if (sortBy === 'name') {
        const cmp = a.fullName.localeCompare(b.fullName, 'th');
        return cmp !== 0 ? cmp : a.date.localeCompare(b.date);
      }
      const cmp = a.department.localeCompare(b.department, 'th');
      return cmp !== 0 ? cmp : a.date.localeCompare(b.date);
    });

    return rows;
  }, [fromDate, toDate, scopedEmployees, shiftMap, rawPunches, activeDeviceIds, sortBy]);

  type HorizontalRow = (typeof horizontalRows)[number];

  // Clear checked row selection when switching layout or dates
  const handleLayoutChange = (nextLayout: ReportLayout) => {
    setReportLayout(nextLayout);
    setSelectedRowIds([]);
  };

  // Filtered/Selected rows for export (if user checked specific rows, export only those; else export all visible)
  const effectiveHorizontalExportRows = useMemo(() => {
    if (selectedRowIds.length === 0) return horizontalRows;
    const set = new Set(selectedRowIds);
    const matched = horizontalRows.filter((r) => set.has(r.key));
    return matched.length > 0 ? matched : horizontalRows;
  }, [horizontalRows, selectedRowIds]);

  const effectiveVerticalExportRows = useMemo(() => {
    if (selectedRowIds.length === 0) return verticalRows;
    const set = new Set(selectedRowIds);
    const matched = verticalRows.filter((r) => set.has(r.id));
    return matched.length > 0 ? matched : verticalRows;
  }, [verticalRows, selectedRowIds]);

  // Build standardized A4 Portrait Report Spec ("รายงานการเข้าออก" for BOTH horizontal and vertical)
  const activeExportSpec = useMemo<A4ReportSpec>(() => {
    const subtitle = `ช่วงวันที่ ${formatDateDDMMYYYY(fromDate)} ถึง ${formatDateDDMMYYYY(
      toDate
    )} · โหมด ${mode === 'morning' ? 'Morning (กะเช้า)' : 'Alltime (ทุกกะ)'}`;

    if (reportLayout === 'horizontal') {
      return {
        title: 'รายงานการเข้าออก',
        subtitle,
        orientation: 'portrait',
        underlineTitle: true,
        headerBgColor: '#FEF9C3',
        headers: [
          'รหัส',
          'ชื่อ',
          'วันที่',
          'เวลาเข้า',
          'เวลาออก',
          'ลงเข้า',
          'ลงออก',
          'เวลาจริง',
          'เวลาเข้าออกทั้งหมด',
          'แผนก',
        ],
        rows: effectiveHorizontalExportRows.map((r) => [
          r.user_id,
          r.plainName,
          formatDateDDMMYYYY(r.date),
          r.scheduledIn,
          r.scheduledOut,
          r.actualIn ?? '',
          r.actualOut ?? '',
          r.totalText,
          r.allPunchesText,
          r.department,
        ]),
      };
    }

    return {
      title: 'รายงานการเข้าออก',
      subtitle,
      orientation: 'portrait',
      underlineTitle: false,
      headerBgColor: '#F1F5F9',
      headers: ['รหัสบนเครื่อง', 'ชื่อ-นามสกุล', 'วัน / เวลาที่สแกน'],
      rows: effectiveVerticalExportRows.map((r) => [
        r.user_id,
        r.fullName,
        `${formatDateDDMMYYYY(r.date)} ${formatTimeHHMM(r.time, '')}`,
      ]),
    };
  }, [
    reportLayout,
    fromDate,
    toDate,
    mode,
    effectiveHorizontalExportRows,
    effectiveVerticalExportRows,
  ]);

  const exportFilePrefix = `รายงานการเข้าออก_${
    reportLayout === 'horizontal' ? 'แนวนอน' : 'แนวตั้ง'
  }_${fromDate}_${toDate}`;

  const handleExportXls = () => {
    exportA4Xls(activeExportSpec, `${exportFilePrefix}.xls`);
    onNotify(
      `ส่งออก Excel A4 (.xls) จำนวน ${activeExportSpec.rows.length} แถวสำเร็จ`
    );
  };

  const handleExportPdf = async () => {
    setPdfBusy(true);
    try {
      const pageCount = await exportA4Pdf(activeExportSpec, `${exportFilePrefix}.pdf`);
      onNotify(
        `ส่งออก PDF ขนาด A4 รวมไฟล์เดียว (${pageCount} หน้า / ${activeExportSpec.rows.length} แถว) สำเร็จ`
      );
    } finally {
      setPdfBusy(false);
    }
  };

  const handleOpenImagePopup = (format: 'png' | 'jpeg') => {
    setImageModalState({ open: true, format });
  };

  const handleExportCsv = () => {
    exportA4Csv(activeExportSpec, `${exportFilePrefix}.csv`);
    onNotify(
      `ส่งออก CSV จำนวน ${activeExportSpec.rows.length} แถวสำเร็จ`
    );
  };

  // Ordered Export Actions: XLS, PDF, PNG, JPG, CSV
  const orderedExportActions: TableActionItem[] = [
    {
      id: 'preview-export',
      label: 'ตัวอย่างส่งออก',
      icon: <Eye className="w-3.5 h-3.5" />,
      variant: 'amber',
      onClick: () => setExportPreviewOpen(true),
    },
    {
      id: 'export-xls',
      label: 'XLS',
      icon: <FileSpreadsheet className="w-3.5 h-3.5" />,
      variant: 'primary',
      title: 'ส่งออก Excel (.xls) ตั้งค่าหน้ากระดาษ A4 พร้อมพิมพ์',
      onClick: handleExportXls,
    },
    {
      id: 'export-pdf',
      label: pdfBusy ? 'กำลังสร้าง PDF...' : 'PDF',
      icon: <FileText className="w-3.5 h-3.5" />,
      variant: 'indigo',
      disabled: pdfBusy,
      title: 'ส่งออกไฟล์ PDF ขนาด A4 รวมหลายหน้าในไฟล์เดียว',
      onClick: handleExportPdf,
    },
    {
      id: 'export-png',
      label: 'PNG',
      icon: <ImageIcon className="w-3.5 h-3.5" />,
      variant: 'secondary',
      title: 'ดูตัวอย่างหน้า A4 และเลือกหน้าที่ต้องการดาวน์โหลดเป็น PNG',
      onClick: () => handleOpenImagePopup('png'),
    },
    {
      id: 'export-jpg',
      label: 'JPG',
      icon: <ImageIcon className="w-3.5 h-3.5" />,
      variant: 'secondary',
      title: 'ดูตัวอย่างหน้า A4 และเลือกหน้าที่ต้องการดาวน์โหลดเป็น JPG',
      onClick: () => handleOpenImagePopup('jpeg'),
    },
    {
      id: 'export-csv',
      label: 'CSV',
      icon: <Download className="w-3.5 h-3.5" />,
      variant: 'secondary',
      title: 'ส่งออกไฟล์ CSV (UTF-8)',
      onClick: handleExportCsv,
    },
  ];

  // Vertical Table Columns (7 Exact Columns, NO employeeCode, NO IP; sticky left through fullName)
  const verticalColumns: InteractiveTableColumn<VerticalRow>[] = useMemo(
    () => [
      {
        key: 'user_id',
        label: 'รหัสบนเครื่อง',
        sticky: true,
        render: (row) => (
          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
            {row.user_id}
          </span>
        ),
      },
      {
        key: 'fullName',
        label: 'ชื่อ-นามสกุล',
        sticky: true,
        render: (row) => (
          <span className="font-medium text-slate-900 dark:text-slate-100">{row.fullName}</span>
        ),
      },
      {
        key: 'scanDateTime',
        label: 'วัน / เวลาที่สแกน',
        render: (row) => (
          <span className="font-mono-tabular text-slate-800 dark:text-slate-200">
            {formatDateDDMMYYYY(row.date)} {formatTimeHHMM(row.time)}
          </span>
        ),
      },
      {
        key: 'department',
        label: 'แผนก',
        render: (row) => <span className="text-slate-700 dark:text-slate-300">{row.department}</span>,
      },
      {
        key: 'punchType',
        label: 'สถานะเครื่อง',
        render: (row) => (
          <span
            className={`font-semibold ${
              row.punchType === 'Check Out'
                ? 'text-slate-700 dark:text-slate-200 bg-slate-200/70 dark:bg-slate-700/70 px-1.5 py-0.5 rounded'
                : 'text-blue-800 dark:text-sky-300'
            }`}
          >
            {row.punchType}
          </span>
        ),
      },
      {
        key: 'exception',
        label: 'Exception',
        render: (row) => (
          <span
            className={`font-semibold ${
              row.exception === 'Invalid'
                ? 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 px-1.5 py-0.5 rounded'
                : 'text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {row.exception}
          </span>
        ),
      },
      {
        key: 'deviceName',
        label: 'เครื่องที่สแกน',
        render: (row) => <span className="text-slate-700 dark:text-slate-300">{row.deviceName}</span>,
      },
    ],
    []
  );

  // Horizontal Table Columns (Exact 15 Columns in requested order; sticky left through fullName)
  const horizontalColumns: InteractiveTableColumn<HorizontalRow>[] = useMemo(
    () => [
      {
        key: 'user_id',
        label: 'รหัสบนเครื่อง',
        sticky: true,
        render: (r) => (
          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
            {r.user_id}
          </span>
        ),
      },
      {
        key: 'fullName',
        label: 'ชื่อ-นามสกุล',
        sticky: true,
        render: (r) => (
          <span className="font-medium text-slate-900 dark:text-slate-100">{r.fullName}</span>
        ),
      },
      {
        key: 'date',
        label: 'วันที่',
        render: (r) => (
          <span className="font-mono-tabular text-slate-800 dark:text-slate-200">
            {formatDateDDMMYYYY(r.date)}
          </span>
        ),
      },
      {
        key: 'shiftName',
        label: 'ตารางเวลา (กะ)',
        render: (r) => (
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-100">
            <span
              className="w-2.5 h-2.5 rounded-sm shrink-0"
              style={{ backgroundColor: r.shiftColor }}
            />
            <span>{r.shiftName}</span>
          </span>
        ),
      },
      {
        key: 'schedIn',
        label: 'เวลาเข้า',
        align: 'right',
        render: (r) => (
          <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
            {r.scheduledIn}
          </span>
        ),
      },
      {
        key: 'schedOut',
        label: 'เวลาออก',
        align: 'right',
        render: (r) => (
          <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
            {r.scheduledOut}
          </span>
        ),
      },
      {
        key: 'actualIn',
        label: 'ลงเข้า',
        align: 'right',
        render: (r) => (
          <span
            className={`font-mono-tabular px-1 rounded ${
              r.absent
                ? 'bg-sky-50 dark:bg-sky-950/60 text-slate-400 dark:text-slate-500'
                : !r.actualIn
                  ? 'bg-slate-200/80 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300'
                  : 'font-semibold text-slate-900 dark:text-white'
            }`}
          >
            {r.actualIn ?? '—'}
          </span>
        ),
      },
      {
        key: 'actualOut',
        label: 'ลงออก',
        align: 'right',
        render: (r) => (
          <span
            className={`font-mono-tabular px-1 rounded ${
              r.absent
                ? 'bg-sky-50 dark:bg-sky-950/60 text-slate-400 dark:text-slate-500'
                : !r.actualOut
                  ? 'bg-slate-200/80 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300'
                  : r.earlyOutText
                    ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-200 font-semibold'
                    : 'font-semibold text-slate-900 dark:text-white'
            }`}
          >
            {r.actualOut ?? '—'}
          </span>
        ),
      },
      {
        key: 'late',
        label: 'สาย',
        align: 'right',
        render: (r) => (
          <span
            className={`font-mono-tabular ${
              r.lateText
                ? 'text-amber-700 dark:text-amber-300 font-semibold'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {r.lateText || '—'}
          </span>
        ),
      },
      {
        key: 'early',
        label: 'ออกก่อน',
        align: 'right',
        render: (r) => (
          <span
            className={`font-mono-tabular px-1 rounded ${
              r.earlyOutText
                ? 'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 font-semibold'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {r.earlyOutText || '—'}
          </span>
        ),
      },
      {
        key: 'absent',
        label: 'ขาด',
        align: 'center',
        render: (r) =>
          r.absent ? (
            <span className="font-bold text-rose-700 dark:text-rose-400">ขาด</span>
          ) : (
            <span className="text-slate-400 dark:text-slate-500">—</span>
          ),
      },
      {
        key: 'ot',
        label: 'OT',
        align: 'right',
        render: (r) => (
          <span
            className={`font-mono-tabular ${
              r.otText
                ? 'text-teal-700 dark:text-teal-300 font-semibold'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {r.otText || '—'}
          </span>
        ),
      },
      {
        key: 'total',
        label: 'เวลารวม',
        align: 'right',
        render: (r) => (
          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
            {r.totalText || '—'}
          </span>
        ),
      },
      {
        key: 'status',
        label: 'สถานะ',
        render: (r) => (
          <span
            className={`font-semibold ${
              r.statusCode === 'N'
                ? 'text-emerald-700 dark:text-emerald-300'
                : r.statusCode === 'A'
                  ? 'text-rose-700 dark:text-rose-300'
                  : 'text-amber-700 dark:text-amber-300'
            }`}
          >
            <span className="font-mono-tabular">{r.statusCode}</span> · {r.statusLabel}
          </span>
        ),
      },
      {
        key: 'allPunches',
        label: 'การเข้าออกทั้งหมด',
        render: (r) => (
          <span className="font-mono-tabular text-slate-900 dark:text-slate-100">
            {r.allPunchesText || '—'}
          </span>
        ),
      },
    ],
    []
  );

  const deptSummaryText = !canViewAll
    ? currentUser.department
    : checkedDepts.length === allDeptLabels.length
      ? 'รพ.ร้องกวาง (ทุกแผนก)'
      : checkedDepts.length === 0
        ? 'ไม่ได้เลือกแผนก (0)'
        : `เลือก ${checkedDepts.length} แผนก`;

  const empSummaryText = !canViewAll
    ? `${currentUser.prefix}${currentUser.firstName} ${currentUser.lastName}`
    : allEligibleChecked && eligibleEmployees.length > 0
      ? `ทุกคน (${eligibleEmployees.length} คน)`
      : checkedUserIds.length === 0
        ? 'ไม่ได้เลือกพนักงาน (0)'
        : `เลือก ${scopedEmployees.length} / ${eligibleEmployees.length} คน`;

  const filteredDropdownEmployees = useMemo(() => {
    const q = empSearchInDropdown.trim().toLowerCase();
    if (!q) return eligibleEmployees;
    return eligibleEmployees.filter((e) => {
      const text = `${e.user_id} ${e.prefix}${e.firstName} ${e.lastName}`.toLowerCase();
      return text.includes(q);
    });
  }, [eligibleEmployees, empSearchInDropdown]);

  return (
    <div className="space-y-5">
      {/* Page Header & RBAC Status */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">รายงานการเข้าออก</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
            ช่วงวันที่ {formatDateDDMMYYYY(fromDate)} – {formatDateDDMMYYYY(toDate)} ·
            รองรับส่งออก A4 แนวตั้ง ทั้ง XLS, PDF, PNG, JPG และ CSV
          </p>
        </div>

        <div
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium self-start lg:self-auto backdrop-blur-md ${
            canViewAll
              ? 'bg-blue-50/80 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-900 dark:text-sky-200'
              : 'bg-amber-50/80 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
          }`}
        >
          {canViewAll ? (
            <>
              <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-sky-400 shrink-0" />
              <span>สิทธิ์รายงาน: ดูข้อมูลได้ทั้งหน่วยงานและรายบุคคล</span>
            </>
          ) : (
            <>
              <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>
                สิทธิ์รายงาน: ดูได้เฉพาะข้อมูลของตนเอง ({currentUser.prefix}
                {currentUser.firstName}) เท่านั้น
              </span>
            </>
          )}
        </div>
      </div>

      {/* Filters & Report Layout Toolbar */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-4 border-b border-blue-100/70 dark:border-slate-700/60">
          {/* 2 Report Formats Switcher with Custom Horizontal/Vertical Table Icons */}
          <div className="flex flex-wrap items-center gap-1 p-1 glass-subtle rounded-xl self-start">
            <button
              type="button"
              onClick={() => handleLayoutChange('horizontal')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                reportLayout === 'horizontal'
                  ? 'bg-gradient-to-r from-blue-700 to-sky-500 text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800/60'
              }`}
            >
              <HorizontalTableIcon className="w-4 h-4" />
              <span>แบบแนวนอน (ตามกะ)</span>
            </button>
            <button
              type="button"
              onClick={() => handleLayoutChange('vertical')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                reportLayout === 'vertical'
                  ? 'bg-gradient-to-r from-blue-700 to-sky-500 text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800/60'
              }`}
            >
              <VerticalTableIcon className="w-4 h-4" />
              <span>แบบแนวตั้ง (เรียงตามเวลาสแกน)</span>
            </button>
          </div>

          {/* Ordered Export Bar: Preview + XLS, PDF, PNG, JPG, CSV */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setExportPreviewOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-200 bg-amber-50/90 dark:bg-amber-950/60 hover:bg-amber-100 border border-amber-300 dark:border-amber-800 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-4 h-4" />
              <span>ตัวอย่างส่งออก</span>
            </button>
            <button
              type="button"
              onClick={handleExportXls}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>XLS</span>
            </button>
            <button
              type="button"
              disabled={pdfBusy}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-indigo-900 dark:text-indigo-200 bg-indigo-50/90 dark:bg-indigo-950/60 hover:bg-indigo-100 border border-indigo-200 dark:border-indigo-800 rounded-xl transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <FileText className="w-4 h-4" />
              <span>{pdfBusy ? 'กำลังสร้าง...' : 'PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenImagePopup('png')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-100 glass-subtle hover:bg-white/80 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="w-4 h-4" />
              <span>PNG</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenImagePopup('jpeg')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-100 glass-subtle hover:bg-white/80 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="w-4 h-4" />
              <span>JPG</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-100 glass-subtle hover:bg-white/80 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {/* 5 Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              จากวันที่ ({formatDateDDMMYYYY(fromDate)})
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              ถึงวันที่ ({formatDateDDMMYYYY(toDate)})
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
              />
            </div>
          </div>

          {/* Department Checkbox Dropdown */}
          <div className="relative" ref={deptDropdownRef}>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              แผนก (เลือกได้หลายแผนก)
            </label>
            <button
              type="button"
              disabled={!canViewAll}
              onClick={() => setDeptDropdownOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70 text-slate-800 dark:text-slate-100 text-left disabled:opacity-60 cursor-pointer"
            >
              <span className="truncate">{deptSummaryText}</span>
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            {deptDropdownOpen && canViewAll && (
              <div className="absolute left-0 right-0 mt-1 z-30 glass-modal rounded-xl p-2 max-h-72 overflow-y-auto space-y-1">
                <label className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-blue-50/80 dark:bg-slate-800/80 hover:bg-blue-100/70 dark:hover:bg-slate-700 cursor-pointer text-xs font-bold text-slate-900 dark:text-white border-b border-blue-100 dark:border-slate-700">
                  <input
                    type="checkbox"
                    checked={checkedDepts.length === allDeptLabels.length}
                    onChange={handleToggleAllDepts}
                    className="accent-blue-600 w-4 h-4"
                  />
                  <span>
                    {currentUser.role === 'admin'
                      ? 'รพ.ร้องกวาง (เลือกทั้งหมด)'
                      : `ทุกแผนกที่ได้รับสิทธิ์ (${allDeptLabels.length} แผนก)`}
                  </span>
                </label>

                {DEPARTMENTS.filter((dept) => allDeptLabels.includes(dept.fullLabel)).map(
                  (dept) => (
                    <label
                      key={dept.code}
                      className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-blue-50/60 dark:hover:bg-slate-800 cursor-pointer text-xs text-slate-800 dark:text-slate-200"
                    >
                      <input
                        type="checkbox"
                        checked={checkedDepts.includes(dept.fullLabel)}
                        onChange={() => handleToggleSingleDept(dept.fullLabel)}
                        className="accent-blue-600 w-4 h-4"
                      />
                      <span className="truncate">{dept.fullLabel}</span>
                    </label>
                  )
                )}
              </div>
            )}
          </div>

          {/* Employee Checkbox Dropdown */}
          <div className="relative" ref={empDropdownRef}>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              พนักงาน (อิงตามแผนกที่ติ๊ก)
            </label>
            <button
              type="button"
              disabled={!canViewAll}
              onClick={() => setEmpDropdownOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70 text-slate-800 dark:text-slate-100 text-left disabled:opacity-60 cursor-pointer"
            >
              <span className="truncate">{empSummaryText}</span>
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            {empDropdownOpen && canViewAll && (
              <div className="absolute left-0 right-0 mt-1 z-30 glass-modal rounded-xl p-2 max-h-80 overflow-y-auto space-y-1">
                <input
                  type="text"
                  value={empSearchInDropdown}
                  onChange={(e) => setEmpSearchInDropdown(e.target.value)}
                  placeholder="พิมพ์ค้นหารหัส/ชื่อ..."
                  className="w-full px-2.5 py-1.5 text-xs border border-blue-200/80 dark:border-slate-700 rounded-lg mb-1 focus:outline-none focus:border-blue-600"
                />

                <label className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-blue-50/80 dark:bg-slate-800/80 hover:bg-blue-100/70 dark:hover:bg-slate-700 cursor-pointer text-xs font-bold text-slate-900 dark:text-white border-b border-blue-100 dark:border-slate-700">
                  <input
                    type="checkbox"
                    checked={allEligibleChecked}
                    onChange={handleToggleAllEmployees}
                    className="accent-blue-600 w-4 h-4"
                  />
                  <span>ทุกคน ({eligibleEmployees.length} คน)</span>
                </label>

                {filteredDropdownEmployees.length === 0 ? (
                  <div className="py-3 px-2 text-xs text-slate-400 text-center">
                    ไม่มีรายชื่อในแผนกที่เลือก
                  </div>
                ) : (
                  filteredDropdownEmployees.map((emp) => (
                    <label
                      key={emp.user_id}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-blue-50/60 dark:hover:bg-slate-800 cursor-pointer text-xs text-slate-800 dark:text-slate-200"
                    >
                      <input
                        type="checkbox"
                        checked={checkedUserIds.includes(emp.user_id)}
                        onChange={() => handleToggleSingleEmployee(emp.user_id)}
                        className="accent-blue-600 w-4 h-4 shrink-0"
                      />
                      <span className="font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                        {emp.user_id}
                      </span>
                      <span className="truncate">
                        {emp.prefix}
                        {emp.firstName} {emp.lastName}
                      </span>
                    </label>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Sort Order Dropdown */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              จัดเรียงตาม
            </label>
            <div className="relative">
              <ArrowUpDown className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortBy)}
                className="w-full pl-9 pr-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
              >
                <option value="date_time_dept_name">วันที่ เวลา แผนก ชื่อ</option>
                <option value="user_id">รหัสบนเครื่อง</option>
                <option value="name">ชื่อเจ้าหน้าที่</option>
                <option value="department">แผนก / หน่วยงาน</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Unified Report Table */}
      {reportLayout === 'vertical' ? (
        <InteractiveTable
          title="รายงานการเข้าออก (แบบแนวตั้ง)"
          subtitle={`เรียงตามเวลาสแกน · ${verticalRows.length} รายการ`}
          rows={verticalRows}
          getRowId={(r) => r.id}
          columns={verticalColumns}
          selectedIds={selectedRowIds}
          onSelectionChange={setSelectedRowIds}
          onRowDoubleClick={(row) => setDetailModal({ type: 'vertical', row })}
          actions={orderedExportActions}
          emptyState="ไม่พบข้อมูลการสแกนตามเงื่อนไขที่เลือก"
        />
      ) : (
        <InteractiveTable
          title="รายงานการเข้าออก (แบบแนวนอนตามกะ)"
          subtitle={`แสดง 15 คอลัมน์พร้อมการเข้าออกทั้งหมด · ${horizontalRows.length} รายการ`}
          rows={horizontalRows}
          getRowId={(r) => r.key}
          columns={horizontalColumns}
          selectedIds={selectedRowIds}
          onSelectionChange={setSelectedRowIds}
          onRowDoubleClick={(row) => setDetailModal({ type: 'horizontal', row })}
          actions={orderedExportActions}
          emptyState="ไม่พบข้อมูลตารางกะงานตามเงื่อนไขที่เลือก"
        />
      )}

      {/* Export Preview Modal with Zoom In/Out & 4-Sided Scroll */}
      {exportPreviewOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-preview-title"
        >
          <div className="glass-modal rounded-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden text-slate-900 dark:text-slate-100">
            <div className="px-6 py-4 border-b border-blue-100/70 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 id="export-preview-title" className="text-base font-bold text-slate-900 dark:text-white">
                  {reportLayout === 'horizontal'
                    ? 'ตัวอย่างส่งออก: รายงานการเข้าออก (แบบแนวนอน · พอดี A4 แนวตั้ง)'
                    : 'ตัวอย่างส่งออก: รายงานการเข้าออก (แบบแนวตั้ง · พอดี A4 แนวตั้ง)'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                  {selectedRowIds.length > 0
                    ? `กำลังแสดงเฉพาะ ${activeExportSpec.rows.length} รายการที่ติ๊กเลือก`
                    : `กำลังแสดงทั้งหมด ${activeExportSpec.rows.length} รายการ`}{' '}
                  · พร้อมส่งออก A4 แนวตั้ง (XLS, PDF, PNG, JPG, CSV)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {/* Zoom In / Out Controls */}
                <div
                  className="inline-flex items-center glass-subtle rounded-xl overflow-hidden"
                  role="group"
                  aria-label="ซูมเข้า-ออกตัวอย่างเอกสาร"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => Math.max(50, z - 25))}
                    disabled={previewZoom <= 50}
                    title="ซูมออก"
                    aria-label="ซูมออกตัวอย่างเอกสาร"
                    className="px-2.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-white/75 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewZoom(100)}
                    title="รีเซ็ตซูม 100%"
                    className="px-2.5 py-2 text-xs font-mono-tabular font-semibold border-x border-blue-200/70 dark:border-slate-700 cursor-pointer"
                  >
                    {previewZoom}%
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => Math.min(250, z + 25))}
                    disabled={previewZoom >= 250}
                    title="ซูมเข้า"
                    aria-label="ซูมเข้าตัวอย่างเอกสาร"
                    className="px-2.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-white/75 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleExportXls}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>XLS</span>
                </button>
                <button
                  type="button"
                  disabled={pdfBusy}
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-900 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/70 hover:bg-indigo-100 border border-indigo-200 dark:border-indigo-800 rounded-xl cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{pdfBusy ? 'กำลังสร้าง...' : 'PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenImagePopup('png')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 glass-subtle hover:bg-white/80 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenImagePopup('jpeg')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 glass-subtle hover:bg-white/80 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>JPG</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 glass-subtle hover:bg-white/80 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExportPreviewOpen(false)}
                  aria-label="ปิดตัวอย่าง"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* 1. Top Horizontal Scrollbar + Up */}
            <div className="flex items-center gap-1 px-2 py-1 bg-blue-50/60 dark:bg-slate-900/60 border-b border-blue-100/70 dark:border-slate-700/60">
              <button
                type="button"
                onClick={() => previewViewportRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}
                disabled={!canScrollPreviewLeft}
                aria-label="เลื่อนซ้าย"
                className="p-1 rounded hover:bg-white/80 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <div
                ref={previewTopScrollRef}
                onScroll={() => {
                  const el = previewViewportRef.current;
                  const topEl = previewTopScrollRef.current;
                  if (!el || !topEl || previewSyncingRef.current) return;
                  previewSyncingRef.current = true;
                  el.scrollLeft = topEl.scrollLeft;
                  window.requestAnimationFrame(() => {
                    previewSyncingRef.current = false;
                  });
                  updatePreviewScrollState();
                }}
                className="flex-1 overflow-x-auto overflow-y-hidden h-3.5"
              >
                <div style={{ width: previewScrollWidth, height: 1 }} />
              </div>
              <button
                type="button"
                onClick={() => previewViewportRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
                disabled={!canScrollPreviewRight}
                aria-label="เลื่อนขวา"
                className="p-1 rounded hover:bg-white/80 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => previewViewportRef.current?.scrollBy({ top: -220, behavior: 'smooth' })}
                disabled={!canScrollPreviewUp}
                aria-label="เลื่อนขึ้น"
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] rounded bg-white/80 dark:bg-slate-800 border border-blue-200/70 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
              >
                <ChevronUp className="w-3 h-3" />
                <span>ขึ้น</span>
              </button>
            </div>

            {/* 2 & 3. Left/Right Controls + Zoomable 4-way Scrollable Document Sheet */}
            <div className="relative flex-1 min-h-0 flex items-stretch">
              <button
                type="button"
                onClick={() => previewViewportRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}
                disabled={!canScrollPreviewLeft}
                aria-label="เลื่อนซ้าย"
                className="w-6 shrink-0 flex items-center justify-center bg-white/40 dark:bg-slate-900/40 hover:bg-blue-50 dark:hover:bg-slate-800 border-r border-blue-100/70 dark:border-slate-700/60 disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div
                ref={previewViewportRef}
                onScroll={() => {
                  const el = previewViewportRef.current;
                  const topEl = previewTopScrollRef.current;
                  if (el && topEl && !previewSyncingRef.current) {
                    previewSyncingRef.current = true;
                    topEl.scrollLeft = el.scrollLeft;
                    window.requestAnimationFrame(() => {
                      previewSyncingRef.current = false;
                    });
                  }
                  updatePreviewScrollState();
                }}
                className="p-5 overflow-auto flex-1 bg-slate-100/80 dark:bg-slate-950/70"
              >
                <div
                  style={{ zoom: previewZoom / 100 }}
                  className="bg-white text-slate-900 border border-slate-400 inline-block min-w-full shadow-sm"
                >
                  {reportLayout === 'horizontal' ? (
                    <>
                      <div className="px-2 py-1 text-sm font-bold underline border-b border-slate-300 text-slate-900">
                        รายงานการเข้าออก
                      </div>
                      <table className="w-full border-collapse text-xs text-slate-900">
                        <thead>
                          <tr className="bg-[#FEF9C3] text-slate-900 font-bold text-center">
                            {activeExportSpec.headers.map((h) => (
                              <th
                                key={h}
                                className="border border-slate-400 px-2.5 py-1.5 whitespace-nowrap"
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {effectiveHorizontalExportRows.map((r) => (
                            <tr key={r.key} className="hover:bg-slate-50">
                              <td className="border border-slate-300 px-2.5 py-1 font-mono-tabular whitespace-nowrap">
                                {r.user_id}
                              </td>
                              <td className="border border-slate-300 px-2.5 py-1 whitespace-nowrap">
                                {r.plainName}
                              </td>
                              <td className="border border-slate-300 px-2.5 py-1 font-mono-tabular whitespace-nowrap">
                                {formatDateDDMMYYYY(r.date)}
                              </td>
                              <td className="border border-slate-300 px-2.5 py-1 font-mono-tabular whitespace-nowrap">
                                {r.scheduledIn}
                              </td>
                              <td className="border border-slate-300 px-2.5 py-1 font-mono-tabular whitespace-nowrap">
                                {r.scheduledOut}
                              </td>
                              <td className="border border-slate-300 px-2.5 py-1 font-mono-tabular whitespace-nowrap">
                                {r.actualIn ?? ''}
                              </td>
                              <td className="border border-slate-300 px-2.5 py-1 font-mono-tabular whitespace-nowrap">
                                {r.actualOut ?? ''}
                              </td>
                              <td className="border border-slate-300 px-2.5 py-1 font-mono-tabular whitespace-nowrap">
                                {r.totalText}
                              </td>
                              <td className="border border-slate-300 px-2.5 py-1 font-mono-tabular whitespace-nowrap">
                                {r.allPunchesText}
                              </td>
                              <td className="border border-slate-300 px-2.5 py-1 whitespace-nowrap">
                                {r.department}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </>
                  ) : (
                    <>
                      <div className="px-2 py-1 text-sm font-bold border-b border-slate-300 text-slate-900">
                        รายงานการเข้าออก
                      </div>
                      <table className="w-full border-collapse text-xs text-slate-900">
                        <thead>
                          <tr className="bg-slate-100 text-slate-900 font-bold text-left">
                            {activeExportSpec.headers.map((h) => (
                              <th
                                key={h}
                                className="border border-slate-400 px-3 py-1.5 whitespace-nowrap"
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {effectiveVerticalExportRows.map((r) => (
                            <tr key={r.id} className="hover:bg-slate-50">
                              <td className="border border-slate-300 px-3 py-1 font-mono-tabular whitespace-nowrap">
                                {r.user_id}
                              </td>
                              <td className="border border-slate-300 px-3 py-1 whitespace-nowrap">
                                {r.fullName}
                              </td>
                              <td className="border border-slate-300 px-3 py-1 font-mono-tabular whitespace-nowrap">
                                {formatDateDDMMYYYY(r.date)} {formatTimeHHMM(r.time)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => previewViewportRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
                disabled={!canScrollPreviewRight}
                aria-label="เลื่อนขวา"
                className="w-6 shrink-0 flex items-center justify-center bg-white/40 dark:bg-slate-900/40 hover:bg-blue-50 dark:hover:bg-slate-800 border-l border-blue-100/70 dark:border-slate-700/60 disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* 4. Bottom Scroll Control Strip */}
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-blue-50/60 dark:bg-slate-900/60 border-t border-blue-100/70 dark:border-slate-700/60 text-[11px]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => previewViewportRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}
                  disabled={!canScrollPreviewLeft}
                  className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-blue-200/70 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-3 h-3" />
                  <span>ซ้าย</span>
                </button>
                <button
                  type="button"
                  onClick={() => previewViewportRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
                  disabled={!canScrollPreviewRight}
                  className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-blue-200/70 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
                >
                  <span>ขวา</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
              <span className="hidden sm:inline text-slate-600 dark:text-slate-300">
                ซูม {previewZoom}% · เลื่อนดูตัวอย่างเอกสารได้ทั้ง 4 ด้าน
              </span>
              <button
                type="button"
                onClick={() => previewViewportRef.current?.scrollBy({ top: 220, behavior: 'smooth' })}
                disabled={!canScrollPreviewDown}
                className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-blue-200/70 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
              >
                <span>ลงล่าง</span>
                <ChevronDown className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* A4 PNG / JPG Page-Selector & Preview Popup */}
      <A4ImagePreviewModal
        open={imageModalState.open}
        format={imageModalState.format}
        spec={activeExportSpec}
        filenamePrefix={exportFilePrefix}
        onClose={() => setImageModalState((prev) => ({ ...prev, open: false }))}
        onDownloaded={(count, fmt) =>
          onNotify(`ดาวน์โหลดรูปภาพ A4 (${fmt}) จำนวน ${count} หน้าสำเร็จ`)
        }
      />

      {/* Row Double-Click Detail & Actions Popup */}
      {detailModal && (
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
                    {detailModal.row.fullName}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    รหัส {detailModal.row.user_id} · {detailModal.row.department}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              {detailModal.type === 'horizontal' ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl glass-subtle">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">วันที่ปฏิบัติงาน</span>
                      <div className="font-mono-tabular font-bold text-slate-900 dark:text-white mt-0.5">
                        {formatDateDDMMYYYY(detailModal.row.date)}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">ตารางเวลา (กะ)</span>
                      <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                        {detailModal.row.shiftName} ({detailModal.row.scheduledIn}–
                        {detailModal.row.scheduledOut})
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">ลงเข้า / ลงออก</span>
                      <div className="font-mono-tabular font-semibold text-blue-800 dark:text-sky-300 mt-0.5">
                        {detailModal.row.actualIn ?? '—'} / {detailModal.row.actualOut ?? '—'}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">
                        สถานะ / เวลารวม
                      </span>
                      <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                        {detailModal.row.statusLabel} ({detailModal.row.totalText || '—'})
                      </div>
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl glass-subtle">
                    <span className="text-slate-500 dark:text-slate-400 block mb-1">
                      การเข้าออกทั้งหมดในวันนั้น (เรียงซ้ายไปขวา)
                    </span>
                    <div className="font-mono-tabular text-sm font-semibold text-slate-900 dark:text-white break-words">
                      {detailModal.row.allPunchesText || 'ไม่มีบันทึกเวลาสแกน'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl glass-subtle">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">วัน / เวลาที่สแกน</span>
                    <div className="font-mono-tabular font-bold text-slate-900 dark:text-white mt-0.5">
                      {formatDateDDMMYYYY(detailModal.row.date)}{' '}
                      {formatTimeHHMM(detailModal.row.time)}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">สถานะเครื่อง</span>
                    <div className="font-bold text-blue-800 dark:text-sky-300 mt-0.5">
                      {detailModal.row.punchType} ({detailModal.row.exception})
                    </div>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-500 dark:text-slate-400">จุดเครื่องสแกน</span>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                      {detailModal.row.deviceName}
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-blue-100/70 dark:border-slate-700/60 flex flex-wrap items-center justify-end gap-2">
                {canViewAll && (
                  <button
                    type="button"
                    onClick={() => {
                      setCheckedUserIds([detailModal.row.user_id]);
                      setDetailModal(null);
                      onNotify(`กรองรายงานเฉพาะ ${detailModal.row.fullName} แล้ว`);
                    }}
                    className="px-3.5 py-2 font-semibold text-blue-800 dark:text-sky-200 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-xl cursor-pointer"
                  >
                    กรองเฉพาะบุคคลนี้
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const rowId =
                      detailModal.type === 'horizontal'
                        ? detailModal.row.key
                        : detailModal.row.id;
                    setSelectedRowIds([rowId]);
                    setDetailModal(null);
                    setExportPreviewOpen(true);
                  }}
                  className="px-4 py-2 font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl cursor-pointer"
                >
                  ตัวอย่างส่งออก A4 แนวตั้งรายการนี้
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
