import { Star, ShoppingCart } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useShopData } from '../contexts/ShopDataContext';
import type { Product } from '../types/database';
import { formatCurrency } from '../utils/format';
import { formatPackSize, formatQuantityWithUnit } from '../utils/units';

interface FavouritesPageProps {
  onAddToBill: (product: Product) => void;
}

export function FavouritesPage({ onAddToBill }: FavouritesPageProps) {
  const { activeShop } = useAuth();
  const { products, favouriteIds, toggleFavourite } = useShopData();
  const currency = activeShop?.currency_symbol || '₹';

  const favProducts = products.filter((p) => favouriteIds.has(p.id));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Favourites</h1>
        <p className="text-sm text-slate-500">Quick-access starred products for faster billing</p>
      </div>

      {favProducts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          You have no favourite products yet. Click the star icon on any product in Products to add
          it here.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {favProducts.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-slate-900">{p.name}</h3>
                  <p className="text-xs text-slate-500">
                    {p.product_code}
                    {p.size_quantity ? ` · ${formatPackSize(p.size_quantity, p.unit)}` : ''} &middot;{' '}
                    {p.category?.name ?? 'Uncategorized'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleFavourite(p.id)}
                  className="rounded-lg p-1.5 text-amber-500 hover:bg-amber-50"
                  title="Remove from favourites"
                >
                  <Star className="h-4 w-4 fill-amber-400" />
                </button>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <div>
                  <div className="text-base font-bold text-slate-900">
                    {formatCurrency(p.selling_price, currency)}{' '}
                    <span className="text-xs font-normal text-slate-500">/ {p.unit}</span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Available Stock: {formatQuantityWithUnit(p.available_stock, p.unit)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onAddToBill(p)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <ShoppingCart className="h-3.5 w-3.5" />
                  Add to Bill
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
