import { useMemo, useState, FormEvent } from 'react';
import {
  Wifi,
  RefreshCw,
  Clock,
  Sun,
  Moon,
  RotateCcw,
  Pencil,
  Trash2,
  Plus,
  X,
  Fingerprint,
  CalendarDays,
  Check,
} from 'lucide-react';
import { Employee, ScannerDevice, ShiftSchedule, WeekdayKey } from '../types/attendance';
import { WEEKDAY_LABELS } from '../data/mockData';
import { InteractiveTable, InteractiveTableColumn, TableActionItem } from './InteractiveTable';
import { formatTimeHHMM } from '../utils/formatters';

interface SettingsViewProps {
  currentUser: Employee;
  devices: ScannerDevice[];
  shifts: ShiftSchedule[];
  onToggleDeviceGroup: (deviceId: string, group: 'morning' | 'alltime') => void;
  onResetDevices: () => void;
  onAddShift: (shift: ShiftSchedule) => void;
  onUpdateShift: (shift: ShiftSchedule) => void;
  onDeleteShift: (shiftId: string) => void;
  onNotify: (message: string) => void;
}

const SHIFT_COLOR_PALETTE = [
  '#16a34a',
  '#eab308',
  '#0284c7',
  '#9333ea',
  '#dc2626',
  '#7c2d12',
  '#475569',
  '#2563eb',
];

function timeToPercent(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return Math.min(100, Math.max(0, ((h * 60 + m) / (24 * 60)) * 100));
}

function summarizeDays(days: Record<WeekdayKey, boolean>): string {
  const active = WEEKDAY_LABELS.filter((d) => days[d.key]).map((d) => d.short);
  if (active.length === 7) return 'ทุกวัน (จ.–อา.)';
  if (
    days.mon &&
    days.tue &&
    days.wed &&
    days.thu &&
    days.fri &&
    !days.sat &&
    !days.sun
  ) {
    return 'จ.–ศ. (5 วัน)';
  }
  if (
    !days.mon &&
    !days.tue &&
    !days.wed &&
    !days.thu &&
    !days.fri &&
    days.sat &&
    days.sun
  ) {
    return 'ส.–อา. (วันหยุด)';
  }
  return active.length > 0 ? active.join(', ') : 'ไม่ได้เลือกวัน';
}

const EMPTY_SHIFT_DRAFT: ShiftSchedule = {
  id: '',
  name: '',
  codeLabel: 'SH-01',
  days: { mon: true, tue: true, wed: true, thu: true, fri: true, sat: false, sun: false },
  startTime: '08:30',
  endTime: '16:30',
  lateGraceMinutes: 15,
  earlyLeaveGraceMinutes: 15,
  checkInFrom: '05:00',
  checkInUntil: '11:30',
  checkOutFrom: '11:45',
  checkOutUntil: '22:30',
  countAsDays: 1,
  countAsMinutes: 0,
  requireCheckIn: true,
  requireCheckOut: true,
  color: '#0284c7',
  description: '',
  active: true,
};

