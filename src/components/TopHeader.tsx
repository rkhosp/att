import { forwardRef, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Clock, Droplets, Moon, Sun, X } from 'lucide-react';
import { AttendanceMode, Employee, ScannerDevice } from '../types/attendance';
import { MAX_SYSTEM_FONT_PX, MIN_SYSTEM_FONT_PX } from '../utils/deviceFont';

interface TopHeaderProps {
  mode: AttendanceMode;
  onModeChange: (mode: AttendanceMode) => void;
  devices: ScannerDevice[];
  currentUser: Employee;
  desktopSidebarOpen: boolean;
  onToggleSidebar: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  systemFontPx: number;
  defaultSystemFontPx: number;
  onChangeSystemFontPx: (nextPx: number) => void;
  onResetSystemFontPx: () => void;
  glassTransparency: number;
  onChangeGlassTransparency: (nextPct: number) => void;
}

const THAI_DAYS_FULL = [
  'วันอาทิตย์',
  'วันจันทร์',
  'วันอังคาร',
  'วันพุธ',
  'วันพฤหัสบดี',
  'วันศุกร์',
  'วันเสาร์',
];

const THAI_MONTHS_FULL = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

function LiveAnalogClock({
  date,
  sizeClass = 'w-7 h-7',
  showNumerals = false,
  variant = 'dark',
}: {
  date: Date;
  sizeClass?: string;
  showNumerals?: boolean;
  variant?: 'dark' | 'light';
}) {
  const seconds = date.getSeconds();
  const minutes = date.getMinutes();
  const hours = date.getHours();

  const secDeg = seconds * 6;
  const minDeg = minutes * 6 + seconds * 0.1;
  const hourDeg = (hours % 12) * 30 + minutes * 0.5;

  const strokeMain = variant === 'dark' ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.85)';
  const strokeDial = variant === 'dark' ? 'rgba(255,255,255,0.88)' : 'rgba(30,64,175,0.5)';
  const fillDial = variant === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.92)';
  const minuteColor = variant === 'dark' ? '#e0f2fe' : '#1d4ed8';
  const secondColor = variant === 'dark' ? '#fde047' : '#dc2626';

  return (
    <svg viewBox="0 0 100 100" className={sizeClass} aria-hidden="true">
      {/* Outer Dial Ring */}
      <circle
        cx="50"
        cy="50"
        r="44"
        fill={fillDial}
        stroke={strokeDial}
        strokeWidth={showNumerals ? '3' : '4'}
      />
      {showNumerals && (
        <circle
          cx="50"
          cy="50"
          r="39.5"
          fill="none"
          stroke={variant === 'dark' ? 'rgba(255,255,255,0.22)' : 'rgba(59,130,246,0.18)'}
          strokeWidth="1"
        />
      )}
      {/* 12 Hour Tick Marks */}
      {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
        <line
          key={deg}
          x1="50"
          y1={deg % 90 === 0 ? '10.5' : '12.5'}
          x2="50"
          y2={deg % 90 === 0 ? '17' : '16'}
          stroke={strokeMain}
          strokeWidth={deg % 90 === 0 ? '3.2' : '2'}
          strokeLinecap="round"
          transform={`rotate(${deg} 50 50)`}
        />
      ))}
      {/* Optional Numerals for Large Popup */}
      {showNumerals && (
        <g
          fill={variant === 'dark' ? '#ffffff' : '#0f172a'}
          fontSize="9.5"
          fontWeight="700"
          textAnchor="middle"
          dominantBaseline="central"
        >
          <text x="50" y="23.5">12</text>
          <text x="76.5" y="50">3</text>
          <text x="50" y="76.5">6</text>
          <text x="23.5" y="50">9</text>
        </g>
      )}
      {/* Hour Hand */}
      <line
        x1="50"
        y1="52"
        x2="50"
        y2="27"
        stroke={strokeMain}
        strokeWidth={showNumerals ? '4.5' : '5.5'}
        strokeLinecap="round"
        transform={`rotate(${hourDeg} 50 50)`}
      />
      {/* Minute Hand */}
      <line
        x1="50"
        y1="53"
        x2="50"
        y2="18.5"
        stroke={minuteColor}
        strokeWidth={showNumerals ? '3.2' : '4.2'}
        strokeLinecap="round"
        transform={`rotate(${minDeg} 50 50)`}
      />
      {/* Second Hand */}
      <line
        x1="50"
        y1="59"
        x2="50"
        y2="15"
        stroke={secondColor}
        strokeWidth={showNumerals ? '1.8' : '2.4'}
        strokeLinecap="round"
        transform={`rotate(${secDeg} 50 50)`}
      />
      {/* Center Cap */}
      <circle cx="50" cy="50" r={showNumerals ? '3.8' : '4.4'} fill={secondColor} />
    </svg>
  );
}

