import { useEffect, useState } from 'react';
import { supabase } from '../../integrations/supabase/client';
import { useAuth } from '../../contexts/AuthContext';
import type { StockMovement } from '../../types/database';
import { formatDateTime } from '../../utils/format';
import { formatQuantityWithUnit } from '../../utils/units';

export function InventoryMovementsPanel() {
  const { activeShop } = useAuth();
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeShop?.id) return;
    setLoading(true);
    supabase
      .from('stock_movements')
      .select('*, product:products(name, unit, product_code)')
      .eq('shop_id', activeShop.id)
      .order('created_at', { ascending: false })
      .limit(200)
      .then(({ data }) => {
        setMovements((data ?? []) as StockMovement[]);
        setLoading(false);
      });
  }, [activeShop?.id]);

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
          <tr>
            <th className="px-4 py-3">Date</th>
            <th className="px-4 py-3">Product</th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3 text-right">Change</th>
            <th className="px-4 py-3 text-right">Before &rarr; After</th>
            <th className="px-4 py-3">Reason</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {loading ? (
            <tr>
              <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                Loading stock movements...
              </td>
            </tr>
          ) : movements.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                No stock movements recorded yet.
              </td>
            </tr>
          ) : (
            movements.map((m) => (
              <tr key={m.id}>
                <td className="px-4 py-2.5 text-xs text-slate-500">{formatDateTime(m.created_at)}</td>
                <td className="px-4 py-2.5 font-medium text-slate-900">
                  {m.product?.name ?? 'Deleted Product'}
                </td>
                <td className="px-4 py-2.5">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                    {m.movement_type}
                  </span>
                </td>
                <td
                  className={`px-4 py-2.5 text-right font-semibold ${
                    Number(m.quantity_change) >= 0 ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {Number(m.quantity_change) >= 0 ? '+' : ''}
                  {formatQuantityWithUnit(m.quantity_change, m.product?.unit)}
                </td>
                <td className="px-4 py-2.5 text-right text-xs text-slate-600">
                  {formatQuantityWithUnit(m.stock_before, m.product?.unit)} &rarr;{' '}
                  {formatQuantityWithUnit(m.stock_after, m.product?.unit)}
                </td>
                <td className="px-4 py-2.5 text-xs text-slate-600">{m.reason}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
