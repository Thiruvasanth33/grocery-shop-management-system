import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { supabase } from '../../integrations/supabase/client';
import { useAuth } from '../../contexts/AuthContext';
import { useShopData } from '../../contexts/ShopDataContext';
import type { Bill, Expense, Purchase } from '../../types/database';
import { exportToCsv, formatCurrency } from '../../utils/format';
import { formatQuantityWithUnit } from '../../utils/units';

export function ReportsPanel() {
  const { activeShop } = useAuth();
  const { products } = useShopData();
  const currency = activeShop?.currency_symbol || '₹';

  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [bills, setBills] = useState<Bill[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  useEffect(() => {
    if (!activeShop?.id) return;
    const fromIso = `${startDate}T00:00:00`;
    const toIso = `${endDate}T23:59:59`;

    Promise.all([
      supabase
        .from('bills')
        .select('*, bill_items(*)')
        .eq('shop_id', activeShop.id)
        .gte('created_at', fromIso)
        .lte('created_at', toIso),
      supabase
        .from('purchases')
        .select('*')
        .eq('shop_id', activeShop.id)
        .gte('purchase_date', startDate)
        .lte('purchase_date', endDate),
      supabase
        .from('expenses')
        .select('*')
        .eq('shop_id', activeShop.id)
        .gte('expense_date', startDate)
        .lte('expense_date', endDate),
    ]).then(([bRes, pRes, eRes]) => {
      setBills((bRes.data ?? []) as Bill[]);
      setPurchases((pRes.data ?? []) as Purchase[]);
      setExpenses((eRes.data ?? []) as Expense[]);
    });
  }, [activeShop?.id, startDate, endDate]);

  const salesRevenue = bills.reduce((sum, b) => sum + Number(b.final_amount), 0);
  const purchaseCosts = purchases.reduce((sum, p) => sum + Number(p.total_amount), 0);
  const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount), 0);
  const estimatedNetProfit = salesRevenue - purchaseCosts - totalExpenses;

  // Product sales aggregation
  const productSalesMap = new Map<
    string,
    { name: string; qty: number; unit: string; revenue: number }
  >();
  bills.forEach((b) => {
    (b.bill_items ?? []).forEach((item) => {
      const key = item.product_id || item.product_name_snapshot;
      const existing = productSalesMap.get(key) ?? {
        name: item.product_name_snapshot,
        qty: 0,
        unit: item.unit_snapshot,
        revenue: 0,
      };
      existing.qty += Number(item.quantity);
      existing.revenue += Number(item.line_total);
      productSalesMap.set(key, existing);
    });
  });

  const bestSelling = [...productSalesMap.values()].sort((a, b) => b.qty - a.qty).slice(0, 8);
  const slowMoving = products
    .filter((p) => !productSalesMap.has(p.id))
    .slice(0, 8);

  const handleExportSummary = () => {
    exportToCsv(
      `financial-report-${startDate}-to-${endDate}.csv`,
      ['Metric', 'Amount'],
      [
        ['Total Bills', bills.length],
        ['Sales Revenue', salesRevenue.toFixed(2)],
        ['Purchase Costs', purchaseCosts.toFixed(2)],
        ['Operating Expenses', totalExpenses.toFixed(2)],
        ['Estimated Net Profit', estimatedNetProfit.toFixed(2)],
      ]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">From Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">To Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportSummary}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-4 w-4" />
          Export Report CSV
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Sales Revenue ({bills.length} bills)</div>
          <div className="mt-2 text-xl font-bold text-emerald-700">
            {formatCurrency(salesRevenue, currency)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Purchase Costs</div>
          <div className="mt-2 text-xl font-bold text-slate-900">
            {formatCurrency(purchaseCosts, currency)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Operating Expenses</div>
          <div className="mt-2 text-xl font-bold text-amber-700">
            {formatCurrency(totalExpenses, currency)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Estimated Net Profit</div>
          <div
            className={`mt-2 text-xl font-bold ${
              estimatedNetProfit >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {formatCurrency(estimatedNetProfit, currency)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Best-Selling Products</h3>
          {bestSelling.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">No sales in selected period.</p>
          ) : (
            <div className="divide-y divide-slate-100 text-sm">
              {bestSelling.map((item) => (
                <div key={item.name} className="py-2 flex justify-between">
                  <span className="font-medium text-slate-900">{item.name}</span>
                  <span className="text-slate-600">
                    {formatQuantityWithUnit(item.qty, item.unit)} sold (
                    {formatCurrency(item.revenue, currency)})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Slow-Moving Products (Zero Sales in Period)
          </h3>
          {slowMoving.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">All products had sales!</p>
          ) : (
            <div className="divide-y divide-slate-100 text-sm">
              {slowMoving.map((p) => (
                <div key={p.id} className="py-2 flex justify-between">
                  <span className="font-medium text-slate-900">{p.name}</span>
                  <span className="text-xs text-slate-500">
                    Stock: {formatQuantityWithUnit(p.available_stock, p.unit)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
