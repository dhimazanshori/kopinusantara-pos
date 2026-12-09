import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_CATEGORIES,
  INITIAL_INVENTORY,
  INITIAL_MODIFIERS,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_STOCK_MOVEMENTS,
  INITIAL_VOUCHERS,
} from '../data/mockData';
import type {
  AuditLog,
  Branch,
  BranchInventory,
  Category,
  KitchenStatus,
  Modifier,
  OrderWithItems,
  ProcessPosCheckoutPayload,
  Product,
  StockMovement,
  TransferBranchStockPayload,
  Voucher,
} from '../types/database';
import { useAuth } from './AuthContext';
import { canSwitchAllBranches } from '../utils/posCalculations';

const SANDBOX_DATA_KEY = 'kn_cloud_erp_data_v1';

interface SandboxStore {
  categories: Category[];
  products: Product[];
  modifiers: Modifier[];
  inventory: BranchInventory[];
  stockMovements: StockMovement[];
  vouchers: Voucher[];
  orders: OrderWithItems[];
  auditLogs: AuditLog[];
}

function loadSandboxStore(): SandboxStore {
  try {
    const raw = localStorage.getItem(SANDBOX_DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SandboxStore;
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.orders)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to initial seed
  }
  const initial: SandboxStore = {
    categories: INITIAL_CATEGORIES,
    products: INITIAL_PRODUCTS,
    modifiers: INITIAL_MODIFIERS,
    inventory: INITIAL_INVENTORY,
    stockMovements: INITIAL_STOCK_MOVEMENTS,
    vouchers: INITIAL_VOUCHERS,
    orders: INITIAL_ORDERS,
    auditLogs: INITIAL_AUDIT_LOGS,
  };
  localStorage.setItem(SANDBOX_DATA_KEY, JSON.stringify(initial));
  return initial;
}

function saveSandboxStore(store: SandboxStore) {
  localStorage.setItem(SANDBOX_DATA_KEY, JSON.stringify(store));
}

export interface CreateProductInput {
  sku: string;
  category_id: string;
  name: string;
  description: string;
  base_price: number;
  cost_price: number;
  image_url: string;
  is_customizable: boolean;
  initial_stock: number;
  min_stock_alert: number;
}

interface DataContextValue {
  activeBranchId: string;
  setActiveBranchId: (branchId: string) => void;
  activeBranch: Branch | undefined;
  categories: Category[];
  products: Product[];
  modifiers: Modifier[];
  inventory: BranchInventory[];
  stockMovements: StockMovement[];
  vouchers: Voucher[];
  orders: OrderWithItems[];
  auditLogs: AuditLog[];
  isLoadingData: boolean;
  refreshAllData: () => Promise<void>;
  processPosCheckout: (
    payload: ProcessPosCheckoutPayload
  ) => Promise<{ success: boolean; order?: OrderWithItems; error?: string }>;
  updateOrderKitchenStatus: (
    orderId: string,
    nextStatus: KitchenStatus
  ) => Promise<{ success: boolean; error?: string }>;
  createProduct: (input: CreateProductInput) => Promise<{ success: boolean; error?: string }>;
  restockBranchProduct: (params: {
    branchId: string;
    productId: string;
    qtyAdded: number;
    notes: string;
  }) => Promise<{ success: boolean; error?: string }>;
  transferBranchStock: (
    payload: TransferBranchStockPayload
  ) => Promise<{ success: boolean; error?: string }>;
  appendAuditLog: (params: {
    action: string;
    entityType: string;
    entityId?: string | null;
    details?: Record<string, unknown> | string | null;
    branchId?: string | null;
  }) => Promise<void>;
}

