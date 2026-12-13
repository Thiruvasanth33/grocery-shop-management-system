import React, { useEffect, useState } from 'react';
import {
  Store,
  Users,
  UserCheck,
  ArrowLeftRight,
  Truck,
  Wallet,
  BarChart3,
  ShieldCheck,
  Save,
} from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import type { PrintFormat } from '../types/database';
import { CustomersPanel } from '../components/ops/CustomersPanel';
import { InventoryMovementsPanel } from '../components/ops/InventoryMovementsPanel';
import { SuppliersPurchasesPanel } from '../components/ops/SuppliersPurchasesPanel';
import { ExpensesPanel } from '../components/ops/ExpensesPanel';
import { ReportsPanel } from '../components/ops/ReportsPanel';
import { WorkersPanel } from '../components/ops/WorkersPanel';
import { AuditLogsPanel } from '../components/ops/AuditLogsPanel';

type SettingsTab =
  | 'general'
  | 'workers'
  | 'customers'
  | 'inventory'
  | 'suppliers'
  | 'expenses'
  | 'reports'
  | 'audit';

export function SettingsPage() {
  const { activeShop, shopSettings, isOwner, refreshShops, refreshSettings } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState<SettingsTab>('general');

  // Shop Profile & Settings Form
  const [shopName, setShopName] = useState('');
  const [shopAddress, setShopAddress] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [currencySymbol, setCurrencySymbol] = useState('₹');
  const [taxEnabled, setTaxEnabled] = useState(false);
  const [taxRate, setTaxRate] = useState('0');
  const [allowNegativeStock, setAllowNegativeStock] = useState(false);
  const [billPrefix, setBillPrefix] = useState('INV');
  const [receiptFooter, setReceiptFooter] = useState('Thank you for shopping with us!');
  const [defaultPrintFormat, setDefaultPrintFormat] = useState<PrintFormat>('80mm');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (activeShop) {
      setShopName(activeShop.name);
      setShopAddress(activeShop.address);
      setShopPhone(activeShop.phone);
      setGstNumber(activeShop.gst_number);
      setCurrencySymbol(activeShop.currency_symbol);
    }
    if (shopSettings) {
      setTaxEnabled(shopSettings.tax_enabled);
      setTaxRate(String(shopSettings.default_tax_rate));
      setAllowNegativeStock(shopSettings.allow_negative_stock);
      setBillPrefix(shopSettings.bill_prefix);
      setReceiptFooter(shopSettings.receipt_footer);
      setDefaultPrintFormat(shopSettings.default_print_format);
    }
  }, [activeShop, shopSettings]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShop?.id || !isOwner) return;
    setSaving(true);
    try {
      const { error: shopErr } = await supabase
        .from('shops')
        .update({
          name: shopName.trim(),
          address: shopAddress.trim(),
          phone: shopPhone.trim(),
          gst_number: gstNumber.trim(),
          currency_symbol: currencySymbol.trim() || '₹',
        })
        .eq('id', activeShop.id);
      if (shopErr) throw shopErr;

      const { error: setErr } = await supabase
        .from('shop_settings')
        .update({
          tax_enabled: taxEnabled,
          default_tax_rate: Number(taxRate) || 0,
          allow_negative_stock: allowNegativeStock,
          bill_prefix: billPrefix.trim() || 'INV',
          receipt_footer: receiptFooter.trim(),
          default_print_format: defaultPrintFormat,
        })
        .eq('shop_id', activeShop.id);
      if (setErr) throw setErr;

      await Promise.all([refreshShops(), refreshSettings()]);
      showToast('Shop settings saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }>; ownerOnly?: boolean }> = [
    { id: 'general', label: 'Shop & Billing', icon: Store },
    { id: 'customers', label: 'Customers', icon: UserCheck },
    { id: 'inventory', label: 'Stock History', icon: ArrowLeftRight },
    { id: 'workers', label: 'Workers', icon: Users, ownerOnly: true },
    { id: 'suppliers', label: 'Suppliers & Purchases', icon: Truck, ownerOnly: true },
    { id: 'expenses', label: 'Expenses', icon: Wallet, ownerOnly: true },
    { id: 'reports', label: 'Reports & Profit', icon: BarChart3, ownerOnly: true },
    { id: 'audit', label: 'Audit & Backup', icon: ShieldCheck, ownerOnly: true },
  ];

  const visibleTabs = tabs.filter((t) => !t.ownerOnly || isOwner);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings &amp; Operations</h1>
        <p className="text-sm text-slate-500">
          Manage shop configuration, customers, stock movements{isOwner ? ', workers, purchases, expenses, and reports' : ''}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'general' && (
        <form
          onSubmit={handleSaveSettings}
          className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5 max-w-2xl"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Shop Name</label>
              <input
                type="text"
                disabled={!isOwner}
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Phone</label>
              <input
                type="text"
                disabled={!isOwner}
                value={shopPhone}
                onChange={(e) => setShopPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 disabled:bg-slate-50"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Address</label>
              <input
                type="text"
                disabled={!isOwner}
                value={shopAddress}
                onChange={(e) => setShopAddress(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">GST Number</label>
              <input
                type="text"
                disabled={!isOwner}
                value={gstNumber}
                onChange={(e) => setGstNumber(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Currency Symbol</label>
              <input
                type="text"
                disabled={!isOwner}
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Bill Prefix</label>
              <input
                type="text"
                disabled={!isOwner}
                value={billPrefix}
                onChange={(e) => setBillPrefix(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Default Print Format
              </label>
              <select
                disabled={!isOwner}
                value={defaultPrintFormat}
                onChange={(e) => setDefaultPrintFormat(e.target.value as PrintFormat)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 disabled:bg-slate-50"
              >
                <option value="80mm">80 mm Thermal</option>
                <option value="58mm">58 mm Thermal</option>
                <option value="a4">A4 Invoice</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Receipt Footer</label>
              <input
                type="text"
                disabled={!isOwner}
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 disabled:bg-slate-50"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!isOwner}
                checked={taxEnabled}
                onChange={(e) => setTaxEnabled(e.target.checked)}
              />
              <span>Enable GST / Tax calculation on bills</span>
            </label>
            {taxEnabled && (
              <div className="max-w-xs pl-6">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Default Tax Rate (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  disabled={!isOwner}
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            )}
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!isOwner}
                checked={allowNegativeStock}
                onChange={(e) => setAllowNegativeStock(e.target.checked)}
              />
              <span>Allow billing when stock reaches zero (negative stock)</span>
            </label>
          </div>

          {isOwner && (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          )}
        </form>
      )}

      {tab === 'customers' && <CustomersPanel />}
      {tab === 'inventory' && <InventoryMovementsPanel />}
      {tab === 'workers' && isOwner && <WorkersPanel />}
      {tab === 'suppliers' && isOwner && <SuppliersPurchasesPanel />}
      {tab === 'expenses' && isOwner && <ExpensesPanel />}
      {tab === 'reports' && isOwner && <ReportsPanel />}
      {tab === 'audit' && isOwner && <AuditLogsPanel />}
    </div>
  );
}
