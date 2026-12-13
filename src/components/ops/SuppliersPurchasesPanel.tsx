import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { supabase } from '../../integrations/supabase/client';
import { useAuth } from '../../contexts/AuthContext';
import { useShopData } from '../../contexts/ShopDataContext';
import { useToast } from '../../contexts/ToastContext';
import type { Purchase, Supplier } from '../../types/database';
import { formatCurrency, formatDate } from '../../utils/format';

interface PurchaseDraftItem {
  product_id: string;
  quantity: string;
  purchase_price: string;
}

export function SuppliersPurchasesPanel() {
  const { activeShop } = useAuth();
  const { products, refreshAll } = useShopData();
  const { showToast } = useToast();
  const currency = activeShop?.currency_symbol || '₹';

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);

  // Supplier form
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supAddress, setSupAddress] = useState('');

  // Purchase form
  const [supplierId, setSupplierId] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'partial' | 'pending'>('paid');
  const [paidAmount, setPaidAmount] = useState('0');
  const [items, setItems] = useState<PurchaseDraftItem[]>([]);
  const [savingPurchase, setSavingPurchase] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeShop?.id) return;
    const [supRes, purRes] = await Promise.all([
      supabase.from('suppliers').select('*').eq('shop_id', activeShop.id).order('name'),
      supabase
        .from('purchases')
        .select('*, supplier:suppliers(name)')
        .eq('shop_id', activeShop.id)
        .order('purchase_date', { ascending: false })
        .limit(100),
    ]);
    const sups = (supRes.data ?? []) as Supplier[];
    setSuppliers(sups);
    if (!supplierId && sups[0]) setSupplierId(sups[0].id);
    setPurchases((purRes.data ?? []) as Purchase[]);
  }, [activeShop?.id, supplierId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShop?.id || !supName.trim()) return;
    const { error } = await supabase.from('suppliers').insert({
      shop_id: activeShop.id,
      name: supName.trim(),
      phone: supPhone.trim(),
      address: supAddress.trim(),
    });
    if (error) {
      showToast(error.message, 'error');
      return;
    }
    showToast('Supplier added.', 'success');
    setSupName('');
    setSupPhone('');
    setSupAddress('');
    await loadData();
  };

  const addDraftItem = () => {
    if (products.length === 0) {
      showToast('Add products first before recording purchases.', 'error');
      return;
    }
    const first = products[0];
    setItems((prev) => [
      ...prev,
      {
        product_id: first.id,
        quantity: '1',
        purchase_price: String(first.purchase_price ?? 0),
      },
    ]);
  };

  const purchaseTotal = items.reduce(
    (sum, i) => sum + (Number(i.quantity) || 0) * (Number(i.purchase_price) || 0),
    0
  );

  const handleRecordPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShop?.id || !supplierId || items.length === 0) {
      showToast('Select a supplier and add at least one product.', 'error');
      return;
    }

    setSavingPurchase(true);
    try {
      const effectivePaid =
        paymentStatus === 'paid'
          ? purchaseTotal
          : paymentStatus === 'pending'
          ? 0
          : Number(paidAmount) || 0;

      const { error } = await supabase.rpc('record_purchase_transaction', {
        p_shop_id: activeShop.id,
        p_supplier_id: supplierId,
        p_purchase_date: purchaseDate,
        p_invoice_number: invoiceNumber.trim(),
        p_paid_amount: effectivePaid,
        p_payment_status: paymentStatus,
        p_notes: '',
        p_items: items.map((i) => ({
          product_id: i.product_id,
          quantity: Number(i.quantity),
          purchase_price: Number(i.purchase_price),
        })),
      });

      if (error) throw error;
      showToast('Purchase recorded and stock increased!', 'success');
      setItems([]);
      setInvoiceNumber('');
      setPaidAmount('0');
      await Promise.all([loadData(), refreshAll()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to record purchase', 'error');
    } finally {
      setSavingPurchase(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Add Supplier */}
      <form
        onSubmit={handleAddSupplier}
        className="rounded-2xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Supplier Name *</label>
          <input
            type="text"
            required
            value={supName}
            onChange={(e) => setSupName(e.target.value)}
            placeholder="e.g. Kaveri Wholesale"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
          <input
            type="text"
            value={supPhone}
            onChange={(e) => setSupPhone(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Address</label>
          <input
            type="text"
            value={supAddress}
            onChange={(e) => setSupAddress(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          Add Supplier
        </button>
      </form>

      {/* Record Purchase */}
      <form
        onSubmit={handleRecordPurchase}
        className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">Record New Purchase (Restock)</h3>
          <button
            type="button"
            onClick={addDraftItem}
            className="inline-flex items-center gap-1 rounded-xl border border-emerald-600 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Item
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Supplier *</label>
            <select
              required
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            >
              <option value="">Select supplier...</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Purchase Date</label>
            <input
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice No</label>
            <input
              type="text"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              placeholder="SUP-INV-101"
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Status</label>
            <select
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value as typeof paymentStatus)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            >
              <option value="paid">Paid</option>
              <option value="partial">Partial</option>
              <option value="pending">Pending</option>
            </select>
          </div>
        </div>

        {paymentStatus === 'partial' && (
          <div className="max-w-xs">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Paid Amount ({currency})
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={paidAmount}
              onChange={(e) => setPaidAmount(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        )}

        {items.length > 0 && (
          <div className="space-y-2">
            {items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <select
                  value={item.product_id}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx].product_id = e.target.value;
                    setItems(next);
                  }}
                  className="sm:col-span-5 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.unit})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  placeholder="Qty"
                  value={item.quantity}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx].quantity = e.target.value;
                    setItems(next);
                  }}
                  className="sm:col-span-3 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Unit Cost"
                  value={item.purchase_price}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx].purchase_price = e.target.value;
                    setItems(next);
                  }}
                  className="sm:col-span-3 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setItems(items.filter((_, i) => i !== idx))}
                  className="sm:col-span-1 p-2 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <div className="text-sm font-bold text-slate-900">
            Total Purchase: {formatCurrency(purchaseTotal, currency)}
          </div>
          <button
            type="submit"
            disabled={savingPurchase || items.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {savingPurchase ? 'Saving...' : 'Save Purchase & Restock'}
          </button>
        </div>
      </form>

      {/* Suppliers & Purchase History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
            Suppliers ({suppliers.length})
          </div>
          <div className="divide-y divide-slate-100">
            {suppliers.map((s) => (
              <div key={s.id} className="p-3.5 flex justify-between text-sm">
                <div>
                  <div className="font-semibold text-slate-900">{s.name}</div>
                  <div className="text-xs text-slate-500">{s.phone || s.address || '—'}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">Pending</div>
                  <div className="font-semibold text-amber-700">
                    {formatCurrency(s.pending_balance, currency)}
                  </div>
                </div>
              </div>
            ))}
            {suppliers.length === 0 && (
              <p className="p-6 text-center text-sm text-slate-500">No suppliers added yet.</p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
            Purchase History ({purchases.length})
          </div>
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {purchases.map((p) => (
              <div key={p.id} className="p-3.5 flex justify-between text-sm">
                <div>
                  <div className="font-semibold text-slate-900">
                    {p.supplier?.name ?? 'Supplier'} {p.invoice_number ? `(${p.invoice_number})` : ''}
                  </div>
                  <div className="text-xs text-slate-500">{formatDate(p.purchase_date)}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-slate-900">
                    {formatCurrency(p.total_amount, currency)}
                  </div>
                  <span className="text-[10px] font-semibold uppercase text-slate-600">
                    {p.payment_status}
                  </span>
                </div>
              </div>
            ))}
            {purchases.length === 0 && (
              <p className="p-6 text-center text-sm text-slate-500">No purchases recorded yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
