import { useMemo, useState } from 'react';
import { Receipt, Search } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import type { OrderWithItems } from '../types/database';
import { formatIDR } from '../utils/posCalculations';
import { ReceiptModal } from './ReceiptModal';

const statusLabelMap: Record<string, { label: string; style: string }> = {
  queued: { label: 'Antrean', style: 'text-[#B45309]' },
  brewing: { label: 'Diramu', style: 'text-[#D97706]' },
  ready: { label: 'Siap Ambil', style: 'text-[#059669]' },
  completed: { label: 'Selesai', style: 'text-[#059669]' },
  cancelled: { label: 'Dibatalkan', style: 'text-red-700' },
};

export function TransactionHistory() {
  const { branches, profiles } = useAuth();
  const { activeBranchId, orders } = useData();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedOrder, setSelectedOrder] = useState<OrderWithItems | null>(null);

  const profileNameLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of profiles) map[p.id] = p.full_name;
    return map;
  }, [profiles]);

  const branchOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (order.branch_id !== activeBranchId) return false;
      if (statusFilter !== 'all' && order.kitchen_status !== statusFilter) return false;
      if (!q) return true;
      return (
        order.invoice_number.toLowerCase().includes(q) ||
        order.customer_name.toLowerCase().includes(q)
      );
    });
  }, [orders, activeBranchId, statusFilter, searchQuery]);

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#E5DACB] bg-white p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8C7462] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Cari riwayat invoice atau nama pelanggan"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nomor invoice atau nama pelanggan..."
            className="w-full rounded-lg border border-[#DDD2C4] bg-[#FAF6F0]/60 pl-10 pr-4 py-2 text-sm text-[#1C120C] focus:border-[#D97706] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto" role="tablist" aria-label="Filter Status Pesanan">
          {[
            { id: 'all', label: 'Semua' },
            { id: 'queued', label: 'Antrean' },
            { id: 'brewing', label: 'Diramu' },
            { id: 'ready', label: 'Siap Ambil' },
            { id: 'completed', label: 'Selesai' },
            { id: 'cancelled', label: 'Batal' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-[#1C120C] text-white'
                  : 'bg-[#F4ECE1] text-[#5C4332] hover:bg-[#EADFD0]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-[#E5DACB] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EFE6DA] bg-[#FAF6F0]/80 text-[11px] font-semibold text-[#5C4332]">
                <th className="py-3 px-4">Invoice</th>
                <th className="py-3 px-4">Waktu</th>
                <th className="py-3 px-4">Pelanggan &amp; Tipe</th>
                <th className="py-3 px-4">Item</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Metode</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Struk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2EAE0] text-xs">
              {branchOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#8C7462]">
                    Belum ada riwayat transaksi yang sesuai filter di cabang ini.
                  </td>
                </tr>
              ) : (
                branchOrders.map((order) => {
                  const statusMeta = statusLabelMap[order.kitchen_status] ?? {
                    label: order.kitchen_status,
                    style: 'text-[#5C4332]',
                  };
                  return (
                    <tr key={order.id} className="hover:bg-[#FAF6F0]/60 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold text-[#1C120C] whitespace-nowrap">
                        {order.invoice_number}
                      </td>
                      <td className="py-3 px-4 text-[#5C4332] whitespace-nowrap tabular-nums">
                        {new Date(order.created_at).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#1C120C]">{order.customer_name}</p>
                        <p className="text-[11px] text-[#6E5644]">
                          {order.order_type === 'dine_in' && order.table_number
                            ? `Dine-in · Meja ${order.table_number}`
                            : 'Takeaway'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-[#5C4332] max-w-xs truncate">
                        {order.order_items.map((i) => `${i.qty}x ${i.product_name}`).join(', ')}
                      </td>
                      <td className={`py-3 px-4 font-semibold whitespace-nowrap ${statusMeta.style}`}>
                        {statusMeta.label}
                      </td>
                      <td className="py-3 px-4 uppercase font-mono text-[11px] text-[#5C4332]">
                        {order.payment_method}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#1C120C] tabular-nums whitespace-nowrap">
                        {formatIDR(order.grand_total)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(order)}
                          aria-label={`Lihat struk ${order.invoice_number}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#DDD2C4] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1C120C] hover:border-[#D97706] cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5 text-[#D97706]" />
                          <span>Struk</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ReceiptModal
        order={selectedOrder}
        branch={branches.find((b) => b.id === selectedOrder?.branch_id)}
        cashierName={
          (selectedOrder && profileNameLookup[selectedOrder.cashier_id]) || 'Kasir Cabang'
        }
        onClose={() => setSelectedOrder(null)}
      />
    </div>
  );
}
