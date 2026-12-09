import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildModifiersSummary,
  calculatePaymentSettlement,
  calculatePosTotals,
  canSwitchAllBranches,
  computeFinancialKpis,
  computeOrderNetProfit,
  generateOrdersCsv,
  getAllowedModulesForRole,
  requiresTwoFactorAuth,
  validateVoucher,
} from './posCalculations';
import type { Modifier, OrderWithItems, Product, Voucher } from '../types/database';

const sampleProduct: Product = {
  id: 'prod-1',
  sku: 'ESP-001',
  category_id: 'cat-1',
  name: 'Es Kopi Susu Gula Aren',
  description: 'Signature palm sugar espresso',
  base_price: 28000,
  cost_price: 9500,
  image_url: '/img.jpg',
  is_customizable: true,
  is_active: true,
};

const sampleModifiers: Modifier[] = [
  { id: 'm1', group_name: 'Size', name: 'Large', price_delta: 5000, is_default: false, is_active: true },
  { id: 'm2', group_name: 'Add-Ons', name: 'Oat Milk', price_delta: 8000, is_default: false, is_active: true },
];

const sampleVouchers: Voucher[] = [
  { id: 'v1', code: 'KOPI10', discount_type: 'percentage', discount_value: 10, min_purchase: 0, is_active: true },
  { id: 'v2', code: 'HEMAT15K', discount_type: 'fixed', discount_value: 15000, min_purchase: 60000, is_active: true },
];

test('buildModifiersSummary aggregates modifier names and price deltas', () => {
  const res = buildModifiersSummary(sampleModifiers);
  assert.equal(res.summary, 'Large, Oat Milk');
  assert.equal(res.delta, 13000);
});

test('validateVoucher enforces minimum purchase and percentage discounts', () => {
  const pct = validateVoucher('kopi10', 82000, sampleVouchers);
  assert.equal(pct.valid, true);
  assert.equal(pct.discountAmount, 8200);

  const minFail = validateVoucher('HEMAT15K', 45000, sampleVouchers);
  assert.equal(minFail.valid, false);
  assert.equal(minFail.discountAmount, 0);

  const minPass = validateVoucher('HEMAT15K', 70000, sampleVouchers);
  assert.equal(minPass.valid, true);
  assert.equal(minPass.discountAmount, 15000);
});

test('calculatePosTotals computes subtotal, discount, 11% tax, and grand total', () => {
  const totals = calculatePosTotals({
    items: [
      {
        cartKey: 'k1',
        product: sampleProduct,
        qty: 2,
        selectedModifiers: sampleModifiers,
        modifiersSummary: 'Large, Oat Milk',
        modifiersDelta: 13000,
        notes: '',
      },
    ],
    taxRate: 0.11,
    voucherCode: 'KOPI10',
    vouchers: sampleVouchers,
  });

  // (28000 + 13000) * 2 = 82000
  assert.equal(totals.subtotal, 82000);
  assert.equal(totals.discountAmount, 8200);
  assert.equal(totals.taxableBase, 73800);
  assert.equal(totals.taxAmount, 8118);
  assert.equal(totals.grandTotal, 81918);
});

test('calculatePaymentSettlement validates cash sufficiency and QRIS exact settlement', () => {
  const shortCash = calculatePaymentSettlement('cash', 81918, 50000);
  assert.equal(shortCash.valid, false);

  const exactCash = calculatePaymentSettlement('cash', 81918, 100000);
  assert.equal(exactCash.valid, true);
  assert.equal(exactCash.changeAmount, 18082);

  const qris = calculatePaymentSettlement('qris', 81918, 0);
  assert.equal(qris.valid, true);
  assert.equal(qris.cashReceived, 81918);
  assert.equal(qris.changeAmount, 0);
});

