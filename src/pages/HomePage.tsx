import { useEffect, useState } from 'react';
import {
  Package,
  Tags,
  Boxes,
  AlertTriangle,
  XCircle,
  IndianRupee,
  Receipt,
  TrendingUp,
} from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { useAuth } from '../contexts/AuthContext';
import { useShopData } from '../contexts/ShopDataContext';
import type { Bill } from '../types/database';
import { formatCurrency, formatDateTime } from '../utils/format';
import { formatNumericValue, formatPackSize } from '../utils/units';

type Period = 'daily' | 'weekly' | 'monthly' | 'yearly';

interface HomePageProps {
  onNavigate: (tab: string) => void;
}

export function HomePage({ onNavigate }: HomePageProps) {
  const { activeShop } = useAuth();
  const { products, categories, lastBillEventAt } = useShopData();
  const [period, setPeriod] = useState<Period>('daily');
  const [bills, setBills] = useState<Bill[]>([]);
  const [loadingBills, setLoadingBills] = useState(true);

  const currency = activeShop?.currency_symbol || '₹';

  useEffect(() => {
    if (!activeShop?.id) return;
    let cancelled = false;
    setLoadingBills(true);

    supabase
      .from('bills')
      .select('*')
      .eq('shop_id', activeShop.id)
      .order('created_at', { ascending: false })
      .limit(500)
      .then(({ data }) => {
        if (cancelled) return;
        setBills((data ?? []) as Bill[]);
        setLoadingBills(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeShop?.id, lastBillEventAt]);

  const totalProducts = products.length;
  const totalCategories = categories.length;
  const totalStockUnits = products.reduce((sum, p) => sum + Number(p.available_stock || 0), 0);
  const outOfStockProducts = products.filter((p) => Number(p.available_stock) <= 0);
  const lowStockProducts = products.filter(
    (p) => Number(p.available_stock) > 0 && Number(p.available_stock) <= Number(p.low_stock_threshold)
  );

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const todaysSales = bills
    .filter((b) => new Date(b.created_at) >= startOfToday)
    .reduce((sum, b) => sum + Number(b.final_amount), 0);

  const getPeriodStart = (p: Period): Date => {
    const d = new Date(now);
    if (p === 'daily') return startOfToday;
    if (p === 'weekly') {
      d.setDate(d.getDate() - 7);
      return d;
    }
    if (p === 'monthly') {
      return new Date(now.getFullYear(), now.getMonth(), 1);
    }
    return new Date(now.getFullYear(), 0, 1);
  };

  const periodStart = getPeriodStart(period);
  const periodBills = bills.filter((b) => new Date(b.created_at) >= periodStart);
  const periodSalesTotal = periodBills.reduce((sum, b) => sum + Number(b.final_amount), 0);
  const recentTransactions = bills.slice(0, 8);

  const statCards = [
    {
      label: 'Total Products',
      value: totalProducts,
      icon: Package,
      color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      onClick: () => onNavigate('products'),
    },
    {
      label: 'Total Categories',
      value: totalCategories,
      icon: Tags,
      color: 'bg-sky-50 text-sky-700 border-sky-200',
      onClick: () => onNavigate('categories'),
    },
    {
      label: 'Available Stock',
      value: totalStockUnits.toLocaleString('en-IN', { maximumFractionDigits: 2 }),
      icon: Boxes,
      color: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      onClick: () => onNavigate('products'),
    },
    {
      label: 'Low-Stock Items',
      value: lowStockProducts.length,
      icon: AlertTriangle,
      color: 'bg-amber-50 text-amber-700 border-amber-200',
      onClick: () => onNavigate('products'),
    },
    {
      label: 'Out-of-Stock',
      value: outOfStockProducts.length,
      icon: XCircle,
      color: 'bg-red-50 text-red-700 border-red-200',
      onClick: () => onNavigate('products'),
    },
    {
      label: "Today's Sales",
      value: formatCurrency(todaysSales, currency),
      icon: IndianRupee,
      color: 'bg-teal-50 text-teal-700 border-teal-200',
      onClick: () => onNavigate('bills'),
    },
    {
      label: 'Total Bills',
      value: bills.length,
      icon: Receipt,
      color: 'bg-purple-50 text-purple-700 border-purple-200',
      onClick: () => onNavigate('bills'),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Shop Dashboard</h1>
          <p className="text-sm text-slate-500">
            Live overview for <span className="font-medium text-slate-700">{activeShop?.name}</span>
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 text-xs font-medium">
          {(['daily', 'weekly', 'monthly', 'yearly'] as Period[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`rounded-lg px-3 py-1.5 capitalize transition ${
                period === p ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="text-left rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:shadow-md transition"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <span className={`rounded-lg border p-1.5 ${card.color}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 text-xl font-bold text-slate-900">{card.value}</div>
            </button>
          );
        })}

        <div className="rounded-2xl border border-emerald-200 bg-emerald-600 p-4 text-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-emerald-100 capitalize">
              {period} Sales Summary
            </span>
            <TrendingUp className="h-4 w-4 text-emerald-100" />
          </div>
          <div className="mt-3 text-xl font-bold">{formatCurrency(periodSalesTotal, currency)}</div>
          <p className="mt-1 text-xs text-emerald-100">{periodBills.length} bills in period</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Recent Transactions</h2>
            <button
              type="button"
              onClick={() => onNavigate('bills')}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Open POS &amp; Bills &rarr;
            </button>
          </div>

          {loadingBills ? (
            <p className="text-sm text-slate-500 py-6 text-center">Loading transactions...</p>
          ) : recentTransactions.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No bills recorded yet. Create your first bill in the Bills section.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentTransactions.map((bill) => (
                <div key={bill.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{bill.bill_number}</div>
                    <div className="text-xs text-slate-500">
                      {bill.customer_name_snapshot} &middot; {formatDateTime(bill.created_at)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-slate-900">
                      {formatCurrency(bill.final_amount, currency)}
                    </div>
                    <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                      {bill.payment_method}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Stock Alerts</h2>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Manage Stock &rarr;
            </button>
          </div>

          {outOfStockProducts.length === 0 && lowStockProducts.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              All products have healthy stock levels.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {[...outOfStockProducts, ...lowStockProducts].slice(0, 10).map((p) => {
                const isOut = Number(p.available_stock) <= 0;
                return (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-slate-900">
                        {p.name}
                        {p.size_quantity ? (
                          <span className="ml-1.5 text-xs font-normal text-slate-500">
                            ({formatPackSize(p.size_quantity, p.unit)})
                          </span>
                        ) : null}
                      </div>
                      <div className="text-xs text-slate-500">
                        Code: {p.product_code} &middot; Threshold:{' '}
                        {formatNumericValue(p.low_stock_threshold)}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        isOut ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {isOut ? 'Out of stock' : `${formatNumericValue(p.available_stock)} left`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
