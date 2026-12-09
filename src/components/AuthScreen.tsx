import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Coffee,
  Database,
  KeyRound,
  Lock,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { HERO_ROASTERY_IMAGE } from '../data/mockData';
import type { UserRole } from '../types/database';

export function AuthScreen() {
  const {
    branches,
    connectionMode,
    login,
    register,
    quickDemoLogin,
    pendingTwoFactorUser,
    simulatedOtpCode,
    verifyTwoFactorOtp,
    cancelTwoFactor,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRole, setRegRole] = useState<UserRole>('barista');
  const [regBranchId, setRegBranchId] = useState<string>(branches[0]?.id ?? '');

  const [otpInput, setOtpInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!regBranchId && branches.length > 0) {
      setRegBranchId(branches[0].id);
    }
  }, [branches, regBranchId]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setIsSubmitting(true);
    const res = await login(email, password);
    setIsSubmitting(false);
    if (!res.success && res.error) {
      setErrorMsg(res.error);
    } else if (res.message) {
      setInfoMsg(res.message);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setIsSubmitting(true);
    const res = await register({
      fullName: regName,
      email: regEmail,
      password: regPassword,
      role: regRole,
      branchId: regBranchId,
    });
    setIsSubmitting(false);
    if (!res.success && res.error) {
      setErrorMsg(res.error);
    } else if (res.message) {
      setInfoMsg(res.message);
    }
  };

  const handleDemoLogin = async (role: UserRole) => {
    setErrorMsg(null);
    setInfoMsg(null);
    setIsSubmitting(true);
    const res = await quickDemoLogin(role);
    setIsSubmitting(false);
    if (!res.success && res.error) {
      setErrorMsg(res.error);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);
    const res = await verifyTwoFactorOtp(otpInput);
    setIsSubmitting(false);
    if (!res.success && res.error) {
      setErrorMsg(res.error);
    } else {
      setOtpInput('');
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#1C120C] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Brand Showcase Column */}
      <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between overflow-hidden bg-[#1C120C] text-[#FAF6F0]">
        <img
          src={HERO_ROASTERY_IMAGE}
          alt="Interior gerai Kopi Nusantara Cloud"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1C120C] via-[#1C120C]/55 to-[#1C120C]/35" />

        <div className="relative z-10 p-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#D97706] flex items-center justify-center text-white">
              <Coffee className="w-5 h-5" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight whitespace-nowrap">
              Kopi Nusantara Cloud
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-[#FAF6F0]/90 bg-[#1C120C]/70 border border-white/15 px-3 py-1.5 rounded-lg">
            {connectionMode === 'supabase' ? (
              <>
                <Cloud className="w-3.5 h-3.5 text-[#059669]" />
                <span>Supabase Cloud Live</span>
              </>
            ) : (
              <>
                <Database className="w-3.5 h-3.5 text-[#D97706]" />
                <span>Local Sandbox Mode</span>
              </>
            )}
          </div>
        </div>

        <div className="relative z-10 p-10 max-w-2xl">
          <p className="text-xs font-medium tracking-wide text-[#F59E0B] mb-3">
            Enterprise Coffee Shop POS &amp; Multi-Branch Cloud ERP
          </p>
          <h1 className="font-display text-3xl xl:text-4xl font-bold leading-tight text-white [text-wrap:balance]">
            Kendalikan kasir, dapur barista, stok antar cabang, dan laba bersih dalam satu sistem terpadu.
          </h1>
          <div className="mt-6 flex flex-wrap items-center gap-3 text-sm text-[#FAF6F0]/80">
            <span>POS &amp; Kustomisasi Minuman</span>
            <span aria-hidden="true">·</span>
            <span>Barista KDS Real-Time</span>
            <span aria-hidden="true">·</span>
            <span>Mutasi Stok &amp; Jurnal Laba</span>
          </div>
        </div>
      </div>

      {/* Right Authentication Workspace */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-14 bg-[#FAF6F0]">
        <div className="w-full max-w-md mx-auto">
          {/* Mobile Brand Header */}
          <div className="flex items-center justify-between mb-8 lg:hidden">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#1C120C] flex items-center justify-center text-[#D97706]">
                <Coffee className="w-5 h-5" />
              </div>
              <span className="font-display text-lg font-bold text-[#1C120C]">
                Kopi Nusantara Cloud
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C4332]">
              {connectionMode === 'supabase' ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-[#059669]" />
                  <span>Cloud Live</span>
                </>
              ) : (
                <>
                  <Database className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>Sandbox</span>
                </>
              )}
            </span>
          </div>

          <div className="mb-6">
            <h2 className="font-display text-2xl font-bold text-[#1C120C]">
              {activeTab === 'login' ? 'Masuk ke Portal Operasional' : 'Registrasi Akun Karyawan'}
            </h2>
            <p className="mt-1.5 text-sm text-[#6E5644]">
              {activeTab === 'login'
                ? 'Akses terminal kasir, dapur barista, atau konsol manajemen cabang.'
                : 'Buat akun baru dan hubungkan langsung ke cabang operasional.'}
            </p>
          </div>

          {/* Segmented Tab Switcher */}
          <div
            role="tablist"
            aria-label="Mode Autentikasi"
            className="grid grid-cols-2 gap-1 p-1 bg-[#EDE4D8] rounded-lg mb-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'login'}
              onClick={() => {
                setActiveTab('login');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`py-2 px-3 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'login'
                  ? 'bg-white text-[#1C120C] shadow-xs'
                  : 'text-[#6E5644] hover:text-[#1C120C]'
              }`}
            >
              Masuk (Login)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'register'}
              onClick={() => {
                setActiveTab('register');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`py-2 px-3 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'register'
                  ? 'bg-white text-[#1C120C] shadow-xs'
                  : 'text-[#6E5644] hover:text-[#1C120C]'
              }`}
            >
              Daftar Akun Karyawan
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[#059669]" />
              <span>{infoMsg}</span>
            </div>
          )}

          {activeTab === 'login' ? (
            <div className="space-y-6">
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-sm font-medium text-[#1C120C] mb-1.5">
                    Email Karyawan
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@kopinusantara.id"
                    className="w-full rounded-lg border border-[#DDD2C4] bg-white px-3.5 py-2.5 text-sm text-[#1C120C] placeholder:text-[#9B8574] focus:border-[#D97706] focus:outline-none focus:ring-2 focus:ring-[#D97706]/20"
                  />
                </div>

                <div>
                  <label htmlFor="login-password" className="block text-sm font-medium text-[#1C120C] mb-1.5">
                    Kata Sandi
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full rounded-lg border border-[#DDD2C4] bg-white px-3.5 py-2.5 text-sm text-[#1C120C] placeholder:text-[#9B8574] focus:border-[#D97706] focus:outline-none focus:ring-2 focus:ring-[#D97706]/20"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1C120C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#2F1F15] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Lock className="w-4 h-4 text-[#D97706]" />
                  <span>{isSubmitting ? 'Memproses...' : 'Masuk ke Workspace'}</span>
                </button>
              </form>

              {/* Quick Demo Login */}
              <div className="pt-5 border-t border-[#E5DACB]">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-[#5C4332]">
                    Quick Demo Login (Uji Coba 1-Klik)
                  </span>
                  <span className="text-xs text-[#8C7462]">
                    {connectionMode === 'sandbox' ? 'Sandbox Aktif' : 'Akun Demo Cloud'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleDemoLogin('owner')}
                    className="flex flex-col items-start rounded-lg border border-[#DDD2C4] bg-white px-3 py-2.5 text-left hover:border-[#D97706] hover:bg-[#FFFBF5] transition-colors cursor-pointer"
                  >
                    <span className="text-xs font-bold text-[#1C120C]">Demo Owner</span>
                    <span className="text-[11px] text-[#6E5644] mt-0.5">Akses Penuh + 2FA</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleDemoLogin('manager')}
                    className="flex flex-col items-start rounded-lg border border-[#DDD2C4] bg-white px-3 py-2.5 text-left hover:border-[#D97706] hover:bg-[#FFFBF5] transition-colors cursor-pointer"
                  >
                    <span className="text-xs font-bold text-[#1C120C]">Demo Manager</span>
                    <span className="text-[11px] text-[#6E5644] mt-0.5">Cabang SCBD + 2FA</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleDemoLogin('barista')}
                    className="flex flex-col items-start rounded-lg border border-[#DDD2C4] bg-white px-3 py-2.5 text-left hover:border-[#D97706] hover:bg-[#FFFBF5] transition-colors cursor-pointer"
                  >
                    <span className="text-xs font-bold text-[#1C120C]">Demo Barista</span>
                    <span className="text-[11px] text-[#6E5644] mt-0.5">POS &amp; KDS SCBD</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <label htmlFor="reg-name" className="block text-sm font-medium text-[#1C120C] mb-1.5">
                  Nama Lengkap
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Contoh: Raka Pratama"
                  className="w-full rounded-lg border border-[#DDD2C4] bg-white px-3.5 py-2.5 text-sm text-[#1C120C] placeholder:text-[#9B8574] focus:border-[#D97706] focus:outline-none focus:ring-2 focus:ring-[#D97706]/20"
                />
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-sm font-medium text-[#1C120C] mb-1.5">
                  Email Karyawan
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="raka@kopinusantara.id"
                  className="w-full rounded-lg border border-[#DDD2C4] bg-white px-3.5 py-2.5 text-sm text-[#1C120C] placeholder:text-[#9B8574] focus:border-[#D97706] focus:outline-none focus:ring-2 focus:ring-[#D97706]/20"
                />
              </div>

              <div>
                <label htmlFor="reg-password" className="block text-sm font-medium text-[#1C120C] mb-1.5">
                  Kata Sandi (Min. 6 Karakter)
                </label>
                <input
                  id="reg-password"
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full rounded-lg border border-[#DDD2C4] bg-white px-3.5 py-2.5 text-sm text-[#1C120C] placeholder:text-[#9B8574] focus:border-[#D97706] focus:outline-none focus:ring-2 focus:ring-[#D97706]/20"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-role" className="block text-sm font-medium text-[#1C120C] mb-1.5">
                    Peran (Role)
                  </label>
                  <select
                    id="reg-role"
                    value={regRole}
                    onChange={(e) => setRegRole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-[#DDD2C4] bg-white px-3 py-2.5 text-sm text-[#1C120C] focus:border-[#D97706] focus:outline-none focus:ring-2 focus:ring-[#D97706]/20"
                  >
                    <option value="barista">Barista / Kasir</option>
                    <option value="manager">Store Manager</option>
                    <option value="owner">Owner / Pusat</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="reg-branch" className="block text-sm font-medium text-[#1C120C] mb-1.5">
                    Cabang Penugasan
                  </label>
                  <select
                    id="reg-branch"
                    value={regBranchId}
                    onChange={(e) => setRegBranchId(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD2C4] bg-white px-3 py-2.5 text-sm text-[#1C120C] focus:border-[#D97706] focus:outline-none focus:ring-2 focus:ring-[#D97706]/20"
                  >
                    {branches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.code} — {branch.city}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#D97706] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#B45309] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>{isSubmitting ? 'Mendaftarkan...' : 'Daftarkan Akun Karyawan'}</span>
              </button>
            </form>
          )}
        </div>
      </div>

      {/* 2FA OTP 6-Digit Verification Modal */}
      {pendingTwoFactorUser && simulatedOtpCode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="twofa-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C120C]/70 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-[#E5DACB] bg-white p-6 shadow-xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-[#D97706]">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 id="twofa-title" className="font-display text-lg font-bold text-[#1C120C]">
                  Verifikasi Keamanan 2FA OTP
                </h3>
                <p className="text-xs text-[#6E5644]">
                  {pendingTwoFactorUser.full_name} · Role: {pendingTwoFactorUser.role.toUpperCase()}
                </p>
              </div>
            </div>

            {/* Simulated OTP Test Notification Banner */}
            <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50/90 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-900">
                  Notifikasi Simulasi OTP Uji Coba
                </span>
                <button
                  type="button"
                  onClick={() => setOtpInput(simulatedOtpCode)}
                  className="text-xs font-semibold text-[#B45309] underline hover:text-[#92400E] cursor-pointer"
                >
                  Isi Otomatis
                </button>
              </div>
              <p className="mt-1 text-xs text-amber-800">
                Kode OTP 6-digit Anda:{' '}
                <strong className="font-mono text-base tracking-widest text-[#1C120C] select-all">
                  {simulatedOtpCode}
                </strong>
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label htmlFor="otp-input" className="block text-sm font-medium text-[#1C120C] mb-1.5">
                  Masukkan 6-Digit Kode OTP
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#8C7462] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="otp-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    autoFocus
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                    className="w-full rounded-lg border border-[#DDD2C4] bg-white pl-10 pr-4 py-2.5 font-mono text-lg tracking-[0.35em] text-[#1C120C] focus:border-[#D97706] focus:outline-none focus:ring-2 focus:ring-[#D97706]/20"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setOtpInput('');
                    setErrorMsg(null);
                    cancelTwoFactor();
                  }}
                  className="flex-1 rounded-lg border border-[#DDD2C4] bg-white px-4 py-2.5 text-sm font-semibold text-[#5C4332] hover:bg-[#FAF6F0] transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={otpInput.length !== 6 || isSubmitting}
                  className="flex-1 rounded-lg bg-[#059669] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#047857] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isSubmitting ? 'Memverifikasi...' : 'Verifikasi & Masuk'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
