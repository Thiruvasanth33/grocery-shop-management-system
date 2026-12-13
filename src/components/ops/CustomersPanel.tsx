import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, History } from 'lucide-react';
import { supabase } from '../../integrations/supabase/client';
import { useAuth } from '../../contexts/AuthContext';
import { useShopData } from '../../contexts/ShopDataContext';
import { useToast } from '../../contexts/ToastContext';
import { ConfirmDialog } from '../ConfirmDialog';
import type { Bill, Customer } from '../../types/database';
import { formatCurrency, formatDateTime } from '../../utils/format';

export function CustomersPanel() {
  const { activeShop, isOwner } = useAuth();
  const { customers, refreshAll } = useShopData();
  const { showToast } = useToast();
  const currency = activeShop?.currency_symbol || '₹';

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [editing, setEditing] = useState<Customer | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerBills, setCustomerBills] = useState<Bill[]>([]);

  useEffect(() => {
    if (!selectedCustomer || !activeShop?.id) {
      setCustomerBills([]);
      return;
    }
    supabase
      .from('bills')
      .select('*')
      .eq('shop_id', activeShop.id)
      .eq('customer_id', selectedCustomer.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => setCustomerBills((data ?? []) as Bill[]));
  }, [selectedCustomer, activeShop?.id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShop?.id || !name.trim()) return;

    if (editing) {
      const { error } = await supabase
        .from('customers')
        .update({ name: name.trim(), phone: phone.trim(), address: address.trim() })
        .eq('id', editing.id)
        .eq('shop_id', activeShop.id);
      if (error) {
        showToast(error.message, 'error');
        return;
      }
      showToast('Customer updated.', 'success');
      setEditing(null);
    } else {
      const { error } = await supabase.from('customers').insert({
        shop_id: activeShop.id,
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
      });
      if (error) {
        showToast(error.message, 'error');
        return;
      }
      showToast('Customer added.', 'success');
    }

    setName('');
    setPhone('');
    setAddress('');
    await refreshAll();
  };

  const handleDelete = async () => {
    if (!deleteTarget || !activeShop?.id || !isOwner) return;
    const { error } = await supabase
      .from('customers')
      .delete()
      .eq('id', deleteTarget.id)
      .eq('shop_id', activeShop.id);
    if (error) showToast(error.message, 'error');
    else showToast('Customer deleted.', 'success');
    setDeleteTarget(null);
    await refreshAll();
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Name *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Customer name"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone number"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Address</label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Optional address"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          {editing ? 'Update' : 'Add Customer'}
        </button>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-600">
            Customers ({customers.length})
          </div>
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
            {customers.map((c) => (
              <div key={c.id} className="p-3.5 flex items-center justify-between gap-2 text-sm">
                <div>
                  <div className="font-semibold text-slate-900">{c.name}</div>
                  <div className="text-xs text-slate-500">
                    {[c.phone, c.address].filter(Boolean).join(' · ') || 'No contact details'}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(c)}
                    title="Purchase History"
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-700"
                  >
                    <History className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(c);
                      setName(c.name);
                      setPhone(c.phone);
                      setAddress(c.address);
                    }}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-sky-700"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(c)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            {customers.length === 0 && (
              <p className="p-6 text-center text-sm text-slate-500">No customers saved yet.</p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            {selectedCustomer ? `Purchase History: ${selectedCustomer.name}` : 'Customer Purchase History'}
          </h3>
          {!selectedCustomer ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Click the history icon next to a customer to view their bills.
            </p>
          ) : customerBills.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">No bills for this customer yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {customerBills.map((b) => (
                <div key={b.id} className="py-2.5 flex justify-between text-sm">
                  <div>
                    <div className="font-medium text-slate-900">{b.bill_number}</div>
                    <div className="text-xs text-slate-500">{formatDateTime(b.created_at)}</div>
                  </div>
                  <div className="font-semibold text-slate-900">
                    {formatCurrency(b.final_amount, currency)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Customer"
        message={`Delete "${deleteTarget?.name}"? Existing bills will preserve the customer name snapshot.`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