const NIGHT_STARS = [
  { left: '8%', top: '34%', size: 3, delay: '0s' },
  { left: '19%', top: '58%', size: 2.5, delay: '0.6s' },
  { left: '31%', top: '28%', size: 3, delay: '1.2s' },
  { left: '44%', top: '62%', size: 2, delay: '0.4s' },
  { left: '56%', top: '24%', size: 3, delay: '1.7s' },
  { left: '67%', top: '52%', size: 2.5, delay: '0.9s' },
  { left: '78%', top: '26%', size: 3, delay: '1.4s' },
  { left: '88%', top: '64%', size: 2, delay: '0.3s' },
  { left: '94%', top: '30%', size: 2.5, delay: '1.9s' },
];

export const TopHeader = forwardRef<HTMLElement, TopHeaderProps>(function TopHeader(
  {
    mode,
    onModeChange,
    devices,
    currentUser,
    desktopSidebarOpen,
    onToggleSidebar,
    theme,
    onToggleTheme,
    systemFontPx,
    defaultSystemFontPx,
    onChangeSystemFontPx,
    onResetSystemFontPx,
    glassTransparency,
    onChangeGlassTransparency,
  },
  ref
) {
  const isAdmin = currentUser.role === 'admin';
  const morningDevices = devices.filter((d) => d.inMorning);
  const alltimeDevices = devices.filter((d) => d.inAlltime);

  const morningShortNames =
    morningDevices.length > 0
      ? morningDevices.map((d) => d.shortLabel).join(', ')
      : 'ยังไม่ได้เลือกเครื่อง';

  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const [clockModalOpen, setClockModalOpen] = useState(false);
  useEffect(() => {
    if (!clockModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setClockModalOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [clockModalOpen]);

  const [glassMenuOpen, setGlassMenuOpen] = useState(false);
  const glassMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (glassMenuRef.current && !glassMenuRef.current.contains(e.target as Node)) {
        setGlassMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const timeHHMM = `${hh}:${mm}`;
  const timeHHMMSS = `${hh}:${mm}:${ss}`;
  const buddhistYear = now.getFullYear() + 543;
  const fullThaiDate = `${THAI_DAYS_FULL[now.getDay()]}ที่ ${now.getDate()} ${
    THAI_MONTHS_FULL[now.getMonth()]
  } พ.ศ. ${buddhistYear} (${now.getFullYear()})`;

  return (
    <header
      ref={ref}
      className="sticky top-0 z-40 glass-panel border-x-0 border-t-0"
    >
      {/* DEDICATED TOPMOST ANIMATED GRAPHIC STRIP (clear sky / sunset & night scene) */}
      <div
        className={`relative h-6 sm:h-7 w-full overflow-hidden pointer-events-none select-none border-b ${
          mode === 'morning'
            ? 'border-sky-300/60 dark:border-sky-700/60 bg-gradient-to-r from-sky-400 via-blue-300 to-amber-200 dark:from-sky-900 dark:via-blue-800 dark:to-amber-700/70 animate-ribbon-sky'
            : 'border-indigo-400/40 dark:border-indigo-800/70 bg-gradient-to-r from-amber-500/80 via-indigo-900 to-slate-950 animate-ribbon-sky'
        }`}
        aria-hidden="true"
      >
        {mode === 'morning' ? (
          <>
            {/* Rotating Glowing Morning Sun */}
            <div className="absolute right-[10%] -top-3 w-12 h-12 animate-sun-pulse">
              <svg viewBox="0 0 100 100" className="w-full h-full">
                <defs>
                  <radialGradient id="rkRibbonSun" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#fef08a" stopOpacity="1" />
                    <stop offset="55%" stopColor="#fbbf24" stopOpacity="0.65" />
                    <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <circle cx="50" cy="50" r="46" fill="url(#rkRibbonSun)" />
                <circle cx="50" cy="50" r="20" fill="#fef9c3" />
              </svg>
            </div>
            {/* Fluffy Drifting Clouds */}
            <div className="absolute top-0.5 left-0 w-24 h-6 opacity-90 animate-cloud-slow">
              <svg viewBox="0 0 180 50" className="w-full h-full fill-white/90">
                <path d="M26 42h124a14 14 0 0 0 3-27.7A20 20 0 0 0 112 9a24 24 0 0 0-46 8A14 14 0 0 0 26 42z" />
              </svg>
            </div>
            <div className="absolute bottom-0 left-0 w-20 h-5 opacity-75 animate-cloud-med">
              <svg viewBox="0 0 160 44" className="w-full h-full fill-white/85">
                <path d="M24 38h108a12 12 0 0 0 2-23.8A18 18 0 0 0 96 10a20 20 0 0 0-38 7A12 12 0 0 0 24 38z" />
              </svg>
            </div>
            {/* Tiny Gliding Horizon Birds */}
            <div className="absolute top-1.5 left-0 flex items-center gap-3 text-slate-700/65 dark:text-sky-100/75 animate-bird-drift">
              <svg viewBox="0 0 28 12" className="w-5 h-2.5 fill-none stroke-current" strokeWidth="2" strokeLinecap="round">
                <path d="M2 8 Q7 1 14 7 Q21 1 26 8" />
              </svg>
              <svg viewBox="0 0 28 12" className="w-3.5 h-2 fill-none stroke-current -mt-1.5" strokeWidth="2" strokeLinecap="round">
                <path d="M2 8 Q7 1 14 7 Q21 1 26 8" />
              </svg>
            </div>
          </>
        ) : (
          <>
            {/* Sunset Glow */}
            <div className="absolute left-[14%] -bottom-2 w-16 h-12 animate-sunset-cycle">
              <svg viewBox="0 0 100 70" className="w-full h-full">
                <defs>
                  <radialGradient id="rkRibbonSunset" cx="50%" cy="70%" r="55%">
                    <stop offset="0%" stopColor="#fed7aa" stopOpacity="1" />
                    <stop offset="50%" stopColor="#fb923c" stopOpacity="0.65" />
                    <stop offset="100%" stopColor="#312e81" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <circle cx="50" cy="52" r="38" fill="url(#rkRibbonSunset)" />
              </svg>
            </div>
            {/* Crescent Moon */}
            <div className="absolute right-[10%] top-0.5 w-6 h-6 animate-moon-cycle">
              <svg viewBox="0 0 64 64" className="w-full h-full">
                <path d="M42 12a20 20 0 1 0 10 34 16 16 0 1 1-10-34z" fill="#fef08a" />
              </svg>
            </div>
            {/* Twinkling Stars */}
            {NIGHT_STARS.map((star, idx) => (
              <span
                key={idx}
                className="absolute rounded-full bg-amber-100 shadow-[0_0_6px_rgba(254,240,138,0.95)] animate-star-twinkle"
                style={{
                  left: star.left,
                  top: star.top,
                  width: `${star.size}px`,
                  height: `${star.size}px`,
                  animationDelay: star.delay,
                }}
              />
            ))}
            {/* Shooting Star Streak */}
            <span className="absolute top-1.5 left-0 w-16 h-[2px] rounded-full bg-gradient-to-r from-transparent via-amber-200 to-white shadow-[0_0_8px_#fde047] animate-shooting-star" />
          </>
        )}
      </div>

      {/* Subtle Ambient Animated Sky Behind Header Controls */}
      <div
        className="absolute inset-x-0 bottom-0 top-6 sm:top-7 overflow-hidden pointer-events-none select-none z-0"
        aria-hidden="true"
      >
        {mode === 'morning' ? (
          <>
            <div className="absolute inset-0 bg-gradient-to-r from-sky-300/20 via-blue-200/15 to-amber-100/20 dark:from-sky-900/35 dark:via-blue-900/25 dark:to-amber-900/15 transition-opacity duration-500" />
            <div className="absolute bottom-0 left-0 w-40 h-10 opacity-45 dark:opacity-15 animate-cloud-slow">
              <svg viewBox="0 0 180 60" className="w-full h-full fill-white dark:fill-sky-200">
                <path d="M35 48h105a15 15 0 0 0 2-29.8A22 22 0 0 0 99 10a26 26 0 0 0-48 9A16 16 0 0 0 35 48z" />
              </svg>
            </div>
          </>
        ) : (
          <div className="absolute inset-0 bg-gradient-to-r from-amber-500/12 via-indigo-900/20 to-slate-950/35 dark:from-orange-900/25 dark:via-indigo-950/45 dark:to-slate-950/55 transition-opacity duration-500" />
        )}
      </div>

      {/* Main Header Foreground Controls */}
      <div className="relative z-10 px-4 sm:px-6 py-2 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2">
        {/* Left: Sidebar Toggle ("เมนู") + Clickable Rotating Clock with HH:MM Underneath + System Title */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label={desktopSidebarOpen ? 'ซ่อนแถบเมนูหลัก' : 'แสดงแถบเมนูหลัก'}
              title={desktopSidebarOpen ? 'ซ่อนแถบเมนูหลัก' : 'แสดงแถบเมนูหลัก'}
              className="px-3.5 py-2 rounded-xl border border-blue-200/80 dark:border-blue-500/35 bg-white/80 dark:bg-slate-900/80 text-blue-900 dark:text-sky-100 hover:bg-white dark:hover:bg-slate-800 text-sm font-bold transition-all shrink-0 cursor-pointer whitespace-nowrap shadow-xs"
            >
              เมนู
            </button>

            {/* Clickable Rotating Clock Icon + 24h HH:MM right underneath */}
            <button
              type="button"
              onClick={() => setClockModalOpen(true)}
              aria-label={`เปิดนาฬิกาขนาดใหญ่ เวลาปัจจุบัน ${timeHHMM}`}
              title={`คลิกเพื่อดูนาฬิกาและวันเวลาปัจจุบันขนาดใหญ่ (${timeHHMMSS})`}
              className="group flex flex-col items-center justify-center shrink-0 rounded-xl p-1 hover:bg-blue-100/70 dark:hover:bg-slate-800/80 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-700 via-blue-600 to-sky-500 text-white flex items-center justify-center shadow-md shadow-blue-600/25 group-hover:scale-105 transition-transform">
                <LiveAnalogClock date={now} sizeClass="w-7 h-7" variant="dark" />
              </div>
              <span className="mt-0.5 text-[11px] font-mono-tabular font-bold leading-none text-blue-900 dark:text-sky-200 tracking-tight">
                {timeHHMM}
              </span>
            </button>

            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate">
                ระบบตรวจสอบเวลาแสกนเข้า-ออกงาน รพ.ร้องกวาง
              </h1>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 font-medium truncate">
                งานสารสนเทศ รพ.ร้องกวาง
              </p>
            </div>
          </div>

          {/* Mobile Quick Controls (Theme Toggle) */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? 'สลับเป็นโหมดมืด' : 'สลับเป็นโหมดสว่าง'}
            className="xl:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-subtle text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer shrink-0"
          >
            {theme === 'light' ? (
              <>
                <Sun className="w-4 h-4 text-amber-500" />
                <span>สว่าง</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-sky-400" />
                <span>มืด</span>
              </>
            )}
          </button>
        </div>

        {/* Right: Mode Switcher + System Font Size (T-/T+) + Glass Opacity Slider + Theme Toggle */}
        <div className="flex flex-wrap items-center justify-between xl:justify-end gap-2">
          {/* Morning / Alltime Switcher */}
          <div
            role="group"
            aria-label="สลับโหมดการดึงข้อมูล"
            className="grid grid-cols-1 sm:grid-cols-2 gap-1 p-1 glass-subtle rounded-2xl w-full sm:w-auto"
          >
            <button
              type="button"
              onClick={() => onModeChange('morning')}
              aria-pressed={mode === 'morning'}
              className={`flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-left transition-all duration-150 cursor-pointer ${
                mode === 'morning'
                  ? 'bg-gradient-to-r from-blue-700 via-blue-600 to-sky-500 text-white shadow-md shadow-blue-600/25'
                  : 'bg-transparent text-slate-800 dark:text-slate-100 hover:bg-white/65 dark:hover:bg-slate-800/70'
              }`}
            >
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  mode === 'morning'
                    ? 'bg-white/20 text-white'
                    : 'bg-sky-100/90 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300'
                }`}
              >
                <Sun className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold whitespace-nowrap">
                  โหมด Morning (กะเช้า)
                </div>
                <p
                  className={`text-[10px] truncate max-w-[190px] ${
                    mode === 'morning' ? 'text-sky-50' : 'text-slate-600 dark:text-slate-300'
                  }`}
                  title={
                    isAdmin
                      ? `ดึงข้อมูล ${morningDevices.length} เครื่องหลัก (${morningShortNames})`
                      : 'แสดงข้อมูลเวลาปฏิบัติงานกะเช้า'
                  }
                >
                  {isAdmin
                    ? `ดึงข้อมูล ${morningDevices.length} เครื่องหลัก (${morningShortNames})`
                    : 'แสดงข้อมูลเวลาปฏิบัติงานกะเช้า'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onModeChange('alltime')}
              aria-pressed={mode === 'alltime'}
              className={`flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-left transition-all duration-150 cursor-pointer ${
                mode === 'alltime'
                  ? 'bg-gradient-to-r from-indigo-700 via-blue-700 to-sky-600 text-white shadow-md shadow-indigo-700/25'
                  : 'bg-transparent text-slate-800 dark:text-slate-100 hover:bg-white/65 dark:hover:bg-slate-800/70'
              }`}
            >
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  mode === 'alltime'
                    ? 'bg-white/20 text-white'
                    : 'bg-blue-100/90 dark:bg-blue-900/60 text-blue-800 dark:text-blue-300'
                }`}
              >
                <Moon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold whitespace-nowrap">
                  โหมด Alltime (กะบ่าย-ดึก)
                </div>
                <p
                  className={`text-[10px] truncate max-w-[180px] ${
                    mode === 'alltime' ? 'text-blue-100' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isAdmin
                    ? `ดึงข้อมูลรวมทั้ง ${alltimeDevices.length} เครื่อง`
                    : 'แสดงข้อมูลเวลาปฏิบัติงานทุกกะ'}
                </p>
              </div>
            </button>
          </div>

          {/* System Font Size T- / T+ & Liquid Glass Transparency Slider & Theme Toggle */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div
              className="inline-flex items-center glass-subtle rounded-xl overflow-hidden shadow-xs"
              role="group"
              aria-label="ควบคุมขนาดตัวอักษรของระบบทั้งหมด"
            >
              <button
                type="button"
                onClick={() =>
                  onChangeSystemFontPx(Math.max(MIN_SYSTEM_FONT_PX, systemFontPx - 1))
                }
                disabled={systemFontPx <= MIN_SYSTEM_FONT_PX}
                title={`ลดขนาดตัวอักษรของระบบทั้งหมด (T- ต่ำสุด ${MIN_SYSTEM_FONT_PX}px)`}
                aria-label="ลดขนาดตัวอักษรระบบ"
                className="px-2.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-white/75 dark:hover:bg-slate-800/80 disabled:opacity-40 cursor-pointer"
              >
                T-
              </button>
              <button
                type="button"
                onClick={onResetSystemFontPx}
                title={`รีเซ็ตขนาดตัวอักษรระบบเป็นค่าเริ่มต้น (${defaultSystemFontPx}px)`}
                className="px-2 py-2 text-[11px] font-mono-tabular font-semibold text-blue-900 dark:text-sky-200 border-x border-blue-200/60 dark:border-slate-700 cursor-pointer"
              >
                {systemFontPx}px
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeSystemFontPx(Math.min(MAX_SYSTEM_FONT_PX, systemFontPx + 1))
                }
                disabled={systemFontPx >= MAX_SYSTEM_FONT_PX}
                title={`เพิ่มขนาดตัวอักษรของระบบทั้งหมด (T+ สูงสุด ${MAX_SYSTEM_FONT_PX}px)`}
                aria-label="เพิ่มขนาดตัวอักษรระบบ"
                className="px-2.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-white/75 dark:hover:bg-slate-800/80 disabled:opacity-40 cursor-pointer"
              >
                T+
              </button>
            </div>

            {/* Liquid Glass Transparency Popover (0% = Opaque -> 100% = See-through, default 70%) */}
            <div className="relative" ref={glassMenuRef}>
              <button
                type="button"
                onClick={() => setGlassMenuOpen((v) => !v)}
                aria-expanded={glassMenuOpen}
                title="ปรับความใสของ Liquid Glass (0% ทึบ - 100% ใสสุด)"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-subtle hover:bg-white/80 dark:hover:bg-slate-800/80 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap"
              >
                <Droplets className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                <span className="font-mono-tabular">ความใส {glassTransparency}%</span>
              </button>

              {glassMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 z-50 glass-modal rounded-2xl p-4 space-y-3 text-slate-900 dark:text-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">ความใส Liquid Glass</span>
                    <span className="text-xs font-mono-tabular font-bold text-blue-700 dark:text-sky-300">
                      {glassTransparency}%
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                    0% = ทึบมองไม่เห็นด้านหลัง · 100% = โปร่งใสทะลุเห็นด้านหลัง 100% (ค่าเริ่มต้น 70%)
                  </p>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={glassTransparency}
                    onChange={(e) => onChangeGlassTransparency(Number(e.target.value))}
                    aria-label="ปรับระดับความใสของ Liquid Glass"
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                  <div className="grid grid-cols-4 gap-1.5 pt-1">
                    {[
                      { val: 0, label: '0%' },
                      { val: 40, label: '40%' },
                      { val: 70, label: '70%' },
                      { val: 100, label: '100%' },
                    ].map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => onChangeGlassTransparency(preset.val)}
                        className={`py-1 px-2 text-[11px] font-mono-tabular font-semibold rounded-lg border cursor-pointer ${
                          glassTransparency === preset.val
                            ? 'bg-gradient-to-r from-blue-700 to-sky-500 text-white border-transparent'
                            : 'glass-subtle text-slate-700 dark:text-slate-200 hover:bg-white/75 dark:hover:bg-slate-800'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Desktop Light / Dark Theme Switcher */}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? 'สลับเป็นโหมดมืด' : 'สลับเป็นโหมดสว่าง'}
              title="สลับโหมดสว่าง / โหมดมืด"
              className="hidden xl:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-subtle hover:bg-white/80 dark:hover:bg-slate-800/80 text-xs font-bold text-slate-800 dark:text-slate-100 transition-all cursor-pointer shrink-0 whitespace-nowrap"
            >
              {theme === 'light' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>โหมดสว่าง</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>โหมดมืด</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* LARGE LIVE CLOCK & CURRENT DATE/TIME POPUP */}
      {clockModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4"
            onClick={() => setClockModalOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label="นาฬิกาและวันเวลาปัจจุบัน"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md rounded-3xl overflow-hidden shadow-2xl border border-white/40 dark:border-slate-700/80 glass-modal text-slate-900 dark:text-white"
            >
              {/* Animated Top Banner inside Clock Popup */}
              <div
                className={`relative px-6 py-4 flex items-center justify-between text-white ${
                  mode === 'morning'
                    ? 'bg-gradient-to-r from-sky-500 via-blue-600 to-sky-400 animate-ribbon-sky'
                    : 'bg-gradient-to-r from-indigo-900 via-blue-900 to-slate-900 animate-ribbon-sky'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5" />
                  <span className="font-bold text-base">วันและเวลาปัจจุบัน</span>
                </div>
                <button
                  type="button"
                  onClick={() => setClockModalOpen(false)}
                  aria-label="ปิดหน้าต่างนาฬิกา"
                  className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Large Analog Clock + Digital 24h Readout + Thai Full Date */}
              <div className="p-6 flex flex-col items-center text-center gap-4">
                <div
                  className={`p-3 rounded-full shadow-xl ${
                    mode === 'morning'
                      ? 'bg-gradient-to-br from-blue-600 via-blue-700 to-sky-500'
                      : 'bg-gradient-to-br from-indigo-900 via-slate-900 to-blue-900'
                  }`}
                >
                  <LiveAnalogClock
                    date={now}
                    sizeClass="w-52 h-52 sm:w-56 sm:h-56"
                    showNumerals
                    variant="dark"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="text-4xl sm:text-5xl font-mono-tabular font-bold tracking-wider text-blue-900 dark:text-sky-200">
                    {timeHHMMSS}
                  </div>
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-blue-50/90 dark:bg-slate-800/90 border border-blue-200/80 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-100">
                    <Calendar className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" />
                    <span>{fullThaiDate}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                    รูปแบบเวลา 24 ชั่วโมง ·{' '}
                    {mode === 'morning' ? 'โหมด Morning (กะเช้า)' : 'โหมด Alltime (กะบ่าย-ดึก)'}
                  </p>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </header>
  );
});
