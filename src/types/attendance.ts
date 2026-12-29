export type AttendanceMode = 'morning' | 'alltime';

export type NavSection = 'dashboard' | 'reports' | 'employees' | 'import' | 'settings';

export type EmployeeStatus = 'ปกติ' | 'ลาออก';

export type AttendanceStatus = 'ปกติ' | 'สาย';

export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type ApprovalStatus = 'approved' | 'pending' | 'rejected';

export type UserRole = 'admin' | 'user';

export interface DepartmentOption {
  code: string;
  name: string;
  fullLabel: string;
}

export interface UserPermissions {
  allowedMenus: NavSection[];
  canViewDepartmentReport: boolean;
  allowedDepartments?: string[];
}

export interface EmployeeShiftAssignment {
  id: string;
  shiftId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  isTemporary?: boolean;
}

export interface Employee {
  user_id: string;
  employeeCode?: string;
  prefix: string;
  firstName: string;
  lastName: string;
  department: string; // e.g., "U03_งานอุบัติเหตุฉุกเฉิน"
  position: string;
  phone: string;
  email: string;
  username: string;
  password: string;
  role: UserRole;
  approvalStatus: ApprovalStatus;
  status: EmployeeStatus;
  permissions: UserPermissions;
  shiftAssignments: EmployeeShiftAssignment[];
  createdAt?: string;
}

export interface ScannerDevice {
  id: string;
  name: string;
  shortLabel: string;
  location: string;
  ip: string;
  connected: boolean;
  lastSync: string;
  inMorning: boolean;
  inAlltime: boolean;
  todayScansMorning: number;
  todayScansAlltime: number;
}

export interface ShiftSchedule {
  id: string;
  name: string;
  codeLabel: string;
  days: Record<WeekdayKey, boolean>;
  startTime: string; // เวลาเข้างาน HH:mm
  endTime: string; // เวลาเลิกงาน HH:mm
  lateGraceMinutes: number; // สายได้ (นาที)
  earlyLeaveGraceMinutes: number; // ออกก่อนได้ (นาที)
  checkInFrom: string; // เข้างานได้ตั้งแต่เวลา HH:mm
  checkInUntil: string; // เข้างานได้ภายในเวลา HH:mm
  checkOutFrom: string; // เลิกงานได้ตั้งแต่เวลา HH:mm
  checkOutUntil: string; // เลิกงานได้ภายในเวลา HH:mm
  countAsDays: number; // นับเวลาเป็น (วัน)
  countAsMinutes: number; // นับเวลาเป็น (นาที)
  requireCheckIn: boolean;
  requireCheckOut: boolean;
  color: string;
  description: string;
  active: boolean;
}

export interface AttendanceLog {
  id: string;
  date: string; // YYYY-MM-DD
  user_id: string;
  deviceId: string;
  shiftId: string;
  checkIn: string; // HH:mm:ss
  checkOut: string | null;
  status: AttendanceStatus;
  lateMinutes: number;
}

export interface RawPunchLog {
  id: string;
  user_id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm:ss
  deviceId: string;
  punchType: 'Check In' | 'Check Out';
  exception: 'OK' | 'Invalid';
}

export interface RawImportRow {
  [header: string]: string;
}

export interface ImportMapping {
  userIdCol: string;
  nameMode: 'combined' | 'separate';
  fullNameCol: string;
  prefixCol: string;
  firstNameCol: string;
  lastNameCol: string;
  departmentCol: string;
  positionCol: string;
  phoneCol: string;
}
