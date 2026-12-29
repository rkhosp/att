import { useState, FormEvent } from 'react';
import {
  Clock,
  Lock,
  User,
  Phone,
  Mail,
  KeyRound,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Sun,
  Moon,
} from 'lucide-react';
import { Employee } from '../types/attendance';
import { DEPARTMENTS, PREFIX_OPTIONS } from '../data/mockData';

interface LoginViewProps {
  employees: Employee[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLoginSuccess: (employee: Employee) => void;
  onRegisterPendingUser: (newUser: Employee) => void;
}

type AuthTab = 'password' | 'otp';
type OtpChannel = 'phone' | 'email';
type OtpStage = 'request' | 'verify' | 'register_details' | 'submitted_pending';

export function LoginView({
  employees,
  theme,
  onToggleTheme,
  onLoginSuccess,
  onRegisterPendingUser,
}: LoginViewProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>('password');

  // Password Login State
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  // OTP 2FA State
  const [otpChannel, setOtpChannel] = useState<OtpChannel>('phone');
  const [contactInput, setContactInput] = useState('');
  const [otpStage, setOtpStage] = useState<OtpStage>('request');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);

  // New Registration Form (after OTP verified)
  const [regUserId, setRegUserId] = useState('');
  const [regPrefix, setRegPrefix] = useState('พว.');
  const [regFirstName, setRegFirstName] = useState('');
  const [regLastName, setRegLastName] = useState('');
  const [regDept, setRegDept] = useState(DEPARTMENTS[2].fullLabel);
  const [regPosition, setRegPosition] = useState('');
  const [regPassword, setRegPassword] = useState('');

  const validateAndSignIn = (emp: Employee | undefined, checkPwd?: string) => {
    if (!emp) {
      setAuthError('ไม่พบชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง');
      return;
    }
    if (checkPwd !== undefined && emp.password !== checkPwd) {
      setAuthError('รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
      return;
    }
    if (emp.status === 'ลาออก') {
      setAuthError('บัญชีผู้ใช้นี้ถูกระงับสิทธิ์เนื่องจากสถานะ "ลาออก"');
      return;
    }
    if (emp.approvalStatus === 'pending') {
      setAuthError(
        'บัญชีของคุณอยู่ระหว่างรอแอดมินกดอนุมัติการสมัคร กรุณาติดต่อผู้ดูแลระบบ'
      );
      return;
    }
    if (emp.approvalStatus === 'rejected') {
      setAuthError('คำขอสมัครใช้งานของคุณไม่ได้รับการอนุมัติ กรุณาติดต่อแอดมิน');
      return;
    }

    setAuthError(null);
    onLoginSuccess(emp);
  };

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = username.trim().toLowerCase();
    const matched = employees.find(
      (emp) =>
        emp.username.toLowerCase() === q ||
        emp.user_id.toLowerCase() === q ||
        emp.email.toLowerCase() === q ||
        emp.phone.replace(/-/g, '') === q.replace(/-/g, '')
    );
    validateAndSignIn(matched, password);
  };

  const handleQuickLogin = (targetUsername: string) => {
    const matched = employees.find((e) => e.username === targetUsername);
    if (matched) {
      validateAndSignIn(matched, matched.password);
    }
  };