export function SettingsView({
  currentUser,
  devices,
  shifts,
  onToggleDeviceGroup,
  onResetDevices,
  onAddShift,
  onUpdateShift,
  onDeleteShift,
  onNotify,
}: SettingsViewProps) {
  const isAdmin = currentUser.role === 'admin';
  const [subTab, setSubTab] = useState<'shifts' | 'devices'>('shifts');
  const [selectedShiftId, setSelectedShiftId] = useState<string>(
    shifts[0]?.id ?? ''
  );
  const [checkedShiftIds, setCheckedShiftIds] = useState<string[]>([]);
  const [checkedDeviceIds, setCheckedDeviceIds] = useState<string[]>([]);

  // Shift Add / Edit Modal (supports batch editing multiple checked shifts)
  const [modalOpen, setModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<ShiftSchedule>(EMPTY_SHIFT_DRAFT);
  const [shiftBatchIds, setShiftBatchIds] = useState<string[]>([]);
  const [shiftActiveId, setShiftActiveId] = useState<string | null>(null);
  const [shiftDraftMap, setShiftDraftMap] = useState<Record<string, ShiftSchedule>>({});
  const [shiftSavedMap, setShiftSavedMap] = useState<Record<string, boolean>>({});
  const [formError, setFormError] = useState('');

  // Double-click detail modals
  const [detailShift, setDetailShift] = useState<ShiftSchedule | null>(null);
  const [detailDeviceId, setDetailDeviceId] = useState<string | null>(null);

  const [syncingId, setSyncingId] = useState<string | null>(null);

  const selectedShift =
    shifts.find((s) => s.id === selectedShiftId) ?? shifts[0] ?? null;

  const detailDevice = useMemo(
    () => (detailDeviceId ? devices.find((d) => d.id === detailDeviceId) ?? null : null),
    [detailDeviceId, devices]
  );

  const morningCount = devices.filter((d) => d.inMorning).length;
  const alltimeCount = devices.filter((d) => d.inAlltime).length;

  const cloneShift = (s: ShiftSchedule): ShiftSchedule => ({
    ...s,
    days: { ...s.days },
  });

  const openAddShiftModal = () => {
    setIsEditing(false);
    setShiftBatchIds([]);
    setShiftActiveId(null);
    setShiftDraftMap({});
    setShiftSavedMap({});
    setDraft({
      ...EMPTY_SHIFT_DRAFT,
      id: `shift-${Date.now()}`,
      codeLabel: `S-${String(shifts.length + 1).padStart(2, '0')}`,
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditShiftModal = (shiftOrList: ShiftSchedule | ShiftSchedule[]) => {
    const list = Array.isArray(shiftOrList) ? shiftOrList : [shiftOrList];
    if (list.length === 0) return;
    const first = list[0];
    const drafts: Record<string, ShiftSchedule> = {};
    list.forEach((s) => {
      drafts[s.id] = cloneShift(s);
    });
    setIsEditing(true);
    setShiftBatchIds(list.map((s) => s.id));
    setShiftActiveId(first.id);
    setShiftDraftMap(drafts);
    setShiftSavedMap({});
    setDraft(cloneShift(first));
    setFormError('');
    setModalOpen(true);
  };

  const switchShiftDraft = (nextId: string) => {
    if (!shiftActiveId || nextId === shiftActiveId) return;
    const updatedMap = {
      ...shiftDraftMap,
      [shiftActiveId]: cloneShift(draft),
    };
    setShiftDraftMap(updatedMap);
    const next = updatedMap[nextId] ?? shifts.find((s) => s.id === nextId);
    if (!next) return;
    setShiftActiveId(nextId);
    setDraft(cloneShift(next));
    setFormError('');
  };

  const validateAndNormalizeShift = (s: ShiftSchedule): ShiftSchedule | string => {
    if (!s.name.trim()) return 'กรุณากรอกชื่อกะการทำงาน';
    const anyDaySelected = WEEKDAY_LABELS.some((d) => s.days[d.key]);
    if (!anyDaySelected) return 'กรุณาเลือกวันทำงานอย่างน้อย 1 วัน (จันทร์–อาทิตย์)';
    return {
      ...s,
      name: s.name.trim(),
      codeLabel: s.codeLabel.trim() || 'SH-CUSTOM',
      startTime: formatTimeHHMM(s.startTime, s.startTime),
      endTime: formatTimeHHMM(s.endTime, s.endTime),
      checkInFrom: formatTimeHHMM(s.checkInFrom, s.checkInFrom),
      checkInUntil: formatTimeHHMM(s.checkInUntil, s.checkInUntil),
      checkOutFrom: formatTimeHHMM(s.checkOutFrom, s.checkOutFrom),
      checkOutUntil: formatTimeHHMM(s.checkOutUntil, s.checkOutUntil),
      description:
        s.description.trim() ||
        `${summarizeDays(s.days)} (${formatTimeHHMM(s.startTime)} - ${formatTimeHHMM(
          s.endTime
        )})`,
    };
  };

  const handleSaveCurrentShiftOnly = () => {
    const res = validateAndNormalizeShift(draft);
    if (typeof res === 'string') {
      setFormError(res);
      return;
    }
    onUpdateShift(res);
    if (shiftActiveId) {
      setShiftDraftMap((prev) => ({ ...prev, [shiftActiveId]: cloneShift(res) }));
      setShiftSavedMap((prev) => ({ ...prev, [shiftActiveId]: true }));
    }
    setFormError('');
    onNotify(`บันทึกกะ "${res.name}" ก่อนแล้ว`);
  };

  const handleSaveShift = (e: FormEvent) => {
    e.preventDefault();
    const res = validateAndNormalizeShift(draft);
    if (typeof res === 'string') {
      setFormError(res);
      return;
    }

    if (!isEditing) {
      onAddShift(res);
      setSelectedShiftId(res.id);
      onNotify(`เพิ่มกะการทำงาน "${res.name}" สำเร็จ`);
    } else if (shiftBatchIds.length > 1 && shiftActiveId) {
      const finalDrafts: Record<string, ShiftSchedule> = {
        ...shiftDraftMap,
        [shiftActiveId]: cloneShift(res),
      };
      for (const id of shiftBatchIds) {
        const item = finalDrafts[id];
        if (!item) continue;
        const validated = validateAndNormalizeShift(item);
        if (typeof validated === 'string') {
          switchShiftDraft(id);
          setFormError(`${item.name}: ${validated}`);
          return;
        }
        onUpdateShift(validated);
      }
      onNotify(`บันทึกการแก้ไขกะการทำงาน ${shiftBatchIds.length} รายการสำเร็จ`);
    } else {
      onUpdateShift(res);
      onNotify(`แก้ไขกะการทำงาน "${res.name}" สำเร็จ`);
    }
    setModalOpen(false);
  };

  const handleDeleteShift = (shift: ShiftSchedule) => {
    if (shifts.length <= 1) {
      onNotify('ต้องมีกะการทำงานอย่างน้อย 1 กะในระบบ');
      return;
    }
    onDeleteShift(shift.id);
    setCheckedShiftIds((prev) => prev.filter((id) => id !== shift.id));
    if (selectedShiftId === shift.id) {
      const remaining = shifts.find((s) => s.id !== shift.id);
      if (remaining) setSelectedShiftId(remaining.id);
    }
    onNotify(`ลบกะการทำงาน "${shift.name}" ออกจากระบบแล้ว`);
  };

  const handleBatchDeleteShifts = () => {
    if (checkedShiftIds.length === 0) return;
    if (shifts.length - checkedShiftIds.length < 1) {
      onNotify('ไม่สามารถลบทั้งหมดได้ ต้องเหลือกะการทำงานอย่างน้อย 1 กะ');
      return;
    }
    checkedShiftIds.forEach((id) => onDeleteShift(id));
    onNotify(`ลบกะการทำงานที่เลือก ${checkedShiftIds.length} รายการแล้ว`);
    setCheckedShiftIds([]);
  };

  const handleTestSync = (device: ScannerDevice) => {
    setSyncingId(device.id);
    setTimeout(() => {
      setSyncingId(null);
      onNotify(
        `ทดสอบการเชื่อมต่อ ${device.shortLabel} (${device.ip}) สำเร็จ · สถานะ Connected`
      );
    }, 350);
  };

  const shiftColumns: InteractiveTableColumn<ShiftSchedule>[] = useMemo(
    () => [
      {
        key: 'name',
        label: 'แถบสี / ชื่อกะ',
        sticky: true,
        render: (shift) => (
          <div className="flex items-center gap-2">
            <span
              className="w-3.5 h-3.5 rounded-sm shrink-0 border border-black/10"
              style={{ backgroundColor: shift.color }}
            />
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">
                {shift.name}
              </div>
              <div className="text-[0.85em] font-mono-tabular text-slate-500 dark:text-slate-400">
                {shift.codeLabel} · นับ {shift.countAsDays} วัน
              </div>
            </div>
          </div>
        ),
      },
      {
        key: 'days',
        label: 'วันทำงาน (จ.–อา.)',
        render: (shift) => (
          <span className="text-slate-700 dark:text-slate-300">
            {summarizeDays(shift.days)}
          </span>
        ),
      },
      {
        key: 'workTime',
        label: 'เวลาเข้า–เลิกงาน',
        render: (shift) => (
          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
            {formatTimeHHMM(shift.startTime)} – {formatTimeHHMM(shift.endTime)}
          </span>
        ),
      },
      {
        key: 'checkInWindow',
        label: 'ช่วงสแกนเข้า',
        render: (shift) => (
          <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
            {formatTimeHHMM(shift.checkInFrom)} – {formatTimeHHMM(shift.checkInUntil)}
          </span>
        ),
      },
      {
        key: 'checkOutWindow',
        label: 'ช่วงสแกนออก',
        render: (shift) => (
          <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
            {formatTimeHHMM(shift.checkOutFrom)} – {formatTimeHHMM(shift.checkOutUntil)}
          </span>
        ),
      },
      {
        key: 'grace',
        label: 'สายได้ / ออกก่อน',
        render: (shift) => (
          <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
            สาย {shift.lateGraceMinutes} น. · ก่อน {shift.earlyLeaveGraceMinutes} น.
          </span>
        ),
      },
      {
        key: 'requireInOut',
        label: 'ลงเข้า / ลงออก',
        align: 'center',
        render: (shift) => (
          <span className="text-slate-700 dark:text-slate-300">
            {shift.requireCheckIn ? 'ต้องลงเข้า' : 'ไม่บังคับเข้า'} /{' '}
            {shift.requireCheckOut ? 'ต้องลงออก' : 'ไม่บังคับออก'}
          </span>
        ),
      },
      {
        key: 'actions',
        label: 'จัดการ',
        align: 'right',
        render: (shift) => (
          <div
            className="inline-flex items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => openEditShiftModal(shift)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[0.9em] font-medium text-slate-700 dark:text-slate-200 glass-subtle hover:bg-white/80 dark:hover:bg-slate-800 rounded-md cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              <span>แก้ไข</span>
            </button>
            <button
              type="button"
              onClick={() => handleDeleteShift(shift)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[0.9em] font-medium text-rose-700 dark:text-rose-300 bg-rose-50/80 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 rounded-md cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>ลบ</span>
            </button>
          </div>
        ),
      },
    ],
    [shifts.length]
  );

  const selectedShiftObjects = useMemo(() => {
    const set = new Set(checkedShiftIds);
    return shifts.filter((s) => set.has(s.id));
  }, [shifts, checkedShiftIds]);

  const shiftTableActions: TableActionItem[] = [
    {
      id: 'add-shift',
      label: '+ เพิ่มกะการทำงาน',
      icon: <Plus className="w-3.5 h-3.5" />,
      variant: 'primary',
      onClick: openAddShiftModal,
    },
    {
      id: 'edit-selected-shift',
      label:
        selectedShiftObjects.length > 1
          ? `แก้ไขกะที่เลือก (${selectedShiftObjects.length})`
          : 'แก้ไขกะที่เลือก',
      icon: <Pencil className="w-3.5 h-3.5" />,
      variant: 'secondary',
      requiresSelection: true,
      onClick: () => {
        if (selectedShiftObjects.length > 0) openEditShiftModal(selectedShiftObjects);
      },
    },
    {
      id: 'delete-selected-shift',
      label:
        checkedShiftIds.length > 0
          ? `ลบกะที่เลือก (${checkedShiftIds.length})`
          : 'ลบกะที่เลือก',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      variant: 'danger',
      requiresSelection: true,
      onClick: handleBatchDeleteShifts,
    },
  ];

  const deviceColumns: InteractiveTableColumn<ScannerDevice>[] = useMemo(
    () => [
      {
        key: 'name',
        label: 'ชื่อเครื่องและจุดติดตั้ง',
        sticky: true,
        render: (dev) => (
          <div>
            <div className="font-semibold text-slate-900 dark:text-white">
              {dev.name}{' '}
              <span className="text-[0.9em] font-normal text-slate-500 dark:text-slate-400">
                ({dev.shortLabel})
              </span>
            </div>
            <div className="text-[0.85em] text-slate-500 dark:text-slate-400 mt-0.5">
              {dev.location}
            </div>
          </div>
        ),
      },
      {
        key: 'ip',
        label: 'IP Address',
        render: (dev) => (
          <span className="font-mono-tabular font-medium text-blue-800 dark:text-sky-300">
            {dev.ip}
          </span>
        ),
      },
      {
        key: 'status',
        label: 'สถานะเครือข่าย',
        render: (dev) => (
          <div>
            <div className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
              <Wifi className="w-3.5 h-3.5" />
              <span>Connected</span>
            </div>
            <div className="text-[0.85em] text-slate-400 mt-0.5">
              ซิงค์ล่าสุด {dev.lastSync}
            </div>
          </div>
        ),
      },
      {
        key: 'inMorning',
        label: 'กลุ่ม Morning (กะเช้า)',
        align: 'center',
        render: (dev) => (
          <button
            type="button"
            role="switch"
            aria-checked={dev.inMorning}
            aria-label={`เปิดปิด ${dev.shortLabel} ในกลุ่ม Morning`}
            onClick={() => {
              onToggleDeviceGroup(dev.id, 'morning');
              onNotify(
                `${!dev.inMorning ? 'เพิ่ม' : 'นำออก'}เครื่อง ${dev.shortLabel} ในโหมด Morning แล้ว`
              );
            }}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
              dev.inMorning
                ? 'bg-gradient-to-r from-blue-600 to-sky-500'
                : 'bg-slate-200 dark:bg-slate-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                dev.inMorning ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        ),
      },
      {
        key: 'inAlltime',
        label: 'กลุ่ม Alltime (กะบ่าย-ดึก)',
        align: 'center',
        render: (dev) => (
          <button
            type="button"
            role="switch"
            aria-checked={dev.inAlltime}
            aria-label={`เปิดปิด ${dev.shortLabel} ในกลุ่ม Alltime`}
            onClick={() => {
              onToggleDeviceGroup(dev.id, 'alltime');
              onNotify(
                `${!dev.inAlltime ? 'เพิ่ม' : 'นำออก'}เครื่อง ${dev.shortLabel} ในโหมด Alltime แล้ว`
              );
            }}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
              dev.inAlltime
                ? 'bg-gradient-to-r from-indigo-600 to-blue-600'
                : 'bg-slate-200 dark:bg-slate-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                dev.inAlltime ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        ),
      },
      {
        key: 'test',
        label: 'ตรวจสอบ',
        align: 'right',
        render: (dev) => (
          <button
            type="button"
            onClick={() => handleTestSync(dev)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[0.9em] font-medium text-slate-700 dark:text-slate-200 glass-subtle hover:bg-white/80 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                syncingId === dev.id ? 'animate-spin text-blue-600' : ''
              }`}
            />
            <span>{syncingId === dev.id ? 'กำลังซิงค์...' : 'ทดสอบเชื่อมต่อ'}</span>
          </button>
        ),
      },
    ],
    [syncingId, onToggleDeviceGroup, onNotify]
  );

  const deviceTableActions: TableActionItem[] = [
    {
      id: 'toggle-morning-batch',
      label: 'สลับกลุ่ม Morning ที่เลือก',
      icon: <Sun className="w-3.5 h-3.5" />,
      variant: 'secondary',
      requiresSelection: true,
      onClick: () => {
        checkedDeviceIds.forEach((id) => onToggleDeviceGroup(id, 'morning'));
        onNotify(`สลับสถานะกลุ่ม Morning สำหรับ ${checkedDeviceIds.length} เครื่องที่เลือกแล้ว`);
      },
    },
    {
      id: 'toggle-alltime-batch',
      label: 'สลับกลุ่ม Alltime ที่เลือก',
      icon: <Moon className="w-3.5 h-3.5" />,
      variant: 'indigo',
      requiresSelection: true,
      onClick: () => {
        checkedDeviceIds.forEach((id) => onToggleDeviceGroup(id, 'alltime'));
        onNotify(`สลับสถานะกลุ่ม Alltime สำหรับ ${checkedDeviceIds.length} เครื่องที่เลือกแล้ว`);
      },
    },
    {
      id: 'test-sync-batch',
      label: 'ทดสอบเชื่อมต่อ',
      icon: <RefreshCw className="w-3.5 h-3.5" />,
      variant: 'primary',
      requiresSelection: true,
      onClick: () => {
        const targets = devices.filter((d) => checkedDeviceIds.includes(d.id));
        if (targets.length > 0) {
          setSyncingId(targets[0].id);
          setTimeout(() => {
            setSyncingId(null);
            onNotify(
              `ทดสอบการเชื่อมต่อสำเร็จครบ ${targets.length} เครื่องที่เลือก · สถานะ Connected`
            );
          }, 350);
        }
      },
    },
    {
      id: 'reset-devices',
      label: 'คืนค่ามาตรฐาน',
      icon: <RotateCcw className="w-3.5 h-3.5" />,
      variant: 'amber',
      onClick: () => {
        onResetDevices();
        onNotify(
          'รีเซ็ตกลุ่มเครื่องสแกนกลับสู่ค่าเริ่มต้น (3 เครื่อง Morning / 5 เครื่อง Alltime) แล้ว'
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Sub-Tabs */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {isAdmin ? 'จัดการกะการทำงานและเครื่องสแกนนิ้ว' : 'จัดการกะการทำงาน'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {isAdmin
              ? 'เพิ่ม/แก้ไข/ลบตารางเวลา วันทำงาน จ.–อา. ช่วงเวลาเข้า-ออกงาน และกำหนดกลุ่มเครื่องสแกน'
              : 'เพิ่ม/แก้ไข/ลบตารางเวลา วันทำงาน จ.–อา. และช่วงเวลาเข้า-ออกงาน'}
          </p>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-1 p-1 glass-subtle rounded-xl self-start md:self-auto">
            <button
              type="button"
              onClick={() => setSubTab('shifts')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                subTab === 'shifts'
                  ? 'bg-gradient-to-r from-blue-700 to-sky-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/60'
              }`}
            >
              <CalendarDays className="w-4 h-4" />
              <span>จัดการกะการทำงาน ({shifts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('devices')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                subTab === 'devices'
                  ? 'bg-gradient-to-r from-blue-700 to-sky-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/60'
              }`}
            >
              <Fingerprint className="w-4 h-4" />
              <span>เครื่องสแกนนิ้ว ({devices.length})</span>
            </button>
          </div>
        )}
      </div>

      {!isAdmin || subTab === 'shifts' ? (
        <div className="space-y-6">
          {/* Shift Definitions Interactive Table */}
          <InteractiveTable
            title="ตารางกะการทำงานทั้งหมด (Work Schedules)"
            subtitle="คลิกเพื่อดูผังเวลาประจำสัปดาห์ จ.–อา. หรือดับเบิลคลิกแถวเพื่อดูรายละเอียด · ติ๊กเลือกหลายกะเพื่อแก้ไข/ลบพร้อมกัน"
            rows={shifts}
            getRowId={(s) => s.id}
            columns={shiftColumns}
            selectedIds={checkedShiftIds}
            onSelectionChange={setCheckedShiftIds}
            actions={shiftTableActions}
            onRowClick={(shift) => setSelectedShiftId(shift.id)}
            onRowDoubleClick={(shift) => setDetailShift(shift)}
            isRowHighlighted={(shift) => selectedShift?.id === shift.id}
            emptyState="ยังไม่มีกะการทำงานในระบบ"
          />

          {/* Visual Weekly Timeline Preview */}
          {selectedShift && (
            <section className="glass-panel rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-4 h-4 rounded-sm shrink-0"
                    style={{ backgroundColor: selectedShift.color }}
                  />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      ผังช่วงเวลาประจำสัปดาห์: กะ "{selectedShift.name}"
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                      เวลาเข้า {formatTimeHHMM(selectedShift.startTime)} – เลิก{' '}
                      {formatTimeHHMM(selectedShift.endTime)} · ลงเข้าได้{' '}
                      {formatTimeHHMM(selectedShift.checkInFrom)}–
                      {formatTimeHHMM(selectedShift.checkInUntil)} · ลงออกได้{' '}
                      {formatTimeHHMM(selectedShift.checkOutFrom)}–
                      {formatTimeHHMM(selectedShift.checkOutUntil)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openEditShiftModal(selectedShift)}
                  className="text-xs font-semibold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer self-start sm:self-auto"
                >
                  แก้ไขตารางเวลานี้
                </button>
              </div>

              <div className="overflow-x-auto">
                <div className="min-w-[680px] space-y-1.5">
                  <div className="grid grid-cols-[88px_1fr] items-center text-[11px] font-mono-tabular text-slate-400">
                    <span className="text-slate-500 dark:text-slate-400 font-semibold">
                      วัน / เวลา
                    </span>
                    <div className="flex justify-between px-0.5">
                      {[0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24].map((h) => (
                        <span key={h}>{String(h).padStart(2, '0')}</span>
                      ))}
                    </div>
                  </div>

                  {WEEKDAY_LABELS.map((day) => {
                    const isWorkingDay = selectedShift.days[day.key];
                    const leftPct = timeToPercent(selectedShift.startTime);
                    const rightPct = timeToPercent(selectedShift.endTime);
                    const widthPct = Math.max(4, rightPct - leftPct);

                    return (
                      <div
                        key={day.key}
                        className="grid grid-cols-[88px_1fr] items-center gap-2"
                      >
                        <div className="text-xs font-medium text-slate-700 dark:text-slate-200 py-1.5 px-2 glass-subtle rounded-lg text-center">
                          {day.full}
                        </div>
                        <div className="relative h-7 bg-slate-50/70 dark:bg-slate-900/60 border border-blue-100/70 dark:border-slate-700/60 rounded-lg overflow-hidden">
                          {isWorkingDay ? (
                            <div
                              className="absolute top-1 bottom-1 rounded text-[11px] font-mono-tabular font-semibold text-white flex items-center justify-between px-2 shadow-xs"
                              style={{
                                left: `${leftPct}%`,
                                width: `${widthPct}%`,
                                backgroundColor: selectedShift.color,
                              }}
                            >
                              <span>{formatTimeHHMM(selectedShift.startTime)}</span>
                              <span>{formatTimeHHMM(selectedShift.endTime)}</span>
                            </div>
                          ) : (
                            <div className="h-full flex items-center justify-center text-[11px] text-slate-400">
                              วันหยุดประจำกะ
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}
        </div>
      ) : (
        /* Tab 2: 5 Biometric Scanner Devices with InteractiveTable */
        <InteractiveTable
          title="จัดการเครื่องสแกนลายนิ้วมือทั้ง 5 เครื่อง"
          subtitle={`เปิดใช้งานในกลุ่ม Morning: ${morningCount} เครื่อง · กลุ่ม Alltime: ${alltimeCount} เครื่อง · ดับเบิลคลิกแถวเพื่อดูรายละเอียด`}
          rows={devices}
          getRowId={(d) => d.id}
          columns={deviceColumns}
          selectedIds={checkedDeviceIds}
          onSelectionChange={setCheckedDeviceIds}
          onRowDoubleClick={(dev) => setDetailDeviceId(dev.id)}
          actions={deviceTableActions}
          emptyState="ไม่มีข้อมูลเครื่องสแกน"
        />
      )}

      {/* Row Double-Click Detail Popup: Shift */}
      {detailShift && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-modal rounded-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-blue-100/70 dark:border-slate-700/60 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-5 h-5 rounded-md shrink-0 border border-black/15"
                  style={{ backgroundColor: detailShift.color }}
                />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    กะการทำงาน: {detailShift.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {detailShift.codeLabel} · {summarizeDays(detailShift.days)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailShift(null)}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 p-4 rounded-xl glass-subtle">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">เวลาเข้า – ออกงาน</span>
                  <div className="font-mono-tabular font-bold text-slate-900 dark:text-white mt-0.5">
                    {formatTimeHHMM(detailShift.startTime)} – {formatTimeHHMM(detailShift.endTime)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">ยืดหยุ่น (สาย / ออกก่อน)</span>
                  <div className="font-mono-tabular font-bold text-slate-900 dark:text-white mt-0.5">
                    {detailShift.lateGraceMinutes} น. / {detailShift.earlyLeaveGraceMinutes} น.
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">ช่วงสแกนเข้า</span>
                  <div className="font-mono-tabular font-semibold text-blue-800 dark:text-sky-300 mt-0.5">
                    {formatTimeHHMM(detailShift.checkInFrom)} –{' '}
                    {formatTimeHHMM(detailShift.checkInUntil)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">ช่วงสแกนออก</span>
                  <div className="font-mono-tabular font-semibold text-blue-800 dark:text-sky-300 mt-0.5">
                    {formatTimeHHMM(detailShift.checkOutFrom)} –{' '}
                    {formatTimeHHMM(detailShift.checkOutUntil)}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-blue-100/70 dark:border-slate-700/60 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleDeleteShift(detailShift);
                    setDetailShift(null);
                  }}
                  className="px-3.5 py-2 font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-xl cursor-pointer"
                >
                  ลบกะนี้
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = detailShift;
                    setDetailShift(null);
                    openEditShiftModal(target);
                  }}
                  className="px-4 py-2 font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl cursor-pointer"
                >
                  แก้ไขกะนี้
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Row Double-Click Detail Popup: Scanner Device */}
      {detailDevice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-modal rounded-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-blue-100/70 dark:border-slate-700/60 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-700 to-sky-500 text-white flex items-center justify-center shrink-0">
                  <Fingerprint className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {detailDevice.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {detailDevice.shortLabel} · {detailDevice.ip}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailDeviceId(null)}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 p-4 rounded-xl glass-subtle">
                <div className="col-span-2">
                  <span className="text-slate-500 dark:text-slate-400">สถานที่ติดตั้ง</span>
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                    {detailDevice.location}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">โหมด Morning</span>
                  <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                    {detailDevice.inMorning ? 'เปิดดึงข้อมูล' : 'ปิด'}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">โหมด Alltime</span>
                  <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                    {detailDevice.inAlltime ? 'เปิดดึงข้อมูล' : 'ปิด'}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-blue-100/70 dark:border-slate-700/60 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => onToggleDeviceGroup(detailDevice.id, 'morning')}
                  className="px-3 py-2 font-semibold glass-subtle text-slate-700 dark:text-slate-200 rounded-xl cursor-pointer"
                >
                  สลับ Morning
                </button>
                <button
                  type="button"
                  onClick={() => onToggleDeviceGroup(detailDevice.id, 'alltime')}
                  className="px-3 py-2 font-semibold glass-subtle text-slate-700 dark:text-slate-200 rounded-xl cursor-pointer"
                >
                  สลับ Alltime
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleTestSync(detailDevice);
                    setDetailDeviceId(null);
                  }}
                  className="px-4 py-2 font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl cursor-pointer"
                >
                  ทดสอบเชื่อมต่อ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Shift Modal (supports batch editing multiple checked shifts) */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shift-modal-title"
        >
          <div className="glass-modal rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-blue-100/70 dark:border-slate-700/60 flex items-center justify-between sticky top-0 glass-panel z-10">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-blue-700 dark:text-sky-400" />
                <h3 id="shift-modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
                  {isEditing ? `แก้ไขกะการทำงาน: ${draft.name}` : 'เพิ่มกะการทำงานใหม่'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isEditing && shiftBatchIds.length > 1 && (
              <div className="px-6 py-3 border-b border-blue-100/70 dark:border-slate-700/60 bg-blue-50/60 dark:bg-blue-950/35 space-y-2">
                <div className="text-xs font-bold text-blue-900 dark:text-sky-200">
                  กำลังแก้ไข {shiftBatchIds.length} กะที่เลือก (เลือกเพื่อสลับแก้ไขรายกะ):
                </div>
                {shiftBatchIds.length <= 5 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {shiftBatchIds.map((id) => {
                      const s = shiftDraftMap[id] ?? shifts.find((item) => item.id === id);
                      if (!s) return null;
                      const isActive = id === shiftActiveId;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => switchShiftDraft(id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                            isActive
                              ? 'bg-gradient-to-r from-blue-700 to-sky-500 text-white border-transparent shadow-sm'
                              : 'glass-subtle text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {shiftSavedMap[id] && <Check className="w-3.5 h-3.5 shrink-0" />}
                          <span>{s.name}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <select
                    aria-label="เลือกกะที่ต้องการแก้ไข"
                    value={shiftActiveId ?? ''}
                    onChange={(e) => switchShiftDraft(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/90 dark:bg-slate-900/80"
                  >
                    {shiftBatchIds.map((id) => {
                      const s = shiftDraftMap[id] ?? shifts.find((item) => item.id === id);
                      if (!s) return null;
                      return (
                        <option key={id} value={id}>
                          {shiftSavedMap[id] ? '✓ [บันทึกแล้ว] ' : ''}
                          {s.name} ({s.startTime}–{s.endTime})
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
            )}

            <form onSubmit={handleSaveShift} className="p-6 space-y-5">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    ชื่อกะ / ชื่อตารางเวลา <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="เช่น ปกติ, เวรเช้า, OT เสาร์-อาทิตย์"
                    className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    รหัสกะย่อ
                  </label>
                  <input
                    type="text"
                    value={draft.codeLabel}
                    onChange={(e) => setDraft({ ...draft, codeLabel: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
              </div>

              <div className="p-4 glass-subtle rounded-2xl space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    วันทำงานของกะ (จันทร์ – อาทิตย์) <span className="text-rose-600">*</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          days: {
                            mon: true,
                            tue: true,
                            wed: true,
                            thu: true,
                            fri: true,
                            sat: false,
                            sun: false,
                          },
                        })
                      }
                      className="text-[11px] font-medium text-blue-700 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      เลือก จ.–ศ.
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          days: {
                            mon: true,
                            tue: true,
                            wed: true,
                            thu: true,
                            fri: true,
                            sat: true,
                            sun: true,
                          },
                        })
                      }
                      className="text-[11px] font-medium text-blue-700 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      เลือกทุกวัน
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {WEEKDAY_LABELS.map((d) => (
                    <label
                      key={d.key}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                        draft.days[d.key]
                          ? 'bg-blue-50/90 dark:bg-blue-950/60 border-blue-600 text-blue-900 dark:text-sky-200'
                          : 'bg-white/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={draft.days[d.key]}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            days: { ...draft.days, [d.key]: e.target.checked },
                          })
                        }
                        className="accent-blue-600 w-3.5 h-3.5"
                      />
                      <span>{d.short}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    เวลาเข้างาน
                  </label>
                  <input
                    type="time"
                    required
                    value={draft.startTime}
                    onChange={(e) => setDraft({ ...draft, startTime: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    เวลาออกงาน
                  </label>
                  <input
                    type="time"
                    required
                    value={draft.endTime}
                    onChange={(e) => setDraft({ ...draft, endTime: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    สายได้ (นาที)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={draft.lateGraceMinutes}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        lateGraceMinutes: Math.max(0, Number(e.target.value)),
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    ออกก่อนได้ (นาที)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={draft.earlyLeaveGraceMinutes}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        earlyLeaveGraceMinutes: Math.max(0, Number(e.target.value)),
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    เข้างานได้ตั้งแต่เวลา
                  </label>
                  <input
                    type="time"
                    required
                    value={draft.checkInFrom}
                    onChange={(e) => setDraft({ ...draft, checkInFrom: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    เข้างานได้ภายในเวลา
                  </label>
                  <input
                    type="time"
                    required
                    value={draft.checkInUntil}
                    onChange={(e) => setDraft({ ...draft, checkInUntil: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    ออกงานได้ตั้งแต่เวลา
                  </label>
                  <input
                    type="time"
                    required
                    value={draft.checkOutFrom}
                    onChange={(e) => setDraft({ ...draft, checkOutFrom: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    ออกงานได้ภายในเวลา
                  </label>
                  <input
                    type="time"
                    required
                    value={draft.checkOutUntil}
                    onChange={(e) => setDraft({ ...draft, checkOutUntil: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      นับเวลาเป็น (วัน)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={2}
                      step={0.5}
                      value={draft.countAsDays}
                      onChange={(e) =>
                        setDraft({ ...draft, countAsDays: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      นับเวลาเป็น (นาที)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={draft.countAsMinutes}
                      onChange={(e) =>
                        setDraft({ ...draft, countAsMinutes: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center gap-5 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.requireCheckIn}
                        onChange={(e) =>
                          setDraft({ ...draft, requireCheckIn: e.target.checked })
                        }
                        className="accent-blue-600 w-4 h-4"
                      />
                      <span>ต้องลงเข้า</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.requireCheckOut}
                        onChange={(e) =>
                          setDraft({ ...draft, requireCheckOut: e.target.checked })
                        }
                        className="accent-blue-600 w-4 h-4"
                      />
                      <span>ต้องลงออก</span>
                    </label>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      แถบสีประจำกะ
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {SHIFT_COLOR_PALETTE.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setDraft({ ...draft, color: hex })}
                          aria-label={`เลือกสี ${hex}`}
                          className={`w-6 h-6 rounded-md cursor-pointer transition-transform ${
                            draft.color === hex
                              ? 'ring-2 ring-offset-2 ring-blue-600 scale-110'
                              : 'opacity-85 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-blue-100/70 dark:border-slate-700/60 flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 glass-subtle rounded-xl cursor-pointer"
                >
                  ยกเลิก
                </button>
                {isEditing && shiftBatchIds.length > 1 && (
                  <button
                    type="button"
                    onClick={handleSaveCurrentShiftOnly}
                    className="px-4 py-2 text-sm font-semibold text-blue-800 dark:text-sky-200 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 rounded-xl cursor-pointer"
                  >
                    บันทึกกะนี้ก่อน
                  </button>
                )}
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl shadow-sm cursor-pointer"
                >
                  {isEditing
                    ? shiftBatchIds.length > 1
                      ? 'ยืนยันการบันทึกทั้งหมด'
                      : 'บันทึกการแก้ไขกะ'
                    : 'บันทึกกะการทำงานใหม่'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
