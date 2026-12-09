import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Check,
  CreditCard,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Tag,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import type {
  CartItem,
  Modifier,
  OrderType,
  OrderWithItems,
  PaymentMethod,
  Product,
} from '../types/database';
import {
  buildModifiersSummary,
  calculatePaymentSettlement,
  calculatePosTotals,
  computeCartLineTotal,
  formatIDR,
} from '../utils/posCalculations';
import { ProductImage } from './ProductImage';
import { ReceiptModal } from './ReceiptModal';

export function PosTerminal() {
  const { user } = useAuth();
  const {
    activeBranchId,
    activeBranch,
    categories,
    products,
    modifiers,
    inventory,
    vouchers,
    processPosCheckout,
  } = useData();

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cart, setCart] = useState<CartItem[]>([]);

  // Order metadata & payment state
  const [orderType, setOrderType] = useState<OrderType>('dine_in');
  const [customerName, setCustomerName] = useState<string>('');
  const [tableNumber, setTableNumber] = useState<string>('01');
  const [voucherInput, setVoucherInput] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [cashReceivedStr, setCashReceivedStr] = useState<string>('');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [isProcessingCheckout, setIsProcessingCheckout] = useState<boolean>(false);
  const [completedReceiptOrder, setCompletedReceiptOrder] = useState<OrderWithItems | null>(null);

  // Beverage Customizer Modal state
  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(null);
  const [selectedSingleMods, setSelectedSingleMods] = useState<Record<string, string>>({});
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [customizerNotes, setCustomizerNotes] = useState<string>('');

  const stockByProductId = useMemo(() => {
    const map: Record<string, number> = {};
    for (const inv of inventory) {
      if (inv.branch_id === activeBranchId) {
        map[inv.product_id] = inv.stock_qty;
      }
    }
    return map;
  }, [inventory, activeBranchId]);

  const cartQtyByProductId = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of cart) {
      map[item.product.id] = (map[item.product.id] ?? 0) + item.qty;
    }
    return map;
  }, [cart]);

  const categoryNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const cat of categories) {
      map[cat.id] = cat.name;
    }
    return map;
  }, [categories]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.is_active) return false;
      if (selectedCategoryId !== 'all' && p.category_id !== selectedCategoryId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategoryId, searchQuery]);

  const modifierGroups = useMemo(() => {
    const singleGroups = ['Temperature', 'Sugar Level', 'Size'];
    const grouped: Record<string, Modifier[]> = {
      Temperature: [],
      'Sugar Level': [],
      Size: [],
      'Add-Ons': [],
    };
    for (const mod of modifiers) {
      if (!mod.is_active) continue;
      if (!grouped[mod.group_name]) grouped[mod.group_name] = [];
      grouped[mod.group_name].push(mod);
    }
    return { singleGroups, grouped };
  }, [modifiers]);

  const posTotals = useMemo(
    () =>
      calculatePosTotals({
        items: cart,
        taxRate: activeBranch?.tax_rate ?? 0.11,
        voucherCode: voucherInput,
        vouchers,
      }),
    [cart, activeBranch, voucherInput, vouchers]
  );

  const cashReceivedNum = Number(cashReceivedStr.replace(/\D/g, '')) || 0;
  const paymentSettlement = useMemo(
    () => calculatePaymentSettlement(paymentMethod, posTotals.grandTotal, cashReceivedNum),
    [paymentMethod, posTotals.grandTotal, cashReceivedNum]
  );

  const openCustomizerOrAdd = (product: Product) => {
    setCheckoutError(null);
    const totalStock = stockByProductId[product.id] ?? 0;
    const inCart = cartQtyByProductId[product.id] ?? 0;
    if (totalStock - inCart <= 0) {
      setCheckoutError(`Stok "${product.name}" habis untuk cabang ini.`);
      return;
    }

    if (!product.is_customizable) {
      addItemToCart(product, [], '');
      return;
    }

    const defaults: Record<string, string> = {};
    for (const grp of modifierGroups.singleGroups) {
      const opts = modifierGroups.grouped[grp] ?? [];
      const def = opts.find((o) => o.is_default) ?? opts[0];
      if (def) defaults[grp] = def.id;
    }
    setSelectedSingleMods(defaults);
    setSelectedAddonIds([]);
    setCustomizerNotes('');
    setCustomizingProduct(product);
  };

  const addItemToCart = (product: Product, selectedMods: Modifier[], notes: string) => {
    const { summary, delta } = buildModifiersSummary(selectedMods);
    const cleanNotes = notes.trim();
    const modIds = selectedMods.map((m) => m.id).sort().join('|');
    const cartKey = `${product.id}__${modIds}__${cleanNotes}`;

    setCart((prev) => {
      const existing = prev.find((c) => c.cartKey === cartKey);
      if (existing) {
        return prev.map((c) => (c.cartKey === cartKey ? { ...c, qty: c.qty + 1 } : c));
      }
      return [
        ...prev,
        {
          cartKey,
          product,
          qty: 1,
          selectedModifiers: selectedMods,
          modifiersSummary: summary,
          modifiersDelta: delta,
          notes: cleanNotes,
        },
      ];
    });
  };

  const handleConfirmCustomizer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customizingProduct) return;

    const chosen: Modifier[] = [];
    for (const grp of modifierGroups.singleGroups) {
      const chosenId = selectedSingleMods[grp];
      const mod = modifiers.find((m) => m.id === chosenId);
      if (mod) chosen.push(mod);
    }
    for (const addonId of selectedAddonIds) {
      const mod = modifiers.find((m) => m.id === addonId);
      if (mod) chosen.push(mod);
    }

    addItemToCart(customizingProduct, chosen, customizerNotes);
    setCustomizingProduct(null);
  };

  const updateCartItemQty = (cartKey: string, delta: number) => {
    setCheckoutError(null);
    setCart((prev) => {
      const target = prev.find((i) => i.cartKey === cartKey);
      if (!target) return prev;
      if (delta > 0) {
        const available = stockByProductId[target.product.id] ?? 0;
        const currentProductQty = cartQtyByProductId[target.product.id] ?? 0;
        if (currentProductQty + delta > available) {
          setCheckoutError(
            `Maksimal stok tersedia untuk "${target.product.name}" adalah ${available}.`
          );
          return prev;
        }
      }
      return prev
        .map((item) => (item.cartKey === cartKey ? { ...item, qty: item.qty + delta } : item))
        .filter((item) => item.qty > 0);
    });
  };

  const handleCompletePayment = async () => {
    setCheckoutError(null);
    if (cart.length === 0) {
      setCheckoutError('Tambahkan minimal 1 menu ke keranjang.');
      return;
    }
    if (orderType === 'dine_in' && !tableNumber.trim()) {
      setCheckoutError('Masukkan nomor meja untuk pesanan Dine-in.');
      return;
    }
    const finalCustomerName =
      customerName.trim() ||
      (orderType === 'dine_in' ? `Tamu Meja ${tableNumber.trim()}` : 'Pelanggan Takeaway');

    if (!paymentSettlement.valid) {
      setCheckoutError(paymentSettlement.error || 'Nominal pembayaran belum valid.');
      return;
    }

    setIsProcessingCheckout(true);
    const result = await processPosCheckout({
      p_branch_id: activeBranchId,
      p_cashier_id: user?.id ?? 'cashier-unknown',
      p_customer_name: finalCustomerName,
      p_table_number: orderType === 'dine_in' ? tableNumber.trim() : null,
      p_order_type: orderType,
      p_payment_method: paymentMethod,
      p_subtotal: posTotals.subtotal,
      p_discount_amount: posTotals.discountAmount,
      p_tax_amount: posTotals.taxAmount,
      p_grand_total: posTotals.grandTotal,
      p_cash_received: paymentSettlement.cashReceived,
      p_change_amount: paymentSettlement.changeAmount,
      p_voucher_code: posTotals.appliedVoucher?.code ?? null,
      p_items: cart.map((item) => ({
        product_id: item.product.id,
        product_name: item.product.name,
        qty: item.qty,
        unit_price: item.product.base_price,
        cost_price_snapshot: item.product.cost_price,
        modifiers_summary: item.modifiersSummary,
        modifiers_delta: item.modifiersDelta,
        line_total: computeCartLineTotal(item),
        notes: item.notes || null,
      })),
    });
    setIsProcessingCheckout(false);

    if (!result.success) {
      setCheckoutError(result.error || 'Gagal menyelesaikan transaksi POS.');
      return;
    }

    setCart([]);
    setCustomerName('');
    setVoucherInput('');
    setCashReceivedStr('');
    if (result.order) {
      setCompletedReceiptOrder(result.order);
    }
  };

  const customizerSelectedPreview = useMemo(() => {
    const chosen: Modifier[] = [];
    for (const grp of modifierGroups.singleGroups) {
      const mod = modifiers.find((m) => m.id === selectedSingleMods[grp]);
      if (mod) chosen.push(mod);
    }
    for (const id of selectedAddonIds) {
      const mod = modifiers.find((m) => m.id === id);
      if (mod) chosen.push(mod);
    }
    return buildModifiersSummary(chosen);
  }, [modifierGroups, modifiers, selectedSingleMods, selectedAddonIds]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Catalog & Filters */}
      <div className="xl:col-span-7 2xl:col-span-8 space-y-5">
        {/* Search & Category Controls */}
        <div className="rounded-xl border border-[#E5DACB] bg-white p-4 space-y-3.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#8C7462] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Cari menu atau SKU"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama kopi, pastry, atau SKU (mis. ESP-001)..."
              className="w-full rounded-lg border border-[#DDD2C4] bg-[#FAF6F0]/60 pl-10 pr-4 py-2.5 text-sm text-[#1C120C] placeholder:text-[#8C7462] focus:border-[#D97706] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D97706]/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Kategori Menu">
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategoryId === 'all'}
              onClick={() => setSelectedCategoryId('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategoryId === 'all'
                  ? 'bg-[#1C120C] text-white'
                  : 'bg-[#F4ECE1] text-[#5C4332] hover:bg-[#EADFD0]'
              }`}
            >
              Semua Menu
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={selectedCategoryId === cat.id}
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedCategoryId === cat.id
                    ? 'bg-[#1C120C] text-white'
                    : 'bg-[#F4ECE1] text-[#5C4332] hover:bg-[#EADFD0]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-xl border border-[#E5DACB] bg-white p-12 text-center">
            <p className="font-display text-base font-semibold text-[#1C120C]">
              Menu tidak ditemukan
            </p>
            <p className="mt-1 text-sm text-[#6E5644]">
              Coba kata kunci lain atau pilih kategori menu yang berbeda.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredProducts.map((product) => {
              const branchStock = stockByProductId[product.id] ?? 0;
              const inCartQty = cartQtyByProductId[product.id] ?? 0;
              const remainingStock = Math.max(0, branchStock - inCartQty);
              const isOutOfStock = branchStock <= 0;
              const isMaxedInCart = remainingStock <= 0 && !isOutOfStock;

              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={isOutOfStock || isMaxedInCart}
                  onClick={() => openCustomizerOrAdd(product)}
                  aria-label={`Pilih ${product.name}`}
                  className={`group flex flex-col text-left rounded-xl border bg-white overflow-hidden transition-all ${
                    isOutOfStock
                      ? 'border-[#E5DACB] opacity-60 cursor-not-allowed'
                      : isMaxedInCart
                        ? 'border-amber-300 opacity-80 cursor-not-allowed'
                        : 'border-[#E5DACB] hover:border-[#D97706] hover:shadow-md cursor-pointer'
                  }`}
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F4ECE1]">
                    <ProductImage
                      src={product.image_url}
                      alt={product.name}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                    />
                    {isOutOfStock && (
                      <div className="absolute inset-0 bg-[#1C120C]/60 flex items-center justify-center">
                        <span className="text-xs font-bold tracking-wide text-white bg-red-700 px-3 py-1 rounded-md">
                          Stok Habis
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E5644]">
                        <span>{categoryNameById[product.category_id] ?? 'Menu'}</span>
                        <span className="font-mono">{product.sku}</span>
                      </div>
                      <h3 className="mt-1 font-display text-sm font-bold text-[#1C120C] leading-snug line-clamp-2">
                        {product.name}
                      </h3>
                      <p className="mt-1 text-xs text-[#6E5644] line-clamp-2">
                        {product.description}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-[#F2EAE0] flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-[#1C120C] tabular-nums">
                        {formatIDR(product.base_price)}
                      </span>
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          branchStock <= 0
                            ? 'text-red-700'
                            : branchStock <= 10
                              ? 'text-[#B45309]'
                              : 'text-[#059669]'
                        }`}
                      >
                        Stok: {remainingStock}
                        {product.is_customizable ? ' · Kustom' : ''}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Cart & Payment Settlement Panel */}
      <aside
        aria-label="Keranjang Pesanan dan Pembayaran"
        className="xl:col-span-5 2xl:col-span-4 rounded-xl border border-[#E5DACB] bg-white p-4 space-y-3.5 xl:sticky xl:top-18 xl:max-h-[calc(100vh-5.5rem)] xl:overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-[#EFE6DA] pb-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#1C120C]">
              Keranjang Kasir
            </h2>
            <p className="text-xs text-[#6E5644] mt-0.5">
              {activeBranch?.name ?? 'Cabang Aktif'}
            </p>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setCart([]);
                setCheckoutError(null);
              }}
              className="text-xs font-semibold text-red-700 hover:text-red-800 cursor-pointer"
            >
              Kosongkan
            </button>
          )}
        </div>

        {/* Dine-in / Takeaway Toggle & Customer Input */}
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#F4ECE1]" role="group" aria-label="Tipe Pesanan">
            <button
              type="button"
              onClick={() => setOrderType('dine_in')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                orderType === 'dine_in'
                  ? 'bg-white text-[#1C120C] shadow-xs'
                  : 'text-[#6E5644] hover:text-[#1C120C]'
              }`}
            >
              <Utensils className="w-3.5 h-3.5" />
              <span>Dine-in</span>
            </button>
            <button
              type="button"
              onClick={() => setOrderType('takeaway')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                orderType === 'takeaway'
                  ? 'bg-white text-[#1C120C] shadow-xs'
                  : 'text-[#6E5644] hover:text-[#1C120C]'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Takeaway</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className={orderType === 'dine_in' ? 'sm:col-span-2' : 'sm:col-span-3'}>
              <label htmlFor="pos-customer-name" className="block text-[11px] font-medium text-[#5C4332] mb-1">
                Nama Pelanggan
              </label>
              <input
                id="pos-customer-name"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={orderType === 'dine_in' ? 'Opsional (mis. Raka)' : 'Nama pelanggan takeaway'}
                className="w-full rounded-lg border border-[#DDD2C4] bg-white px-3 py-2 text-xs text-[#1C120C] placeholder:text-[#9B8574] focus:border-[#D97706] focus:outline-none"
              />
            </div>

            {orderType === 'dine_in' && (
              <div>
                <label htmlFor="pos-table-number" className="block text-[11px] font-medium text-[#5C4332] mb-1">
                  No. Meja
                </label>
                <input
                  id="pos-table-number"
                  type="text"
                  value={tableNumber}
                  onChange={(e) => setTableNumber(e.target.value)}
                  placeholder="01"
                  className="w-full rounded-lg border border-[#DDD2C4] bg-white px-3 py-2 font-mono text-xs text-[#1C120C] focus:border-[#D97706] focus:outline-none"
                />
              </div>
            )}
          </div>
        </div>

        {/* Cart Items List */}
        <div className="max-h-48 overflow-y-auto divide-y divide-[#F2EAE0] border-y border-[#EFE6DA]">
          {cart.length === 0 ? (
            <div className="py-5 text-center text-xs text-[#8C7462]">
              Belum ada menu dipilih. Klik kartu produk untuk menambahkan pesanan.
            </div>
          ) : (
            cart.map((item) => (
              <div key={item.cartKey} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#1C120C] truncate">{item.product.name}</p>
                  {item.modifiersSummary && item.modifiersSummary !== 'Standard' && (
                    <p className="text-[11px] text-[#6E5644] mt-0.5">
                      {item.modifiersSummary}
                      {item.modifiersDelta > 0 ? ` (+${formatIDR(item.modifiersDelta)})` : ''}
                    </p>
                  )}
                  {item.notes && (
                    <p className="text-[11px] text-[#B45309] mt-0.5">Catatan: {item.notes}</p>
                  )}
                  <p className="font-mono text-xs font-semibold text-[#1C120C] mt-1 tabular-nums">
                    {formatIDR(computeCartLineTotal(item))}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label={`Kurangi jumlah ${item.product.name}`}
                    onClick={() => updateCartItemQty(item.cartKey, -1)}
                    className="w-7 h-7 rounded-md border border-[#DDD2C4] flex items-center justify-center text-[#5C4332] hover:bg-[#FAF6F0] cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-6 text-center font-mono text-xs font-bold tabular-nums">
                    {item.qty}
                  </span>
                  <button
                    type="button"
                    aria-label={`Tambah jumlah ${item.product.name}`}
                    onClick={() => updateCartItemQty(item.cartKey, 1)}
                    className="w-7 h-7 rounded-md border border-[#DDD2C4] flex items-center justify-center text-[#5C4332] hover:bg-[#FAF6F0] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Hapus ${item.product.name} dari keranjang`}
                    onClick={() =>
                      setCart((prev) => prev.filter((c) => c.cartKey !== item.cartKey))
                    }
                    className="w-7 h-7 rounded-md text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Voucher Code Input */}
        <div>
          <label htmlFor="pos-voucher-input" className="block text-[11px] font-medium text-[#5C4332] mb-1">
            Kode Voucher (KOPI10 / HEMAT15K)
          </label>
          <div className="relative">
            <Tag className="w-3.5 h-3.5 text-[#8C7462] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="pos-voucher-input"
              type="text"
              value={voucherInput}
              onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
              placeholder="Masukkan kode voucher..."
              className="w-full rounded-lg border border-[#DDD2C4] bg-white pl-8 pr-3 py-2 font-mono text-xs uppercase text-[#1C120C] placeholder:normal-case placeholder:font-sans placeholder:text-[#9B8574] focus:border-[#D97706] focus:outline-none"
            />
          </div>
          {posTotals.voucherError && (
            <p className="mt-1 text-[11px] text-red-700">{posTotals.voucherError}</p>
          )}
          {posTotals.appliedVoucher && (
            <p className="mt-1 text-[11px] font-medium text-[#059669]">
              Voucher {posTotals.appliedVoucher.code} aktif — Hemat {formatIDR(posTotals.discountAmount)}
            </p>
          )}
        </div>

        {/* Totals Breakdown */}
        <div className="space-y-1.5 text-xs border-t border-[#EFE6DA] pt-3">
          <div className="flex justify-between text-[#5C4332]">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums">{formatIDR(posTotals.subtotal)}</span>
          </div>
          {posTotals.discountAmount > 0 && (
            <div className="flex justify-between text-[#059669] font-medium">
              <span>Diskon Voucher</span>
              <span className="font-mono tabular-nums">-{formatIDR(posTotals.discountAmount)}</span>
            </div>
          )}
          <div className="flex justify-between text-[#5C4332]">
            <span>PPN ({Math.round((activeBranch?.tax_rate ?? 0.11) * 100)}%)</span>
            <span className="font-mono tabular-nums">{formatIDR(posTotals.taxAmount)}</span>
          </div>
          <div className="flex justify-between text-base font-bold text-[#1C120C] pt-1.5 border-t border-[#EFE6DA]">
            <span>Grand Total</span>
            <span className="font-mono tabular-nums text-[#1C120C]">
              {formatIDR(posTotals.grandTotal)}
            </span>
          </div>
        </div>

        {/* Payment Method Selector */}
        <div className="space-y-3">
          <span className="block text-[11px] font-semibold text-[#5C4332]">Metode Pembayaran</span>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setPaymentMethod('cash')}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                paymentMethod === 'cash'
                  ? 'border-[#D97706] bg-amber-50 text-[#1C120C]'
                  : 'border-[#DDD2C4] bg-white text-[#5C4332] hover:bg-[#FAF6F0]'
              }`}
            >
              <Banknote className="w-4 h-4 text-[#059669]" />
              <span>Tunai</span>
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('qris')}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                paymentMethod === 'qris'
                  ? 'border-[#D97706] bg-amber-50 text-[#1C120C]'
                  : 'border-[#DDD2C4] bg-white text-[#5C4332] hover:bg-[#FAF6F0]'
              }`}
            >
              <QrCode className="w-4 h-4 text-[#D97706]" />
              <span>QRIS</span>
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('card')}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                paymentMethod === 'card'
                  ? 'border-[#D97706] bg-amber-50 text-[#1C120C]'
                  : 'border-[#DDD2C4] bg-white text-[#5C4332] hover:bg-[#FAF6F0]'
              }`}
            >
              <CreditCard className="w-4 h-4 text-[#1C120C]" />
              <span>Kartu</span>
            </button>
          </div>

          {paymentMethod === 'cash' && (
            <div className="rounded-lg border border-[#E5DACB] bg-[#FAF6F0]/70 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="pos-cash-received" className="text-xs font-medium text-[#1C120C]">
                  Uang Diterima (Rp)
                </label>
                <button
                  type="button"
                  onClick={() => setCashReceivedStr(String(posTotals.grandTotal))}
                  className="text-[11px] font-semibold text-[#B45309] hover:underline cursor-pointer"
                >
                  Uang Pas
                </button>
              </div>
              <input
                id="pos-cash-received"
                type="number"
                min={0}
                value={cashReceivedStr}
                onChange={(e) => setCashReceivedStr(e.target.value)}
                placeholder="Masukkan nominal tunai..."
                className="w-full rounded-lg border border-[#DDD2C4] bg-white px-3 py-2 font-mono text-sm text-[#1C120C] focus:border-[#D97706] focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {[50000, 100000, 150000, 200000].map((nominal) => (
                  <button
                    key={nominal}
                    type="button"
                    onClick={() => setCashReceivedStr(String(nominal))}
                    className="px-2.5 py-1 rounded border border-[#DDD2C4] bg-white font-mono text-[11px] font-medium text-[#5C4332] hover:border-[#D97706] cursor-pointer"
                  >
                    {formatIDR(nominal)}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="text-[#5C4332]">Kembalian</span>
                <span className="font-mono font-bold text-[#059669] tabular-nums">
                  {formatIDR(paymentSettlement.changeAmount)}
                </span>
              </div>
            </div>
          )}

          {paymentMethod === 'qris' && (
            <div className="rounded-lg border border-[#E5DACB] bg-[#FAF6F0]/70 p-3.5 flex items-center gap-3.5">
              <div className="w-20 h-20 shrink-0 rounded-lg bg-white border border-[#DDD2C4] p-2 flex items-center justify-center">
                {/* Deterministic dynamic SVG QR pattern */}
                <svg viewBox="0 0 36 36" className="w-full h-full text-[#1C120C]" aria-label="Simulasi QRIS Dinamis">
                  <rect x="2" y="2" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2" />
                  <rect x="5" y="5" width="4" height="4" fill="currentColor" />
                  <rect x="24" y="2" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2" />
                  <rect x="27" y="5" width="4" height="4" fill="currentColor" />
                  <rect x="2" y="24" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2" />
                  <rect x="5" y="27" width="4" height="4" fill="currentColor" />
                  <path
                    d="M15 4h3v3h-3zM19 8h3v3h-3zM15 14h6v6h-6zM4 16h4v4H4zM24 16h4v4h-4zM30 15h4v4h-4zM16 24h5v3h-5zM24 24h4v4h-4zM29 29h5v5h-5zM18 30h4v4h-4z"
                    fill="currentColor"
                  />
                </svg>
              </div>
              <div className="text-xs space-y-1">
                <p className="font-semibold text-[#1C120C]">QRIS Dinamis Kopi Nusantara</p>
                <p className="text-[#6E5644]">
                  Tunjukkan ke pelanggan untuk scan pembayaran sebesar{' '}
                  <strong className="font-mono text-[#1C120C]">
                    {formatIDR(posTotals.grandTotal)}
                  </strong>
                  .
                </p>
              </div>
            </div>
          )}

          {paymentMethod === 'card' && (
            <div className="rounded-lg border border-[#E5DACB] bg-[#FAF6F0]/70 p-3 text-xs text-[#5C4332]">
              Siapkan mesin EDC untuk transaksi kartu Debit/Kredit sebesar{' '}
              <strong className="font-mono text-[#1C120C]">
                {formatIDR(posTotals.grandTotal)}
              </strong>
              .
            </div>
          )}
        </div>

        {checkoutError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>{checkoutError}</span>
          </div>
        )}

        <button
          type="button"
          disabled={cart.length === 0 || isProcessingCheckout}
          onClick={handleCompletePayment}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#059669] px-4 py-3 text-sm font-bold text-white hover:bg-[#047857] disabled:opacity-50 transition-colors cursor-pointer"
        >
          <Check className="w-4 h-4" />
          <span>
            {isProcessingCheckout ? 'Memproses Transaksi...' : 'Selesaikan Pembayaran'}
          </span>
        </button>
      </aside>

      {/* Beverage Customizer Modal */}
      {customizingProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="customizer-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C120C]/65 backdrop-blur-xs p-4"
        >
          <form
            onSubmit={handleConfirmCustomizer}
            className="w-full max-w-lg rounded-xl border border-[#E5DACB] bg-white shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#EFE6DA] bg-[#FAF6F0]">
              <div className="flex items-center gap-2.5">
                <SlidersHorizontal className="w-4 h-4 text-[#D97706]" />
                <div>
                  <h3 id="customizer-title" className="font-display text-base font-bold text-[#1C120C]">
                    Kustomisasi Minuman
                  </h3>
                  <p className="text-xs text-[#6E5644]">
                    {customizingProduct.name} · Dasar {formatIDR(customizingProduct.base_price)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup Kustomisasi Minuman"
                onClick={() => setCustomizingProduct(null)}
                className="p-1.5 rounded-lg text-[#6E5644] hover:bg-[#EDE4D8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-5">
              {modifierGroups.singleGroups.map((groupName) => {
                const options = modifierGroups.grouped[groupName] ?? [];
                if (options.length === 0) return null;
                return (
                  <div key={groupName} className="space-y-2">
                    <span className="block text-xs font-bold text-[#1C120C]">{groupName}</span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {options.map((opt) => {
                        const isSelected = selectedSingleMods[groupName] === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setSelectedSingleMods((prev) => ({ ...prev, [groupName]: opt.id }))
                            }
                            className={`px-3 py-2.5 rounded-lg border text-xs font-semibold text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-[#D97706] bg-amber-50 text-[#1C120C]'
                                : 'border-[#DDD2C4] bg-white text-[#5C4332] hover:bg-[#FAF6F0]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span>{opt.name}</span>
                              {opt.price_delta > 0 && (
                                <span className="font-mono text-[11px] text-[#B45309]">
                                  +{formatIDR(opt.price_delta)}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Multi-select Add-Ons */}
              {(modifierGroups.grouped['Add-Ons'] ?? []).length > 0 && (
                <div className="space-y-2">
                  <span className="block text-xs font-bold text-[#1C120C]">Add-Ons (Opsional)</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {modifierGroups.grouped['Add-Ons'].map((addon) => {
                      const checked = selectedAddonIds.includes(addon.id);
                      return (
                        <label
                          key={addon.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                            checked
                              ? 'border-[#D97706] bg-amber-50 text-[#1C120C]'
                              : 'border-[#DDD2C4] bg-white text-[#5C4332] hover:bg-[#FAF6F0]'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedAddonIds((prev) => [...prev, addon.id]);
                                } else {
                                  setSelectedAddonIds((prev) =>
                                    prev.filter((id) => id !== addon.id)
                                  );
                                }
                              }}
                              className="rounded border-[#C7B7A5] text-[#D97706] focus:ring-[#D97706]"
                            />
                            <span>{addon.name}</span>
                          </div>
                          <span className="font-mono text-[11px] text-[#B45309]">
                            +{formatIDR(addon.price_delta)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="barista-notes" className="block text-xs font-bold text-[#1C120C] mb-1.5">
                  Catatan Khusus Barista
                </label>
                <input
                  id="barista-notes"
                  type="text"
                  value={customizerNotes}
                  onChange={(e) => setCustomizerNotes(e.target.value)}
                  placeholder="Contoh: Es batu sedikit, foam lebih tebal..."
                  className="w-full rounded-lg border border-[#DDD2C4] bg-white px-3 py-2 text-xs text-[#1C120C] focus:border-[#D97706] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 px-5 py-4 border-t border-[#EFE6DA] bg-[#FAF6F0]">
              <div>
                <p className="text-[11px] text-[#6E5644]">Harga per Cup</p>
                <p className="font-mono text-base font-bold text-[#1C120C] tabular-nums">
                  {formatIDR(customizingProduct.base_price + customizerSelectedPreview.delta)}
                </p>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#1C120C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#2F1F15] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#D97706]" />
                <span>Tambah ke Keranjang</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Digital Thermal Receipt Modal */}
      <ReceiptModal
        order={completedReceiptOrder}
        branch={activeBranch}
        cashierName={user?.full_name ?? 'Kasir'}
        onClose={() => setCompletedReceiptOrder(null)}
      />
    </div>
  );
}
