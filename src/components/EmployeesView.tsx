import { useEffect, useMemo, useRef, useState, FormEvent } from 'react';
import {
  UserPlus,
  Search,
  Pencil,
  UserX,
  UserCheck,
  X,
  CheckCircle2,
  Ban,
  Phone,
  Shield,
  CalendarRange,
  Plus,
  Trash2,
  Clock,
  Check,
  AlertTriangle,
  ChevronDown,
} from 'lucide-react';
import {
  Employee,
  EmployeeShiftAssignment,
  EmployeeStatus,
  NavSection,
  ShiftSchedule,
  UserPermissions,
  UserRole,
} from '../types/attendance';
import { ALL_MENU_LABELS, DEPARTMENTS, PREFIX_OPTIONS } from '../data/mockData';
import { InteractiveTable, InteractiveTableColumn, TableActionItem } from './InteractiveTable';
import { getAllowedDepartmentsForUser } from '../utils/permissions';
import { formatDateDDMMYYYY, formatTimeHHMM } from '../utils/formatters';

interface EmployeesViewProps {
  employees: Employee[];
  shifts: ShiftSchedule[];
  currentUser: Employee;
  onAddEmployee: (emp: Employee) => void;
  onUpdateEmployee: (emp: Employee) => void;
  onToggleStatus: (userId: string) => void;
  onApproveUser: (userId: string, approved: boolean) => void;
  onNotify: (message: string) => void;
}

function createEmptyEmployee(): Employee {
  return {
    user_id: '',
    employeeCode: '',
    prefix: 'พว.',
    firstName: '',
    lastName: '',
    department: DEPARTMENTS[0].fullLabel,
    position: '',
    phone: '',
    email: '',
    username: '',
    password: '1234',
    role: 'user',
    approvalStatus: 'approved',
    status: 'ปกติ',
    permissions: {
      allowedMenus: ['reports'],
      canViewDepartmentReport: false,
    },
    shiftAssignments: [],
  };
}

