import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, Flame, Radio, XCircle } from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import type { KitchenStatus, OrderWithItems } from '../types/database';

function formatElapsed(createdAtIso: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(createdAtIso).getTime()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function BaristaKds() {
  const { connectionMode } = useAuth();
  const { activeBranchId, activeBranch, orders, updateOrderKitchenStatus } = useData();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const branchOrders = useMemo(
    () =>
      orders
        .filter((o) => o.branch_id === activeBranchId)
        .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()),
    [orders, activeBranchId]
  );

  const queuedOrders = branchOrders.filter((o) => o.kitchen_status === 'queued');
  const brewingOrders = branchOrders.filter((o) => o.kitchen_status === 'brewing');
  const readyOrders = branchOrders.filter((o) => o.kitchen_status === 'ready');

  const handleAdvance = async (orderId: string, nextStatus: KitchenStatus) => {
    setUpdatingId(orderId);
    await updateOrderKitchenStatus(orderId, nextStatus);
    setUpdatingId(null);
  };

  const renderColumn = (params: {
    title: string;
    subtitle: string;
    items: OrderWithItems[];
    nextStatus: KitchenStatus;
    actionLabel: string;
    accentColor: string;
    icon: React.ReactNode;
    allowCancel?: boolean;
  }) => (
    <section
      aria-label={params.title}
      className="rounded-xl border border-[#E5DACB] bg-white flex flex-col min-h-[460px]"
    >
      <div className="px-4 py-3.5 border-b border-[#EFE6DA] flex items-center justify-between gap-2 bg-[#FAF6F0]/70 rounded-t-xl">
        <div className="flex items-center gap-2">
          {params.icon}
          <div>
            <h3 className="font-display text-sm font-bold text-[#1C120C]">{params.title}</h3>
            <p className="text-[11px] text-[#6E5644]">{params.subtitle}</p>
          </div>
        </div>
        <span className="font-mono text-xs font-bold text-[#1C120C] bg-white border border-[#DDD2C4] px-2.5 py-1 rounded-md tabular-nums">
          {params.items.length}
        </span>
      </div>

      <div className="p-3.5 space-y-3 flex-1 overflow-y-auto">
        {params.items.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#8C7462]">
            Tidak ada tiket pesanan di tahap ini.
          </div>
        ) : (
          params.items.map((order) => {
            const elapsedStr = formatElapsed(order.created_at, nowMs);
            const elapsedMinutes = Math.floor(
              (nowMs - new Date(order.created_at).getTime()) / 60000
            );
            const isOverdue = elapsedMinutes >= 10;

            return (
              <article
                key={order.id}
                className="rounded-lg border border-[#E5DACB] bg-[#FAF6F0]/50 p-3.5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs font-bold text-[#1C120C]">
                      {order.invoice_number}
                    </p>
                    <p className="text-xs font-semibold text-[#5C4332] mt-0.5">
                      {order.customer_name} ·{' '}
                      {order.order_type === 'dine_in' && order.table_number
                        ? `Meja ${order.table_number}`
                        : 'Takeaway'}
                    </p>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums px-2 py-1 rounded ${
                      isOverdue
                        ? 'bg-red-50 text-red-700 border border-red-200'
                        : 'bg-white text-[#1C120C] border border-[#DDD2C4]'
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    <span>{elapsedStr}</span>
                  </div>
                </div>

                <ul className="space-y-2 border-y border-[#EFE6DA] py-2.5">
                  {order.order_items.map((item) => (
                    <li key={item.id} className="text-xs">
                      <div className="font-semibold text-[#1C120C]">
                        <span className="font-mono text-[#D97706] mr-1.5">{item.qty}x</span>
                        {item.product_name}
                      </div>
                      {item.modifiers_summary && item.modifiers_summary !== 'Standard' && (
                        <p className="text-[11px] text-[#5C4332] pl-5 mt-0.5">
                          {item.modifiers_summary}
                        </p>
                      )}
                      {item.notes && (
                        <p className="text-[11px] font-medium text-[#B45309] pl-5 mt-0.5">
                          Catatan: {item.notes}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={updatingId === order.id}
                    onClick={() => handleAdvance(order.id, params.nextStatus)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 ${params.accentColor}`}
                  >
                    <span>{params.actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  {params.allowCancel && (
                    <button
                      type="button"
                      disabled={updatingId === order.id}
                      aria-label={`Batalkan pesanan ${order.invoice_number}`}
                      onClick={() => handleAdvance(order.id, 'cancelled')}
                      className="p-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5DACB] bg-white px-5 py-3.5">
        <div>
          <h2 className="font-display text-base font-bold text-[#1C120C]">
            Barista Kitchen Display System (KDS)
          </h2>
          <p className="text-xs text-[#6E5644]">
            Cabang: {activeBranch?.name ?? '-'} · Antrean aktif diperbarui otomatis
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium text-[#5C4332]">
          <Radio className="w-4 h-4 text-[#059669]" />
          <span>
            {connectionMode === 'supabase'
              ? 'Supabase Realtime Active (postgres_changes)'
              : 'Live Sandbox Sync Active'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {renderColumn({
          title: 'Antrean Baru',
          subtitle: 'Pesanan masuk dari kasir (queued)',
          items: queuedOrders,
          nextStatus: 'brewing',
          actionLabel: 'Mulai Racik',
          accentColor: 'bg-[#1C120C] hover:bg-[#2F1F15]',
          icon: <Clock className="w-4 h-4 text-[#D97706]" />,
          allowCancel: true,
        })}

        {renderColumn({
          title: 'Sedang Diramu',
          subtitle: 'Dalam proses penyeduhan (brewing)',
          items: brewingOrders,
          nextStatus: 'ready',
          actionLabel: 'Siap Diambil',
          accentColor: 'bg-[#D97706] hover:bg-[#B45309]',
          icon: <Flame className="w-4 h-4 text-[#D97706]" />,
        })}

        {renderColumn({
          title: 'Siap Diambil',
          subtitle: 'Menunggu serah terima pelanggan (ready)',
          items: readyOrders,
          nextStatus: 'completed',
          actionLabel: 'Selesaikan',
          accentColor: 'bg-[#059669] hover:bg-[#047857]',
          icon: <CheckCircle2 className="w-4 h-4 text-[#059669]" />,
        })}
      </div>
    </div>
  );
}