test('computeOrderNetProfit and computeFinancialKpis use grand_total - tax_amount - SUM(cost_price_snapshot * qty)', () => {
  const orders: OrderWithItems[] = [
    {
      id: 'o1',
      invoice_number: 'INV-1',
      branch_id: 'b1',
      cashier_id: 'u1',
      customer_name: 'Raka',
      table_number: '04',
      order_type: 'dine_in',
      kitchen_status: 'completed',
      payment_method: 'qris',
      subtotal: 82000,
      discount_amount: 8200,
      tax_amount: 8118,
      grand_total: 81918,
      cash_received: 81918,
      change_amount: 0,
      voucher_code: 'KOPI10',
      created_at: '2026-12-09T09:00:00Z',
      order_items: [
        {
          id: 'oi1',
          order_id: 'o1',
          product_id: 'prod-1',
          product_name: 'Es Kopi Susu Gula Aren',
          qty: 2,
          unit_price: 28000,
          cost_price_snapshot: 9500,
          modifiers_summary: 'Large, Oat Milk',
          modifiers_delta: 13000,
          line_total: 82000,
          notes: null,
        },
      ],
    },
    {
      id: 'o2',
      invoice_number: 'INV-2',
      branch_id: 'b1',
      cashier_id: 'u1',
      customer_name: 'Void Order',
      table_number: null,
      order_type: 'takeaway',
      kitchen_status: 'cancelled',
      payment_method: 'cash',
      subtotal: 50000,
      discount_amount: 0,
      tax_amount: 5500,
      grand_total: 55500,
      cash_received: 60000,
      change_amount: 4500,
      voucher_code: null,
      created_at: '2026-12-09T09:30:00Z',
      order_items: [],
    },
  ];

  // 81918 - 8118 - (9500 * 2) = 54800
  assert.equal(computeOrderNetProfit(orders[0]), 54800);
  assert.equal(computeOrderNetProfit(orders[1]), 0);

  const kpis = computeFinancialKpis(orders);
  assert.equal(kpis.grossRevenue, 81918);
  assert.equal(kpis.netProfit, 54800);
  assert.equal(kpis.totalItemsSold, 2);
  assert.equal(kpis.averageOrderValue, 81918);
});

test('RBAC helpers enforce exact permissions for owner, manager, and barista', () => {
  assert.deepEqual(getAllowedModulesForRole('barista'), ['pos', 'kds', 'history']);
  assert.deepEqual(getAllowedModulesForRole('manager'), ['pos', 'kds', 'history', 'inventory', 'analytics']);
  assert.deepEqual(getAllowedModulesForRole('owner'), ['pos', 'kds', 'history', 'inventory', 'analytics', 'iam']);

  assert.equal(canSwitchAllBranches('owner'), true);
  assert.equal(canSwitchAllBranches('manager'), false);
  assert.equal(canSwitchAllBranches('barista'), false);

  assert.equal(requiresTwoFactorAuth('owner', false), true);
  assert.equal(requiresTwoFactorAuth('manager', false), true);
  assert.equal(requiresTwoFactorAuth('barista', false), false);
});

test('generateOrdersCsv formats escaped CSV output cleanly', () => {
  const orders: OrderWithItems[] = [
    {
      id: 'o1',
      invoice_number: 'INV-001',
      branch_id: 'b1',
      cashier_id: 'u1',
      customer_name: 'Sari, VIP',
      table_number: '02',
      order_type: 'dine_in',
      kitchen_status: 'completed',
      payment_method: 'cash',
      subtotal: 30000,
      discount_amount: 0,
      tax_amount: 3300,
      grand_total: 33300,
      cash_received: 50000,
      change_amount: 16700,
      voucher_code: null,
      created_at: '2026-12-09T10:00:00Z',
      order_items: [
        {
          id: 'oi1',
          order_id: 'o1',
          product_id: 'p1',
          product_name: 'Americano',
          qty: 1,
          unit_price: 30000,
          cost_price_snapshot: 7000,
          modifiers_summary: 'Ice',
          modifiers_delta: 0,
          line_total: 30000,
          notes: null,
        },
      ],
    },
  ];
  const csv = generateOrdersCsv(orders, { b1: 'SCBD Flagship' });
  assert.ok(csv.includes('Invoice,Tanggal,Cabang'));
  assert.ok(csv.includes('"Sari, VIP"'));
  assert.ok(csv.includes('23000'));
});
