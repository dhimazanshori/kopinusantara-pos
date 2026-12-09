import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Boxes,
  Building2,
  ChefHat,
  Cloud,
  Coffee,
  Database,
  History,
  LogOut,
  Menu,
  ShieldAlert,
  Store,
  X,
} from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { DataProvider, useData } from './contexts/DataContext';
import { AuthScreen } from './components/AuthScreen';
import { PosTerminal } from './components/PosTerminal';
import { BaristaKds } from './components/BaristaKds';
import { TransactionHistory } from './components/TransactionHistory';
import { InventoryManager } from './components/InventoryManager';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { IamAndAudit } from './components/IamAndAudit';
import type { AppModule } from './types/database';
import { canSwitchAllBranches, getAllowedModulesForRole } from './utils/posCalculations';

const NAV_ITEMS: Array<{
  id: AppModule;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'pos', label: 'Kasir POS', icon: Store },
  { id: 'kds', label: 'Barista KDS', icon: ChefHat },
  { id: 'history', label: 'Riwayat Transaksi', icon: History },
  { id: 'inventory', label: 'Stok & Mutasi', icon: Boxes },
  { id: 'analytics', label: 'Dasbor Analitik', icon: BarChart3 },
  { id: 'iam', label: 'IAM & Audit Log', icon: ShieldAlert },
];

function WorkspaceShell() {
  const { user, branches, connectionMode, logout } = useAuth();
  const { activeBranchId, setActiveBranchId, activeBranch, orders } = useData();

  const allowedModules = useMemo(
    () => (user ? getAllowedModulesForRole(user.role) : ['pos' as AppModule]),
    [user]
  );

  const [activeModule, setActiveModule] = useState<AppModule>('pos');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Ensure activeModule stays permitted when user role switches
  useEffect(() => {
    if (!allowedModules.includes(activeModule)) {
      setActiveModule(allowedModules[0] ?? 'pos');
    }
  }, [allowedModules, activeModule]);

  const activeKdsCount = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.branch_id === activeBranchId &&
          (o.kitchen_status === 'queued' ||
            o.kitchen_status === 'brewing' ||
            o.kitchen_status === 'ready')
      ).length,
    [orders, activeBranchId]
  );

  if (!user) {
    return <AuthScreen />;
  }

  const canSwitchBranch = canSwitchAllBranches(user.role);
  const visibleNavItems = NAV_ITEMS.filter((item) => allowedModules.includes(item.id));
  const activeNavMeta = visibleNavItems.find((n) => n.id === activeModule) ?? visibleNavItems[0];

  const renderModule = () => {
    switch (activeModule) {
      case 'pos':
        return <PosTerminal />;
      case 'kds':
        return <BaristaKds />;
      case 'history':
        return <TransactionHistory />;
      case 'inventory':
        return <InventoryManager />;
      case 'analytics':
        return <AnalyticsDashboard />;
      case 'iam':
        return <IamAndAudit />;
      default:
        return <PosTerminal />;
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#1C120C] flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#1C120C]/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation (Espresso Dark #1C120C) */}
      <aside
        aria-label="Navigasi Utama ERP"
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#1C120C] text-[#FAF6F0] flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="px-5 py-5 flex items-center justify-between border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#D97706] flex items-center justify-center text-white shrink-0">
                <Coffee className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold tracking-tight text-white truncate">
                  Kopi Nusantara
                </p>
                <p className="text-[11px] text-[#FAF6F0]/65 truncate">Cloud POS &amp; ERP</p>
              </div>
            </div>

            <button
              type="button"
              aria-label="Tutup Menu Navigasi"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-[#FAF6F0]/75 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3.5 space-y-1">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveModule(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#D97706] text-white font-semibold'
                      : 'text-[#FAF6F0]/80 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'kds' && activeKdsCount > 0 && (
                    <span
                      className={`font-mono text-[11px] font-bold px-1.5 py-0.5 rounded tabular-nums ${
                        isActive ? 'bg-white text-[#1C120C]' : 'bg-white/15 text-white'
                      }`}
                    >
                      {activeKdsCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Account Footer */}
        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="rounded-lg bg-white/5 px-3.5 py-2.5">
            <p className="text-xs font-bold text-white truncate">{user.full_name}</p>
            <p className="text-[11px] text-[#FAF6F0]/70 truncate">{user.email}</p>
            <p className="mt-1 text-[11px] font-semibold text-[#F59E0B] uppercase tracking-wide">
              Peran: {user.role}
            </p>
          </div>

          <button
            type="button"
            onClick={logout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 px-3.5 py-2 text-xs font-semibold text-[#FAF6F0] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar Sesi</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#E5DACB] px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Buka Menu Navigasi"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#DDD2C4] text-[#1C120C] hover:bg-[#FAF6F0] cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-display text-base sm:text-lg font-bold text-[#1C120C] truncate">
              {activeNavMeta?.label ?? 'Workspace'}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Branch Switcher (Owner) or Assigned Branch Label (Manager / Barista) */}
            {canSwitchBranch ? (
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#D97706] hidden sm:block" />
                <select
                  aria-label="Pilih Cabang Operasional"
                  value={activeBranchId}
                  onChange={(e) => setActiveBranchId(e.target.value)}
                  className="rounded-lg border border-[#DDD2C4] bg-[#FAF6F0] px-2.5 py-1.5 text-xs font-semibold text-[#1C120C] focus:border-[#D97706] focus:outline-none max-w-[200px] sm:max-w-none"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-1.5 text-xs font-semibold text-[#5C4332] bg-[#FAF6F0] border border-[#E5DACB] px-3 py-1.5 rounded-lg whitespace-nowrap">
                <Building2 className="w-3.5 h-3.5 text-[#D97706]" />
                <span>
                  {activeBranch?.code} · {activeBranch?.city}
                </span>
              </div>
            )}

            {/* Connection Mode Indicator */}
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap ${
                connectionMode === 'supabase'
                  ? 'border-emerald-200 bg-emerald-50 text-[#059669]'
                  : 'border-amber-200 bg-amber-50 text-[#B45309]'
              }`}
            >
              {connectionMode === 'supabase' ? (
                <>
                  <Cloud className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Supabase Cloud Live</span>
                  <span className="sm:hidden">Cloud Live</span>
                </>
              ) : (
                <>
                  <Database className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Local Sandbox Mode</span>
                  <span className="sm:hidden">Sandbox</span>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {renderModule()}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <DataProvider>
        <WorkspaceShell />
      </DataProvider>
    </AuthProvider>
  );
}
