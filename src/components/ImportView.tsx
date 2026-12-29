import { useMemo, useRef, useState, ChangeEvent } from 'react';
import {
  Download,
  Upload,
  FileSpreadsheet,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { Employee, ImportMapping, RawImportRow } from '../types/attendance';
import {
  DEPARTMENTS,
  PREFIX_OPTIONS,
  SAMPLE_IMPORT_HEADERS,
  SAMPLE_IMPORT_ROWS,
} from '../data/mockData';
import { InteractiveTable, InteractiveTableColumn, TableActionItem } from './InteractiveTable';

interface ImportViewProps {
  existingEmployees: Employee[];
  onUpsertEmployees: (records: Employee[]) => { inserted: number; updated: number };
  onGoToEmployees: () => void;
  onNotify: (message: string) => void;
}

function parseThaiFullName(raw: string): {
  prefix: string;
  firstName: string;
  lastName: string;
} {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { prefix: 'นาย', firstName: 'ไม่ระบุ', lastName: '-' };
  }

  let prefix = '';
  let rest = cleaned;

  const sortedPrefixes = [...PREFIX_OPTIONS].sort((a, b) => b.length - a.length);
  for (const p of sortedPrefixes) {
    if (cleaned.startsWith(p)) {
      prefix = p;
      rest = cleaned.slice(p.length).trim();
      break;
    }
  }

  const parts = rest.split(' ').filter(Boolean);
  if (parts.length >= 2) {
    return {
      prefix: prefix || 'คุณ',
      firstName: parts[0],
      lastName: parts.slice(1).join(' '),
    };
  }
  return {
    prefix: prefix || 'คุณ',
    firstName: parts[0] || cleaned,
    lastName: '-',
  };
}

function normalizeDepartment(rawDept: string): {
  deptCode: string;
  fullDepartment: string;
} {
  const trimmed = rawDept.trim();
  if (!trimmed) {
    return {
      deptCode: DEPARTMENTS[0].code,
      fullDepartment: DEPARTMENTS[0].fullLabel,
    };
  }

  const underscoreIdx = trimmed.indexOf('_');
  const extractedCode =
    underscoreIdx > 0 ? trimmed.slice(0, underscoreIdx).trim().toUpperCase() : '';

  const matchedByCode = DEPARTMENTS.find(
    (d) =>
      d.code === extractedCode ||
      trimmed.toUpperCase().startsWith(d.code) ||
      trimmed.includes(d.name)
  );

  if (matchedByCode) {
    return {
      deptCode: matchedByCode.code,
      fullDepartment: matchedByCode.fullLabel,
    };
  }

  return {
    deptCode: extractedCode || 'EXT',
    fullDepartment: trimmed,
  };
}

function parseCsvText(text: string): { headers: string[]; rows: RawImportRow[] } {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return { headers: [], rows: [] };

  const splitLine = (line: string) =>
    line
      .split(',')
      .map((cell) => cell.trim().replace(/^"|"$/g, ''));

  const headers = splitLine(lines[0]);
  const rows: RawImportRow[] = lines.slice(1).map((line) => {
    const cells = splitLine(line);
    const obj: RawImportRow = {};
    headers.forEach((h, idx) => {
      obj[h] = cells[idx] ?? '';
    });
    return obj;
  });

  return { headers, rows };
}

