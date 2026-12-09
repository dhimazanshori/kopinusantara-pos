import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { INITIAL_BRANCHES, INITIAL_PROFILES } from '../data/mockData';
import type { Branch, Profile, UserRole } from '../types/database';
import { requiresTwoFactorAuth } from '../utils/posCalculations';

const SANDBOX_PROFILES_KEY = 'kn_cloud_profiles_v1';
const SANDBOX_SESSION_KEY = 'kn_cloud_session_v1';

interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  role: UserRole;
  branchId: string;
}

interface AuthResult {
  success: boolean;
  requires2fa?: boolean;
  message?: string;
  error?: string;
}

interface AuthContextValue {
  user: Profile | null;
  pendingTwoFactorUser: Profile | null;
  simulatedOtpCode: string | null;
  branches: Branch[];
  profiles: Profile[];
  isLoadingAuth: boolean;
  connectionMode: 'supabase' | 'sandbox';
  login: (email: string, password: string) => Promise<AuthResult>;
  register: (payload: RegisterPayload) => Promise<AuthResult>;
  quickDemoLogin: (role: UserRole) => Promise<AuthResult>;
  verifyTwoFactorOtp: (otpInput: string) => Promise<{ success: boolean; error?: string }>;
  cancelTwoFactor: () => Promise<void>;
  logout: () => Promise<void>;
  updateProfileRecord: (profileId: string, patch: Partial<Profile>) => Promise<{ success: boolean; error?: string }>;
  refreshProfiles: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function loadSandboxProfiles(): Profile[] {
  try {
    const raw = localStorage.getItem(SANDBOX_PROFILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Profile[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback to initial seed
  }
  localStorage.setItem(SANDBOX_PROFILES_KEY, JSON.stringify(INITIAL_PROFILES));
  return INITIAL_PROFILES;
}

function generateSixDigitOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const connectionMode: 'supabase' | 'sandbox' = isSupabaseConfigured ? 'supabase' : 'sandbox';
  const [user, setUser] = useState<Profile | null>(null);
  const [pendingTwoFactorUser, setPendingTwoFactorUser] = useState<Profile | null>(null);
  const [simulatedOtpCode, setSimulatedOtpCode] = useState<string | null>(null);
  const [branches, setBranches] = useState<Branch[]>(INITIAL_BRANCHES);
  const [profiles, setProfiles] = useState<Profile[]>(INITIAL_PROFILES);
  const [isLoadingAuth, setIsLoadingAuth] = useState<boolean>(true);

  const loadBranchesAndProfiles = useCallback(async () => {
    if (supabase && connectionMode === 'supabase') {
      const { data: branchRows } = await supabase
        .from('branches')
        .select('*')
        .eq('is_active', true)
        .order('name', { ascending: true });
      if (branchRows && branchRows.length > 0) {
        setBranches(branchRows as Branch[]);
      }

      const { data: profileRows } = await supabase
        .from('profiles')
        .select('*')
        .order('full_name', { ascending: true });
      if (profileRows) {
        setProfiles(profileRows as Profile[]);
      }
    } else {
      setBranches(INITIAL_BRANCHES);
      setProfiles(loadSandboxProfiles());
    }
  }, [connectionMode]);

  useEffect(() => {
    let active = true;

    async function bootstrapAuth() {
      setIsLoadingAuth(true);
      await loadBranchesAndProfiles();

      if (supabase && connectionMode === 'supabase') {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.user && active) {
          const { data: profileData } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', session.user.id)
            .single();
          if (profileData && (profileData as Profile).is_active && active) {
            setUser(profileData as Profile);
          }
        }
      } else {
        try {
          const rawSession = localStorage.getItem(SANDBOX_SESSION_KEY);
          if (rawSession && active) {
            const parsed = JSON.parse(rawSession) as Profile;
            const latestProfiles = loadSandboxProfiles();
            const found = latestProfiles.find((p) => p.id === parsed.id && p.is_active);
            if (found) {
              setUser(found);
            }
          }
        } catch {
          // Ignore malformed local session
        }
      }

      if (active) setIsLoadingAuth(false);
    }

    bootstrapAuth();
    return () => {
      active = false;
    };
  }, [connectionMode, loadBranchesAndProfiles]);

  const initiateSessionOrTwoFactor = useCallback((profile: Profile): AuthResult => {
    if (!profile.is_active) {
      return {
        success: false,
        error: 'Akun karyawan ini sedang dinonaktifkan oleh Owner.',
      };
    }

    if (requiresTwoFactorAuth(profile.role, profile.is_2fa_enabled)) {
      const otp = generateSixDigitOtp();
      setPendingTwoFactorUser(profile);
      setSimulatedOtpCode(otp);
      return {
        success: true,
        requires2fa: true,
        message: 'Verifikasi 2FA OTP diperlukan untuk peran manajemen.',
      };
    }

    setUser(profile);
    if (connectionMode === 'sandbox') {
      localStorage.setItem(SANDBOX_SESSION_KEY, JSON.stringify(profile));
    }
    return { success: true, requires2fa: false };
  }, [connectionMode]);

  const login = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail || !password) {
        return { success: false, error: 'Email dan kata sandi wajib diisi.' };
      }

