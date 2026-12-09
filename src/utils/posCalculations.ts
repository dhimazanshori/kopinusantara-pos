import type {
  AppModule,
  CartItem,
  Modifier,
  OrderWithItems,
  PaymentMethod,
  UserRole,
  Voucher,
} from '../types/database';

export function formatIDR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function buildModifiersSummary(selectedModifiers: Modifier[]): {
  summary: string;
  delta: number;
} {
  if (!selectedModifiers.length) {
    return { summary: 'Standard', delta: 0 };
  }
  const summary = selectedModifiers.map((m) => m.name).join(', ');
  const delta = selectedModifiers.reduce((acc, m) => acc + Number(m.price_delta || 0), 0);
  return { summary, delta };
}

export function computeCartLineTotal(item: Pick<CartItem, 'product' | 'qty' | 'modifiersDelta'>): number {
  const unitTotal = item.product.base_price + item.modifiersDelta;
  return Math.max(0, Math.round(unitTotal * item.qty));
}

export function validateVoucher(
  codeInput: string,
  subtotal: number,
  vouchers: Voucher[]
): { valid: boolean; voucher: Voucher | null; discountAmount: number; error: string | null } {
  const trimmed = codeInput.trim().toUpperCase();
  if (!trimmed) {
    return { valid: false, voucher: null, discountAmount: 0, error: null };
  }
  const matched = vouchers.find((v) => v.code.toUpperCase() === trimmed && v.is_active);
  if (!matched) {
    return {
      valid: false,
      voucher: null,
      discountAmount: 0,
      error: `Kode voucher "${trimmed}" tidak ditemukan atau tidak aktif.`,
    };
  }
  if (subtotal < matched.min_purchase) {
    return {
      valid: false,
      voucher: null,
      discountAmount: 0,
      error: `Minimum belanja ${formatIDR(matched.min_purchase)} untuk voucher ${matched.code}.`,
    };
  }
  const rawDiscount =
    matched.discount_type === 'percentage'
      ? Math.round((subtotal * matched.discount_value) / 100)
      : matched.discount_value;

  const discountAmount = Math.min(subtotal, Math.max(0, rawDiscount));
  return {
    valid: true,
    voucher: matched,
    discountAmount,
    error: null,
  };
}

export function calculatePosTotals(params: {
  items: CartItem[];
  taxRate: number;
  voucherCode: string;
  vouchers: Voucher[];
}): {
  subtotal: number;
  discountAmount: number;
  taxableBase: number;
  taxAmount: number;
  grandTotal: number;
  appliedVoucher: Voucher | null;
  voucherError: string | null;
} {
  const subtotal = params.items.reduce((sum, item) => sum + computeCartLineTotal(item), 0);
  const voucherResult = validateVoucher(params.voucherCode, subtotal, params.vouchers);
  const discountAmount = voucherResult.valid ? voucherResult.discountAmount : 0;
  const taxableBase = Math.max(0, subtotal - discountAmount);
  const safeTaxRate = params.taxRate > 0 ? params.taxRate : 0.11;
  const taxAmount = Math.round(taxableBase * safeTaxRate);
  const grandTotal = taxableBase + taxAmount;

  return {
    subtotal,
    discountAmount,
    taxableBase,
    taxAmount,
    grandTotal,
    appliedVoucher: voucherResult.voucher,
    voucherError: params.voucherCode.trim() ? voucherResult.error : null,
  };
}

export function calculatePaymentSettlement(
  paymentMethod: PaymentMethod,
  grandTotal: number,
  cashReceivedInput: number
): { valid: boolean; cashReceived: number; changeAmount: number; error: string | null } {
  if (grandTotal <= 0) {
    return { valid: false, cashReceived: 0, changeAmount: 0, error: 'Keranjang masih kosong.' };
  }
  if (paymentMethod !== 'cash') {
    return { valid: true, cashReceived: grandTotal, changeAmount: 0, error: null };
  }
  const received = Math.round(Number(cashReceivedInput) || 0);
  if (received < grandTotal) {
    return {
      valid: false,
      cashReceived: received,
      changeAmount: 0,
      error: `Uang tunai kurang ${formatIDR(grandTotal - received)}.`,
    };
  }
  return {
    valid: true,
    cashReceived: received,
    changeAmount: received - grandTotal,
    error: null,
  };
}

export function computeOrderNetProfit(order: OrderWithItems): number {
  if (order.kitchen_status === 'cancelled') return 0;
  const totalCogs = order.order_items.reduce(
    (sum, item) => sum + Number(item.cost_price_snapshot || 0) * Number(item.qty || 0),
    0
  );
  return Math.round(order.grand_total - order.tax_amount - totalCogs);
}

export function computeFinancialKpis(orders: OrderWithItems[]): {
  grossRevenue: number;
  netProfit: number;
  totalItemsSold: number;
  averageOrderValue: number;
  completedCount: number;
} {
  const activeOrders = orders.filter((o) => o.kitchen_status !== 'cancelled');
  const grossRevenue = activeOrders.reduce((sum, o) => sum + Number(o.grand_total || 0), 0);
  const netProfit = activeOrders.reduce((sum, o) => sum + computeOrderNetProfit(o), 0);
  const totalItemsSold = activeOrders.reduce(
    (sum, o) => sum + o.order_items.reduce((iSum, item) => iSum + Number(item.qty || 0), 0),
    0
  );
  const completedCount = activeOrders.length;
  const averageOrderValue = completedCount > 0 ? Math.round(grossRevenue / completedCount) : 0;

  return {
    grossRevenue,
    netProfit,
    totalItemsSold,
    averageOrderValue,
    completedCount,
  };
}

export function getAllowedModulesForRole(role: UserRole): AppModule[] {
  switch (role) {
    case 'owner':
      return ['pos', 'kds', 'history', 'inventory', 'analytics', 'iam'];
    case 'manager':
      return ['pos', 'kds', 'history', 'inventory', 'analytics'];
    case 'barista':
    default:
      return ['pos', 'kds', 'history'];
  }
}

export function canSwitchAllBranches(role: UserRole): boolean {
  return role === 'owner';
}

export function requiresTwoFactorAuth(role: UserRole, is2faEnabled: boolean): boolean {
  return role === 'owner' || role === 'manager' || is2faEnabled;
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateOrdersCsv(orders: OrderWithItems[], branchNameLookup: Record<string, string>): string {
  const headers = [
    'Invoice',
    'Tanggal',
    'Cabang',
    'Pelanggan',
    'Tipe Pesanan',
    'Status Dapur',
    'Metode Bayar',
    'Subtotal',
    'Diskon',
    'PPN 11%',
    'Grand Total',
    'HPP Total',
    'Estimasi Laba Bersih',
    'Voucher',
  ];

  const rows = orders.map((order) => {
    const cogs = order.order_items.reduce(
      (sum, item) => sum + item.cost_price_snapshot * item.qty,
      0
    );
    const netProfit = computeOrderNetProfit(order);
    return [
      order.invoice_number,
      order.created_at,
      branchNameLookup[order.branch_id] ?? order.branch_id,
      order.customer_name,
      order.order_type,
      order.kitchen_status,
      order.payment_method,
      order.subtotal,
      order.discount_amount,
      order.tax_amount,
      order.grand_total,
      cogs,
      netProfit,
      order.voucher_code ?? '-',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}
