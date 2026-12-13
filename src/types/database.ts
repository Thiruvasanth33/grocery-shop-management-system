export type UserRole = 'owner' | 'worker';

export type ProductUnit =
  | 'kg'
  | 'g'
  | 'litre'
  | 'ml'
  | 'packet'
  | 'piece'
  | 'box'
  | 'dozen';

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'other';
export type PrintFormat = 'a4' | '80mm' | '58mm';
export type ExpenseCategory =
  | 'rent'
  | 'electricity'
  | 'transport'
  | 'salaries'
  | 'maintenance'
  | 'other';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  created_at: string;
  updated_at: string;
}

export interface Shop {
  id: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  gst_number: string;
  currency_symbol: string;
  owner_id: string;
  created_at: string;
  updated_at: string;
}

export interface ShopSettings {
  id: string;
  shop_id: string;
  tax_enabled: boolean;
  default_tax_rate: number;
  allow_negative_stock: boolean;
  bill_prefix: string;
  receipt_footer: string;
  default_print_format: PrintFormat;
  updated_at: string;
}

export interface WorkerPermissions {
  can_create_bills: boolean;
  can_view_stock: boolean;
  can_manage_customers: boolean;
  can_process_returns: boolean;
}

export interface ShopMembership {
  id: string;
  shop_id: string;
  user_id: string;
  role: UserRole;
  permissions: WorkerPermissions;
  is_active: boolean;
  invited_by: string | null;
  created_at: string;
  updated_at: string;
  shop?: Shop;
  profile?: Profile;
}

export interface ShopInvitation {
  id: string;
  shop_id: string;
  email: string;
  role: UserRole;
  permissions: WorkerPermissions;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  invited_by: string | null;
  accepted_by: string | null;
  accepted_at: string | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  shop_id: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface Subcategory {
  id: string;
  shop_id: string;
  category_id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  shop_id: string;
  category_id: string;
  subcategory_id: string | null;
  name: string;
  product_code: string;
  barcode_sku: string;
  brand: string;
  variant: string;
  size_quantity: string;
  unit: ProductUnit;
  selling_price: number;
  available_stock: number;
  low_stock_threshold: number;
  description: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  category?: Category;
  subcategory?: Subcategory | null;
  purchase_price?: number;
}

export interface ProductCost {
  id: string;
  shop_id: string;
  product_id: string;
  purchase_price: number;
  updated_at: string;
}

export interface ProductVariant {
  id: string;
  shop_id: string;
  product_id: string;
  variant_name: string;
  sku: string;
  selling_price: number;
  stock_quantity: number;
  created_at: string;
  updated_at: string;
}

export interface Favourite {
  id: string;
  shop_id: string;
  user_id: string;
  product_id: string;
  created_at: string;
}

export interface Customer {
  id: string;
  shop_id: string;
  name: string;
  phone: string;
  address: string;
  created_at: string;
  updated_at: string;
}

export interface Bill {
  id: string;
  shop_id: string;
  bill_number: string;
  idempotency_key: string;
  customer_id: string | null;
  customer_name_snapshot: string;
  cashier_id: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  final_amount: number;
  payment_method: PaymentMethod;
  payment_status: 'paid' | 'pending' | 'refunded' | 'partial_refund';
  notes: string;
  created_at: string;
  bill_items?: BillItem[];
}

export interface BillItem {
  id: string;
  shop_id: string;
  bill_id: string;
  product_id: string | null;
  product_name_snapshot: string;
  unit_snapshot: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  created_at: string;
}

export interface StockMovement {
  id: string;
  shop_id: string;
  product_id: string;
  movement_type: 'sale' | 'purchase' | 'adjustment' | 'return' | 'initial';
  quantity_change: number;
  stock_before: number;
  stock_after: number;
  reference_id: string | null;
  reason: string;
  created_by: string | null;
  created_at: string;
  product?: { name: string; unit: string; product_code: string };
}

export interface Supplier {
  id: string;
  shop_id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  gst_number: string;
  pending_balance: number;
  created_at: string;
  updated_at: string;
}

export interface Purchase {
  id: string;
  shop_id: string;
  supplier_id: string;
  purchase_date: string;
  invoice_number: string;
  total_amount: number;
  paid_amount: number;
  payment_status: 'paid' | 'partial' | 'pending';
  notes: string;
  created_by: string | null;
  created_at: string;
  supplier?: { name: string };
  purchase_items?: PurchaseItem[];
}

export interface PurchaseItem {
  id: string;
  shop_id: string;
  purchase_id: string;
  product_id: string;
  quantity: number;
  purchase_price: number;
  line_total: number;
  created_at: string;
  product?: { name: string; unit: string };
}

export interface Expense {
  id: string;
  shop_id: string;
  category: ExpenseCategory;
  amount: number;
  expense_date: string;
  description: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReturnRecord {
  id: string;
  shop_id: string;
  bill_id: string;
  return_number: string;
  total_refund: number;
  reason: string;
  processed_by: string | null;
  created_at: string;
  bill?: { bill_number: string };
  return_items?: ReturnItem[];
}

export interface ReturnItem {
  id: string;
  shop_id: string;
  return_id: string;
  bill_item_id: string;
  product_id: string | null;
  quantity: number;
  refund_amount: number;
  condition: 'resellable' | 'damaged';
  created_at: string;
}

export interface AuditLog {
  id: string;
  shop_id: string;
  user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
  profile?: { full_name: string; email: string };
}
