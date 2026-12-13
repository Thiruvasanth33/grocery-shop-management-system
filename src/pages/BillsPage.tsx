import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Printer,
  RotateCcw,
  Download,
  Search,
  CheckCircle2,
  WifiOff,
  X,
} from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { useAuth } from '../contexts/AuthContext';
import { useShopData } from '../contexts/ShopDataContext';
import { useToast } from '../contexts/ToastContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { ReceiptModal } from '../components/ReceiptModal';
import type { Bill, BillItem, PaymentMethod, Product, ReturnRecord } from '../types/database';
import {
  exportToCsv,
  formatCurrency,
  formatDateTime,
  generateIdempotencyKey,
} from '../utils/format';
import { formatPackSize, formatQuantityWithUnit, formatUnitLabel } from '../utils/units';

export interface CartItem {
  product: Product;
  quantity: number;
}

interface BillsPageProps {
  cart: CartItem[];
  setCart: React.Dispatch<React.SetStateAction<CartItem[]>>;
}

export function BillsPage({ cart, setCart }: BillsPageProps) {
  const { activeShop, shopSettings, isOwner, activeMembership } = useAuth();
  const { products, customers, lastBillEventAt, refreshAll } = useShopData();
  const { showToast } = useToast();
  const isOnline = useOnlineStatus();

  const currency = activeShop?.currency_symbol || '₹';
  const [tab, setTab] = useState<'pos' | 'history' | 'returns'>('pos');

  // POS state
  const [posSearch, setPosSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey());
  const [submittingBill, setSubmittingBill] = useState(false);

  // History & Receipt state
  const [bills, setBills] = useState<Bill[]>([]);
  const [returnsList, setReturnsList] = useState<ReturnRecord[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [historyPaymentFilter, setHistoryPaymentFilter] = useState('all');
  const [receiptBill, setReceiptBill] = useState<Bill | null>(null);

  // Return Modal state
  const [returnBill, setReturnBill] = useState<Bill | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [returnQuantities, setReturnQuantities] = useState<Record<string, string>>({});
  const [returnConditions, setReturnConditions] = useState<Record<string, 'resellable' | 'damaged'>>(
    {}
  );
  const [processingReturn, setProcessingReturn] = useState(false);

  const loadBillsAndReturns = useCallback(async () => {
    if (!activeShop?.id) return;
    const [billsRes, returnsRes] = await Promise.all([
      supabase
        .from('bills')
        .select('*, bill_items(*)')
        .eq('shop_id', activeShop.id)
        .order('created_at', { ascending: false })
        .limit(300),
      supabase
        .from('returns')
        .select('*, bill:bills(bill_number)')
        .eq('shop_id', activeShop.id)
        .order('created_at', { ascending: false })
        .limit(200),
    ]);

    if (billsRes.data) setBills(billsRes.data as Bill[]);
    if (returnsRes.data) setReturnsList(returnsRes.data as ReturnRecord[]);
  }, [activeShop?.id]);

  useEffect(() => {
    loadBillsAndReturns();
  }, [loadBillsAndReturns, lastBillEventAt]);

  const posFilteredProducts = useMemo(() => {
    const q = posSearch.trim().toLowerCase();
    if (!q) return products.slice(0, 24);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.product_code.toLowerCase().includes(q) ||
          p.barcode_sku.toLowerCase().includes(q)
      )
      .slice(0, 24);
  }, [products, posSearch]);

  const addToCart = (product: Product) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: Number((next[idx].quantity + 1).toFixed(3)) };
        return next;
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateCartQty = (productId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.product.id === productId ? { ...i, quantity: qty } : i))
    );
  };

  const subtotal = cart.reduce((sum, item) => sum + item.product.selling_price * item.quantity, 0);
  const discount = Math.max(0, Number(discountAmount) || 0);
  const taxableAmount = Math.max(0, subtotal - discount);
  const taxRate = shopSettings?.tax_enabled ? Number(shopSettings.default_tax_rate || 0) : 0;
  const taxAmount = Number(((taxableAmount * taxRate) / 100).toFixed(2));
  const finalAmount = Math.max(0, Number((taxableAmount + taxAmount).toFixed(2)));

  const handleCompleteBill = async () => {
    if (!activeShop?.id || cart.length === 0) return;
    if (!isOnline) {
      showToast('You are offline. Reconnect to submit bills safely without stock conflicts.', 'error');
      return;
    }

    setSubmittingBill(true);
    try {
      const customer = customers.find((c) => c.id === selectedCustomerId);
      const { data, error } = await supabase.rpc('create_bill_transaction', {
        p_shop_id: activeShop.id,
        p_idempotency_key: idempotencyKey,
        p_customer_id: customer?.id ?? null,
        p_customer_name: customer?.name ?? 'Walk-in Customer',
        p_discount_amount: discount,
        p_tax_amount: taxAmount,
        p_payment_method: paymentMethod,
        p_notes: notes.trim(),
        p_items: cart.map((c) => ({
          product_id: c.product.id,
          quantity: c.quantity,
          unit_price: c.product.selling_price,
        })),
      });

      if (error) throw error;

      const createdBill = data as Bill;
      const { data: fullBill } = await supabase
        .from('bills')
        .select('*, bill_items(*)')
        .eq('id', createdBill.id)
        .single();

      setCart([]);
      setDiscountAmount('0');
      setNotes('');
      setSelectedCustomerId('');
      setIdempotencyKey(generateIdempotencyKey());
      showToast(`Bill ${createdBill.bill_number} saved!`, 'success');
      await Promise.all([refreshAll(), loadBillsAndReturns()]);
      if (fullBill) setReceiptBill(fullBill as Bill);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Billing failed', 'error');
    } finally {
      setSubmittingBill(false);
    }
  };

  const filteredBills = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return bills.filter((b) => {
      if (historyPaymentFilter !== 'all' && b.payment_method !== historyPaymentFilter) return false;
      if (!q) return true;
      return (
        b.bill_number.toLowerCase().includes(q) ||
        b.customer_name_snapshot.toLowerCase().includes(q)
      );
    });
  }, [bills, historySearch, historyPaymentFilter]);

  const handleExportBillsCsv = () => {
    exportToCsv(
      `bills-${activeShop?.code || 'shop'}.csv`,
      [
        'bill_number',
        'date',
        'customer',
        'payment_method',
        'subtotal',
        'discount',
        'tax',
        'final_amount',
        'status',
      ],
      filteredBills.map((b) => [
        b.bill_number,
        formatDateTime(b.created_at),
        b.customer_name_snapshot,
        b.payment_method,
        b.subtotal,
        b.discount_amount,
        b.tax_amount,
        b.final_amount,
        b.payment_status,
      ])
    );
  };

  const canProcessReturns =
    isOwner || Boolean(activeMembership?.permissions?.can_process_returns);

  const openReturnModal = (bill: Bill) => {
    setReturnBill(bill);
    setReturnReason('');
    const qtyMap: Record<string, string> = {};
    const condMap: Record<string, 'resellable' | 'damaged'> = {};
    (bill.bill_items ?? []).forEach((item) => {
      qtyMap[item.id] = '0';
      condMap[item.id] = 'resellable';
    });
    setReturnQuantities(qtyMap);
    setReturnConditions(condMap);
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnBill || !activeShop?.id) return;

    const itemsToReturn = (returnBill.bill_items ?? [])
      .map((item: BillItem) => {
        const qty = Number(returnQuantities[item.id] || 0);
        return {
          bill_item_id: item.id,
          quantity: qty,
          refund_amount: Number((qty * Number(item.unit_price)).toFixed(2)),
          condition: returnConditions[item.id] ?? 'resellable',
        };
      })
      .filter((i) => i.quantity > 0);

    if (itemsToReturn.length === 0) {
      showToast('Specify at least one item quantity to return.', 'error');
      return;
    }

    setProcessingReturn(true);
    try {
      const { error } = await supabase.rpc('process_return_transaction', {
        p_shop_id: activeShop.id,
        p_bill_id: returnBill.id,
        p_reason: returnReason.trim() || 'Customer return',
        p_items: itemsToReturn,
      });
      if (error) throw error;
      showToast('Return processed and stock updated.', 'success');
      setReturnBill(null);
      await Promise.all([refreshAll(), loadBillsAndReturns()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Return failed', 'error');
    } finally {
      setProcessingReturn(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">POS Billing &amp; Bills</h1>
          <p className="text-sm text-slate-500">Create bills, print receipts, and manage returns</p>
        </div>

        <div className="flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('pos')}
            className={`rounded-lg px-3.5 py-2 ${
              tab === 'pos' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            POS Counter ({cart.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`rounded-lg px-3.5 py-2 ${
              tab === 'history' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Bill History ({bills.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('returns')}
            className={`rounded-lg px-3.5 py-2 ${
              tab === 'returns' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Returns ({returnsList.length})
          </button>
        </div>
      </div>

      {tab === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Product Picker */}
          <div className="lg:col-span-7 space-y-4">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={posSearch}
                onChange={(e) => setPosSearch(e.target.value)}
                placeholder="Search product name, code, or barcode..."
                className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto pr-1">
              {posFilteredProducts.map((p) => {
                const out = p.available_stock <= 0 && !shopSettings?.allow_negative_stock;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={out}
                    onClick={() => addToCart(p)}
                    className="text-left rounded-xl border border-slate-200 bg-white p-3.5 hover:border-emerald-500 hover:shadow-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-sm text-slate-900">{p.name}</div>
                      <span className="text-sm font-bold text-emerald-700 whitespace-nowrap">
                        {formatCurrency(p.selling_price, currency)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                      <span>
                        {p.product_code}
                        {p.size_quantity ? ` · ${formatPackSize(p.size_quantity, p.unit)}` : ''}
                      </span>
                      <span className={out ? 'text-red-600 font-semibold' : ''}>
                        Available: {formatQuantityWithUnit(p.available_stock, p.unit)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cart / Bill Summary */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
                <h2 className="font-bold text-slate-900 flex items-center gap-2">
                  <ShoppingCart className="h-4 w-4 text-emerald-600" />
                  Current Bill
                </h2>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="text-xs font-medium text-red-600 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>

              {cart.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center">
                  Tap products on the left to add them to the bill.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {cart.map((item) => (
                    <div key={item.product.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {item.product.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {formatCurrency(item.product.selling_price, currency)} / {item.product.unit}
                          {' · '}
                          Available: {formatQuantityWithUnit(item.product.available_stock, item.product.unit)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.product.id, item.quantity - 1)}
                          className="rounded-lg border border-slate-200 p-1 hover:bg-slate-100"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          step="0.001"
                          min="0.001"
                          value={item.quantity}
                          onChange={(e) =>
                            updateCartQty(item.product.id, Number(e.target.value) || 0)
                          }
                          className="w-14 rounded-lg border border-slate-200 px-1.5 py-1 text-center text-xs font-semibold"
                        />
                        <span className="text-xs text-slate-500 min-w-[42px]">
                          {formatUnitLabel(item.product.unit, item.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.product.id, item.quantity + 1)}
                          className="rounded-lg border border-slate-200 p-1 hover:bg-slate-100"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.product.id, 0)}
                          className="p-1 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-slate-200 pt-4 space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Customer (Optional)
                  </label>
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                  >
                    <option value="">Walk-in Customer</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.phone ? `(${c.phone})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Discount ({currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Payment Method
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['cash', 'upi', 'card', 'other'] as PaymentMethod[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      className={`rounded-xl border py-1.5 text-xs font-semibold uppercase ${
                        paymentMethod === m
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-3 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">Subtotal</span>
                  <span className="font-medium">{formatCurrency(subtotal, currency)}</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span>-{formatCurrency(discount, currency)}</span>
                  </div>
                )}
                {taxRate > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-600">Tax ({taxRate}%)</span>
                    <span>{formatCurrency(taxAmount, currency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold text-slate-900 pt-1 border-t border-slate-200">
                  <span>Payable</span>
                  <span>{formatCurrency(finalAmount, currency)}</span>
                </div>
              </div>

              {!isOnline && (
                <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 p-2.5 text-xs text-red-700">
                  <WifiOff className="h-4 w-4 shrink-0" />
                  <span>Offline: Reconnect to complete billing and deduct stock safely.</span>
                </div>
              )}

              <button
                type="button"
                disabled={cart.length === 0 || submittingBill || !isOnline}
                onClick={handleCompleteBill}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {submittingBill ? 'Saving Bill...' : `Complete Bill (${formatCurrency(finalAmount, currency)})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search bill number or customer..."
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm min-w-[220px]"
              />
              <select
                value={historyPaymentFilter}
                onChange={(e) => setHistoryPaymentFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="all">All Payment Methods</option>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="other">Other</option>
              </select>
            </div>
            <button
              type="button"
              onClick={handleExportBillsCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Bill No</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Final Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBills.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">{b.bill_number}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(b.created_at)}</td>
                    <td className="px-4 py-3 text-slate-700">{b.customer_name_snapshot}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-[240px]">
                      {(b.bill_items ?? []).length === 0
                        ? '0 items'
                        : (b.bill_items ?? [])
                            .slice(0, 3)
                            .map(
                              (bi) =>
                                `${bi.product_name_snapshot} (${formatQuantityWithUnit(
                                  bi.quantity,
                                  bi.unit_snapshot
                                )})`
                            )
                            .join(', ') +
                          ((b.bill_items ?? []).length > 3
                            ? ` +${(b.bill_items ?? []).length - 3} more`
                            : '')}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                        {b.payment_method}
                      </span>
                      {b.payment_status !== 'paid' && (
                        <span className="ml-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-800">
                          {b.payment_status}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">
                      {formatCurrency(b.final_amount, currency)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setReceiptBill(b)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 mr-1.5"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Print
                      </button>
                      {canProcessReturns && b.payment_status !== 'refunded' && (
                        <button
                          type="button"
                          onClick={() => openReturnModal(b)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Return
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredBills.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No bills found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'returns' && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Return No</th>
                <th className="px-4 py-3">Original Bill</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3 text-right">Refund Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {returnsList.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{r.return_number}</td>
                  <td className="px-4 py-3 text-slate-600">{r.bill?.bill_number ?? '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(r.created_at)}</td>
                  <td className="px-4 py-3 text-slate-700">{r.reason}</td>
                  <td className="px-4 py-3 text-right font-bold text-red-600">
                    {formatCurrency(r.total_refund, currency)}
                  </td>
                </tr>
              ))}
              {returnsList.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No returns recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Return Modal */}
      {returnBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">
                Process Return — {returnBill.bill_number}
              </h3>
              <button type="button" onClick={() => setReturnBill(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSubmitReturn} className="space-y-4 text-sm">
              <div className="space-y-2">
                {(returnBill.bill_items ?? []).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">{item.product_name_snapshot}</div>
                      <div className="text-xs text-slate-500">
                        Billed: {formatQuantityWithUnit(item.quantity, item.unit_snapshot)} @{' '}
                        {formatCurrency(item.unit_price, currency)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="0"
                        max={item.quantity}
                        step="0.001"
                        value={returnQuantities[item.id] ?? '0'}
                        onChange={(e) =>
                          setReturnQuantities((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                      />
                      <select
                        value={returnConditions[item.id] ?? 'resellable'}
                        onChange={(e) =>
                          setReturnConditions((prev) => ({
                            ...prev,
                            [item.id]: e.target.value as 'resellable' | 'damaged',
                          }))
                        }
                        className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                      >
                        <option value="resellable">Resellable (Restock)</option>
                        <option value="damaged">Damaged (No Restock)</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Return Reason
                </label>
                <input
                  type="text"
                  required
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  placeholder="e.g. Expired item, customer changed mind"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReturnBill(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processingReturn}
                  className="rounded-xl bg-amber-600 px-4 py-2 font-semibold text-white hover:bg-amber-700"
                >
                  {processingReturn ? 'Processing...' : 'Confirm Return'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ReceiptModal
        bill={receiptBill}
        shop={activeShop!}
        settings={shopSettings}
        onClose={() => setReceiptBill(null)}
      />
    </div>
  );
}
