export type UserRole = 'owner' | 'manager' | 'barista';
export type OrderType = 'dine_in' | 'takeaway';
export type KitchenStatus = 'queued' | 'brewing' | 'ready' | 'completed' | 'cancelled';
export type PaymentMethod = 'cash' | 'qris' | 'card';
export type DiscountType = 'percentage' | 'fixed';
export type MovementType =
  | 'pos_sale'
  | 'restock'
  | 'transfer_out'
  | 'transfer_in'
  | 'adjustment';

export interface Branch {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  tax_rate: number;
  is_active: boolean;
}

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  branch_id: string | null;
  is_2fa_enabled: boolean;
  is_active: boolean;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
}

export interface Product {
  id: string;
  sku: string;
  category_id: string;
  name: string;
  description: string;
  base_price: number;
  cost_price: number;
  image_url: string;
  is_customizable: boolean;
  is_active: boolean;
}

export interface Modifier {
  id: string;
  group_name: string;
  name: string;
  price_delta: number;
  is_default: boolean;
  is_active: boolean;
}

export interface BranchInventory {
  id: string;
  branch_id: string;
  product_id: string;
  stock_qty: number;
  min_stock_alert: number;
  updated_at: string;
}

export interface StockMovement {
  id: string;
  branch_id: string;
  product_id: string;
  movement_type: MovementType | string;
  qty_change: number;
  previous_qty: number;
  new_qty: number;
  reference_code: string;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Voucher {
  id: string;
  code: string;
  discount_type: DiscountType;
  discount_value: number;
  min_purchase: number;
  is_active: boolean;
}

export interface Order {
  id: string;
  invoice_number: string;
  branch_id: string;
  cashier_id: string;
  customer_name: string;
  table_number: string | null;
  order_type: OrderType;
  kitchen_status: KitchenStatus;
  payment_method: PaymentMethod;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  grand_total: number;
  cash_received: number;
  change_amount: number;
  voucher_code: string | null;
  created_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  qty: number;
  unit_price: number;
  cost_price_snapshot: number;
  modifiers_summary: string;
  modifiers_delta: number;
  line_total: number;
  notes: string | null;
}

export interface OrderWithItems extends Order {
  order_items: OrderItem[];
}

export interface AuditLog {
  id: string;
  user_id: string | null;
  user_email: string;
  branch_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown> | string | null;
  created_at: string;
}

export interface PosCheckoutItemPayload {
  product_id: string;
  product_name: string;
  qty: number;
  unit_price: number;
  cost_price_snapshot: number;
  modifiers_summary: string;
  modifiers_delta: number;
  line_total: number;
  notes: string | null;
}

export interface ProcessPosCheckoutPayload {
  p_branch_id: string;
  p_cashier_id: string;
  p_customer_name: string;
  p_table_number: string | null;
  p_order_type: OrderType;
  p_payment_method: PaymentMethod;
  p_subtotal: number;
  p_discount_amount: number;
  p_tax_amount: number;
  p_grand_total: number;
  p_cash_received: number;
  p_change_amount: number;
  p_voucher_code: string | null;
  p_items: PosCheckoutItemPayload[];
}

export interface TransferBranchStockPayload {
  p_from_branch_id: string;
  p_to_branch_id: string;
  p_product_id: string;
  p_qty: number;
  p_notes: string;
  p_user_id: string;
}

export interface CartItem {
  cartKey: string;
  product: Product;
  qty: number;
  selectedModifiers: Modifier[];
  modifiersSummary: string;
  modifiersDelta: number;
  notes: string;
}

export type AppModule =
  | 'pos'
  | 'kds'
  | 'history'
  | 'inventory'
  | 'analytics'
  | 'iam';
