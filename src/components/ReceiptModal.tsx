import { Printer, X } from 'lucide-react';
import type { Branch, OrderWithItems } from '../types/database';
import { formatIDR } from '../utils/posCalculations';

interface ReceiptModalProps {
  order: OrderWithItems | null;
  branch: Branch | undefined;
  cashierName: string;
  onClose: () => void;
}

const paymentLabelMap: Record<string, string> = {
  cash: 'Tunai',
  qris: 'QRIS Dinamis',
  card: 'Kartu Debit / Kredit',
};

export function ReceiptModal({ order, branch, cashierName, onClose }: ReceiptModalProps) {
  if (!order) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C120C]/65 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-[#E5DACB] bg-white shadow-xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="no-print flex items-center justify-between px-5 py-3.5 border-b border-[#EFE6DA] bg-[#FAF6F0]">
          <h3 id="receipt-modal-title" className="font-display text-base font-bold text-[#1C120C]">
            Struk Digital Pembayaran
          </h3>
          <button
            type="button"
            aria-label="Tutup Struk Digital"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#6E5644] hover:bg-[#EDE4D8] hover:text-[#1C120C] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Thermal Receipt Body */}
        <div className="overflow-y-auto p-6 bg-white">
          <div id="thermal-receipt-printable" className="font-mono text-xs text-[#1C120C] space-y-4">
            <div className="text-center border-b border-dashed border-[#C7B7A5] pb-3">
              <p className="font-display text-base font-bold tracking-tight">
                KOPI NUSANTARA CLOUD
              </p>
              <p className="text-[11px] font-semibold mt-0.5">{branch?.name ?? 'Cabang Utama'}</p>
              <p className="text-[11px] text-[#5C4332]">{branch?.address ?? 'Indonesia'}</p>
            </div>

            <div className="space-y-1 text-[11px] border-b border-dashed border-[#C7B7A5] pb-3">
              <div className="flex justify-between">
                <span className="text-[#6E5644]">No. Invoice</span>
                <span className="font-semibold">{order.invoice_number}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6E5644]">Tanggal</span>
                <span>{new Date(order.created_at).toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6E5644]">Kasir</span>
                <span>{cashierName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6E5644]">Pelanggan</span>
                <span>
                  {order.customer_name}
                  {order.order_type === 'dine_in' && order.table_number
                    ? ` (Meja ${order.table_number})`
                    : ' (Takeaway)'}
                </span>
              </div>
            </div>

            <div className="space-y-2.5 border-b border-dashed border-[#C7B7A5] pb-3">
              {order.order_items.map((item) => (
                <div key={item.id} className="space-y-0.5">
                  <div className="flex justify-between gap-2 font-semibold">
                    <span>
                      {item.qty}x {item.product_name}
                    </span>
                    <span className="tabular-nums shrink-0">{formatIDR(item.line_total)}</span>
                  </div>
                  {item.modifiers_summary && item.modifiers_summary !== 'Standard' && (
                    <p className="text-[10px] text-[#6E5644] pl-3">
                      + {item.modifiers_summary}
                      {item.modifiers_delta > 0 ? ` (${formatIDR(item.modifiers_delta)}/cup)` : ''}
                    </p>
                  )}
                  {item.notes && (
                    <p className="text-[10px] text-[#B45309] pl-3">Catatan: {item.notes}</p>
                  )}
                </div>
              ))}
            </div>

            <div className="space-y-1 text-[11px] border-b border-dashed border-[#C7B7A5] pb-3">
              <div className="flex justify-between">
                <span className="text-[#6E5644]">Subtotal</span>
                <span className="tabular-nums">{formatIDR(order.subtotal)}</span>
              </div>
              {order.discount_amount > 0 && (
                <div className="flex justify-between text-[#059669]">
                  <span>
                    Diskon {order.voucher_code ? `(${order.voucher_code})` : ''}
                  </span>
                  <span className="tabular-nums">-{formatIDR(order.discount_amount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#6E5644]">PPN (11%)</span>
                <span className="tabular-nums">{formatIDR(order.tax_amount)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold pt-1 border-t border-[#EFE6DA]">
                <span>GRAND TOTAL</span>
                <span className="tabular-nums">{formatIDR(order.grand_total)}</span>
              </div>
            </div>

            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-[#6E5644]">Metode Bayar</span>
                <span className="font-semibold">
                  {paymentLabelMap[order.payment_method] ?? order.payment_method}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6E5644]">Dibayar</span>
                <span className="tabular-nums">{formatIDR(order.cash_received)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6E5644]">Kembalian</span>
                <span className="tabular-nums">{formatIDR(order.change_amount)}</span>
              </div>
            </div>

            <div className="text-center pt-3 text-[10px] text-[#6E5644]">
              <p>Terima kasih telah menikmati kopi racikan Nusantara.</p>
              <p>Simpan struk ini sebagai bukti transaksi resmi.</p>
            </div>
          </div>
        </div>

        <div className="no-print flex items-center gap-3 px-5 py-4 border-t border-[#EFE6DA] bg-[#FAF6F0]">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#1C120C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#2F1F15] transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 text-[#D97706]" />
            <span>Cetak Struk</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#DDD2C4] bg-white px-4 py-2.5 text-sm font-semibold text-[#1C120C] hover:bg-[#EDE4D8] transition-colors cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