export function EmployeesView({
  employees,
  shifts,
  currentUser,
  onAddEmployee,
  onUpdateEmployee,
  onToggleStatus,
  onApproveUser,
  onNotify,
}: EmployeesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | EmployeeStatus>('ALL');
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);

  // Detail modal on row double-click
  const [detailEmpId, setDetailEmpId] = useState<string | null>(null);

  // Add / Edit Profile Modal (supports batch editing multiple checked employees)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOriginalId, setEditingOriginalId] = useState<string | null>(null);
  const [formData, setFormData] = useState<Employee>(createEmptyEmployee());
  const [formError, setFormError] = useState<string>('');
  const [profileDirty, setProfileDirty] = useState(false);
  const [profileBatchIds, setProfileBatchIds] = useState<string[]>([]);
  const [profileActiveId, setProfileActiveId] = useState<string | null>(null);
  const [profileDraftMap, setProfileDraftMap] = useState<Record<string, Employee>>({});
  const [profileSavedMap, setProfileSavedMap] = useState<Record<string, boolean>>({});

  // Permissions Modal (supports batch editing multiple checked employees)
  const [permTarget, setPermTarget] = useState<Employee | null>(null);
  const [permRole, setPermRole] = useState<UserRole>('user');
  const [permState, setPermState] = useState<UserPermissions>({
    allowedMenus: ['reports'],
    canViewDepartmentReport: false,
    allowedDepartments: [],
  });
  const [permBatchIds, setPermBatchIds] = useState<string[]>([]);
  const [permActiveId, setPermActiveId] = useState<string | null>(null);
  const [permDraftMap, setPermDraftMap] = useState<
    Record<string, { role: UserRole; permissions: UserPermissions }>
  >({});
  const [permSavedMap, setPermSavedMap] = useState<Record<string, boolean>>({});
  const [deptPermDropdownOpen, setDeptPermDropdownOpen] = useState(false);
  const deptPermDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        deptPermDropdownRef.current &&
        !deptPermDropdownRef.current.contains(event.target as Node)
      ) {
        setDeptPermDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Shift Assignments Modal (Non-overlapping date ranges, supports batch switching)
  const [shiftTarget, setShiftTarget] = useState<Employee | null>(null);
  const [shiftDraftAssignments, setShiftDraftAssignments] = useState<EmployeeShiftAssignment[]>([]);
  const [shiftDirty, setShiftDirty] = useState(false);
  const [shiftBatchIds, setShiftBatchIds] = useState<string[]>([]);
  const [shiftActiveId, setShiftActiveId] = useState<string | null>(null);
  const [shiftDraftMap, setShiftDraftMap] = useState<Record<string, EmployeeShiftAssignment[]>>({});
  const [shiftSavedMap, setShiftSavedMap] = useState<Record<string, boolean>>({});
  const [selectedShiftAssignIds, setSelectedShiftAssignIds] = useState<string[]>([]);
  const [newShiftId, setNewShiftId] = useState<string>(shifts[0]?.id ?? '');
  const [newStartDate, setNewStartDate] = useState<string>('2026-12-01');
  const [newEndDate, setNewEndDate] = useState<string>('2026-12-31');
  const [newIsTemp, setNewIsTemp] = useState<boolean>(false);
  const [shiftAssignError, setShiftAssignError] = useState<string>('');

  // Ask-before-exit confirmation dialog when clicking X
  const [exitConfirmTarget, setExitConfirmTarget] = useState<
    'profile' | 'perm' | 'shift' | null
  >(null);

  const shiftMap = useMemo(() => {
    const map = new Map<string, ShiftSchedule>();
    shifts.forEach((s) => map.set(s.id, s));
    return map;
  }, [shifts]);

  const pendingUsers = useMemo(
    () => employees.filter((e) => e.approvalStatus === 'pending'),
    [employees]
  );

  const isAdmin = currentUser.role === 'admin';
  const allowedDeptLabels = useMemo(
    () => getAllowedDepartmentsForUser(currentUser),
    [currentUser]
  );
  const allowedDeptSet = useMemo(
    () => new Set(allowedDeptLabels),
    [allowedDeptLabels]
  );
  const canViewDeptDir = isAdmin || currentUser.permissions.canViewDepartmentReport;

  const directoryUsers = useMemo(
    () =>
      employees.filter((e) => {
        if (e.approvalStatus === 'pending') return false;
        if (isAdmin) return true;
        if (!canViewDeptDir) return e.user_id === currentUser.user_id;
        return allowedDeptSet.has(e.department);
      }),
    [employees, isAdmin, canViewDeptDir, currentUser.user_id, allowedDeptSet]
  );

  useEffect(() => {
    if (deptFilter !== 'ALL' && !allowedDeptSet.has(deptFilter)) {
      setDeptFilter('ALL');
    }
  }, [deptFilter, allowedDeptSet]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return directoryUsers.filter((emp) => {
      if (deptFilter !== 'ALL' && emp.department !== deptFilter) return false;
      if (statusFilter !== 'ALL' && emp.status !== statusFilter) return false;
      if (q) {
        const fullName = `${emp.prefix}${emp.firstName} ${emp.lastName}`.toLowerCase();
        const matchId = emp.user_id.toLowerCase().includes(q);
        const matchPos = emp.position.toLowerCase().includes(q);
        const matchUser = emp.username.toLowerCase().includes(q);
        if (!fullName.includes(q) && !matchId && !matchPos && !matchUser) return false;
      }
      return true;
    });
  }, [directoryUsers, searchQuery, deptFilter, statusFilter]);

  const activeCount = directoryUsers.filter((e) => e.status === 'ปกติ').length;
  const resignedCount = directoryUsers.length - activeCount;

  const cloneEmpForDraft = (emp: Employee): Employee => ({
    ...emp,
    permissions: {
      ...emp.permissions,
      allowedMenus: [...emp.permissions.allowedMenus],
      allowedDepartments: emp.permissions.allowedDepartments
        ? [...emp.permissions.allowedDepartments]
        : undefined,
    },
    shiftAssignments: emp.shiftAssignments.map((sa) => ({ ...sa })),
  });

  const openAddModal = () => {
    const numericIds = employees
      .map((e) => parseInt(e.user_id, 10))
      .filter((n) => !Number.isNaN(n));
    const nextId = numericIds.length > 0 ? String(Math.max(...numericIds) + 1) : '1001';

    setEditingOriginalId(null);
    setProfileBatchIds([]);
    setProfileActiveId(null);
    setProfileDraftMap({});
    setProfileSavedMap({});
    setFormData({
      ...createEmptyEmployee(),
      user_id: nextId,
      username: `user${nextId}`,
    });
    setFormError('');
    setProfileDirty(false);
    setExitConfirmTarget(null);
    setModalOpen(true);
  };

  const openEditModal = (empOrList: Employee | Employee[]) => {
    const list = Array.isArray(empOrList) ? empOrList : [empOrList];
    if (list.length === 0) return;
    const first = list[0];
    const drafts: Record<string, Employee> = {};
    list.forEach((item) => {
      drafts[item.user_id] = cloneEmpForDraft(item);
    });
    setProfileBatchIds(list.map((item) => item.user_id));
    setProfileActiveId(first.user_id);
    setProfileDraftMap(drafts);
    setProfileSavedMap({});
    setEditingOriginalId(first.user_id);
    setFormData(cloneEmpForDraft(first));
    setFormError('');
    setProfileDirty(false);
    setExitConfirmTarget(null);
    setModalOpen(true);
  };

  const switchProfileTarget = (nextId: string) => {
    if (!profileActiveId || nextId === profileActiveId) return;
    const updatedDrafts: Record<string, Employee> = {
      ...profileDraftMap,
      [profileActiveId]: cloneEmpForDraft(formData),
    };
    setProfileDraftMap(updatedDrafts);
    const nextDraft =
      updatedDrafts[nextId] ??
      employees.find((e) => e.user_id === nextId) ??
      formData;
    setProfileActiveId(nextId);
    setEditingOriginalId(nextId);
    setFormData(cloneEmpForDraft(nextDraft));
    setFormError('');
  };

  const validateEmployeeDraft = (draft: Employee): string | null => {
    if (!draft.user_id.trim() || !draft.firstName.trim() || !draft.lastName.trim()) {
      return 'กรุณากรอกรหัสสแกนนิ้ว ชื่อจริง และนามสกุลให้ครบถ้วน';
    }
    return null;
  };

  const normalizeEmployeeDraft = (draft: Employee): Employee => ({
    ...draft,
    user_id: draft.user_id.trim(),
    firstName: draft.firstName.trim(),
    lastName: draft.lastName.trim(),
    position: draft.position.trim() || 'เจ้าหน้าที่',
    phone: draft.phone.trim() || '-',
    email: draft.email.trim() || `${draft.user_id.trim()}@rongkwang.go.th`,
    username: draft.username.trim() || draft.user_id.trim(),
    password: draft.password.trim() || '1234',
  });

  const saveCurrentProfileOnly = () => {
    const err = validateEmployeeDraft(formData);
    if (err) {
      setFormError(err);
      return;
    }
    const cleaned = normalizeEmployeeDraft(formData);
    onUpdateEmployee(cleaned);
    if (profileActiveId) {
      setProfileDraftMap((prev) => ({ ...prev, [profileActiveId]: cloneEmpForDraft(cleaned) }));
      setProfileSavedMap((prev) => ({ ...prev, [profileActiveId]: true }));
    }
    setFormError('');
    onNotify(`บันทึกข้อมูลของ ${cleaned.prefix}${cleaned.firstName} ${cleaned.lastName} ก่อนแล้ว`);
  };

  const saveProfileChanges = (): boolean => {
    const err = validateEmployeeDraft(formData);
    if (err) {
      setFormError(err);
      return false;
    }

    if (!editingOriginalId) {
      const trimmedId = formData.user_id.trim();
      const exists = employees.some((item) => item.user_id === trimmedId);
      if (exists) {
        setFormError(`รหัสสแกนนิ้ว "${trimmedId}" มีอยู่ในระบบแล้ว กรุณาใช้รหัสอื่น`);
        return false;
      }
      const cleaned = normalizeEmployeeDraft(formData);
      onAddEmployee(cleaned);
      onNotify(`เพิ่มข้อมูลบุคลากร ${cleaned.prefix}${cleaned.firstName} ${cleaned.lastName} สำเร็จ`);
    } else if (profileBatchIds.length > 1 && profileActiveId) {
      const finalDrafts: Record<string, Employee> = {
        ...profileDraftMap,
        [profileActiveId]: cloneEmpForDraft(formData),
      };
      for (const id of profileBatchIds) {
        const item = finalDrafts[id];
        if (!item) continue;
        const itemErr = validateEmployeeDraft(item);
        if (itemErr) {
          switchProfileTarget(id);
          setFormError(`${item.prefix}${item.firstName}: ${itemErr}`);
          return false;
        }
      }
      profileBatchIds.forEach((id) => {
        const item = finalDrafts[id];
        if (item) onUpdateEmployee(normalizeEmployeeDraft(item));
      });
      onNotify(`บันทึกการแก้ไขข้อมูลบุคลากร ${profileBatchIds.length} รายการสำเร็จ`);
    } else {
      const cleaned = normalizeEmployeeDraft(formData);
      onUpdateEmployee(cleaned);
      onNotify(`บันทึกการแก้ไขข้อมูล ${cleaned.prefix}${cleaned.firstName} ${cleaned.lastName} สำเร็จ`);
    }

    setProfileDirty(false);
    setModalOpen(false);
    setExitConfirmTarget(null);
    return true;
  };

  const handleSubmitProfile = (e: FormEvent) => {
    e.preventDefault();
    saveProfileChanges();
  };

  const allDeptLabels = useMemo(() => DEPARTMENTS.map((d) => d.fullLabel), []);

  const extractPermDraft = (emp: Employee): { role: UserRole; permissions: UserPermissions } => ({
    role: emp.role,
    permissions: {
      allowedMenus: [...emp.permissions.allowedMenus],
      canViewDepartmentReport: emp.permissions.canViewDepartmentReport,
      allowedDepartments:
        emp.role === 'admin'
          ? [...allDeptLabels]
          : emp.permissions.allowedDepartments && emp.permissions.allowedDepartments.length > 0
            ? [...emp.permissions.allowedDepartments]
            : emp.permissions.canViewDepartmentReport
              ? [emp.department]
              : [],
    },
  });

  // Permissions Handlers
  const openPermissionsModal = (empOrList: Employee | Employee[]) => {
    const list = Array.isArray(empOrList) ? empOrList : [empOrList];
    if (list.length === 0) return;
    const first = list[0];
    const drafts: Record<string, { role: UserRole; permissions: UserPermissions }> = {};
    list.forEach((item) => {
      drafts[item.user_id] = extractPermDraft(item);
    });
    setPermBatchIds(list.map((item) => item.user_id));
    setPermActiveId(first.user_id);
    setPermDraftMap(drafts);
    setPermSavedMap({});
    setPermTarget(first);
    const firstDraft = drafts[first.user_id];
    setPermRole(firstDraft.role);
    setPermState(firstDraft.permissions);
    setDeptPermDropdownOpen(false);
    setExitConfirmTarget(null);
  };

  const switchPermTarget = (nextId: string) => {
    if (!permActiveId || nextId === permActiveId) return;
    const updatedDrafts = {
      ...permDraftMap,
      [permActiveId]: {
        role: permRole,
        permissions: {
          ...permState,
          allowedMenus: [...permState.allowedMenus],
          allowedDepartments: [...(permState.allowedDepartments ?? [])],
        },
      },
    };
    setPermDraftMap(updatedDrafts);
    const nextEmp = employees.find((e) => e.user_id === nextId);
    if (!nextEmp) return;
    const nextDraft = updatedDrafts[nextId] ?? extractPermDraft(nextEmp);
    setPermActiveId(nextId);
    setPermTarget(nextEmp);
    setPermRole(nextDraft.role);
    setPermState(nextDraft.permissions);
    setDeptPermDropdownOpen(false);
  };

  const toggleMenuPermission = (menuId: NavSection) => {
    setPermState((prev) => {
      const exists = prev.allowedMenus.includes(menuId);
      return {
        ...prev,
        allowedMenus: exists
          ? prev.allowedMenus.filter((m) => m !== menuId)
          : [...prev.allowedMenus, menuId],
      };
    });
  };

  const handleToggleAllPermDepts = () => {
    setPermState((prev) => {
      const current = prev.allowedDepartments ?? [];
      return {
        ...prev,
        allowedDepartments:
          current.length === allDeptLabels.length ? [] : [...allDeptLabels],
      };
    });
  };

  const handleToggleSinglePermDept = (deptLabel: string) => {
    setPermState((prev) => {
      const current = prev.allowedDepartments ?? [];
      const exists = current.includes(deptLabel);
      return {
        ...prev,
        allowedDepartments: exists
          ? current.filter((d) => d !== deptLabel)
          : [...current, deptLabel],
      };
    });
  };

  const buildNormalizedPerms = (
    emp: Employee,
    roleVal: UserRole,
    stateVal: UserPermissions
  ): Employee => {
    const selectedDepts = stateVal.allowedDepartments ?? [];
    return {
      ...emp,
      role: roleVal,
      permissions: {
        allowedMenus:
          roleVal === 'admin'
            ? ['dashboard', 'reports', 'employees', 'import', 'settings']
            : [...stateVal.allowedMenus],
        canViewDepartmentReport:
          roleVal === 'admin' ? true : stateVal.canViewDepartmentReport,
        allowedDepartments:
          roleVal === 'admin'
            ? [...allDeptLabels]
            : stateVal.canViewDepartmentReport
              ? selectedDepts.length > 0
                ? [...selectedDepts]
                : [emp.department]
              : [],
      },
    };
  };

  const handleSaveCurrentPermissionOnly = () => {
    if (!permTarget || !permActiveId) return;
    const updated = buildNormalizedPerms(permTarget, permRole, permState);
    onUpdateEmployee(updated);
    setPermDraftMap((prev) => ({
      ...prev,
      [permActiveId]: {
        role: permRole,
        permissions: {
          ...permState,
          allowedMenus: [...permState.allowedMenus],
          allowedDepartments: [...(permState.allowedDepartments ?? [])],
        },
      },
    }));
    setPermSavedMap((prev) => ({ ...prev, [permActiveId]: true }));
    onNotify(`บันทึกสิทธิ์เมนูของ ${permTarget.prefix}${permTarget.firstName} ก่อนแล้ว`);
  };

  const handleApplyPermToAllBatch = () => {
    if (permBatchIds.length <= 1) return;
    const nextDrafts: Record<string, { role: UserRole; permissions: UserPermissions }> = {};
    permBatchIds.forEach((id) => {
      nextDrafts[id] = {
        role: permRole,
        permissions: {
          ...permState,
          allowedMenus: [...permState.allowedMenus],
          allowedDepartments: [...(permState.allowedDepartments ?? [])],
        },
      };
    });
    setPermDraftMap(nextDrafts);
    onNotify(`คัดลอกสิทธิ์การตั้งค่านี้ไปยังทุกคนที่เลือก (${permBatchIds.length} คน) แล้ว`);
  };

  const handleSavePermissions = () => {
    if (!permTarget) return;
    if (permBatchIds.length > 1 && permActiveId) {
      const finalDrafts = {
        ...permDraftMap,
        [permActiveId]: {
          role: permRole,
          permissions: permState,
        },
      };
      permBatchIds.forEach((id) => {
        const emp = employees.find((e) => e.user_id === id);
        const draft = finalDrafts[id];
        if (emp && draft) {
          onUpdateEmployee(buildNormalizedPerms(emp, draft.role, draft.permissions));
        }
      });
      onNotify(`อัปเดตสิทธิ์การใช้งานเมนูให้บุคลากร ${permBatchIds.length} คนสำเร็จ`);
    } else {
      onUpdateEmployee(buildNormalizedPerms(permTarget, permRole, permState));
      onNotify(
        `อัปเดตสิทธิ์การใช้งานเมนูของ ${permTarget.prefix}${permTarget.firstName} สำเร็จ`
      );
    }
    setDeptPermDropdownOpen(false);
    setPermTarget(null);
    setExitConfirmTarget(null);
  };

  // Shift Assignment Handlers (with strict Non-Overlapping Date Range check, supports batch switching)
  const openShiftModal = (empOrList: Employee | Employee[]) => {
    const list = Array.isArray(empOrList) ? empOrList : [empOrList];
    if (list.length === 0) return;
    const first = list[0];
    const drafts: Record<string, EmployeeShiftAssignment[]> = {};
    list.forEach((item) => {
      drafts[item.user_id] = item.shiftAssignments.map((sa) => ({ ...sa }));
    });
    setShiftBatchIds(list.map((item) => item.user_id));
    setShiftActiveId(first.user_id);
    setShiftDraftMap(drafts);
    setShiftSavedMap({});
    setShiftTarget(first);
    setShiftDraftAssignments(first.shiftAssignments.map((sa) => ({ ...sa })));
    setShiftDirty(false);
    setSelectedShiftAssignIds([]);
    setNewShiftId(shifts[0]?.id ?? '');
    setNewStartDate('2026-12-01');
    setNewEndDate('2026-12-31');
    setNewIsTemp(false);
    setShiftAssignError('');
    setExitConfirmTarget(null);
  };

  const switchShiftTarget = (nextId: string) => {
    if (!shiftActiveId || nextId === shiftActiveId) return;
    const updatedDrafts: Record<string, EmployeeShiftAssignment[]> = {
      ...shiftDraftMap,
      [shiftActiveId]: shiftDraftAssignments.map((sa) => ({ ...sa })),
    };
    setShiftDraftMap(updatedDrafts);
    const nextEmp = employees.find((e) => e.user_id === nextId);
    if (!nextEmp) return;
    setShiftActiveId(nextId);
    setShiftTarget(nextEmp);
    setShiftDraftAssignments(
      (updatedDrafts[nextId] ?? nextEmp.shiftAssignments).map((sa) => ({ ...sa }))
    );
    setSelectedShiftAssignIds([]);
    setShiftAssignError('');
  };

  const handleAddShiftAssignment = (e: FormEvent) => {
    e.preventDefault();
    if (!shiftTarget) return;

    if (!newShiftId || !newStartDate || !newEndDate) {
      setShiftAssignError('กรุณาเลือกกะและระบุช่วงวันที่ให้ครบถ้วน');
      return;
    }

    if (newStartDate > newEndDate) {
      setShiftAssignError('วันที่เริ่มต้นต้องไม่มากกว่าวันที่สิ้นสุด');
      return;
    }

    const overlapping = shiftDraftAssignments.find(
      (existing) =>
        newStartDate <= existing.endDate && newEndDate >= existing.startDate
    );

    if (overlapping) {
      const conflictShift = shiftMap.get(overlapping.shiftId);
      setShiftAssignError(
        `ช่วงวันที่ทับซ้อนกับกะ "${conflictShift?.name ?? overlapping.shiftId}" (${formatDateDDMMYYYY(
          overlapping.startDate
        )} ถึง ${formatDateDDMMYYYY(
          overlapping.endDate
        )}) — 1 คนมีได้หลายกะแต่ช่วงวันที่ต้องไม่ทับกัน`
      );
      return;
    }

    const newAssignment: EmployeeShiftAssignment = {
      id: `sa-${shiftTarget.user_id}-${Date.now()}`,
      shiftId: newShiftId,
      startDate: newStartDate,
      endDate: newEndDate,
      isTemporary: newIsTemp,
    };

    setShiftDraftAssignments((prev) =>
      [...prev, newAssignment].sort((a, b) => a.startDate.localeCompare(b.startDate))
    );
    setShiftDirty(true);
    setShiftAssignError('');
    const addedShift = shiftMap.get(newShiftId);
    onNotify(
      `เพิ่มช่วงกะ "${addedShift?.name ?? ''}" ลงในรายการแล้ว`
    );
  };

  const handleDeleteShiftAssignment = (assignmentId: string) => {
    setShiftDraftAssignments((prev) => prev.filter((a) => a.id !== assignmentId));
    setShiftDirty(true);
    setSelectedShiftAssignIds((prev) => prev.filter((id) => id !== assignmentId));
    onNotify('นำช่วงกะการทำงานออกจากรายการแล้ว');
  };

  const handleDeleteSelectedShiftAssignments = () => {
    if (selectedShiftAssignIds.length === 0) return;
    const removeSet = new Set(selectedShiftAssignIds);
    setShiftDraftAssignments((prev) => prev.filter((a) => !removeSet.has(a.id)));
    setShiftDirty(true);
    setSelectedShiftAssignIds([]);
    onNotify(`นำช่วงกะการทำงานที่เลือก ${removeSet.size} ช่วงออกจากรายการแล้ว`);
  };

  const handleSaveCurrentShiftOnly = () => {
    if (!shiftTarget || !shiftActiveId) return;
    onUpdateEmployee({
      ...shiftTarget,
      shiftAssignments: shiftDraftAssignments.map((sa) => ({ ...sa })),
    });
    setShiftDraftMap((prev) => ({
      ...prev,
      [shiftActiveId]: shiftDraftAssignments.map((sa) => ({ ...sa })),
    }));
    setShiftSavedMap((prev) => ({ ...prev, [shiftActiveId]: true }));
    onNotify(
      `บันทึกกะการทำงานของ ${shiftTarget.prefix}${shiftTarget.firstName} ก่อนแล้ว`
    );
  };

  const handleSaveShiftAssignments = () => {
    if (!shiftTarget) return;
    if (shiftBatchIds.length > 1 && shiftActiveId) {
      const finalDrafts = {
        ...shiftDraftMap,
        [shiftActiveId]: shiftDraftAssignments,
      };
      shiftBatchIds.forEach((id) => {
        const emp = employees.find((e) => e.user_id === id);
        if (emp) {
          onUpdateEmployee({
            ...emp,
            shiftAssignments: (finalDrafts[id] ?? emp.shiftAssignments).map((sa) => ({
              ...sa,
            })),
          });
        }
      });
      onNotify(`บันทึกกำหนดกะการทำงานให้บุคลากร ${shiftBatchIds.length} คนสำเร็จ`);
    } else {
      onUpdateEmployee({
        ...shiftTarget,
        shiftAssignments: shiftDraftAssignments,
      });
      onNotify(
        `บันทึกกำหนดกะการทำงานของ ${shiftTarget.prefix}${shiftTarget.firstName} ${shiftTarget.lastName} สำเร็จ`
      );
    }
    setShiftDirty(false);
    setShiftTarget(null);
    setExitConfirmTarget(null);
  };


  const selectedEmployees = useMemo(() => {
    const set = new Set(selectedEmpIds);
    return filteredEmployees.filter((e) => set.has(e.user_id));
  }, [filteredEmployees, selectedEmpIds]);

  const handleBatchToggleStatus = () => {
    if (selectedEmployees.length === 0) return;
    selectedEmployees.forEach((emp) => onToggleStatus(emp.user_id));
    onNotify(`ปรับสถานะการทำงานของบุคลากรที่เลือก ${selectedEmployees.length} คนเรียบร้อยแล้ว`);
    setSelectedEmpIds([]);
  };

  const directoryActions: TableActionItem[] = [
    {
      id: 'add-emp',
      label: '+ เพิ่มบุคลากร',
      icon: <UserPlus className="w-3.5 h-3.5" />,
      variant: 'primary',
      onClick: openAddModal,
    },
    {
      id: 'assign-shift',
      label:
        selectedEmployees.length > 1
          ? `กำหนดกะ (${selectedEmployees.length} คน)`
          : 'กำหนดกะ',
      icon: <CalendarRange className="w-3.5 h-3.5" />,
      variant: 'secondary',
      requiresSelection: true,
      title: 'เปิดหน้าต่างกำหนดกะให้บุคลากรที่เลือก',
      onClick: () => {
        if (selectedEmployees.length > 0) openShiftModal(selectedEmployees);
      },
    },
    ...(isAdmin
      ? [
          {
            id: 'edit-perm',
            label:
              selectedEmployees.length > 1
                ? `สิทธิ์เมนู (${selectedEmployees.length} คน)`
                : 'สิทธิ์เมนู',
            icon: <Shield className="w-3.5 h-3.5" />,
            variant: 'indigo' as const,
            requiresSelection: true,
            title: 'กำหนดสิทธิ์การใช้งานเมนูให้บุคลากรที่เลือก',
            onClick: () => {
              if (selectedEmployees.length > 0) openPermissionsModal(selectedEmployees);
            },
          },
        ]
      : []),
    {
      id: 'edit-emp',
      label:
        selectedEmployees.length > 1
          ? `แก้ไขข้อมูล (${selectedEmployees.length} คน)`
          : 'แก้ไขข้อมูล',
      icon: <Pencil className="w-3.5 h-3.5" />,
      variant: 'secondary',
      requiresSelection: true,
      onClick: () => {
        if (selectedEmployees.length > 0) openEditModal(selectedEmployees);
      },
    },
    {
      id: 'toggle-status',
      label:
        selectedEmployees.length > 0
          ? `สลับสถานะปกติ/ลาออก (${selectedEmployees.length})`
          : 'สลับสถานะปกติ/ลาออก',
      icon: <UserX className="w-3.5 h-3.5" />,
      variant: 'danger',
      requiresSelection: true,
      onClick: handleBatchToggleStatus,
    },
  ];

  const directoryColumns: InteractiveTableColumn<Employee>[] = useMemo(
    () => [
      {
        key: 'user_id',
        label: 'รหัสสแกน',
        sticky: true,
        render: (emp) => (
          <div>
            <div className="font-mono-tabular font-semibold text-blue-800 dark:text-sky-300">
              {emp.user_id}
            </div>
            <div className="text-[0.85em] font-normal text-slate-500 dark:text-slate-400">
              @{emp.username}
            </div>
          </div>
        ),
      },
      {
        key: 'fullName',
        label: 'คำนำหน้า-ชื่อ-นามสกุล',
        sticky: true,
        render: (emp) => {
          const isResigned = emp.status === 'ลาออก';
          return (
            <div>
              <div
                className={`font-semibold ${
                  isResigned
                    ? 'text-slate-500 line-through'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {emp.prefix}
                {emp.firstName} {emp.lastName}
              </div>
              <div className="text-[0.85em] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5 font-mono-tabular">
                <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                <span>{emp.phone}</span>
              </div>
            </div>
          );
        },
      },
      {
        key: 'department',
        label: 'แผนก / ตำแหน่ง',
        render: (emp) => (
          <div>
            <div className="text-slate-800 dark:text-slate-200 font-medium">
              {emp.department}
            </div>
            <div className="text-[0.85em] text-slate-500 dark:text-slate-400 mt-0.5">
              {emp.position}
            </div>
          </div>
        ),
      },
      {
        key: 'permissions',
        label: 'สิทธิ์เมนู / รายงาน',
        render: (emp) => (
          <div>
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              {emp.role === 'admin'
                ? 'Admin (ครบทุกเมนู)'
                : `เข้าได้ ${emp.permissions.allowedMenus.length} เมนู`}
            </div>
            <div
              className={`mt-0.5 text-[0.9em] ${
                emp.permissions.canViewDepartmentReport
                  ? 'text-blue-700 dark:text-sky-400 font-medium'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {emp.permissions.canViewDepartmentReport
                ? emp.permissions.allowedDepartments &&
                  emp.permissions.allowedDepartments.length > 0 &&
                  emp.permissions.allowedDepartments.length < allDeptLabels.length
                  ? `ดูรายงาน ${emp.permissions.allowedDepartments.length} แผนก`
                  : 'ดูรายงานทั้งหน่วยงานได้'
                : 'ดูรายงานเฉพาะตนเอง'}
            </div>
          </div>
        ),
      },
      {
        key: 'shifts',
        label: 'ตารางกะที่กำหนด',
        render: (emp) =>
          emp.shiftAssignments.length === 0 ? (
            <span className="text-slate-400">ยังไม่ได้กำหนดกะ</span>
          ) : (
            <div className="space-y-0.5">
              {emp.shiftAssignments.slice(0, 2).map((sa) => {
                const s = shiftMap.get(sa.shiftId);
                return (
                  <div key={sa.id} className="text-slate-700 dark:text-slate-300">
                    <span className="font-semibold">{s?.name ?? sa.shiftId}</span>{' '}
                    <span className="font-mono-tabular text-[0.9em] text-slate-500 dark:text-slate-400">
                      ({formatDateDDMMYYYY(sa.startDate)} – {formatDateDDMMYYYY(sa.endDate)})
                    </span>
                  </div>
                );
              })}
              {emp.shiftAssignments.length > 2 && (
                <div className="text-[0.85em] text-blue-700 dark:text-sky-400">
                  +{emp.shiftAssignments.length - 2} ช่วงกะเพิ่มเติม
                </div>
              )}
            </div>
          ),
      },
      {
        key: 'status',
        label: 'สถานะ',
        render: (emp) =>
          emp.status === 'ปกติ' ? (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>ปกติ</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400">
              <Ban className="w-3.5 h-3.5 shrink-0" />
              <span>ลาออก</span>
            </span>
          ),
      },
      {
        key: 'actions',
        label: 'จัดการ',
        align: 'right',
        render: (emp) => (
          <div className="inline-flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => openShiftModal(emp)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[0.9em] font-medium text-blue-800 dark:text-sky-200 bg-blue-50/90 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 rounded-md cursor-pointer"
            >
              <CalendarRange className="w-3 h-3" />
              <span>กำหนดกะ ({emp.shiftAssignments.length})</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => openPermissionsModal(emp)}
                className="inline-flex items-center gap-1 px-2 py-1 text-[0.9em] font-medium text-indigo-800 dark:text-indigo-200 bg-indigo-50/90 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 rounded-md cursor-pointer"
              >
                <Shield className="w-3 h-3" />
                <span>สิทธิ์เมนู</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openEditModal(emp)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[0.9em] font-medium text-slate-700 dark:text-slate-200 glass-subtle hover:bg-white/80 dark:hover:bg-slate-800 rounded-md cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              <span>แก้ไข</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleStatus(emp.user_id);
                onNotify(
                  emp.status === 'ปกติ'
                    ? `เปลี่ยนสถานะ ${emp.prefix}${emp.firstName} เป็น "ลาออก" แล้ว`
                    : `คืนสถานะ ${emp.prefix}${emp.firstName} เป็น "ปกติ" แล้ว`
                );
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[0.9em] font-medium rounded-md border cursor-pointer ${
                emp.status === 'ปกติ'
                  ? 'text-rose-700 dark:text-rose-300 bg-rose-50/80 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 hover:bg-rose-100'
                  : 'text-emerald-700 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
              }`}
            >
              {emp.status === 'ปกติ' ? (
                <>
                  <UserX className="w-3 h-3" />
                  <span>ลาออก</span>
                </>
              ) : (
                <>
                  <UserCheck className="w-3 h-3" />
                  <span>คืนสถานะ</span>
                </>
              )}
            </button>
          </div>
        ),
      },
    ],
    [shiftMap, isAdmin, allDeptLabels.length, onToggleStatus, onNotify]
  );

  const detailEmp = useMemo(
    () => (detailEmpId ? employees.find((e) => e.user_id === detailEmpId) ?? null : null),
    [detailEmpId, employees]
  );

  const renderBatchTargetBar = (
    batchIds: string[],
    activeId: string | null,
    savedMap: Record<string, boolean>,
    onSwitch: (nextId: string) => void
  ) => {
    if (batchIds.length <= 1) return null;
    const batchUsers = batchIds
      .map((id) => employees.find((e) => e.user_id === id))
      .filter((u): u is Employee => Boolean(u));

    return (
      <div className="px-6 py-3 border-b border-blue-100/70 dark:border-slate-700/60 bg-blue-50/60 dark:bg-blue-950/35 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-blue-900 dark:text-sky-200">
            กำลังจัดการบุคลากรที่เลือก {batchUsers.length} คน (เลือกชื่อเพื่อสลับแก้ไขรายคน):
          </span>
          <span className="text-[11px] text-slate-600 dark:text-slate-400">
            บันทึกแยกทีละคนได้ หรือกดยืนยันบันทึกทั้งหมด
          </span>
        </div>

        {batchUsers.length <= 5 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {batchUsers.map((u) => {
              const isActive = u.user_id === activeId;
              const isSaved = Boolean(savedMap[u.user_id]);
              return (
                <button
                  key={u.user_id}
                  type="button"
                  onClick={() => onSwitch(u.user_id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-700 to-sky-500 text-white border-transparent shadow-sm'
                      : 'glass-subtle text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800'
                  }`}
                >
                  {isSaved && (
                    <Check
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    />
                  )}
                  <span>
                    {u.prefix}
                    {u.firstName} {u.lastName}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <select
            aria-label="เลือกพนักงานที่ต้องการแก้ไข"
            value={activeId ?? ''}
            onChange={(e) => onSwitch(e.target.value)}
            className="w-full px-3 py-2 text-xs font-semibold border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/90 dark:bg-slate-900/80 text-slate-900 dark:text-white"
          >
            {batchUsers.map((u) => (
              <option key={u.user_id} value={u.user_id}>
                {savedMap[u.user_id] ? '✓ [บันทึกแล้ว] ' : ''}
                {u.user_id} · {u.prefix}
                {u.firstName} {u.lastName} ({u.department})
              </option>
            ))}
          </select>
        )}
      </div>
    );
  };

  const shiftAssignmentColumns: InteractiveTableColumn<EmployeeShiftAssignment>[] = useMemo(
    () => [
      {
        key: 'shiftName',
        label: 'ชื่อกะ',
        sticky: true,
        render: (sa) => {
          const s = shiftMap.get(sa.shiftId);
          return (
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: s?.color ?? '#64748b' }}
              />
              <span>{s?.name ?? sa.shiftId}</span>
            </span>
          );
        },
      },
      {
        key: 'times',
        label: 'เวลาเข้า–ออก',
        render: (sa) => {
          const s = shiftMap.get(sa.shiftId);
          return (
            <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
              {s ? `${formatTimeHHMM(s.startTime)}–${formatTimeHHMM(s.endTime)}` : '—'}
            </span>
          );
        },
      },
      {
        key: 'startDate',
        label: 'วันที่เริ่มต้น',
        render: (sa) => (
          <span className="font-mono-tabular text-slate-800 dark:text-slate-200">
            {formatDateDDMMYYYY(sa.startDate)}
          </span>
        ),
      },
      {
        key: 'endDate',
        label: 'วันสิ้นสุด',
        render: (sa) => (
          <span className="font-mono-tabular text-slate-800 dark:text-slate-200">
            {formatDateDDMMYYYY(sa.endDate)}
          </span>
        ),
      },
      {
        key: 'type',
        label: 'ประเภท',
        align: 'center',
        render: (sa) => (
          <span className="text-slate-600 dark:text-slate-300">
            {sa.isTemporary ? 'กะชั่วคราว' : 'ตารางปกติ'}
          </span>
        ),
      },
      {
        key: 'delete',
        label: 'ลบ',
        align: 'right',
        render: (sa) => (
          <button
            type="button"
            onClick={() => handleDeleteShiftAssignment(sa.id)}
            aria-label="ลบช่วงกะนี้"
            className="p-1 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        ),
      },
    ],
    [shiftMap]
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            จัดการข้อมูลบุคลากร สิทธิ์ผู้ใช้ และตารางกะ
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            บุคลากรที่อนุมัติแล้ว {directoryUsers.length} คน (ปกติ {activeCount} · ลาออก{' '}
            {resignedCount}) · รออนุมัติ {pendingUsers.length} คน
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>+ เพิ่มบุคลากร</span>
        </button>
      </div>

      {/* Admin Approval Queue (Pending OTP Registrations) */}
      {isAdmin && pendingUsers.length > 0 && (
        <section className="glass-panel border-amber-300/70 bg-amber-50/70 dark:bg-amber-950/35 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Clock className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  คำขอสมัครสมาชิกใหม่ที่ยืนยัน OTP แล้ว (รอแอดมินอนุมัติ {pendingUsers.length} รายการ)
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  ผู้สมัครจะสามารถเข้าสู่ระบบได้หลังจากกด "อนุมัติ" เท่านั้น
                </p>
              </div>
            </div>
          </div>

          <div className="glass-subtle rounded-xl divide-y divide-amber-200/60 dark:divide-slate-700/60">
            {pendingUsers.map((pending) => (
              <div
                key={pending.user_id}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {pending.prefix}
                    {pending.firstName} {pending.lastName}{' '}
                    <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                      (รหัส {pending.user_id})
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-2">
                    <span>{pending.department}</span>
                    <span>·</span>
                    <span>{pending.position}</span>
                    <span>·</span>
                    <span className="font-mono-tabular">
                      {pending.phone !== '-' ? pending.phone : pending.email}
                    </span>
                    {pending.createdAt && (
                      <>
                        <span>·</span>
                        <span className="font-mono-tabular">
                          ส่งคำขอ {formatDateDDMMYYYY(pending.createdAt)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onApproveUser(pending.user_id, true);
                      onNotify(
                        `อนุมัติบัญชีของ ${pending.prefix}${pending.firstName} เรียบร้อย สามารถเข้าสู่ระบบได้ทันที`
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-700 hover:to-teal-600 rounded-xl cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>อนุมัติการสมัคร</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onApproveUser(pending.user_id, false);
                      onNotify(`ปฏิเสธคำขอสมัครของ ${pending.prefix}${pending.firstName} แล้ว`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50/90 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 rounded-xl cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>ปฏิเสธ</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search & Filter Strip */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 max-w-2xl">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหารหัสสแกนนิ้ว, ชื่อ-สกุล, username..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <select
            aria-label="กรองตามแผนก"
            value={deptFilter}
            disabled={!canViewDeptDir || allowedDeptLabels.length <= 1}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {isAdmin ? (
              <option value="ALL">ทุกแผนก ({directoryUsers.length})</option>
            ) : !canViewDeptDir ? (
              <option value="ALL">เฉพาะตนเอง ({currentUser.department})</option>
            ) : allowedDeptLabels.length > 1 ? (
              <option value="ALL">
                ทุกแผนกที่ได้รับสิทธิ์ ({allowedDeptLabels.length} แผนก)
              </option>
            ) : null}
            {canViewDeptDir &&
              DEPARTMENTS.filter((d) => allowedDeptSet.has(d.fullLabel)).map((d) => (
                <option key={d.code} value={d.fullLabel}>
                  {d.fullLabel}
                </option>
              ))}
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 glass-subtle rounded-xl self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              statusFilter === 'ALL'
                ? 'bg-gradient-to-r from-blue-700 to-sky-500 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/60'
            }`}
          >
            ทั้งหมด ({directoryUsers.length})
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
            ปกติ ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('ลาออก')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              statusFilter === 'ลาออก'
                ? 'bg-gradient-to-r from-rose-600 to-red-500 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/60'
            }`}
          >
            ลาออก ({resignedCount})
          </button>
        </div>
      </section>

      {/* Main Directory Interactive Table */}
      <InteractiveTable
        title="ทะเบียนรายชื่อบุคลากรและสิทธิ์การใช้งาน"
        subtitle={`แสดง ${filteredEmployees.length} จาก ${directoryUsers.length} คน · ดับเบิลคลิกแถวเพื่อดูรายละเอียด หรือติ๊กหลายรายการเพื่อจัดการพร้อมกัน`}
        rows={filteredEmployees}
        getRowId={(emp) => emp.user_id}
        columns={directoryColumns}
        selectedIds={selectedEmpIds}
        onSelectionChange={setSelectedEmpIds}
        onRowDoubleClick={(emp) => setDetailEmpId(emp.user_id)}
        actions={directoryActions}
        isRowMuted={(emp) => emp.status === 'ลาออก'}
        emptyState="ไม่พบรายชื่อบุคลากรตามคำค้นหาหรือแผนกที่เลือก"
      />

      {/* Row Double-Click Employee Detail & Actions Popup */}
      {detailEmp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-modal rounded-2xl w-full max-w-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-blue-100/70 dark:border-slate-700/60 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-700 to-sky-500 text-white flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {detailEmp.prefix}
                    {detailEmp.firstName} {detailEmp.lastName}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    รหัสสแกน {detailEmp.user_id} · @{detailEmp.username}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailEmpId(null)}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 p-4 rounded-xl glass-subtle">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">แผนก / หน่วยงาน</span>
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                    {detailEmp.department}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">ตำแหน่ง</span>
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                    {detailEmp.position}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">เบอร์โทรศัพท์ / อีเมล</span>
                  <div className="font-mono-tabular text-slate-900 dark:text-white mt-0.5">
                    {detailEmp.phone} · {detailEmp.email}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">สถานะ / สิทธิ์ระบบ</span>
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                    {detailEmp.status} · {detailEmp.role === 'admin' ? 'Admin' : 'User'}
                  </div>
                </div>
                <div className="col-span-2 pt-2 border-t border-blue-100/70 dark:border-slate-700/60">
                  <span className="text-slate-500 dark:text-slate-400 block mb-1">
                    ตารางกะการทำงาน ({detailEmp.shiftAssignments.length} ช่วง)
                  </span>
                  {detailEmp.shiftAssignments.length === 0 ? (
                    <span className="text-slate-400">ยังไม่ได้กำหนดกะการทำงาน</span>
                  ) : (
                    <div className="space-y-1">
                      {detailEmp.shiftAssignments.map((sa) => (
                        <div key={sa.id} className="font-medium text-slate-800 dark:text-slate-200">
                          • {shiftMap.get(sa.shiftId)?.name ?? sa.shiftId}{' '}
                          <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                            ({formatDateDDMMYYYY(sa.startDate)} – {formatDateDDMMYYYY(sa.endDate)})
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-blue-100/70 dark:border-slate-700/60 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const emp = detailEmp;
                    setDetailEmpId(null);
                    openShiftModal(emp);
                  }}
                  className="px-3.5 py-2 font-semibold text-blue-800 dark:text-sky-200 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-xl cursor-pointer"
                >
                  กำหนดกะ
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      const emp = detailEmp;
                      setDetailEmpId(null);
                      openPermissionsModal(emp);
                    }}
                    className="px-3.5 py-2 font-semibold text-indigo-800 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 rounded-xl cursor-pointer"
                  >
                    สิทธิ์เมนู
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const emp = detailEmp;
                    setDetailEmpId(null);
                    openEditModal(emp);
                  }}
                  className="px-4 py-2 font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl cursor-pointer"
                >
                  แก้ไขข้อมูล
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 1: Add / Edit Employee Profile */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="employee-modal-title"
        >
          <div className="glass-modal rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-blue-100/70 dark:border-slate-700/60 flex items-center justify-between sticky top-0 glass-panel z-10">
              <h3 id="employee-modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
                {editingOriginalId
                  ? `แก้ไขข้อมูลบุคลากร (${formData.prefix}${formData.firstName} · รหัส ${editingOriginalId})`
                  : 'เพิ่มข้อมูลบุคลากรใหม่'}
              </h3>
              <button
                type="button"
                onClick={() => setExitConfirmTarget('profile')}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editingOriginalId &&
              renderBatchTargetBar(
                profileBatchIds,
                profileActiveId,
                profileSavedMap,
                switchProfileTarget
              )}

            <form
              onSubmit={handleSubmitProfile}
              onChange={() => setProfileDirty(true)}
              className="p-6 space-y-4"
            >
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    รหัสสแกนนิ้ว (user_id) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingOriginalId)}
                    value={formData.user_id}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, user_id: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70 disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    คำนำหน้า
                  </label>
                  <select
                    value={formData.prefix}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, prefix: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  >
                    {PREFIX_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    รหัสพนักงาน (เลขบัตร/HR)
                  </label>
                  <input
                    type="text"
                    value={formData.employeeCode ?? ''}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, employeeCode: e.target.value }))
                    }
                    placeholder="เช่น 1549900605211"
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    ชื่อจริง <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.firstName}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, firstName: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    นามสกุล <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.lastName}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, lastName: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    แผนก / หน่วยงาน
                  </label>
                  <select
                    value={formData.department}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, department: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  >
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept.code} value={dept.fullLabel}>
                        {dept.fullLabel}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    ตำแหน่ง
                  </label>
                  <input
                    type="text"
                    value={formData.position}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, position: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    เบอร์โทรศัพท์
                  </label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, phone: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    อีเมล
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, email: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-blue-100/70 dark:border-slate-700/60">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Username เข้าระบบ
                  </label>
                  <input
                    type="text"
                    value={formData.username}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, username: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    รหัสผ่าน
                  </label>
                  <input
                    type="text"
                    value={formData.password}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, password: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    สถานะการทำงาน
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        status: e.target.value as EmployeeStatus,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  >
                    <option value="ปกติ">ปกติ</option>
                    <option value="ลาออก">ลาออก</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-blue-100/70 dark:border-slate-700/60 flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setProfileDirty(false);
                    setExitConfirmTarget(null);
                  }}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 glass-subtle rounded-xl cursor-pointer"
                >
                  ยกเลิก
                </button>
                {editingOriginalId && profileBatchIds.length > 1 && (
                  <button
                    type="button"
                    onClick={saveCurrentProfileOnly}
                    className="px-4 py-2 text-sm font-semibold text-blue-800 dark:text-sky-200 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 rounded-xl cursor-pointer"
                  >
                    บันทึกคนนี้ก่อน
                  </button>
                )}
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl shadow-sm cursor-pointer"
                >
                  {profileBatchIds.length > 1 ? 'ยืนยันการบันทึกทั้งหมด' : 'ยืนยันการบันทึก'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Admin Menu & Department Report Permissions */}
      {permTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-modal rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-blue-100/70 dark:border-slate-700/60 flex items-center justify-between sticky top-0 glass-panel z-10">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-blue-700 dark:text-sky-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  กำหนดสิทธิ์เมนู: {permTarget.prefix}
                  {permTarget.firstName} {permTarget.lastName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setExitConfirmTarget('perm')}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {renderBatchTargetBar(
              permBatchIds,
              permActiveId,
              permSavedMap,
              switchPermTarget
            )}

            <div className="p-6 space-y-5">
              {permBatchIds.length > 1 && (
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl glass-subtle text-xs">
                  <span className="text-slate-600 dark:text-slate-300">
                    ต้องการใช้สิทธิ์ที่ตั้งอยู่นี้กับทุกคนที่เลือก ({permBatchIds.length} คน) หรือไม่?
                  </span>
                  <button
                    type="button"
                    onClick={handleApplyPermToAllBatch}
                    className="px-2.5 py-1 font-semibold text-blue-700 dark:text-sky-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-lg cursor-pointer shrink-0"
                  >
                    คัดลอกให้ทุกคน
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  ระดับบทบาทในระบบ (Role)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPermRole('user')}
                    className={`py-2 px-3 text-xs font-semibold rounded-xl border cursor-pointer transition-all ${
                      permRole === 'user'
                        ? 'bg-gradient-to-r from-blue-700 to-sky-500 text-white border-transparent shadow-sm'
                        : 'glass-subtle text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    ผู้ใช้งานทั่วไป (User)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPermRole('admin')}
                    className={`py-2 px-3 text-xs font-semibold rounded-xl border cursor-pointer transition-all ${
                      permRole === 'admin'
                        ? 'bg-gradient-to-r from-indigo-700 to-blue-600 text-white border-transparent shadow-sm'
                        : 'glass-subtle text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    ผู้ดูแลระบบ (Admin)
                  </button>
                </div>
              </div>

              {permRole === 'admin' ? (
                <div className="p-3.5 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-900 dark:text-indigo-200">
                  บทบาท <strong>Admin</strong> สามารถเข้าถึงได้ทุกเมนูหลัก อนุมัติคำขอสมัครใหม่ และดูรายงานการเข้า-ออกงานของเจ้าหน้าที่ทุกคนในโรงพยาบาล
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      สิทธิ์การเข้าถึงเมนูหลักด้านซ้าย
                    </label>
                    <div className="space-y-2">
                      {ALL_MENU_LABELS.map((menu) => (
                        <label
                          key={menu.id}
                          className="flex items-center gap-2.5 p-2.5 rounded-xl glass-subtle hover:bg-white/80 dark:hover:bg-slate-800/80 cursor-pointer text-sm"
                        >
                          <input
                            type="checkbox"
                            checked={permState.allowedMenus.includes(menu.id)}
                            onChange={() => toggleMenuPermission(menu.id)}
                            className="accent-blue-600 w-4 h-4"
                          />
                          <span className="font-medium text-slate-800 dark:text-slate-100">
                            {menu.label}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 space-y-3">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={permState.canViewDepartmentReport}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setPermState((prev) => ({
                            ...prev,
                            canViewDepartmentReport: checked,
                            allowedDepartments: checked
                              ? prev.allowedDepartments && prev.allowedDepartments.length > 0
                                ? prev.allowedDepartments
                                : [permTarget.department]
                              : [],
                          }));
                        }}
                        className="accent-blue-600 w-4 h-4 mt-0.5"
                      />
                      <div>
                        <div className="text-xs font-bold text-blue-900 dark:text-sky-200">
                          อนุญาตให้ดูข้อมูลตามแผนกที่กำหนด
                        </div>
                        <div className="text-[11px] text-blue-800 dark:text-sky-300/80 mt-0.5">
                          ผู้ใช้นี้จะเห็นข้อมูลเฉพาะแผนกที่ติ๊กเลือกด้านล่างเท่านั้น หากไม่ได้ติ๊กเลือกจะดูได้เฉพาะตนเอง
                        </div>
                      </div>
                    </label>

                    {/* Department Multi-Select Drop Down List */}
                    <div className="relative pt-1" ref={deptPermDropdownRef}>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        แผนกที่อนุญาตให้ดูรายงาน (เลือกได้หลายแผนก)
                      </label>
                      <button
                        type="button"
                        disabled={!permState.canViewDepartmentReport}
                        onClick={() => setDeptPermDropdownOpen((v) => !v)}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/85 dark:bg-slate-900/75 text-left text-slate-800 dark:text-slate-100 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <span className="truncate">
                          {!permState.canViewDepartmentReport
                            ? `เฉพาะตนเอง (${permTarget.department})`
                            : (permState.allowedDepartments?.length ?? 0) === 0
                              ? 'ยังไม่ได้เลือกแผนก'
                              : (permState.allowedDepartments?.length ?? 0) === allDeptLabels.length
                                ? 'ทุกแผนก / รพ.ร้องกวาง (เลือกทั้งหมด)'
                                : (permState.allowedDepartments?.length ?? 0) === 1
                                  ? permState.allowedDepartments?.[0]
                                  : `เลือกแล้ว ${permState.allowedDepartments?.length ?? 0} แผนก`}
                        </span>
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>

                      {deptPermDropdownOpen && permState.canViewDepartmentReport && (
                        <div className="mt-1 glass-modal rounded-xl p-2 max-h-56 overflow-y-auto space-y-1">
                          <label className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-blue-50/80 dark:bg-slate-800/80 hover:bg-blue-100/70 dark:hover:bg-slate-700 cursor-pointer text-xs font-bold text-slate-900 dark:text-white border-b border-blue-100 dark:border-slate-700">
                            <input
                              type="checkbox"
                              checked={
                                (permState.allowedDepartments?.length ?? 0) ===
                                allDeptLabels.length
                              }
                              onChange={handleToggleAllPermDepts}
                              className="accent-blue-600 w-4 h-4"
                            />
                            <span>รพ.ร้องกวาง (เลือกทั้งหมด)</span>
                          </label>

                          {DEPARTMENTS.map((dept) => (
                            <label
                              key={dept.code}
                              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-blue-50/60 dark:hover:bg-slate-800 cursor-pointer text-xs text-slate-800 dark:text-slate-200"
                            >
                              <input
                                type="checkbox"
                                checked={(permState.allowedDepartments ?? []).includes(
                                  dept.fullLabel
                                )}
                                onChange={() => handleToggleSinglePermDept(dept.fullLabel)}
                                className="accent-blue-600 w-4 h-4"
                              />
                              <span className="truncate">{dept.fullLabel}</span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}

              <div className="pt-3 border-t border-blue-100/70 dark:border-slate-700/60 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDeptPermDropdownOpen(false);
                    setPermTarget(null);
                    setExitConfirmTarget(null);
                  }}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 glass-subtle rounded-xl cursor-pointer"
                >
                  ยกเลิก
                </button>
                {permBatchIds.length > 1 && (
                  <button
                    type="button"
                    onClick={handleSaveCurrentPermissionOnly}
                    className="px-4 py-2 text-sm font-semibold text-blue-800 dark:text-sky-200 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 rounded-xl cursor-pointer"
                  >
                    บันทึกคนนี้ก่อน
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSavePermissions}
                  className="px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl shadow-sm cursor-pointer"
                >
                  {permBatchIds.length > 1 ? 'ยืนยันการบันทึกทั้งหมด' : 'ยืนยันการบันทึก'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Assign Multiple Non-Overlapping Shift Date Ranges */}
      {shiftTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="glass-modal rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-blue-100/70 dark:border-slate-700/60 flex items-center justify-between sticky top-0 glass-panel z-10">
              <div className="flex items-center gap-2">
                <CalendarRange className="w-5 h-5 text-blue-700 dark:text-sky-400" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    กำหนดกะการทำงาน: {shiftTarget.prefix}
                    {shiftTarget.firstName} {shiftTarget.lastName}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {shiftTarget.department} · 1 คนสามารถมีได้หลายกะ แต่ช่วงวันที่ต้องไม่ทับซ้อนกัน
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExitConfirmTarget('shift')}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {renderBatchTargetBar(
              shiftBatchIds,
              shiftActiveId,
              shiftSavedMap,
              switchShiftTarget
            )}

            <div className="p-6 space-y-6">
              {/* Existing Assigned Shifts List with InteractiveTable */}
              <InteractiveTable
                title={`รายการแผนงาน / กะที่กำหนดไว้ (${shiftDraftAssignments.length} ช่วง)`}
                rows={shiftDraftAssignments}
                getRowId={(sa) => sa.id}
                columns={shiftAssignmentColumns}
                selectedIds={selectedShiftAssignIds}
                onSelectionChange={setSelectedShiftAssignIds}
                maxBodyHeightClass="max-h-[260px]"
                actions={[
                  {
                    id: 'delete-selected-shifts',
                    label:
                      selectedShiftAssignIds.length > 0
                        ? `ลบช่วงกะที่เลือก (${selectedShiftAssignIds.length})`
                        : 'ลบช่วงกะที่เลือก',
                    icon: <Trash2 className="w-3.5 h-3.5" />,
                    variant: 'danger',
                    requiresSelection: true,
                    onClick: handleDeleteSelectedShiftAssignments,
                  },
                ]}
                emptyState="ยังไม่มีการกำหนดช่วงวันที่ของกะการทำงานสำหรับเจ้าหน้าที่รายนี้"
              />

              {/* Add New Non-Overlapping Shift Range Form */}
              <form
                onSubmit={handleAddShiftAssignment}
                className="p-4 glass-subtle rounded-2xl space-y-4"
              >
                <div className="text-xs font-bold text-slate-800 dark:text-white">
                  + เพิ่มช่วงกะการทำงานใหม่ (ตรวจสอบวันทับซ้อนอัตโนมัติ)
                </div>

                {shiftAssignError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-start gap-2 text-xs text-rose-800 dark:text-rose-300">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{shiftAssignError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      เลือกกะการทำงาน
                    </label>
                    <select
                      value={newShiftId}
                      onChange={(e) => setNewShiftId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                    >
                      {shifts.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({formatTimeHHMM(s.startTime)}–{formatTimeHHMM(s.endTime)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      ตั้งแต่วันที่ ({formatDateDDMMYYYY(newStartDate)})
                    </label>
                    <input
                      type="date"
                      required
                      value={newStartDate}
                      onChange={(e) => setNewStartDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      ถึงวันที่ ({formatDateDDMMYYYY(newEndDate)})
                    </label>
                    <input
                      type="date"
                      required
                      value={newEndDate}
                      onChange={(e) => setNewEndDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-tabular border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newIsTemp}
                      onChange={(e) => setNewIsTemp(e.target.checked)}
                      className="accent-blue-600 w-4 h-4"
                    />
                    <span>กำหนดเป็นกะชั่วคราว (สลับเวร)</span>
                  </label>

                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>เพิ่มช่วงกะการทำงาน</span>
                  </button>
                </div>
              </form>

              <div className="pt-4 border-t border-blue-100/70 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {shiftDirty ? (
                    <span className="font-semibold text-amber-700 dark:text-amber-400">
                      * มีการปรับแก้ช่วงกะการทำงานที่ยังไม่ได้ยืนยันการบันทึก
                    </span>
                  ) : (
                    <span>ตรวจสอบรายการกะการทำงานด้านบนแล้วกดยืนยันการบันทึก</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShiftTarget(null);
                      setShiftDirty(false);
                      setExitConfirmTarget(null);
                    }}
                    className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 glass-subtle rounded-xl cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  {shiftBatchIds.length > 1 && (
                    <button
                      type="button"
                      onClick={handleSaveCurrentShiftOnly}
                      className="px-4 py-2 text-sm font-semibold text-blue-800 dark:text-sky-200 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 rounded-xl cursor-pointer"
                    >
                      บันทึกคนนี้ก่อน
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveShiftAssignments}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl shadow-sm cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{shiftBatchIds.length > 1 ? 'ยืนยันการบันทึกทั้งหมด' : 'ยืนยันการบันทึก'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Ask-before-exit Confirmation Dialog when clicking X */}
      {exitConfirmTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="exit-confirm-title"
        >
          <div className="glass-modal rounded-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 id="exit-confirm-title" className="text-base font-bold text-slate-900 dark:text-white">
                  ยืนยันการออกจากหน้าต่างนี้หรือไม่?
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {(exitConfirmTarget === 'shift' && shiftDirty) ||
                  (exitConfirmTarget === 'profile' && profileDirty) ||
                  (exitConfirmTarget === 'perm' &&
                    permTarget !== null &&
                    (permRole !== permTarget.role ||
                      permState.canViewDepartmentReport !==
                        permTarget.permissions.canViewDepartmentReport ||
                      permState.allowedMenus.join(',') !==
                        permTarget.permissions.allowedMenus.join(',') ||
                      (permState.allowedDepartments ?? []).join(',') !==
                        (permTarget.permissions.allowedDepartments &&
                        permTarget.permissions.allowedDepartments.length > 0
                          ? permTarget.permissions.allowedDepartments
                          : allDeptLabels
                        ).join(',')))
                    ? 'คุณมีการแก้ไขข้อมูลที่ยังไม่ได้กดยืนยันการบันทึก หากออกตอนนี้ข้อมูลที่แก้ไขจะไม่ถูกบันทึก'
                    : 'คุณต้องการปิดหน้าต่างนี้และกลับไปยังหน้าหลักหรือไม่?'}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-blue-100/70 dark:border-slate-700/60 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setExitConfirmTarget(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 glass-subtle rounded-xl cursor-pointer"
              >
                กลับไปแก้ไข
              </button>
              <button
                type="button"
                onClick={() => {
                  if (exitConfirmTarget === 'shift') {
                    setShiftTarget(null);
                    setShiftDirty(false);
                  } else if (exitConfirmTarget === 'perm') {
                    setPermTarget(null);
                  } else if (exitConfirmTarget === 'profile') {
                    setModalOpen(false);
                    setProfileDirty(false);
                  }
                  setExitConfirmTarget(null);
                }}
                className="px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 rounded-xl cursor-pointer"
              >
                ออกโดยไม่บันทึก
              </button>
              <button
                type="button"
                onClick={() => {
                  if (exitConfirmTarget === 'shift') {
                    handleSaveShiftAssignments();
                  } else if (exitConfirmTarget === 'perm') {
                    handleSavePermissions();
                    setExitConfirmTarget(null);
                  } else if (exitConfirmTarget === 'profile') {
                    const ok = saveProfileChanges();
                    if (!ok) setExitConfirmTarget(null);
                  }
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl cursor-pointer"
              >
                ยืนยันการบันทึกและออก
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