const DataContext = createContext<DataContextValue | undefined>(undefined);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { user, branches, connectionMode } = useAuth();

  const [activeBranchId, setActiveBranchIdState] = useState<string>(
    branches[0]?.id ?? 'branch-scbd'
  );
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [modifiers, setModifiers] = useState<Modifier[]>(INITIAL_MODIFIERS);
  const [inventory, setInventory] = useState<BranchInventory[]>(INITIAL_INVENTORY);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>(INITIAL_STOCK_MOVEMENTS);
  const [vouchers, setVouchers] = useState<Voucher[]>(INITIAL_VOUCHERS);
  const [orders, setOrders] = useState<OrderWithItems[]>(INITIAL_ORDERS);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(INITIAL_AUDIT_LOGS);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(false);

  // Sync activeBranchId whenever user changes or logs in
  useEffect(() => {
    if (user?.branch_id) {
      setActiveBranchIdState(user.branch_id);
    } else if (branches[0]?.id) {
      setActiveBranchIdState(branches[0].id);
    }
  }, [user, branches]);

  const setActiveBranchId = useCallback(
    (branchId: string) => {
      if (user && !canSwitchAllBranches(user.role)) {
        return;
      }
      setActiveBranchIdState(branchId);
    },
    [user]
  );

  const refreshAllData = useCallback(async () => {
    setIsLoadingData(true);
    if (supabase && connectionMode === 'supabase') {
      const [
        catRes,
        prodRes,
        modRes,
        invRes,
        movRes,
        vocRes,
        ordRes,
        audRes,
      ] = await Promise.all([
        supabase.from('categories').select('*').order('sort_order', { ascending: true }),
        supabase.from('products').select('*').eq('is_active', true).order('name', { ascending: true }),
        supabase.from('modifiers').select('*').eq('is_active', true),
        supabase.from('branch_inventory').select('*'),
        supabase.from('stock_movements').select('*').order('created_at', { ascending: false }).limit(150),
        supabase.from('vouchers').select('*').eq('is_active', true),
        supabase
          .from('orders')
          .select('*, order_items(*)')
          .order('created_at', { ascending: false })
          .limit(200),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(150),
      ]);

      if (catRes.data) setCategories(catRes.data as Category[]);
      if (prodRes.data) setProducts(prodRes.data as Product[]);
      if (modRes.data) setModifiers(modRes.data as Modifier[]);
      if (invRes.data) setInventory(invRes.data as BranchInventory[]);
      if (movRes.data) setStockMovements(movRes.data as StockMovement[]);
      if (vocRes.data) setVouchers(vocRes.data as Voucher[]);
      if (ordRes.data) setOrders(ordRes.data as OrderWithItems[]);
      if (audRes.data) setAuditLogs(audRes.data as AuditLog[]);
    } else {
      const store = loadSandboxStore();
      setCategories(store.categories);
      setProducts(store.products);
      setModifiers(store.modifiers);
      setInventory(store.inventory);
      setStockMovements(store.stockMovements);
      setVouchers(store.vouchers);
      setOrders(store.orders);
      setAuditLogs(store.auditLogs);
    }
    setIsLoadingData(false);
  }, [connectionMode]);

  useEffect(() => {
    if (user) {
      refreshAllData();
    }
  }, [user, refreshAllData]);

  // Real-time subscription for Barista KDS (Supabase postgres_changes on orders table)
  useEffect(() => {
    if (!supabase || connectionMode !== 'supabase' || !user) return;

    const channel = supabase
      .channel('kds-orders-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        async () => {
          const { data } = await supabase!
            .from('orders')
            .select('*, order_items(*)')
            .order('created_at', { ascending: false })
            .limit(200);
          if (data) {
            setOrders(data as OrderWithItems[]);
          }
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [connectionMode, user]);

  const appendAuditLog = useCallback(
    async (params: {
      action: string;
      entityType: string;
      entityId?: string | null;
      details?: Record<string, unknown> | string | null;
      branchId?: string | null;
    }) => {
      const logRow: AuditLog = {
        id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        user_id: user?.id ?? null,
        user_email: user?.email ?? 'system@kopinusantara.id',
        branch_id: params.branchId ?? activeBranchId,
        action: params.action,
        entity_type: params.entityType,
        entity_id: params.entityId ?? null,
        details: params.details ?? null,
        created_at: new Date().toISOString(),
      };

      if (supabase && connectionMode === 'supabase') {
        await supabase.from('audit_logs').insert({
          user_id: logRow.user_id,
          user_email: logRow.user_email,
          branch_id: logRow.branch_id,
          action: logRow.action,
          entity_type: logRow.entity_type,
          entity_id: logRow.entity_id,
          details: logRow.details,
        });
        const { data } = await supabase
          .from('audit_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(150);
        if (data) setAuditLogs(data as AuditLog[]);
      } else {
        const store = loadSandboxStore();
        store.auditLogs = [logRow, ...store.auditLogs];
        saveSandboxStore(store);
        setAuditLogs(store.auditLogs);
      }
    },
    [activeBranchId, connectionMode, user]
  );

  const processPosCheckout = useCallback(
    async (
      payload: ProcessPosCheckoutPayload
    ): Promise<{ success: boolean; order?: OrderWithItems; error?: string }> => {
      if (supabase && connectionMode === 'supabase') {
        const { data, error } = await supabase.rpc('process_pos_checkout', payload);
        if (error) {
          return { success: false, error: error.message };
        }
        const createdId =
          typeof data === 'string'
            ? data
            : (data as { order_id?: string; id?: string } | null)?.order_id ||
              (data as { id?: string } | null)?.id;

        await refreshAllData();
        let createdOrder: OrderWithItems | undefined;
        if (createdId) {
          const { data: ord } = await supabase
            .from('orders')
            .select('*, order_items(*)')
            .eq('id', createdId)
            .single();
          if (ord) createdOrder = ord as OrderWithItems;
        }
        await appendAuditLog({
          action: 'POS_CHECKOUT_COMPLETED',
          entityType: 'orders',
          entityId: createdOrder?.id ?? createdId ?? null,
          details: {
            invoice: createdOrder?.invoice_number ?? 'RPC_CHECKOUT',
            grand_total: payload.p_grand_total,
            payment_method: payload.p_payment_method,
          },
          branchId: payload.p_branch_id,
        });
        return { success: true, order: createdOrder };
      }

      // Local Sandbox RPC emulation
      const store = loadSandboxStore();

      // Verify stock availability first
      for (const item of payload.p_items) {
        const inv = store.inventory.find(
          (i) => i.branch_id === payload.p_branch_id && i.product_id === item.product_id
        );
        if (!inv || inv.stock_qty < item.qty) {
          return {
            success: false,
            error: `Stok "${item.product_name}" tidak mencukupi (tersedia ${inv?.stock_qty ?? 0}).`,
          };
        }
      }

      const branchCode =
        branches.find((b) => b.id === payload.p_branch_id)?.code.split('-')[1] ?? 'POS';
      const nowIso = new Date().toISOString();
      const seq = String(store.orders.length + 101).padStart(4, '0');
      const dateStamp = nowIso.slice(2, 10).replace(/-/g, '');
      const orderId = `ord-${Date.now()}`;
      const invoiceNumber = `INV-${branchCode}-${dateStamp}-${seq}`;

      const newOrder: OrderWithItems = {
        id: orderId,
        invoice_number: invoiceNumber,
        branch_id: payload.p_branch_id,
        cashier_id: payload.p_cashier_id,
        customer_name: payload.p_customer_name,
        table_number: payload.p_table_number,
        order_type: payload.p_order_type,
        kitchen_status: 'queued',
        payment_method: payload.p_payment_method,
        subtotal: payload.p_subtotal,
        discount_amount: payload.p_discount_amount,
        tax_amount: payload.p_tax_amount,
        grand_total: payload.p_grand_total,
        cash_received: payload.p_cash_received,
        change_amount: payload.p_change_amount,
        voucher_code: payload.p_voucher_code,
        created_at: nowIso,
        order_items: payload.p_items.map((item, idx) => ({
          id: `oi-${Date.now()}-${idx}`,
          order_id: orderId,
          product_id: item.product_id,
          product_name: item.product_name,
          qty: item.qty,
          unit_price: item.unit_price,
          cost_price_snapshot: item.cost_price_snapshot,
          modifiers_summary: item.modifiers_summary,
          modifiers_delta: item.modifiers_delta,
          line_total: item.line_total,
          notes: item.notes,
        })),
      };

      const newMovements: StockMovement[] = [];
      store.inventory = store.inventory.map((inv) => {
        if (inv.branch_id !== payload.p_branch_id) return inv;
        const soldQty = payload.p_items
          .filter((i) => i.product_id === inv.product_id)
          .reduce((s, i) => s + i.qty, 0);
        if (soldQty <= 0) return inv;
        const prev = inv.stock_qty;
        const next = Math.max(0, prev - soldQty);
        newMovements.push({
          id: `sm-${Date.now()}-${inv.product_id}`,
          branch_id: payload.p_branch_id,
          product_id: inv.product_id,
          movement_type: 'pos_sale',
          qty_change: -soldQty,
          previous_qty: prev,
          new_qty: next,
          reference_code: invoiceNumber,
          notes: `Penjualan POS (${payload.p_order_type})`,
          created_by: payload.p_cashier_id,
          created_at: nowIso,
        });
        return { ...inv, stock_qty: next, updated_at: nowIso };
      });

      store.orders = [newOrder, ...store.orders];
      store.stockMovements = [...newMovements, ...store.stockMovements];
      store.auditLogs = [
        {
          id: `aud-${Date.now()}`,
          user_id: user?.id ?? payload.p_cashier_id,
          user_email: user?.email ?? 'cashier@kopinusantara.id',
          branch_id: payload.p_branch_id,
          action: 'POS_CHECKOUT_COMPLETED',
          entity_type: 'orders',
          entity_id: orderId,
          details: {
            invoice: invoiceNumber,
            grand_total: payload.p_grand_total,
            payment_method: payload.p_payment_method,
          },
          created_at: nowIso,
        },
        ...store.auditLogs,
      ];

      saveSandboxStore(store);
      setOrders(store.orders);
      setInventory(store.inventory);
      setStockMovements(store.stockMovements);
      setAuditLogs(store.auditLogs);

      return { success: true, order: newOrder };
    },
    [branches, connectionMode, refreshAllData, user]
  );

  const updateOrderKitchenStatus = useCallback(
    async (
      orderId: string,
      nextStatus: KitchenStatus
    ): Promise<{ success: boolean; error?: string }> => {
      if (supabase && connectionMode === 'supabase') {
        const { error } = await supabase
          .from('orders')
          .update({ kitchen_status: nextStatus })
          .eq('id', orderId);
        if (error) return { success: false, error: error.message };
        await refreshAllData();
        await appendAuditLog({
          action: `KDS_STATUS_${nextStatus.toUpperCase()}`,
          entityType: 'orders',
          entityId: orderId,
          details: { kitchen_status: nextStatus },
        });
        return { success: true };
      }

      const store = loadSandboxStore();
      const target = store.orders.find((o) => o.id === orderId);
      if (!target) return { success: false, error: 'Pesanan tidak ditemukan.' };
      store.orders = store.orders.map((o) =>
        o.id === orderId ? { ...o, kitchen_status: nextStatus } : o
      );
      store.auditLogs = [
        {
          id: `aud-${Date.now()}`,
          user_id: user?.id ?? null,
          user_email: user?.email ?? 'barista@kopinusantara.id',
          branch_id: target.branch_id,
          action: `KDS_STATUS_${nextStatus.toUpperCase()}`,
          entity_type: 'orders',
          entity_id: orderId,
          details: { invoice: target.invoice_number, kitchen_status: nextStatus },
          created_at: new Date().toISOString(),
        },
        ...store.auditLogs,
      ];
      saveSandboxStore(store);
      setOrders(store.orders);
      setAuditLogs(store.auditLogs);
      return { success: true };
    },
    [appendAuditLog, connectionMode, refreshAllData, user]
  );

  const createProduct = useCallback(
    async (input: CreateProductInput): Promise<{ success: boolean; error?: string }> => {
      const nowIso = new Date().toISOString();

      if (supabase && connectionMode === 'supabase') {
        const { data: prodData, error: prodErr } = await supabase
          .from('products')
          .insert({
            sku: input.sku.trim().toUpperCase(),
            category_id: input.category_id,
            name: input.name.trim(),
            description: input.description.trim(),
            base_price: input.base_price,
            cost_price: input.cost_price,
            image_url: input.image_url,
            is_customizable: input.is_customizable,
            is_active: true,
          })
          .select('*')
          .single();

        if (prodErr || !prodData) {
          return { success: false, error: prodErr?.message || 'Gagal menambah produk.' };
        }

        const newProd = prodData as Product;
        const invInserts = branches.map((b) => ({
          branch_id: b.id,
          product_id: newProd.id,
          stock_qty: b.id === activeBranchId ? input.initial_stock : 0,
          min_stock_alert: input.min_stock_alert,
          updated_at: nowIso,
        }));
        await supabase.from('branch_inventory').insert(invInserts);

        await appendAuditLog({
          action: 'PRODUCT_CREATED',
          entityType: 'products',
          entityId: newProd.id,
          details: { sku: newProd.sku, name: newProd.name },
        });
        await refreshAllData();
        return { success: true };
      }

      const store = loadSandboxStore();
      const newProd: Product = {
        id: `prod-${Date.now()}`,
        sku: input.sku.trim().toUpperCase(),
        category_id: input.category_id,
        name: input.name.trim(),
        description: input.description.trim(),
        base_price: input.base_price,
        cost_price: input.cost_price,
        image_url: input.image_url,
        is_customizable: input.is_customizable,
        is_active: true,
      };
      const newInventories: BranchInventory[] = branches.map((b) => ({
        id: `inv-${b.id}-${newProd.id}`,
        branch_id: b.id,
        product_id: newProd.id,
        stock_qty: b.id === activeBranchId ? input.initial_stock : 0,
        min_stock_alert: input.min_stock_alert,
        updated_at: nowIso,
      }));
      store.products = [newProd, ...store.products];
      store.inventory = [...newInventories, ...store.inventory];
      if (input.initial_stock > 0) {
        store.stockMovements = [
          {
            id: `sm-${Date.now()}`,
            branch_id: activeBranchId,
            product_id: newProd.id,
            movement_type: 'restock',
            qty_change: input.initial_stock,
            previous_qty: 0,
            new_qty: input.initial_stock,
            reference_code: `INIT-${newProd.sku}`,
            notes: 'Stok awal produk baru',
            created_by: user?.id ?? null,
            created_at: nowIso,
          },
          ...store.stockMovements,
        ];
      }
      store.auditLogs = [
        {
          id: `aud-${Date.now()}`,
          user_id: user?.id ?? null,
          user_email: user?.email ?? 'manager@kopinusantara.id',
          branch_id: activeBranchId,
          action: 'PRODUCT_CREATED',
          entity_type: 'products',
          entity_id: newProd.id,
          details: { sku: newProd.sku, name: newProd.name, initial_stock: input.initial_stock },
          created_at: nowIso,
        },
        ...store.auditLogs,
      ];
      saveSandboxStore(store);
      setProducts(store.products);
      setInventory(store.inventory);
      setStockMovements(store.stockMovements);
      setAuditLogs(store.auditLogs);
      return { success: true };
    },
    [activeBranchId, appendAuditLog, branches, connectionMode, refreshAllData, user]
  );

  const restockBranchProduct = useCallback(
    async (params: {
      branchId: string;
      productId: string;
      qtyAdded: number;
      notes: string;
    }): Promise<{ success: boolean; error?: string }> => {
      if (params.qtyAdded <= 0) {
        return { success: false, error: 'Jumlah restock harus lebih dari 0.' };
      }
      const nowIso = new Date().toISOString();
      const refCode = `RST-${nowIso.slice(2, 10).replace(/-/g, '')}-${Math.floor(10 + Math.random() * 89)}`;

      if (supabase && connectionMode === 'supabase') {
        const existing = inventory.find(
          (i) => i.branch_id === params.branchId && i.product_id === params.productId
        );
        const prev = existing?.stock_qty ?? 0;
        const next = prev + params.qtyAdded;

        if (existing) {
          const { error } = await supabase
            .from('branch_inventory')
            .update({ stock_qty: next, updated_at: nowIso })
            .eq('id', existing.id);
          if (error) return { success: false, error: error.message };
        } else {
          const { error } = await supabase.from('branch_inventory').insert({
            branch_id: params.branchId,
            product_id: params.productId,
            stock_qty: next,
            min_stock_alert: 10,
            updated_at: nowIso,
          });
          if (error) return { success: false, error: error.message };
        }

        await supabase.from('stock_movements').insert({
          branch_id: params.branchId,
          product_id: params.productId,
          movement_type: 'restock',
          qty_change: params.qtyAdded,
          previous_qty: prev,
          new_qty: next,
          reference_code: refCode,
          notes: params.notes || 'Restock cabang',
          created_by: user?.id ?? null,
        });

        await appendAuditLog({
          action: 'INVENTORY_RESTOCK',
          entityType: 'branch_inventory',
          entityId: params.productId,
          details: { qty_added: params.qtyAdded, reference: refCode },
          branchId: params.branchId,
        });
        await refreshAllData();
        return { success: true };
      }

      const store = loadSandboxStore();
      const existing = store.inventory.find(
        (i) => i.branch_id === params.branchId && i.product_id === params.productId
      );
      const prev = existing?.stock_qty ?? 0;
      const next = prev + params.qtyAdded;

      if (existing) {
        store.inventory = store.inventory.map((i) =>
          i.id === existing.id ? { ...i, stock_qty: next, updated_at: nowIso } : i
        );
      } else {
        store.inventory = [
          {
            id: `inv-${params.branchId}-${params.productId}`,
            branch_id: params.branchId,
            product_id: params.productId,
            stock_qty: next,
            min_stock_alert: 10,
            updated_at: nowIso,
          },
          ...store.inventory,
        ];
      }

      store.stockMovements = [
        {
          id: `sm-${Date.now()}`,
          branch_id: params.branchId,
          product_id: params.productId,
          movement_type: 'restock',
          qty_change: params.qtyAdded,
          previous_qty: prev,
          new_qty: next,
          reference_code: refCode,
          notes: params.notes || 'Restock cabang',
          created_by: user?.id ?? null,
          created_at: nowIso,
        },
        ...store.stockMovements,
      ];

      store.auditLogs = [
        {
          id: `aud-${Date.now()}`,
          user_id: user?.id ?? null,
          user_email: user?.email ?? 'manager@kopinusantara.id',
          branch_id: params.branchId,
          action: 'INVENTORY_RESTOCK',
          entity_type: 'branch_inventory',
          entity_id: params.productId,
          details: { qty_added: params.qtyAdded, reference: refCode, previous_qty: prev, new_qty: next },
          created_at: nowIso,
        },
        ...store.auditLogs,
      ];

      saveSandboxStore(store);
      setInventory(store.inventory);
      setStockMovements(store.stockMovements);
      setAuditLogs(store.auditLogs);
      return { success: true };
    },
    [appendAuditLog, connectionMode, inventory, refreshAllData, user]
  );

  const transferBranchStock = useCallback(
    async (payload: TransferBranchStockPayload): Promise<{ success: boolean; error?: string }> => {
      if (payload.p_from_branch_id === payload.p_to_branch_id) {
        return { success: false, error: 'Cabang asal dan cabang tujuan tidak boleh sama.' };
      }
      if (payload.p_qty <= 0) {
        return { success: false, error: 'Jumlah transfer harus lebih dari 0.' };
      }

      if (supabase && connectionMode === 'supabase') {
        const { error } = await supabase.rpc('transfer_branch_stock', payload);
        if (error) return { success: false, error: error.message };

        await appendAuditLog({
          action: 'STOCK_TRANSFER_BRANCH',
          entityType: 'branch_inventory',
          entityId: payload.p_product_id,
          details: {
            from: payload.p_from_branch_id,
            to: payload.p_to_branch_id,
            qty: payload.p_qty,
          },
          branchId: payload.p_from_branch_id,
        });
        await refreshAllData();
        return { success: true };
      }

      const store = loadSandboxStore();
      const sourceInv = store.inventory.find(
        (i) => i.branch_id === payload.p_from_branch_id && i.product_id === payload.p_product_id
      );
      if (!sourceInv || sourceInv.stock_qty < payload.p_qty) {
        return {
          success: false,
          error: `Stok di cabang asal tidak mencukupi (tersedia ${sourceInv?.stock_qty ?? 0}).`,
        };
      }

      const targetInv = store.inventory.find(
        (i) => i.branch_id === payload.p_to_branch_id && i.product_id === payload.p_product_id
      );
      const nowIso = new Date().toISOString();
      const refCode = `TRF-${nowIso.slice(2, 10).replace(/-/g, '')}-${Math.floor(10 + Math.random() * 89)}`;

      const srcPrev = sourceInv.stock_qty;
      const srcNext = srcPrev - payload.p_qty;
      const dstPrev = targetInv?.stock_qty ?? 0;
      const dstNext = dstPrev + payload.p_qty;

      store.inventory = store.inventory.map((i) => {
        if (i.id === sourceInv.id) return { ...i, stock_qty: srcNext, updated_at: nowIso };
        if (targetInv && i.id === targetInv.id) return { ...i, stock_qty: dstNext, updated_at: nowIso };
        return i;
      });
      if (!targetInv) {
        store.inventory.push({
          id: `inv-${payload.p_to_branch_id}-${payload.p_product_id}`,
          branch_id: payload.p_to_branch_id,
          product_id: payload.p_product_id,
          stock_qty: dstNext,
          min_stock_alert: 10,
          updated_at: nowIso,
        });
      }

      const fromCode = branches.find((b) => b.id === payload.p_from_branch_id)?.code ?? payload.p_from_branch_id;
      const toCode = branches.find((b) => b.id === payload.p_to_branch_id)?.code ?? payload.p_to_branch_id;

      store.stockMovements = [
        {
          id: `sm-${Date.now()}-out`,
          branch_id: payload.p_from_branch_id,
          product_id: payload.p_product_id,
          movement_type: 'transfer_out',
          qty_change: -payload.p_qty,
          previous_qty: srcPrev,
          new_qty: srcNext,
          reference_code: refCode,
          notes: payload.p_notes || `Transfer keluar ke ${toCode}`,
          created_by: payload.p_user_id,
          created_at: nowIso,
        },
        {
          id: `sm-${Date.now()}-in`,
          branch_id: payload.p_to_branch_id,
          product_id: payload.p_product_id,
          movement_type: 'transfer_in',
          qty_change: payload.p_qty,
          previous_qty: dstPrev,
          new_qty: dstNext,
          reference_code: refCode,
          notes: payload.p_notes || `Transfer masuk dari ${fromCode}`,
          created_by: payload.p_user_id,
          created_at: nowIso,
        },
        ...store.stockMovements,
      ];

      store.auditLogs = [
        {
          id: `aud-${Date.now()}`,
          user_id: user?.id ?? payload.p_user_id,
          user_email: user?.email ?? 'owner@kopinusantara.id',
          branch_id: payload.p_from_branch_id,
          action: 'STOCK_TRANSFER_BRANCH',
          entity_type: 'branch_inventory',
          entity_id: payload.p_product_id,
          details: { from: fromCode, to: toCode, qty: payload.p_qty, reference: refCode },
          created_at: nowIso,
        },
        ...store.auditLogs,
      ];

      saveSandboxStore(store);
      setInventory(store.inventory);
      setStockMovements(store.stockMovements);
      setAuditLogs(store.auditLogs);
      return { success: true };
    },
    [appendAuditLog, branches, connectionMode, refreshAllData, user]
  );

  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0];

  return (
    <DataContext.Provider
      value={{
        activeBranchId,
        setActiveBranchId,
        activeBranch,
        categories,
        products,
        modifiers,
        inventory,
        stockMovements,
        vouchers,
        orders,
        auditLogs,
        isLoadingData,
        refreshAllData,
        processPosCheckout,
        updateOrderKitchenStatus,
        createProduct,
        restockBranchProduct,
        transferBranchStock,
        appendAuditLog,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