export function ImportView({
  existingEmployees,
  onUpsertEmployees,
  onGoToEmployees,
  onNotify,
}: ImportViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fileName, setFileName] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<RawImportRow[]>([]);
  const [selectedImportRowIds, setSelectedImportRowIds] = useState<string[]>([]);
  const [importResult, setImportResult] = useState<{
    inserted: number;
    updated: number;
  } | null>(null);
  const [detailRowKey, setDetailRowKey] = useState<string | null>(null);

  const [mapping, setMapping] = useState<ImportMapping>({
    userIdCol: '',
    nameMode: 'combined',
    fullNameCol: '',
    prefixCol: '',
    firstNameCol: '',
    lastNameCol: '',
    departmentCol: '',
    positionCol: '',
    phoneCol: '',
  });

  const existingIds = useMemo(
    () => new Set(existingEmployees.map((e) => e.user_id)),
    [existingEmployees]
  );

  const autoDetectMapping = (cols: string[]): ImportMapping => {
    const findCol = (keywords: string[]) =>
      cols.find((c) => keywords.some((k) => c.toLowerCase().includes(k))) ?? cols[0] ?? '';

    const hasSeparateName =
      cols.some((c) => c.includes('ชื่อจริง') || c.toLowerCase().includes('firstname')) &&
      cols.some((c) => c.includes('นามสกุล') || c.toLowerCase().includes('lastname'));

    return {
      userIdCol: findCol(['รหัส', 'user_id', 'id']),
      nameMode: hasSeparateName ? 'separate' : 'combined',
      fullNameCol: findCol(['ชื่อ-นามสกุล', 'ชื่อ-สกุล', 'ชื่อ', 'fullname', 'name']),
      prefixCol: findCol(['คำนำหน้า', 'prefix']),
      firstNameCol: findCol(['ชื่อจริง', 'ชื่อ', 'firstname']),
      lastNameCol: findCol(['นามสกุล', 'สกุล', 'lastname']),
      departmentCol: findCol(['หน่วยงาน', 'แผนก', 'department', 'dept']),
      positionCol: findCol(['ตำแหน่ง', 'position']),
      phoneCol: findCol(['เบอร์', 'โทร', 'phone', 'tel']),
    };
  };

  const handleLoadSample = () => {
    setFileName('rongkwang_staff_sample_2026.xlsx (จำลอง)');
    setHeaders(SAMPLE_IMPORT_HEADERS);
    setRawRows(SAMPLE_IMPORT_ROWS);
    setSelectedImportRowIds(SAMPLE_IMPORT_ROWS.map((_, idx) => `row-${idx}`));
    setMapping(autoDetectMapping(SAMPLE_IMPORT_HEADERS));
    setImportResult(null);
    onNotify('โหลดไฟล์ตัวอย่างเรียบร้อย กรุณาตรวจสอบการจับคู่คอลัมน์');
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.name.endsWith('.csv') || file.name.endsWith('.txt')) {
      const reader = new FileReader();
      reader.onload = () => {
        const parsed = parseCsvText(String(reader.result ?? ''));
        if (parsed.headers.length === 0) {
          onNotify('ไฟล์ CSV ไม่มีข้อมูล หรือรูปแบบคอลัมน์ไม่ถูกต้อง');
          return;
        }
        setFileName(file.name);
        setHeaders(parsed.headers);
        setRawRows(parsed.rows);
        setSelectedImportRowIds(parsed.rows.map((_, idx) => `row-${idx}`));
        setMapping(autoDetectMapping(parsed.headers));
        setImportResult(null);
        onNotify(`อ่านไฟล์ ${file.name} (${parsed.rows.length} แถว) สำเร็จ`);
      };
      reader.readAsText(file, 'utf-8');
    } else {
      setFileName(file.name);
      setHeaders(SAMPLE_IMPORT_HEADERS);
      setRawRows(SAMPLE_IMPORT_ROWS);
      setSelectedImportRowIds(SAMPLE_IMPORT_ROWS.map((_, idx) => `row-${idx}`));
      setMapping(autoDetectMapping(SAMPLE_IMPORT_HEADERS));
      setImportResult(null);
      onNotify(`โหลดไฟล์ ${file.name} สำเร็จ พร้อมจับคู่คอลัมน์อัตโนมัติ`);
    }
  };

  const handleDownloadTemplate = (format: 'csv' | 'xlsx') => {
    const csvHeader = 'รหัสสแกนนิ้ว,คำนำหน้า-ชื่อ-นามสกุล,แผนก,ตำแหน่ง,เบอร์โทร';
    const sample1 = '1021,"พว.ศิริกัญญา มณีรัตนโชติ","U03_งานอุบัติเหตุฉุกเฉิน","พยาบาลวิชาชีพชำนาญการ","089-551-2401"';
    const sample2 = '1022,"นพ.ภูวดล ธนากรพิทักษ์","R02_องค์กรแพทย์","นายแพทย์ปฏิบัติการ","081-940-3321"';
    const content = '\uFEFF' + [csvHeader, sample1, sample2].join('\n');

    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download =
      format === 'csv'
        ? 'template_rongkwang_employees.csv'
        : 'template_rongkwang_employees_excel.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    onNotify(`ดาวน์โหลดไฟล์ Template มาตรฐาน (.${format}) สำเร็จ`);
  };

  const transformedRows = useMemo(() => {
    return rawRows.map((row, idx) => {
      const userId = (row[mapping.userIdCol] ?? '').trim();
      const parsedName =
        mapping.nameMode === 'combined'
          ? parseThaiFullName(row[mapping.fullNameCol] ?? '')
          : {
              prefix: (row[mapping.prefixCol] ?? 'คุณ').trim(),
              firstName: (row[mapping.firstNameCol] ?? '').trim(),
              lastName: (row[mapping.lastNameCol] ?? '').trim(),
            };

      const deptInfo = normalizeDepartment(row[mapping.departmentCol] ?? '');
      const position = (row[mapping.positionCol] ?? 'เจ้าหน้าที่').trim();
      const phone = (row[mapping.phoneCol] ?? '-').trim();

      const employee: Employee = {
        user_id: userId,
        prefix: parsedName.prefix,
        firstName: parsedName.firstName,
        lastName: parsedName.lastName,
        department: deptInfo.fullDepartment,
        position,
        phone,
        email: `${userId}@rongkwang.go.th`,
        username: userId,
        password: '1234',
        role: 'user',
        approvalStatus: 'approved',
        status: 'ปกติ',
        permissions: {
          allowedMenus: ['reports'],
          canViewDepartmentReport: false,
        },
        shiftAssignments: [
          {
            id: `sa-${userId}-import`,
            shiftId: 'shift-normal',
            startDate: '2026-01-01',
            endDate: '2026-12-31',
          },
        ],
      };

      return {
        rowKey: `row-${idx}`,
        employee,
        deptCode: deptInfo.deptCode,
        isUpdate: existingIds.has(userId),
      };
    });
  }, [rawRows, mapping, existingIds]);

  type TransformedRow = (typeof transformedRows)[number];

  const handleConfirmUpsert = () => {
    const selectedSet = new Set(selectedImportRowIds);
    const sourceRows =
      selectedImportRowIds.length > 0
        ? transformedRows.filter((r) => selectedSet.has(r.rowKey))
        : transformedRows;

    const validEmployees = sourceRows
      .map((r) => r.employee)
      .filter((e) => e.user_id !== '' && e.firstName !== '');
    if (validEmployees.length === 0) return;

    const summary = onUpsertEmployees(validEmployees);
    setImportResult(summary);
    onNotify(
      `นำเข้าข้อมูลสำเร็จ: เพิ่มใหม่ ${summary.inserted} รายการ, อัปเดต ${summary.updated} รายการ`
    );
  };

  const handleResetWizard = () => {
    setFileName(null);
    setHeaders([]);
    setRawRows([]);
    setSelectedImportRowIds([]);
    setImportResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const importColumns: InteractiveTableColumn<TransformedRow>[] = useMemo(
    () => [
      {
        key: 'user_id',
        label: 'รหัสสแกนนิ้ว',
        sticky: true,
        render: (item) => (
          <span className="font-mono-tabular font-semibold text-blue-800 dark:text-sky-300">
            {item.employee.user_id || '—'}
          </span>
        ),
      },
      {
        key: 'prefix',
        label: 'คำนำหน้า',
        sticky: true,
        render: (item) => (
          <span className="text-slate-700 dark:text-slate-300">{item.employee.prefix}</span>
        ),
      },
      {
        key: 'firstName',
        label: 'ชื่อจริง',
        sticky: true,
        render: (item) => (
          <span className="font-semibold text-slate-900 dark:text-white">
            {item.employee.firstName}
          </span>
        ),
      },
      {
        key: 'lastName',
        label: 'นามสกุล',
        sticky: true,
        render: (item) => (
          <span className="font-semibold text-slate-900 dark:text-white">
            {item.employee.lastName}
          </span>
        ),
      },
      {
        key: 'deptCode',
        label: 'รหัสแผนก',
        render: (item) => (
          <span className="font-mono-tabular font-semibold text-blue-700 dark:text-sky-400">
            {item.deptCode}
          </span>
        ),
      },
      {
        key: 'department',
        label: 'แผนกเต็ม',
        render: (item) => (
          <span className="text-slate-700 dark:text-slate-300">
            {item.employee.department}
          </span>
        ),
      },
      {
        key: 'position',
        label: 'ตำแหน่ง',
        render: (item) => (
          <span className="text-slate-600 dark:text-slate-300">{item.employee.position}</span>
        ),
      },
      {
        key: 'phone',
        label: 'เบอร์โทร',
        render: (item) => (
          <span className="font-mono-tabular text-slate-600 dark:text-slate-400">
            {item.employee.phone}
          </span>
        ),
      },
      {
        key: 'actionType',
        label: 'การดำเนินการ',
        render: (item) =>
          item.isUpdate ? (
            <span className="font-semibold text-amber-700 dark:text-amber-400">
              อัปเดตข้อมูลเดิม
            </span>
          ) : (
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              เพิ่มบุคลากรใหม่
            </span>
          ),
      },
    ],
    []
  );

  const importTableActions: TableActionItem[] = [
    {
      id: 'confirm-upsert',
      label:
        selectedImportRowIds.length > 0
          ? `ยืนยันนำเข้าที่เลือก (${selectedImportRowIds.length})`
          : `ยืนยันนำเข้าทั้งหมด (${transformedRows.length})`,
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
      variant: 'primary',
      disabled: transformedRows.length === 0,
      onClick: handleConfirmUpsert,
    },
    {
      id: 'reset-import',
      label: 'เลือกไฟล์ใหม่',
      icon: <RotateCcw className="w-3.5 h-3.5" />,
      variant: 'secondary',
      onClick: handleResetWizard,
    },
  ];

  const detailRow = useMemo(
    () => transformedRows.find((r) => r.rowKey === detailRowKey) ?? null,
    [transformedRows, detailRowKey]
  );

  return (
    <div className="space-y-6">
      {/* Header + Template Download */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            นำเข้าข้อมูลบุคลากรจากไฟล์ (Custom Template Import)
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            รองรับไฟล์ CSV / Excel พร้อมระบบจับคู่คอลัมน์ แปลงรหัสแผนก และแยกคำนำหน้า-ชื่อ-นามสกุลอัตโนมัติ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleDownloadTemplate('csv')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-blue-800 dark:text-sky-200 bg-blue-50/90 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>ดาวน์โหลดไฟล์ Template มาตรฐาน (.csv / .xlsx)</span>
          </button>
        </div>
      </div>

      {/* Import Complete Banner */}
      {importResult && (
        <div className="p-4 sm:p-5 glass-panel border-emerald-300/70 bg-emerald-50/75 dark:bg-emerald-950/40 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                นำเข้าข้อมูล (Upsert) เข้าสู่ฐานข้อมูลสำเร็จแล้ว
              </h3>
              <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-1 tabular-nums">
                เพิ่มบุคลากรใหม่ {importResult.inserted} คน · อัปเดตข้อมูลบุคลากรเดิม{' '}
                {importResult.updated} คน
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToEmployees}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-700 hover:to-teal-600 rounded-xl cursor-pointer"
            >
              <span>ดูรายชื่อบุคลากร</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetWizard}
              className="px-3.5 py-2 text-xs font-medium text-emerald-900 dark:text-emerald-200 glass-subtle rounded-xl cursor-pointer"
            >
              นำเข้าไฟล์อื่น
            </button>
          </div>
        </div>
      )}

      {/* Step 1: Upload Box (Shown when no file loaded) */}
      {!fileName ? (
        <section className="glass-panel rounded-2xl p-8 sm:p-12 text-center">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.txt"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="max-w-lg mx-auto space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-700 to-sky-500 text-white flex items-center justify-center mx-auto shadow-md shadow-blue-600/20">
              <FileSpreadsheet className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                อัปโหลดไฟล์รายชื่อบุคลากร (.csv หรือ .xlsx)
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                เลือกไฟล์จากเครื่องของคุณ หรือกดปุ่มทดสอบไฟล์ตัวอย่างเพื่อดูการทำงานของระบบจับคู่คอลัมน์และการแปลงข้อมูลอัตโนมัติ
              </p>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl shadow-sm transition-all cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>เลือกไฟล์จากเครื่อง</span>
              </button>

              <button
                type="button"
                onClick={handleLoadSample}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 glass-subtle hover:bg-white/80 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>ทดสอบไฟล์ตัวอย่าง</span>
              </button>
            </div>
          </div>
        </section>
      ) : (
        /* Step 2: Column Mapping & Interactive Live Preview */
        <div className="space-y-6">
          <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-700 to-sky-500 text-white flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {fileName}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  พบทั้งหมด {rawRows.length} แถว · {headers.length} คอลัมน์
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleResetWizard}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 glass-subtle hover:bg-white/80 dark:hover:bg-slate-800 rounded-xl cursor-pointer self-start sm:self-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>เลือกไฟล์ใหม่</span>
            </button>
          </div>

          <section className="glass-panel rounded-2xl p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-blue-100/70 dark:border-slate-700/60">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  ขั้นตอนจับคู่คอลัมน์ (Column Mapping)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  เลือกหัวตารางจากไฟล์ของคุณให้ตรงกับฟิลด์ในระบบฐานข้อมูลบุคลากร
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 glass-subtle rounded-xl self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() =>
                    setMapping((prev) => ({ ...prev, nameMode: 'combined' }))
                  }
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                    mapping.nameMode === 'combined'
                      ? 'bg-gradient-to-r from-blue-700 to-sky-500 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  รวมชื่อ-สกุล (แยกอัตโนมัติ)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setMapping((prev) => ({ ...prev, nameMode: 'separate' }))
                  }
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                    mapping.nameMode === 'separate'
                      ? 'bg-gradient-to-r from-blue-700 to-sky-500 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  แยกคอลัมน์ชื่อ / นามสกุล
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  รหัสสแกนนิ้ว (user_id)
                </label>
                <select
                  value={mapping.userIdCol}
                  onChange={(e) =>
                    setMapping((prev) => ({ ...prev, userIdCol: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                >
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      คอลัมน์: {h}
                    </option>
                  ))}
                </select>
              </div>

              {mapping.nameMode === 'combined' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    ชื่อ-สกุลเต็ม (แยกคำนำหน้า/ชื่อ/สกุลอัตโนมัติ)
                  </label>
                  <select
                    value={mapping.fullNameCol}
                    onChange={(e) =>
                      setMapping((prev) => ({ ...prev, fullNameCol: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                  >
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        คอลัมน์: {h}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      ชื่อจริง
                    </label>
                    <select
                      value={mapping.firstNameCol}
                      onChange={(e) =>
                        setMapping((prev) => ({ ...prev, firstNameCol: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                    >
                      {headers.map((h) => (
                        <option key={h} value={h}>
                          คอลัมน์: {h}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      นามสกุล
                    </label>
                    <select
                      value={mapping.lastNameCol}
                      onChange={(e) =>
                        setMapping((prev) => ({ ...prev, lastNameCol: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                    >
                      {headers.map((h) => (
                        <option key={h} value={h}>
                          คอลัมน์: {h}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  แผนก (แปลงรหัสแผนกอัตโนมัติ)
                </label>
                <select
                  value={mapping.departmentCol}
                  onChange={(e) =>
                    setMapping((prev) => ({ ...prev, departmentCol: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                >
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      คอลัมน์: {h}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  ตำแหน่ง
                </label>
                <select
                  value={mapping.positionCol}
                  onChange={(e) =>
                    setMapping((prev) => ({ ...prev, positionCol: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                >
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      คอลัมน์: {h}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  เบอร์โทร
                </label>
                <select
                  value={mapping.phoneCol}
                  onChange={(e) =>
                    setMapping((prev) => ({ ...prev, phoneCol: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-blue-200/80 dark:border-slate-700 rounded-xl bg-white/80 dark:bg-slate-900/70"
                >
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      คอลัมน์: {h}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Interactive Auto-Transformed Preview Table */}
          <InteractiveTable
            title={`ผลลัพธ์หลังแปลงข้อมูลอัตโนมัติ (${transformedRows.length} รายการ)`}
            subtitle="ระบบแยกคำนำหน้า-ชื่อ-สกุล และสกัดรหัสแผนกเรียบร้อยแล้ว · ดับเบิลคลิกแถวเพื่อดูรายละเอียด"
            rows={transformedRows}
            getRowId={(item) => item.rowKey}
            columns={importColumns}
            selectedIds={selectedImportRowIds}
            onSelectionChange={setSelectedImportRowIds}
            onRowDoubleClick={(item) => setDetailRowKey(item.rowKey)}
            actions={importTableActions}
            emptyState="ไม่พบข้อมูลที่แปลงได้"
          />
        </div>
      )}

      {/* Row Double-Click Detail Popup */}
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
                    {detailRow.employee.prefix}
                    {detailRow.employee.firstName} {detailRow.employee.lastName}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    รหัส {detailRow.employee.user_id} · {detailRow.deptCode}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailRowKey(null)}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 p-4 rounded-xl glass-subtle">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">แผนก</span>
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                    {detailRow.employee.department}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">ตำแหน่ง</span>
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                    {detailRow.employee.position}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">เบอร์โทร</span>
                  <div className="font-mono-tabular font-semibold text-slate-900 dark:text-white mt-0.5">
                    {detailRow.employee.phone}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">การดำเนินการ</span>
                  <div className="font-semibold mt-0.5">
                    {detailRow.isUpdate ? (
                      <span className="text-amber-700 dark:text-amber-400">
                        อัปเดตข้อมูลเดิม
                      </span>
                    ) : (
                      <span className="text-emerald-700 dark:text-emerald-400">
                        เพิ่มบุคลากรใหม่
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-blue-100/70 dark:border-slate-700/60 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedImportRowIds((prev) =>
                      prev.includes(detailRow.rowKey)
                        ? prev.filter((id) => id !== detailRow.rowKey)
                        : [...prev, detailRow.rowKey]
                    );
                    setDetailRowKey(null);
                  }}
                  className="px-3.5 py-2 font-semibold text-slate-700 dark:text-slate-200 glass-subtle rounded-xl cursor-pointer"
                >
                  {selectedImportRowIds.includes(detailRow.rowKey)
                    ? 'ยกเลิกการติ๊กเลือก'
                    : 'ติ๊กเลือกรายการนี้'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const summary = onUpsertEmployees([detailRow.employee]);
                    setImportResult(summary);
                    onNotify(
                      `นำเข้าข้อมูล ${detailRow.employee.prefix}${detailRow.employee.firstName} สำเร็จ`
                    );
                    setDetailRowKey(null);
                  }}
                  className="px-4 py-2 font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl cursor-pointer"
                >
                  นำเข้าข้อมูลคนนี้ทันที
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