      if (supabase && connectionMode === 'supabase') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (error || !data.user) {
          return {
            success: false,
            error: error?.message || 'Gagal masuk. Periksa kembali email dan kata sandi.',
          };
        }

        const { data: profileData, error: profileErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();

        if (profileErr || !profileData) {
          return {
            success: false,
            error: 'Profil karyawan tidak ditemukan di tabel profiles.',
          };
        }

        await loadBranchesAndProfiles();
        return initiateSessionOrTwoFactor(profileData as Profile);
      }

      // Local Sandbox Mode
      const currentProfiles = loadSandboxProfiles();
      const matched = currentProfiles.find(
        (p) => p.email.toLowerCase() === normalizedEmail
      );
      if (!matched) {
        return {
          success: false,
          error: 'Akun tidak ditemukan di Sandbox. Gunakan Quick Demo Login atau daftar akun baru.',
        };
      }
      if (password.length < 4) {
        return { success: false, error: 'Kata sandi minimal 4 karakter.' };
      }
      return initiateSessionOrTwoFactor(matched);
    },
    [connectionMode, initiateSessionOrTwoFactor, loadBranchesAndProfiles]
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<AuthResult> => {
      const normalizedEmail = payload.email.trim().toLowerCase();
      if (!payload.fullName.trim() || !normalizedEmail || payload.password.length < 6 || !payload.branchId) {
        return {
          success: false,
          error: 'Lengkapi nama lengkap, email valid, kata sandi (min. 6 karakter), dan cabang.',
        };
      }

      if (supabase && connectionMode === 'supabase') {
        // Strictly adhere to rule: NEVER manual insert into `profiles`; trigger `on_auth_user_created` handles it.
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password: payload.password,
          options: {
            data: {
              full_name: payload.fullName.trim(),
              role: payload.role,
              branch_id: payload.branchId,
            },
          },
        });

        if (error) {
          return { success: false, error: error.message };
        }

        if (!data.user) {
          return { success: false, error: 'Registrasi gagal diproses.' };
        }

        if (!data.session) {
          return {
            success: true,
            requires2fa: false,
            message: 'Pendaftaran berhasil. Silakan cek email untuk verifikasi sebelum login.',
          };
        }

        // Select profile generated by PostgreSQL trigger on_auth_user_created
        const { data: createdProfile, error: selectErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();

        if (selectErr || !createdProfile) {
          return {
            success: true,
            message: 'Akun dibuat. Silakan masuk melalui tab Login.',
          };
        }

        await loadBranchesAndProfiles();
        return initiateSessionOrTwoFactor(createdProfile as Profile);
      }

      // Local Sandbox Mode
      const currentProfiles = loadSandboxProfiles();
      if (currentProfiles.some((p) => p.email.toLowerCase() === normalizedEmail)) {
        return { success: false, error: 'Email sudah terdaftar di sistem.' };
      }

      const newProfile: Profile = {
        id: `user-${Date.now()}`,
        full_name: payload.fullName.trim(),
        email: normalizedEmail,
        role: payload.role,
        branch_id: payload.branchId,
        is_2fa_enabled: payload.role === 'owner' || payload.role === 'manager',
        is_active: true,
      };
      const updated = [...currentProfiles, newProfile];
      localStorage.setItem(SANDBOX_PROFILES_KEY, JSON.stringify(updated));
      setProfiles(updated);
      return initiateSessionOrTwoFactor(newProfile);
    },
    [connectionMode, initiateSessionOrTwoFactor, loadBranchesAndProfiles]
  );

  const quickDemoLogin = useCallback(
    async (role: UserRole): Promise<AuthResult> => {
      if (connectionMode === 'supabase') {
        const demoCredentials: Record<UserRole, string> = {
          owner: 'owner@kopinusantara.id',
          manager: 'manager.scbd@kopinusantara.id',
          barista: 'barista.scbd@kopinusantara.id',
        };
        return login(demoCredentials[role], 'KopiNusantara2026!');
      }

      const currentProfiles = loadSandboxProfiles();
      const target = currentProfiles.find((p) => p.role === role && p.is_active);
      if (!target) {
        return { success: false, error: `Akun demo ${role} tidak tersedia atau nonaktif.` };
      }
      return initiateSessionOrTwoFactor(target);
    },
    [connectionMode, initiateSessionOrTwoFactor, login]
  );

  const verifyTwoFactorOtp = useCallback(
    async (otpInput: string): Promise<{ success: boolean; error?: string }> => {
      const cleaned = otpInput.replace(/\s+/g, '');
      if (!pendingTwoFactorUser || !simulatedOtpCode) {
        return { success: false, error: 'Sesi verifikasi 2FA tidak ditemukan.' };
      }
      if (cleaned !== simulatedOtpCode) {
        return { success: false, error: 'Kode OTP 6-digit tidak sesuai. Periksa notifikasi uji coba.' };
      }

      const verifiedUser = pendingTwoFactorUser;
      setUser(verifiedUser);
      setPendingTwoFactorUser(null);
      setSimulatedOtpCode(null);
      if (connectionMode === 'sandbox') {
        localStorage.setItem(SANDBOX_SESSION_KEY, JSON.stringify(verifiedUser));
      }
      return { success: true };
    },
    [connectionMode, pendingTwoFactorUser, simulatedOtpCode]
  );

  const cancelTwoFactor = useCallback(async () => {
    setPendingTwoFactorUser(null);
    setSimulatedOtpCode(null);
    if (supabase && connectionMode === 'supabase') {
      await supabase.auth.signOut();
    }
  }, [connectionMode]);

  const logout = useCallback(async () => {
    if (supabase && connectionMode === 'supabase') {
      await supabase.auth.signOut();
    }
    localStorage.removeItem(SANDBOX_SESSION_KEY);
    setUser(null);
    setPendingTwoFactorUser(null);
    setSimulatedOtpCode(null);
  }, [connectionMode]);

  const updateProfileRecord = useCallback(
    async (
      profileId: string,
      patch: Partial<Profile>
    ): Promise<{ success: boolean; error?: string }> => {
      if (supabase && connectionMode === 'supabase') {
        const { error } = await supabase.from('profiles').update(patch).eq('id', profileId);
        if (error) return { success: false, error: error.message };
        await loadBranchesAndProfiles();
        if (user && user.id === profileId) {
          setUser((prev) => (prev ? { ...prev, ...patch } : prev));
        }
        return { success: true };
      }

      const currentProfiles = loadSandboxProfiles();
      const updated = currentProfiles.map((p) => (p.id === profileId ? { ...p, ...patch } : p));
      localStorage.setItem(SANDBOX_PROFILES_KEY, JSON.stringify(updated));
      setProfiles(updated);
      if (user && user.id === profileId) {
        const nextUser = { ...user, ...patch };
        setUser(nextUser);
        localStorage.setItem(SANDBOX_SESSION_KEY, JSON.stringify(nextUser));
      }
      return { success: true };
    },
    [connectionMode, loadBranchesAndProfiles, user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        pendingTwoFactorUser,
        simulatedOtpCode,
        branches,
        profiles,
        isLoadingAuth,
        connectionMode,
        login,
        register,
        quickDemoLogin,
        verifyTwoFactorOtp,
        cancelTwoFactor,
        logout,
        updateProfileRecord,
        refreshProfiles: loadBranchesAndProfiles,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
