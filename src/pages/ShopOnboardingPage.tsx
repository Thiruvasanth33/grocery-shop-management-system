import React, { useState } from 'react';
import { Store, LogOut, AlertTriangle, PlusCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

export function ShopOnboardingPage() {
  const { user, profile, schemaError, createShop, signOut, refreshShops } = useAuth();
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [currencySymbol, setCurrencySymbol] = useState('₹');
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    const { error } = await createShop({
      name: name.trim(),
      address: address.trim(),
      phone: phone.trim(),
      gst_number: gstNumber.trim(),
      currency_symbol: currencySymbol.trim() || '₹',
    });
    setSubmitting(false);

    if (error) {
      showToast(error, 'error');
    } else {
      showToast('Shop created successfully!', 'success');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 p-6 sm:p-8">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Store className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Create Your Grocery Shop</h1>
              <p className="text-xs text-slate-500">
                Signed in as {profile?.email || user?.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>

        {schemaError && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800 space-y-2">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 text-red-600" />
              Supabase SQL Setup Required
            </div>
            <p>{schemaError}</p>
            <p>
              Run <code>001_initial_schema.sql</code>, <code>002_rls_policies.sql</code>, and{' '}
              <code>003_functions_and_rpcs.sql</code> in your Supabase SQL Editor, then click Refresh.
            </p>
            <button
              type="button"
              onClick={refreshShops}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-white font-medium hover:bg-red-700"
            >
              Retry Connection
            </button>
          </div>
        )}

        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
              Shop Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Sri Murugan Super Market"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
                Currency Symbol
              </label>
              <input
                type="text"
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                placeholder="₹"
                maxLength={4}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
              Shop Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="123 Main Road, Chennai"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
              GST / Tax Registration (Optional)
            </label>
            <input
              type="text"
              value={gstNumber}
              onChange={(e) => setGstNumber(e.target.value)}
              placeholder="33AAAAA0000A1Z5"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <PlusCircle className="h-4 w-4" />
            {submitting ? 'Creating Shop...' : 'Create Shop & Continue'}
          </button>
        </form>

        <div className="mt-6 rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-600">
          <strong>Are you a shop worker?</strong> Ask your shop owner to add your registered email (
          <span className="font-medium text-slate-800">{profile?.email || user?.email}</span>) in
          their <em>Settings &rarr; Workers</em> panel, then click{' '}
          <button
            type="button"
            onClick={refreshShops}
            className="text-emerald-700 font-semibold underline"
          >
            Refresh
          </button>
          .
        </div>
      </div>
    </div>
  );
}