  const handleRequestOtp = (e: FormEvent) => {
    e.preventDefault();
    const val = contactInput.trim();
    if (!val) {
      setOtpError(
        otpChannel === 'phone'
          ? 'กรุณากรอกเบอร์โทรศัพท์ที่ต้องการรับรหัส OTP'
          : 'กรุณากรอกอีเมลที่ต้องการรับรหัส OTP'
      );
      return;
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setGeneratedOtp(code);
    setOtpInput('');
    setOtpError(null);
    setOtpStage('verify');
  };

  const handleVerifyOtp = (e: FormEvent) => {
    e.preventDefault();
    if (otpInput.trim() !== generatedOtp) {
      setOtpError('รหัส OTP ไม่ถูกต้อง กรุณาตรวจสอบรหัส 6 หลักอีกครั้ง');
      return;
    }
    setOtpError(null);

    const normalizedContact = contactInput.trim().toLowerCase().replace(/-/g, '');
    const existing = employees.find(
      (emp) =>
        (otpChannel === 'phone' &&
          emp.phone.replace(/-/g, '').toLowerCase() === normalizedContact) ||
        (otpChannel === 'email' && emp.email.toLowerCase() === contactInput.trim().toLowerCase())
    );

    if (existing) {
      if (existing.approvalStatus === 'pending') {
        setOtpStage('submitted_pending');
        return;
      }
      if (existing.approvalStatus === 'rejected') {
        setOtpError('บัญชีนี้ถูกปฏิเสธการอนุมัติจากแอดมินแล้ว');
        return;
      }
      if (existing.status === 'ลาออก') {
        setOtpError('บัญชีนี้ถูกระงับการใช้งานเนื่องจากสถานะลาออก');
        return;
      }
      onLoginSuccess(existing);
      return;
    }

    // New user registration after 2FA OTP verification
    const numericIds = employees
      .map((item) => parseInt(item.user_id, 10))
      .filter((n) => !Number.isNaN(n));
    const suggestedId = numericIds.length > 0 ? String(Math.max(...numericIds) + 1) : '1100';
    setRegUserId(suggestedId);
    setOtpStage('register_details');
  };

  const handleSubmitRegistration = (e: FormEvent) => {
    e.preventDefault();
    const trimmedId = regUserId.trim();
    if (!trimmedId || !regFirstName.trim() || !regLastName.trim() || !regPassword.trim()) {
      setOtpError('กรุณากรอกข้อมูลส่วนตัวและรหัสผ่านให้ครบถ้วน');
      return;
    }
    if (employees.some((item) => item.user_id === trimmedId)) {
      setOtpError(`รหัสสแกนนิ้ว "${trimmedId}" ถูกใช้งานแล้ว กรุณาระบุรหัสใหม่`);
      return;
    }

    const cleanContact = contactInput.trim();
    const newPendingUser: Employee = {
      user_id: trimmedId,
      prefix: regPrefix,
      firstName: regFirstName.trim(),
      lastName: regLastName.trim(),
      department: regDept,
      position: regPosition.trim() || 'เจ้าหน้าที่โรงพยาบาล',
      phone: otpChannel === 'phone' ? cleanContact : '-',
      email: otpChannel === 'email' ? cleanContact : `${trimmedId}@rongkwang.go.th`,
      username: cleanContact.replace(/-/g, ''),
      password: regPassword.trim(),
      role: 'user',
      approvalStatus: 'pending',
      status: 'ปกติ',
      permissions: {
        allowedMenus: ['reports'],
        canViewDepartmentReport: false,
      },
      shiftAssignments: [],
      createdAt: 'เมื่อสักครู่',
    };

    onRegisterPendingUser(newPendingUser);
    setOtpError(null);
    setOtpStage('submitted_pending');
  };

  const resetOtpFlow = () => {
    setOtpStage('request');
    setOtpInput('');
    setGeneratedOtp('');
    setOtpError(null);
  };

  return (
    <div className="min-h-screen rk-ambient-bg flex items-center justify-center p-4 sm:p-6 relative">
      {/* Light/Dark Quick Toggle on Login Screen */}
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={theme === 'light' ? 'สลับเป็นโหมดมืด' : 'สลับเป็นโหมดสว่าง'}
        className="fixed top-4 right-4 z-20 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-panel text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
      >
        {theme === 'light' ? (
          <>
            <Sun className="w-4 h-4 text-amber-500" />
            <span>โหมดสว่าง</span>
          </>
        ) : (
          <>
            <Moon className="w-4 h-4 text-sky-400" />
            <span>โหมดมืด</span>
          </>
        )}
      </button>

      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 glass-panel rounded-2xl overflow-hidden shadow-2xl">
        {/* Left Clinical Context Panel */}
        <div className="lg:col-span-2 bg-gradient-to-br from-blue-800 via-blue-700 to-sky-600 text-white p-6 sm:p-8 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/25 backdrop-blur-md flex items-center justify-center">
              <Clock className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold leading-snug">
                ระบบตรวจสอบเวลาแสกนเข้า-ออกงาน รพ.ร้องกวาง
              </h1>
              <p className="text-sm text-sky-100 mt-1">
                งานสารสนเทศ รพ.ร้องกวาง
              </p>
            </div>
            <p className="text-xs text-sky-100/90 leading-relaxed pt-2 border-t border-white/20">
              เข้าสู่ระบบด้วยชื่อผู้ใช้งานและรหัสผ่าน หรือยืนยันตัวตน 2 ชั้น (2FA OTP) ผ่านเบอร์โทรศัพท์/อีเมล สำหรับผู้สมัครใหม่ระบบจะเปิดให้เข้าใช้งานหลังแอดมินกดอนุมัติแล้วเท่านั้น
            </p>
          </div>

          <div className="mt-8 pt-4 border-t border-white/20 space-y-2.5">
            <p className="text-xs font-semibold text-sky-100">
              บัญชีทดสอบตามสิทธิ์ (คลิกเข้าสู่ระบบทันที)
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handleQuickLogin('admin')}
                className="w-full text-left px-3 py-2 rounded-xl bg-white/12 hover:bg-white/22 border border-white/15 transition-colors cursor-pointer"
              >
                <div className="text-xs font-semibold text-white">
                  1. แอดมินระบบ (admin / 1234)
                </div>
                <div className="text-[11px] text-sky-100">
                  อนุมัติคำขอสมัคร · กำหนดสิทธิ์ · ตั้งค่ากะและเครื่องสแกน
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleQuickLogin('supaporn')}
                className="w-full text-left px-3 py-2 rounded-xl bg-white/12 hover:bg-white/22 border border-white/15 transition-colors cursor-pointer"
              >
                <div className="text-xs font-semibold text-white">
                  2. หัวหน้ากลุ่มงาน (supaporn / 1234)
                </div>
                <div className="text-[11px] text-sky-100">
                  ได้รับสิทธิ์ดูรายงานทั้งหน่วยงาน · จัดการข้อมูลบุคลากร
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleQuickLogin('kanyawee')}
                className="w-full text-left px-3 py-2 rounded-xl bg-white/12 hover:bg-white/22 border border-white/15 transition-colors cursor-pointer"
              >
                <div className="text-xs font-semibold text-white">
                  3. เจ้าหน้าที่ทั่วไป (kanyawee / 1234)
                </div>
                <div className="text-[11px] text-sky-100">
                  ไม่ได้รับสิทธิ์ดูทั้งหน่วยงาน · ดูได้เฉพาะรายงานของตนเอง
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Right Authentication Form Panel */}
        <div className="lg:col-span-3 p-6 sm:p-8 flex flex-col justify-center">
          {/* Auth Method Segmented Switch */}
          <div className="grid grid-cols-2 gap-1 p-1 glass-subtle rounded-xl mb-6">
            <button
              type="button"
              onClick={() => {
                setActiveTab('password');
                setAuthError(null);
              }}
              className={`py-2.5 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                activeTab === 'password'
                  ? 'bg-white dark:bg-slate-800 text-blue-800 dark:text-sky-200 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              เข้าสู่ระบบ (User / Password)
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('otp');
                setOtpError(null);
              }}
              className={`py-2.5 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                activeTab === 'otp'
                  ? 'bg-white dark:bg-slate-800 text-blue-800 dark:text-sky-200 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              สมัคร / OTP 2FA (เบอร์โทร-Email)
            </button>
          </div>

          {activeTab === 'password' ? (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  ลงชื่อเข้าใช้งานระบบ
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  กรอกชื่อผู้ใช้, รหัสสแกนนิ้ว, อีเมล หรือเบอร์โทรศัพท์ พร้อมรหัสผ่าน
                </p>
              </div>

              {authError && (
                <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  ชื่อผู้ใช้ / รหัสสแกนนิ้ว / เบอร์โทร / อีเมล
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="เช่น admin, 1008, หรือเบอร์โทรศัพท์"
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white/80 dark:bg-slate-900/75 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  รหัสผ่าน
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่าน"
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white/80 dark:bg-slate-900/75 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 via-blue-600 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl shadow-md shadow-blue-600/25 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span>เข้าสู่ระบบ</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              {otpStage === 'request' && (
                <form onSubmit={handleRequestOtp} className="space-y-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      เข้าสู่ระบบ / สมัครใหม่ด้วย OTP 2FA
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      เลือกรับรหัสยืนยัน 6 หลักผ่าน SMS เบอร์โทรศัพท์ หรืออีเมล
                    </p>
                  </div>

                  {otpError && (
                    <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                      {otpError}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOtpChannel('phone');
                        setContactInput('');
                        setOtpError(null);
                      }}
                      className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        otpChannel === 'phone'
                          ? 'bg-blue-50 dark:bg-blue-950/70 border-blue-600 text-blue-800 dark:text-sky-200'
                          : 'bg-white/70 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Phone className="w-4 h-4" />
                      <span>ส่ง OTP ทางเบอร์โทร</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpChannel('email');
                        setContactInput('');
                        setOtpError(null);
                      }}
                      className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        otpChannel === 'email'
                          ? 'bg-blue-50 dark:bg-blue-950/70 border-blue-600 text-blue-800 dark:text-sky-200'
                          : 'bg-white/70 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Mail className="w-4 h-4" />
                      <span>ส่ง OTP ทางอีเมล</span>
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                      {otpChannel === 'phone' ? 'เบอร์โทรศัพท์มือถือ' : 'ที่อยู่อีเมล'}
                    </label>
                    <input
                      type={otpChannel === 'phone' ? 'tel' : 'email'}
                      required
                      value={contactInput}
                      onChange={(e) => setContactInput(e.target.value)}
                      placeholder={
                        otpChannel === 'phone'
                          ? 'เช่น 089-990-1244 หรือเบอร์ใหม่'
                          : 'เช่น name@rongkwang.go.th'
                      }
                      className="w-full px-3 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white/80 dark:bg-slate-900/75 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl shadow-md shadow-blue-600/20 transition-colors cursor-pointer"
                  >
                    ส่งรหัสยืนยัน OTP 6 หลัก
                  </button>
                </form>
              )}

              {otpStage === 'verify' && (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      กรอกรหัสยืนยัน OTP (2FA)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      ระบบได้ส่งรหัส 6 หลักไปยัง {contactInput} แล้ว
                    </p>
                  </div>

                  <div className="p-3.5 rounded-lg bg-sky-50/90 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs text-sky-900 dark:text-sky-100">
                      <ShieldCheck className="w-5 h-5 text-blue-700 dark:text-sky-400 shrink-0" />
                      <div>
                        <div className="font-semibold">
                          ข้อความจำลอง ({otpChannel === 'phone' ? 'SMS' : 'Email'} OTP)
                        </div>
                        <div className="text-sky-800 dark:text-sky-200 mt-0.5">
                          รหัสยืนยันตัวตนของคุณคือ{' '}
                          <span className="font-mono-tabular font-bold text-sm text-blue-950 dark:text-white">
                            {generatedOtp}
                          </span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOtpInput(generatedOtp)}
                      className="px-2.5 py-1 text-xs font-semibold text-blue-800 dark:text-sky-200 bg-white dark:bg-slate-800 border border-sky-300 dark:border-sky-700 rounded-md hover:bg-sky-100 cursor-pointer shrink-0"
                    >
                      กรอกอัตโนมัติ
                    </button>
                  </div>

                  {otpError && (
                    <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                      {otpError}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                      รหัส OTP 6 หลัก
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        maxLength={6}
                        required
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value)}
                        placeholder="กรอกตัวเลข 6 หลัก"
                        className="w-full pl-9 pr-3 py-2.5 text-base tracking-widest font-mono-tabular border border-slate-200 dark:border-slate-700 rounded-lg bg-white/80 dark:bg-slate-900/75 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={resetOtpFlow}
                      className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white/70 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                    >
                      ย้อนกลับ
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 px-4 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl cursor-pointer"
                    >
                      ยืนยันรหัส OTP
                    </button>
                  </div>
                </form>
              )}

              {otpStage === 'register_details' && (
                <form onSubmit={handleSubmitRegistration} className="space-y-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      ลงทะเบียนข้อมูลเจ้าหน้าที่ใหม่
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      ยืนยัน OTP สำเร็จ · กรอกข้อมูลเพื่อส่งให้แอดมินอนุมัติการใช้งาน
                    </p>
                  </div>

                  {otpError && (
                    <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 text-xs text-rose-800 dark:text-rose-200">
                      {otpError}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        รหัสสแกนนิ้ว
                      </label>
                      <input
                        type="text"
                        required
                        value={regUserId}
                        onChange={(e) => setRegUserId(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 dark:border-slate-700 rounded-lg bg-white/80 dark:bg-slate-900/75 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        คำนำหน้า
                      </label>
                      <select
                        value={regPrefix}
                        onChange={(e) => setRegPrefix(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white/80 dark:bg-slate-900/75 text-slate-900 dark:text-white"
                      >
                        {PREFIX_OPTIONS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        ชื่อจริง
                      </label>
                      <input
                        type="text"
                        required
                        value={regFirstName}
                        onChange={(e) => setRegFirstName(e.target.value)}
                        placeholder="เช่น สมหญิง"
                        className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white/80 dark:bg-slate-900/75 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        นามสกุล
                      </label>
                      <input
                        type="text"
                        required
                        value={regLastName}
                        onChange={(e) => setRegLastName(e.target.value)}
                        placeholder="เช่น รักชาติ"
                        className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white/80 dark:bg-slate-900/75 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        หน่วยงาน / แผนก
                      </label>
                      <select
                        value={regDept}
                        onChange={(e) => setRegDept(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white/80 dark:bg-slate-900/75 text-slate-900 dark:text-white"
                      >
                        {DEPARTMENTS.map((d) => (
                          <option key={d.code} value={d.fullLabel}>
                            {d.fullLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        ตำแหน่ง
                      </label>
                      <input
                        type="text"
                        value={regPosition}
                        onChange={(e) => setRegPosition(e.target.value)}
                        placeholder="เช่น พยาบาลวิชาชีพ"
                        className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white/80 dark:bg-slate-900/75 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      ตั้งรหัสผ่านสำหรับเข้าใช้งานครั้งถัดไป
                    </label>
                    <input
                      type="password"
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="กำหนดรหัสผ่านอย่างน้อย 4 ตัวอักษร"
                      className="w-full px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-white/80 dark:bg-slate-900/75 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="pt-1 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={resetOtpFlow}
                      className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2 px-4 text-sm font-semibold text-white bg-gradient-to-r from-blue-700 to-sky-500 hover:from-blue-800 hover:to-sky-600 rounded-xl cursor-pointer"
                    >
                      ส่งคำขอสมัครสมาชิก
                    </button>
                  </div>
                </form>
              )}

              {otpStage === 'submitted_pending' && (
                <div className="p-5 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 space-y-3 text-center">
                  <div className="w-11 h-11 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
                    <Clock className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    รอแอดมินกดอนุมัติการสมัคร
                  </h3>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    ระบบบันทึกคำขอลงทะเบียนของท่านเรียบร้อยแล้ว ท่านจะสามารถเข้าสู่ระบบได้ทันทีหลังจากผู้ดูแลระบบ (Admin) กดอนุมัติและกำหนดสิทธิ์การใช้งานในหน้าจัดการบุคลากร
                  </p>
                  <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        resetOtpFlow();
                        setActiveTab('password');
                      }}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 rounded-lg cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-700 dark:text-sky-400" />
                      <span>กลับไปหน้าเข้าสู่ระบบ</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
