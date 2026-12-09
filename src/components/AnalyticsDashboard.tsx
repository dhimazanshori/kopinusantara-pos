import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Coffee, Download, Receipt, TrendingUp, Wallet } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import {
  canSwitchAllBranches,
  computeFinancialKpis,
  computeOrderNetProfit,
  formatIDR,
  generateOrdersCsv,
} from '../utils/posCalculations';

export function AnalyticsDashboard() {
  const { user, branches } = useAuth();
  const { activeBranchId, activeBranch, categories, products, orders } = useData();
  const isOwner = user ? canSwitchAllBranches(user.role) : false;

  const [scope, setScope] = useState<'branch' | 'all'>('branch');

  const scopedOrders = useMemo(() => {
    if (isOwner && scope === 'all') {
      return orders;
    }
    return orders.filter((o) => o.branch_id === activeBranchId);
  }, [orders, isOwner, scope, activeBranchId]);

  const kpis = useMemo(() => computeFinancialKpis(scopedOrders), [scopedOrders]);

  const branchNameLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const b of branches) map[b.id] = b.name;
    return map;
  }, [branches]);

  // Daily Sales & Net Profit Trend
  const dailyTrendData = useMemo(() => {
    const bucket: Record<string, { dateKey: string; label: string; revenue: number; profit: number }> = {};
    const validOrders = scopedOrders.filter((o) => o.kitchen_status !== 'cancelled');
    for (const order of validOrders) {
      const d = new Date(order.created_at);
      const dateKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
      if (!bucket[dateKey]) {
        bucket[dateKey] = { dateKey, label, revenue: 0, profit: 0 };
      }
      bucket[dateKey].revenue += order.grand_total;
      bucket[dateKey].profit += computeOrderNetProfit(order);
    }
    return Object.values(bucket).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }, [scopedOrders]);

  // Category Revenue Composition
  const categoryBreakdownData = useMemo(() => {
    const prodToCat: Record<string, string> = {};
    for (const p of products) prodToCat[p.id] = p.category_id;
    const catName: Record<string, string> = {};
    for (const c of categories) catName[c.id] = c.name;

    const totals: Record<string, { category: string; sales: number; qty: number }> = {};
    for (const order of scopedOrders) {
      if (order.kitchen_status === 'cancelled') continue;
      for (const item of order.order_items) {
        const cid = prodToCat[item.product_id] ?? 'other';
        const cname = catName[cid] ?? 'Lainnya';
        if (!totals[cname]) totals[cname] = { category: cname, sales: 0, qty: 0 };
        totals[cname].sales += item.line_total;
        totals[cname].qty += item.qty;
      }
    }
    return Object.values(totals).sort((a, b) => b.sales - a.sales);
  }, [scopedOrders, products, categories]);

  const paymentMethodSummary = useMemo(() => {
    const counts: Record<string, { method: string; total: number; count: number }> = {
      cash: { method: 'Tunai', total: 0, count: 0 },
      qris: { method: 'QRIS', total: 0, count: 0 },
      card: { method: 'Kartu', total: 0, count: 0 },
    };
    for (const order of scopedOrders) {
      if (order.kitchen_status === 'cancelled') continue;
      const key = order.payment_method;
      if (!counts[key]) counts[key] = { method: key, total: 0, count: 0 };
      counts[key].total += order.grand_total;
      counts[key].count += 1;
    }
    return Object.values(counts);
  }, [scopedOrders]);

  const handleDownloadCsv = () => {
    const csv = generateOrdersCsv(scopedOrders, branchNameLookup);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    const label = isOwner && scope === 'all' ? 'semua-cabang' : activeBranch?.code ?? 'cabang';
    anchor.download = `jurnal-keuangan-${label}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header Scope & CSV Action */}
      <div className="rounded-xl border border-[#E5DACB] bg-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#1C120C]">
            Dasbor Analitik Keuangan &amp; Jurnal Otomatis
          </h2>
          <p className="text-xs text-[#6E5644]">
            {isOwner && scope === 'all'
              ? 'Konsolidasi seluruh jaringan cabang Kopi Nusantara'
              : `Laporan cabang ${activeBranch?.name ?? '-'}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isOwner && (
            <div className="flex items-center gap-1 p-1 bg-[#F4ECE1] rounded-lg" role="group" aria-label="Cakupan Laporan">
              <button
                type="button"
                onClick={() => setScope('branch')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  scope === 'branch'
                    ? 'bg-white text-[#1C120C] shadow-xs'
                    : 'text-[#6E5644] hover:text-[#1C120C]'
                }`}
              >
                Cabang Aktif
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  scope === 'all'
                    ? 'bg-white text-[#1C120C] shadow-xs'
                    : 'text-[#6E5644] hover:text-[#1C120C]'
                }`}
              >
                Semua Cabang
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1C120C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2F1F15] cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#D97706]" />
            <span>Download Laporan CSV</span>
          </button>
        </div>
      </div>

      {/* 4 Main KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E5DACB] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#6E5644]">
            <span>Total Pendapatan Kotor</span>
            <Wallet className="w-4 h-4 text-[#D97706]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#1C120C] tabular-nums">
            {formatIDR(kpis.grossRevenue)}
          </p>
          <p className="mt-1 text-[11px] text-[#6E5644]">
            Dari {kpis.completedCount} transaksi valid (termasuk PPN)
          </p>
        </div>

        <div className="rounded-xl border border-[#E5DACB] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#6E5644]">
            <span>Estimasi Laba Bersih</span>
            <TrendingUp className="w-4 h-4 text-[#059669]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#059669] tabular-nums">
            {formatIDR(kpis.netProfit)}
          </p>
          <p className="mt-1 text-[11px] text-[#6E5644]">
            Setelah dikurangi PPN 11% &amp; HPP aktual item
          </p>
        </div>

        <div className="rounded-xl border border-[#E5DACB] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#6E5644]">
            <span>Total Cup / Item Terjual</span>
            <Coffee className="w-4 h-4 text-[#D97706]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#1C120C] tabular-nums">
            {kpis.totalItemsSold}
          </p>
          <p className="mt-1 text-[11px] text-[#6E5644]">
            Akumulasi seluruh unit minuman &amp; produk
          </p>
        </div>

        <div className="rounded-xl border border-[#E5DACB] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#6E5644]">
            <span>Rata-rata Nilai Transaksi</span>
            <Receipt className="w-4 h-4 text-[#1C120C]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#1C120C] tabular-nums">
            {formatIDR(kpis.averageOrderValue)}
          </p>
          <p className="mt-1 text-[11px] text-[#6E5644]">
            Average order value (AOV) per struk
          </p>
        </div>
      </div>

      {/* Recharts Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-xl border border-[#E5DACB] bg-white p-5">
          <div className="mb-4">
            <h3 className="font-display text-sm font-bold text-[#1C120C]">
              Tren Penjualan Harian vs Estimasi Laba Bersih
            </h3>
            <p className="text-xs text-[#6E5644]">
              Perbandingan omzet kotor dan laba bersih pasca-HPP &amp; pajak
            </p>
          </div>
          <div className="h-72 w-full">
            {dailyTrendData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#8C7462]">
                Belum ada data penjualan untuk ditampilkan di grafik.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyTrendData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#D97706" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#D97706" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="profGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFE6DA" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5C4332' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#5C4332' }}
                    tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      formatIDR(Number(value) || 0),
                      name === 'revenue' ? 'Pendapatan Kotor' : 'Laba Bersih',
                    ]}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E5DACB',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#D97706"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#revGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="profit"
                    stroke="#059669"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#profGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-[#E5DACB] bg-white p-5 flex flex-col justify-between gap-4">
          <div>
            <h3 className="font-display text-sm font-bold text-[#1C120C]">
              Komposisi Penjualan per Kategori
            </h3>
            <p className="text-xs text-[#6E5644]">Kontribusi omzet per lini produk</p>
          </div>
          <div className="h-52 w-full">
            {categoryBreakdownData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#8C7462]">
                Belum ada data kategori.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryBreakdownData} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFE6DA" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 11, fill: '#5C4332' }}
                    tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={105}
                    tick={{ fontSize: 11, fill: '#1C120C' }}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [formatIDR(Number(value) || 0), 'Penjualan']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E5DACB',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="sales" fill="#1C120C" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="border-t border-[#EFE6DA] pt-3 grid grid-cols-3 gap-2 text-xs">
            {paymentMethodSummary.map((pm) => (
              <div key={pm.method} className="rounded-lg bg-[#FAF6F0] px-2.5 py-2">
                <p className="text-[11px] text-[#6E5644]">
                  {pm.method} ({pm.count}x)
                </p>
                <p className="font-mono font-bold text-[#1C120C] tabular-nums mt-0.5">
                  {formatIDR(pm.total)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Automated Financial Journal Table */}
      <div className="rounded-xl border border-[#E5DACB] bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EFE6DA] flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-[#1C120C]">
            Jurnal Keuangan Otomatis Transaksi POS
          </h3>
          <span className="text-xs text-[#6E5644] tabular-nums">
            {scopedOrders.length} Entri Jurnal
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EFE6DA] bg-[#FAF6F0]/80 text-[11px] font-semibold text-[#5C4332]">
                <th className="py-3 px-4">Invoice</th>
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Cabang</th>
                <th className="py-3 px-4">Metode</th>
                <th className="py-3 px-4 text-right">Subtotal</th>
                <th className="py-3 px-4 text-right">Diskon</th>
                <th className="py-3 px-4 text-right">PPN 11%</th>
                <th className="py-3 px-4 text-right">HPP</th>
                <th className="py-3 px-4 text-right">Laba Bersih</th>
                <th className="py-3 px-4 text-right">Grand Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2EAE0] text-xs">
              {scopedOrders.map((order) => {
                const cogs = order.order_items.reduce(
                  (sum, i) => sum + i.cost_price_snapshot * i.qty,
                  0
                );
                const netProfit = computeOrderNetProfit(order);
                return (
                  <tr key={order.id} className="hover:bg-[#FAF6F0]/50">
                    <td className="py-3 px-4 font-mono font-semibold text-[#1C120C] whitespace-nowrap">
                      {order.invoice_number}
                    </td>
                    <td className="py-3 px-4 text-[#5C4332] whitespace-nowrap tabular-nums">
                      {new Date(order.created_at).toLocaleDateString('id-ID')}
                    </td>
                    <td className="py-3 px-4 text-[#5C4332] whitespace-nowrap">
                      {branchNameLookup[order.branch_id] ?? order.branch_id}
                    </td>
                    <td className="py-3 px-4 uppercase font-mono text-[11px] text-[#5C4332]">
                      {order.payment_method}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatIDR(order.subtotal)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#059669]">
                      {order.discount_amount > 0 ? `-${formatIDR(order.discount_amount)}` : '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#6E5644]">
                      {formatIDR(order.tax_amount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#6E5644]">
                      {formatIDR(cogs)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#059669]">
                      {formatIDR(netProfit)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#1C120C]">
                      {formatIDR(order.grand_total)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
