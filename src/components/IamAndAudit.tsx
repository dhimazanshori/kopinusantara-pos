import { useMemo, useState } from 'react';
import { CheckCircle2, Search, Shield, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import type { Profile, UserRole } from '../types/database';

export function IamAndAudit() {
  const { user, branches, profiles, updateProfileRecord } = useAuth();
  const { auditLogs, appendAuditLog } = useData();

  const [activeTab, setActiveTab] = useState<'iam' | 'audit'>('iam');
  const [auditSearch, setAuditSearch] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const branchMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const b of branches) map[b.id] = `${b.code} — ${b.city}`;
    return map;
  }, [branches]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (log) =>
        log.action.toLowerCase().includes(q) ||
        log.user_email.toLowerCase().includes(q) ||
        log.entity_type.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  const handleUpdateEmployee = async (target: Profile, patch: Partial<Profile>, summary: string) => {
    setStatusMessage(null);
    const res = await updateProfileRecord(target.id, patch);
    if (res.success) {
      await appendAuditLog({
        action: 'IAM_PROFILE_UPDATED',
        entityType: 'profiles',
        entityId: target.id,
        details: { target_email: target.email, change: summary },
        branchId: target.branch_id,
      });
      setStatusMessage(`Perubahan untuk ${target.full_name} (${summary}) berhasil disimpan.`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#E5DACB] bg-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#1C120C]">
            Manajemen IAM Karyawan &amp; Audit Log Keamanan
          </h2>
          <p className="text-xs text-[#6E5644]">
            Kontrol peran RBAC, penugasan cabang, 2FA, dan jejak aktivitas operasional
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F4ECE1] rounded-lg" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'iam'}
            onClick={() => setActiveTab('iam')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold cursor-pointer ${
              activeTab === 'iam'
                ? 'bg-white text-[#1C120C] shadow-xs'
                : 'text-[#6E5644] hover:text-[#1C120C]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Karyawan ({profiles.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'audit'}
            onClick={() => setActiveTab('audit')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold cursor-pointer ${
              activeTab === 'audit'
                ? 'bg-white text-[#1C120C] shadow-xs'
                : 'text-[#6E5644] hover:text-[#1C120C]'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Audit Log ({auditLogs.length})</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 className="w-4 h-4 text-[#059669]" />
          <span>{statusMessage}</span>
        </div>
      )}

      {activeTab === 'iam' ? (
        <div className="rounded-xl border border-[#E5DACB] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFE6DA] bg-[#FAF6F0]/80 text-[11px] font-semibold text-[#5C4332]">
                  <th className="py-3 px-4">Nama Karyawan</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Peran (Role)</th>
                  <th className="py-3 px-4">Cabang Tugas</th>
                  <th className="py-3 px-4">2FA OTP</th>
                  <th className="py-3 px-4">Status Akun</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EAE0] text-xs">
                {profiles.map((emp) => {
                  const isSelf = emp.id === user?.id;
                  return (
                    <tr key={emp.id} className="hover:bg-[#FAF6F0]/50">
                      <td className="py-3 px-4 font-semibold text-[#1C120C]">
                        {emp.full_name}
                        {isSelf && (
                          <span className="ml-2 text-[11px] font-medium text-[#D97706]">(Anda)</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#5C4332]">{emp.email}</td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`Ubah peran ${emp.full_name}`}
                          value={emp.role}
                          disabled={isSelf}
                          onChange={(e) =>
                            handleUpdateEmployee(
                              emp,
                              { role: e.target.value as UserRole },
                              `role -> ${e.target.value}`
                            )
                          }
                          className="rounded-md border border-[#DDD2C4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C120C] disabled:opacity-60"
                        >
                          <option value="owner">Owner</option>
                          <option value="manager">Store Manager</option>
                          <option value="barista">Barista</option>
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`Ubah cabang ${emp.full_name}`}
                          value={emp.branch_id ?? branches[0]?.id ?? ''}
                          onChange={(e) =>
                            handleUpdateEmployee(
                              emp,
                              { branch_id: e.target.value },
                              `cabang -> ${branchMap[e.target.value] ?? e.target.value}`
                            )
                          }
                          className="rounded-md border border-[#DDD2C4] bg-white px-2.5 py-1.5 text-xs text-[#1C120C]"
                        >
                          {branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.code} — {b.city}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateEmployee(
                              emp,
                              { is_2fa_enabled: !emp.is_2fa_enabled },
                              `2FA -> ${!emp.is_2fa_enabled ? 'Aktif' : 'Nonaktif'}`
                            )
                          }
                          className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                            emp.is_2fa_enabled
                              ? 'border-emerald-200 bg-emerald-50 text-[#059669]'
                              : 'border-[#DDD2C4] bg-white text-[#6E5644]'
                          }`}
                        >
                          {emp.is_2fa_enabled ? '2FA Aktif' : '2FA Opsional'}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() =>
                            handleUpdateEmployee(
                              emp,
                              { is_active: !emp.is_active },
                              `status -> ${!emp.is_active ? 'Aktif' : 'Nonaktif'}`
                            )
                          }
                          className={`px-3 py-1 rounded-md text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                            emp.is_active
                              ? 'bg-[#059669] text-white hover:bg-[#047857]'
                              : 'bg-red-100 text-red-800 hover:bg-red-200'
                          }`}
                        >
                          {emp.is_active ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#E5DACB] bg-white overflow-hidden">
          <div className="p-4 border-b border-[#EFE6DA] flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[#8C7462] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Cari log aktivitas audit"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Cari aksi, email, atau entitas..."
                className="w-full rounded-lg border border-[#DDD2C4] bg-[#FAF6F0]/60 pl-9 pr-3 py-2 text-xs text-[#1C120C] focus:border-[#D97706] focus:bg-white focus:outline-none"
              />
            </div>
            <span className="text-xs text-[#6E5644] tabular-nums">
              {filteredAuditLogs.length} Log Tercatat
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFE6DA] bg-[#FAF6F0]/80 text-[11px] font-semibold text-[#5C4332]">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Aktor (Email)</th>
                  <th className="py-3 px-4">Cabang</th>
                  <th className="py-3 px-4">Aksi</th>
                  <th className="py-3 px-4">Entitas</th>
                  <th className="py-3 px-4">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EAE0] text-xs">
                {filteredAuditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAF6F0]/50">
                    <td className="py-3 px-4 text-[#5C4332] whitespace-nowrap tabular-nums">
                      {new Date(log.created_at).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-4 font-mono text-[#1C120C]">{log.user_email}</td>
                    <td className="py-3 px-4 text-[#6E5644] whitespace-nowrap">
                      {log.branch_id ? branchMap[log.branch_id] ?? log.branch_id : 'Pusat'}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-[#B45309] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#5C4332]">
                      {log.entity_type}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#6E5644] max-w-md truncate">
                      {typeof log.details === 'string'
                        ? log.details
                        : log.details
                          ? JSON.stringify(log.details)
                          : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
