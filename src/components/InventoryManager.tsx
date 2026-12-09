import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  PackagePlus,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import type { Product } from '../types/database';
import { formatIDR } from '../utils/posCalculations';

const CATEGORY_IMAGE_BY_ID: Record<string, string> = {
  'cat-espresso': '/src/assets/images/coffee_espresso_latte_1796825338715.jpg',
  'cat-manual': '/src/assets/images/coffee_manual_brew_1796825339118.jpg',
  'cat-noncoffee': '/src/assets/images/coffee_matcha_latte_1796825339450.jpg',
  'cat-pastry': '/src/assets/images/coffee_croissant_pastry_1796825339207.jpg',
  'cat-beans': '/src/assets/images/coffee_roasted_beans_1796825339832.jpg',
};

export function InventoryManager() {
  const { user, branches } = useAuth();
  const {
    activeBranchId,
    activeBranch,
    categories,
    products,
    inventory,
    stockMovements,
    createProduct,
    restockBranchProduct,
    transferBranchStock,
  } = useData();

  const [activeTab, setActiveTab] = useState<'inventory' | 'movements'>('inventory');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  // Modals
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [restockTarget, setRestockTarget] = useState<{ product: Product; currentQty: number } | null>(
    null
  );
  const [showTransferModal, setShowTransferModal] = useState(false);

  // Add Product Form State
  const [newSku, setNewSku] = useState('');
  const [newCatId, setNewCatId] = useState(categories[0]?.id ?? 'cat-espresso');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newBasePrice, setNewBasePrice] = useState('32000');
  const [newCostPrice, setNewCostPrice] = useState('10500');
  const [newInitStock, setNewInitStock] = useState('25');
  const [newMinAlert, setNewMinAlert] = useState('10');
  const [newCustomizable, setNewCustomizable] = useState(true);

  // Restock Form State
  const [restockQty, setRestockQty] = useState('20');
  const [restockNotes, setRestockNotes] = useState('Pengiriman harian roastery');

  // Transfer Form State
  const [fromBranchId, setFromBranchId] = useState(activeBranchId);
  const [toBranchId, setToBranchId] = useState(
    branches.find((b) => b.id !== activeBranchId)?.id ?? branches[0]?.id ?? ''
  );
  const [transferProductId, setTransferProductId] = useState(products[0]?.id ?? '');
  const [transferQty, setTransferQty] = useState('5');
  const [transferNotes, setTransferNotes] = useState('Pemerataan stok antar gerai');

  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const categoryMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of categories) map[c.id] = c.name;
    return map;
  }, [categories]);

  const productMap = useMemo(() => {
    const map: Record<string, Product> = {};
    for (const p of products) map[p.id] = p;
    return map;
  }, [products]);

  const branchNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const b of branches) map[b.id] = `${b.code} (${b.city})`;
    return map;
  }, [branches]);

  const branchInventoryRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products
      .filter((p) => p.is_active)
      .map((product) => {
        const inv = inventory.find(
          (i) => i.branch_id === activeBranchId && i.product_id === product.id
        );
        const stockQty = inv?.stock_qty ?? 0;
        const minAlert = inv?.min_stock_alert ?? 10;
        const isLow = stockQty <= minAlert;
        const marginPct =
          product.base_price > 0
            ? Math.round(((product.base_price - product.cost_price) / product.base_price) * 100)
            : 0;
        return { product, stockQty, minAlert, isLow, marginPct, updatedAt: inv?.updated_at };
      })
      .filter((row) => {
        if (onlyLowStock && !row.isLow) return false;
        if (!q) return true;
        return (
          row.product.name.toLowerCase().includes(q) ||
          row.product.sku.toLowerCase().includes(q)
        );
      });
  }, [products, inventory, activeBranchId, searchQuery, onlyLowStock]);

  const lowStockCount = useMemo(
    () =>
      products.filter((p) => {
        const inv = inventory.find(
          (i) => i.branch_id === activeBranchId && i.product_id === p.id
        );
        return (inv?.stock_qty ?? 0) <= (inv?.min_stock_alert ?? 10);
      }).length,
    [products, inventory, activeBranchId]
  );

  const branchMovements = useMemo(
    () => stockMovements.filter((m) => m.branch_id === activeBranchId),
    [stockMovements, activeBranchId]
  );

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsSubmitting(true);
    const res = await createProduct({
      sku: newSku,
      category_id: newCatId,
      name: newName,
      description: newDesc || 'Produk unggulan Kopi Nusantara',
      base_price: Number(newBasePrice) || 0,
      cost_price: Number(newCostPrice) || 0,
      image_url:
        CATEGORY_IMAGE_BY_ID[newCatId] ??
        '/src/assets/images/coffee_espresso_latte_1796825338715.jpg',
      is_customizable: newCustomizable,
      initial_stock: Number(newInitStock) || 0,
      min_stock_alert: Number(newMinAlert) || 10,
    });
    setIsSubmitting(false);

    if (!res.success) {
      setFeedback({ type: 'error', text: res.error || 'Gagal menambah produk.' });
      return;
    }

    setShowAddProductModal(false);
    setNewSku('');
    setNewName('');
    setNewDesc('');
    setFeedback({ type: 'success', text: `Produk "${newName}" berhasil ditambahkan.` });
  };

  const handleConfirmRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockTarget) return;
    setFeedback(null);
    setIsSubmitting(true);
    const qtyNum = Number(restockQty) || 0;
    const res = await restockBranchProduct({
      branchId: activeBranchId,
      productId: restockTarget.product.id,
      qtyAdded: qtyNum,
      notes: restockNotes,
    });
    setIsSubmitting(false);

    if (!res.success) {
      setFeedback({ type: 'error', text: res.error || 'Gagal melakukan restock.' });
      return;
    }

    setFeedback({
      type: 'success',
      text: `Stok "${restockTarget.product.name}" berhasil ditambah +${qtyNum}.`,
    });
    setRestockTarget(null);
  };

  const handleConfirmTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsSubmitting(true);
    const qtyNum = Number(transferQty) || 0;
    const res = await transferBranchStock({
      p_from_branch_id: fromBranchId,
      p_to_branch_id: toBranchId,
      p_product_id: transferProductId,
      p_qty: qtyNum,
      p_notes: transferNotes,
      p_user_id: user?.id ?? 'system',
    });
    setIsSubmitting(false);

    if (!res.success) {
      setFeedback({ type: 'error', text: res.error || 'Gagal melakukan transfer stok.' });
      return;
    }

    const prodName = productMap[transferProductId]?.name ?? 'Produk';
    setShowTransferModal(false);
    setFeedback({
      type: 'success',
      text: `Transfer ${qtyNum} unit "${prodName}" antar cabang berhasil diproses.`,
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="rounded-xl border border-[#E5DACB] bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F4ECE1] rounded-lg" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'inventory'}
              onClick={() => setActiveTab('inventory')}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold cursor-pointer ${
                activeTab === 'inventory'
                  ? 'bg-white text-[#1C120C] shadow-xs'
                  : 'text-[#6E5644] hover:text-[#1C120C]'
              }`}
            >
              Stok &amp; HPP ({activeBranch?.code})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'movements'}
              onClick={() => setActiveTab('movements')}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold cursor-pointer ${
                activeTab === 'movements'
                  ? 'bg-white text-[#1C120C] shadow-xs'
                  : 'text-[#6E5644] hover:text-[#1C120C]'
              }`}
            >
              Riwayat Mutasi ({branchMovements.length})
            </button>
          </div>

          {lowStockCount > 0 && (
            <button
              type="button"
              onClick={() => setOnlyLowStock((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                onlyLowStock
                  ? 'border-red-500 bg-red-50 text-red-800'
                  : 'border-red-200 bg-red-50/70 text-red-700 hover:bg-red-50'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{lowStockCount} Item Stok Menipis</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setFromBranchId(activeBranchId);
              setToBranchId(
                branches.find((b) => b.id !== activeBranchId)?.id ?? branches[0]?.id ?? ''
              );
              setTransferProductId(products[0]?.id ?? '');
              setFeedback(null);
              setShowTransferModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-[#DDD2C4] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C120C] hover:border-[#D97706] cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4 text-[#D97706]" />
            <span>Transfer Antar Cabang</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setShowAddProductModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1C120C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2F1F15] cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#D97706]" />
            <span>Tambah Produk Baru</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#059669]" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {activeTab === 'inventory' ? (
        <div className="rounded-xl border border-[#E5DACB] bg-white overflow-hidden">
          <div className="p-4 border-b border-[#EFE6DA] flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[#8C7462] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Cari SKU atau nama produk inventaris"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter SKU atau nama menu..."
                className="w-full rounded-lg border border-[#DDD2C4] bg-[#FAF6F0]/60 pl-9 pr-3 py-2 text-xs text-[#1C120C] focus:border-[#D97706] focus:bg-white focus:outline-none"
              />
            </div>
            <span className="text-xs text-[#6E5644] tabular-nums">
              Menampilkan {branchInventoryRows.length} SKU
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFE6DA] bg-[#FAF6F0]/80 text-[11px] font-semibold text-[#5C4332]">
                  <th className="py-3 px-4">SKU</th>
                  <th className="py-3 px-4">Produk</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4 text-right">Harga Jual</th>
                  <th className="py-3 px-4 text-right">HPP (Cost)</th>
                  <th className="py-3 px-4 text-right">Margin</th>
                  <th className="py-3 px-4 text-right">Stok</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EAE0] text-xs">
                {branchInventoryRows.map(({ product, stockQty, minAlert, isLow, marginPct }) => (
                  <tr key={product.id} className="hover:bg-[#FAF6F0]/50">
                    <td className="py-3 px-4 font-mono text-[#5C4332]">{product.sku}</td>
                    <td className="py-3 px-4 font-semibold text-[#1C120C]">{product.name}</td>
                    <td className="py-3 px-4 text-[#6E5644]">
                      {categoryMap[product.category_id] ?? '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1C120C]">
                      {formatIDR(product.base_price)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#6E5644]">
                      {formatIDR(product.cost_price)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#059669]">
                      {marginPct}%
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${
                        stockQty === 0
                          ? 'text-red-700'
                          : isLow
                            ? 'text-red-600'
                            : 'text-[#1C120C]'
                      }`}
                    >
                      {stockQty}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {stockQty === 0 ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Stok Habis
                        </span>
                      ) : isLow ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-600">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Menipis (Min {minAlert})
                        </span>
                      ) : (
                        <span className="text-[#059669] font-medium">Aman</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setRestockQty('20');
                          setRestockNotes('Restock cabang');
                          setRestockTarget({ product, currentQty: stockQty });
                        }}
                        aria-label={`Restock ${product.name}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD2C4] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1C120C] hover:border-[#D97706] cursor-pointer"
                      >
                        <PackagePlus className="w-3.5 h-3.5 text-[#059669]" />
                        <span>Restock</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#E5DACB] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFE6DA] bg-[#FAF6F0]/80 text-[11px] font-semibold text-[#5C4332]">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Referensi</th>
                  <th className="py-3 px-4">Produk</th>
                  <th className="py-3 px-4">Tipe Mutasi</th>
                  <th className="py-3 px-4 text-right">Perubahan</th>
                  <th className="py-3 px-4 text-right">Stok Akhir</th>
                  <th className="py-3 px-4">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EAE0] text-xs">
                {branchMovements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#8C7462]">
                      Belum ada catatan mutasi stok untuk cabang ini.
                    </td>
                  </tr>
                ) : (
                  branchMovements.map((mov) => (
                    <tr key={mov.id} className="hover:bg-[#FAF6F0]/50">
                      <td className="py-3 px-4 text-[#5C4332] whitespace-nowrap tabular-nums">
                        {new Date(mov.created_at).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#1C120C]">{mov.reference_code}</td>
                      <td className="py-3 px-4 font-semibold text-[#1C120C]">
                        {productMap[mov.product_id]?.name ?? mov.product_id}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] uppercase text-[#5C4332]">
                        {mov.movement_type}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${
                          mov.qty_change >= 0 ? 'text-[#059669]' : 'text-red-700'
                        }`}
                      >
                        {mov.qty_change >= 0 ? `+${mov.qty_change}` : mov.qty_change}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-[#1C120C] tabular-nums">
                        {mov.new_qty}
                      </td>
                      <td className="py-3 px-4 text-[#6E5644]">{mov.notes || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Tambah Produk Baru */}
      {showAddProductModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-product-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C120C]/65 backdrop-blur-xs p-4"
        >
          <form
            onSubmit={handleAddProduct}
            className="w-full max-w-lg rounded-xl border border-[#E5DACB] bg-white shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#EFE6DA] bg-[#FAF6F0]">
              <h3 id="add-product-title" className="font-display text-base font-bold text-[#1C120C]">
                Tambah Produk Baru ke Katalog
              </h3>
              <button
                type="button"
                aria-label="Tutup Modal Tambah Produk"
                onClick={() => setShowAddProductModal(false)}
                className="p-1.5 rounded-lg text-[#6E5644] hover:bg-[#EDE4D8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-sku" className="block text-xs font-medium text-[#1C120C] mb-1">
                    SKU Produk
                  </label>
                  <input
                    id="prod-sku"
                    type="text"
                    required
                    value={newSku}
                    onChange={(e) => setNewSku(e.target.value)}
                    placeholder="ESP-009"
                    className="w-full rounded-lg border border-[#DDD2C4] px-3 py-2 font-mono text-xs uppercase focus:border-[#D97706] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="prod-cat" className="block text-xs font-medium text-[#1C120C] mb-1">
                    Kategori
                  </label>
                  <select
                    id="prod-cat"
                    value={newCatId}
                    onChange={(e) => setNewCatId(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD2C4] px-3 py-2 text-xs focus:border-[#D97706] focus:outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="prod-name" className="block text-xs font-medium text-[#1C120C] mb-1">
                  Nama Produk
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Contoh: Cold Brew Kintamani Citrus"
                  className="w-full rounded-lg border border-[#DDD2C4] px-3 py-2 text-xs focus:border-[#D97706] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="prod-desc" className="block text-xs font-medium text-[#1C120C] mb-1">
                  Deskripsi Singkat
                </label>
                <input
                  id="prod-desc"
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Seduh dingin 16 jam dengan karakter jeruk Bali."
                  className="w-full rounded-lg border border-[#DDD2C4] px-3 py-2 text-xs focus:border-[#D97706] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="prod-price" className="block text-xs font-medium text-[#1C120C] mb-1">
                    Harga Jual
                  </label>
                  <input
                    id="prod-price"
                    type="number"
                    required
                    min={1000}
                    value={newBasePrice}
                    onChange={(e) => setNewBasePrice(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD2C4] px-2.5 py-2 font-mono text-xs focus:border-[#D97706] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="prod-cost" className="block text-xs font-medium text-[#1C120C] mb-1">
                    HPP (Cost)
                  </label>
                  <input
                    id="prod-cost"
                    type="number"
                    required
                    min={0}
                    value={newCostPrice}
                    onChange={(e) => setNewCostPrice(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD2C4] px-2.5 py-2 font-mono text-xs focus:border-[#D97706] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="prod-stock" className="block text-xs font-medium text-[#1C120C] mb-1">
                    Stok Awal
                  </label>
                  <input
                    id="prod-stock"
                    type="number"
                    required
                    min={0}
                    value={newInitStock}
                    onChange={(e) => setNewInitStock(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD2C4] px-2.5 py-2 font-mono text-xs focus:border-[#D97706] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="prod-alert" className="block text-xs font-medium text-[#1C120C] mb-1">
                    Min. Alert
                  </label>
                  <input
                    id="prod-alert"
                    type="number"
                    required
                    min={1}
                    value={newMinAlert}
                    onChange={(e) => setNewMinAlert(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD2C4] px-2.5 py-2 font-mono text-xs focus:border-[#D97706] focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#1C120C] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newCustomizable}
                  onChange={(e) => setNewCustomizable(e.target.checked)}
                  className="rounded border-[#C7B7A5] text-[#D97706]"
                />
                <span>Aktifkan kustomisasi minuman (Temperature, Sugar, Size, Add-Ons)</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 px-5 py-4 border-t border-[#EFE6DA] bg-[#FAF6F0]">
              <button
                type="button"
                onClick={() => setShowAddProductModal(false)}
                className="rounded-lg border border-[#DDD2C4] bg-white px-4 py-2 text-xs font-semibold text-[#5C4332] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-lg bg-[#1C120C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2F1F15] cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? 'Menyimpan...' : 'Simpan Produk'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Restock Cepat */}
      {restockTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="restock-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C120C]/65 backdrop-blur-xs p-4"
        >
          <form
            onSubmit={handleConfirmRestock}
            className="w-full max-w-md rounded-xl border border-[#E5DACB] bg-white shadow-xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#EFE6DA] bg-[#FAF6F0]">
              <div>
                <h3 id="restock-title" className="font-display text-base font-bold text-[#1C120C]">
                  Restock Cepat Cabang
                </h3>
                <p className="text-xs text-[#6E5644]">
                  {restockTarget.product.name} · Stok saat ini: {restockTarget.currentQty}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup Modal Restock"
                onClick={() => setRestockTarget(null)}
                className="p-1.5 rounded-lg text-[#6E5644] hover:bg-[#EDE4D8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label htmlFor="restock-qty" className="block text-xs font-medium text-[#1C120C] mb-1">
                  Jumlah Penambahan Stok
                </label>
                <input
                  id="restock-qty"
                  type="number"
                  required
                  min={1}
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  className="w-full rounded-lg border border-[#DDD2C4] px-3 py-2 font-mono text-sm text-[#1C120C] focus:border-[#D97706] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="restock-notes" className="block text-xs font-medium text-[#1C120C] mb-1">
                  Catatan Mutasi
                </label>
                <input
                  id="restock-notes"
                  type="text"
                  value={restockNotes}
                  onChange={(e) => setRestockNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#DDD2C4] px-3 py-2 text-xs text-[#1C120C] focus:border-[#D97706] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 px-5 py-4 border-t border-[#EFE6DA] bg-[#FAF6F0]">
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="rounded-lg border border-[#DDD2C4] bg-white px-4 py-2 text-xs font-semibold text-[#5C4332] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-lg bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857] cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? 'Memproses...' : 'Tambah Stok'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Transfer Stok Antar Cabang (RPC transfer_branch_stock) */}
      {showTransferModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="transfer-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C120C]/65 backdrop-blur-xs p-4"
        >
          <form
            onSubmit={handleConfirmTransfer}
            className="w-full max-w-md rounded-xl border border-[#E5DACB] bg-white shadow-xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#EFE6DA] bg-[#FAF6F0]">
              <h3 id="transfer-title" className="font-display text-base font-bold text-[#1C120C]">
                Transfer Stok Antar Cabang
              </h3>
              <button
                type="button"
                aria-label="Tutup Modal Transfer Stok"
                onClick={() => setShowTransferModal(false)}
                className="p-1.5 rounded-lg text-[#6E5644] hover:bg-[#EDE4D8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="trf-from" className="block text-xs font-medium text-[#1C120C] mb-1">
                    Dari Cabang
                  </label>
                  <select
                    id="trf-from"
                    value={fromBranchId}
                    onChange={(e) => setFromBranchId(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD2C4] px-3 py-2 text-xs focus:border-[#D97706] focus:outline-none"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {branchNameMap[b.id] ?? b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="trf-to" className="block text-xs font-medium text-[#1C120C] mb-1">
                    Ke Cabang Tujuan
                  </label>
                  <select
                    id="trf-to"
                    value={toBranchId}
                    onChange={(e) => setToBranchId(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD2C4] px-3 py-2 text-xs focus:border-[#D97706] focus:outline-none"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {branchNameMap[b.id] ?? b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="trf-product" className="block text-xs font-medium text-[#1C120C] mb-1">
                  Produk yang Ditransfer
                </label>
                <select
                  id="trf-product"
                  value={transferProductId}
                  onChange={(e) => setTransferProductId(e.target.value)}
                  className="w-full rounded-lg border border-[#DDD2C4] px-3 py-2 text-xs focus:border-[#D97706] focus:outline-none"
                >
                  {products.map((p) => {
                    const srcQty =
                      inventory.find((i) => i.branch_id === fromBranchId && i.product_id === p.id)
                        ?.stock_qty ?? 0;
                    return (
                      <option key={p.id} value={p.id}>
                        {p.sku} · {p.name} (Stok asal: {srcQty})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label htmlFor="trf-qty" className="block text-xs font-medium text-[#1C120C] mb-1">
                  Jumlah Transfer
                </label>
                <input
                  id="trf-qty"
                  type="number"
                  required
                  min={1}
                  value={transferQty}
                  onChange={(e) => setTransferQty(e.target.value)}
                  className="w-full rounded-lg border border-[#DDD2C4] px-3 py-2 font-mono text-sm text-[#1C120C] focus:border-[#D97706] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="trf-notes" className="block text-xs font-medium text-[#1C120C] mb-1">
                  Catatan Pengiriman
                </label>
                <input
                  id="trf-notes"
                  type="text"
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#DDD2C4] px-3 py-2 text-xs text-[#1C120C] focus:border-[#D97706] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 px-5 py-4 border-t border-[#EFE6DA] bg-[#FAF6F0]">
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                className="rounded-lg border border-[#DDD2C4] bg-white px-4 py-2 text-xs font-semibold text-[#5C4332] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-lg bg-[#D97706] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B45309] cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? 'Mentransfer...' : 'Proses Transfer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
