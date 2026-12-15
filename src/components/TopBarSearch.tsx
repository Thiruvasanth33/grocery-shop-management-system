import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  X,
  Mic,
  MicOff,
  SlidersHorizontal,
  ShoppingCart,
  Settings,
  ShoppingBag,
  LogOut,
} from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { useAuth } from '../contexts/AuthContext';
import { useShopData } from '../contexts/ShopDataContext';
import { useToast } from '../contexts/ToastContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { Bill, Product, Supplier } from '../types/database';
import { formatCurrency, formatDateTime } from '../utils/format';
import { formatNumericValue, formatPackSize } from '../utils/units';
import {
  countActiveProductFilters,
  DEFAULT_PRODUCT_FILTERS,
  filterProducts,
  type ProductFilterState,
} from '../utils/productFilters';
import { ProductFilterBar } from './ProductFilterBar';

interface TopBarSearchProps {
  isSettingsActive: boolean;
  onOpenSettings: () => void;
  onAddToBill: (product: Product) => void;
  onNavigateToBills: () => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
}

const PAGE_SIZE = 12;

export function TopBarSearch({
  isSettingsActive,
  onOpenSettings,
  onAddToBill,
  onNavigateToBills,
}: TopBarSearchProps) {
  const { activeShop, memberships, selectShop, isOwner, signOut } = useAuth();
  const { products, categories, subcategories, customers } = useShopData();
  const { showToast } = useToast();
  const isOnline = useOnlineStatus();
  const currency = activeShop?.currency_symbol || '₹';

  const [filters, setFilters] = useState<ProductFilterState>(DEFAULT_PRODUCT_FILTERS);
  const [panelOpen, setPanelOpen] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'ta-IN'>('en-IN');
  const [listening, setListening] = useState(false);
  const [page, setPage] = useState(1);
  const [bills, setBills] = useState<Bill[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  const speechSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  const activeFilterCount = countActiveProductFilters(filters);
  const hasQueryOrFilters = filters.query.trim().length > 0 || activeFilterCount > 0;

  // Load bills & owner-only suppliers only when search panel is opened
  useEffect(() => {
    if (!panelOpen || !activeShop?.id) return;
    supabase
      .from('bills')
      .select('*')
      .eq('shop_id', activeShop.id)
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data }) => setBills((data ?? []) as Bill[]));

    if (isOwner) {
      supabase
        .from('suppliers')
        .select('*')
        .eq('shop_id', activeShop.id)
        .then(({ data }) => setSuppliers((data ?? []) as Supplier[]));
    } else {
      setSuppliers([]);
    }
  }, [panelOpen, activeShop?.id, isOwner]);

  useEffect(() => {
    setPage(1);
  }, [filters]);

  const startVoiceSearch = () => {
    if (!speechSupported) {
      showToast('Voice search is not supported in this browser. Type to search.', 'info');
      return;
    }

    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .webkitSpeechRecognition;
    if (!SpeechCtor) return;

    const recognition = new SpeechCtor();
    recognition.lang = voiceLang;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? '';
      setFilters((prev) => ({ ...prev, query: transcript }));
      setPanelOpen(true);
      setListening(false);
    };
    recognition.onerror = (event) => {
      setListening(false);
      showToast(`Voice recognition error: ${event.error}`, 'error');
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const matchedProducts = useMemo(
    () => (hasQueryOrFilters ? filterProducts(products, filters) : []),
    [products, filters, hasQueryOrFilters]
  );

  const totalPages = Math.max(1, Math.ceil(matchedProducts.length / PAGE_SIZE));
  const pagedProducts = matchedProducts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const q = filters.query.trim().toLowerCase();
  const matchedCategories = q
    ? categories.filter((c) => c.name.toLowerCase().includes(q))
    : [];
  const matchedBills = q
    ? bills.filter(
        (b) =>
          b.bill_number.toLowerCase().includes(q) ||
          b.customer_name_snapshot.toLowerCase().includes(q)
      )
    : [];
  const matchedCustomers = q
    ? customers.filter(
        (c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
      )
    : [];
  const matchedSuppliers =
    q && isOwner
      ? suppliers.filter(
          (s) => s.name.toLowerCase().includes(q) || s.phone.toLowerCase().includes(q)
        )
      : [];

  const handleClearSearch = () => {
    setFilters(DEFAULT_PRODUCT_FILTERS);
    setPanelOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center gap-2 sm:gap-3">
        {/* Mobile Brand + Shop Selector */}
        <div className="flex md:hidden items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white shrink-0">
            <ShoppingBag className="h-4 w-4" />
          </div>
          <select
            value={activeShop?.id ?? ''}
            onChange={(e) => selectShop(e.target.value)}
            aria-label="Select shop"
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-800 max-w-[130px] truncate"
          >
            {memberships.map((m) => (
              <option key={m.shop_id} value={m.shop_id}>
                {m.shop?.name}
              </option>
            ))}
          </select>
        </div>

        {/* Global Search Input */}
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={filters.query}
            onFocus={() => setPanelOpen(true)}
            onChange={(e) => {
              setFilters((prev) => ({ ...prev, query: e.target.value }));
              setPanelOpen(true);
            }}
            placeholder="Search products, size (100 ml, 1 kg), brand, bills..."
            aria-label="Global product search"
            className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white pl-9 pr-16 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />

          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {(filters.query || activeFilterCount > 0) && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search and filters"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            {speechSupported && (
              <button
                type="button"
                onClick={startVoiceSearch}
                disabled={listening}
                title={`Voice search (${voiceLang === 'ta-IN' ? 'Tamil' : 'English'})`}
                aria-label="Voice search"
                className={`rounded-lg p-1 transition ${
                  listening
                    ? 'text-red-600 animate-pulse'
                    : 'text-slate-400 hover:bg-slate-200 hover:text-emerald-700'
                }`}
              >
                {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>
        </div>

        {/* Advanced Filters Toggle Button */}
        <button
          type="button"
          onClick={() => setPanelOpen((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            panelOpen || activeFilterCount > 0
              ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Filters</span>
          {activeFilterCount > 0 && (
            <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] text-white">
              {activeFilterCount}
            </span>
          )}
        </button>

        {!isOnline && (
          <span className="hidden sm:inline-flex rounded-full bg-red-100 px-2.5 py-1 text-[11px] font-semibold text-red-700">
            Offline
          </span>
        )}

        {/* Top-Right Settings Icon (Always visible on every page) */}
        <button
          type="button"
          onClick={() => {
            setPanelOpen(false);
            onOpenSettings();
          }}
          title="Settings"
          aria-label="Open Settings"
          className={`rounded-xl border p-2 transition ${
            isSettingsActive
              ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Settings className="h-4 w-4" />
        </button>

        {/* Mobile Sign Out */}
        <button
          type="button"
          onClick={signOut}
          className="md:hidden rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-100"
          aria-label="Sign Out"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>

      {/* Expandable Global Search & Advanced Filter Panel */}
      {panelOpen && (
        <div className="border-t border-slate-200 bg-slate-50/95 shadow-lg max-h-[75vh] overflow-y-auto">
          <div className="max-w-7xl mx-auto p-3 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Advanced Product Search &amp; Filters
                </span>
                {speechSupported && (
                  <select
                    value={voiceLang}
                    onChange={(e) => setVoiceLang(e.target.value as 'en-IN' | 'ta-IN')}
                    aria-label="Voice search language"
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600"
                  >
                    <option value="en-IN">Voice: English</option>
                    <option value="ta-IN">Voice: Tamil (தமிழ்)</option>
                  </select>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <X className="h-3.5 w-3.5" />
                Close
              </button>
            </div>

            <ProductFilterBar
              filters={filters}
              onChange={setFilters}
              products={products}
              categories={categories}
              subcategories={subcategories}
              showSearchInput={false}
            />

            {!hasQueryOrFilters ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                Type a product name/brand or select any Category, Subcategory, Package Size (e.g.
                100 ml, 500 g, 1 kg), or Brand filter above.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                      Matching Products ({matchedProducts.length})
                    </h3>
                    {totalPages > 1 && (
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          disabled={page <= 1}
                          onClick={() => setPage((p) => p - 1)}
                          className="rounded-lg border border-slate-200 px-2 py-1 disabled:opacity-40"
                        >
                          Prev
                        </button>
                        <span className="text-slate-600">
                          {page} / {totalPages}
                        </span>
                        <button
                          type="button"
                          disabled={page >= totalPages}
                          onClick={() => setPage((p) => p + 1)}
                          className="rounded-lg border border-slate-200 px-2 py-1 disabled:opacity-40"
                        >
                          Next
                        </button>
                      </div>
                    )}
                  </div>

                  {pagedProducts.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-500">
                      No matching products found.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {pagedProducts.map((p) => (
                        <div
                          key={p.id}
                          className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2 hover:border-emerald-400 transition"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-slate-900 truncate">
                              {p.name}
                            </div>
                            <div className="text-xs text-slate-500 truncate">
                              {[
                                p.category?.name,
                                p.subcategory?.name,
                                formatPackSize(p.size_quantity, p.unit) || p.unit,
                                p.brand,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              Stock: {formatNumericValue(p.available_stock)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bold text-sm text-slate-900">
                              {formatCurrency(p.selling_price, currency)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onAddToBill(p);
                                setPanelOpen(false);
                              }}
                              title="Add to Bill"
                              className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                            >
                              <ShoppingCart className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {q && (matchedBills.length > 0 || matchedCategories.length > 0 || matchedCustomers.length > 0 || matchedSuppliers.length > 0) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {matchedBills.length > 0 && (
                      <div className="rounded-2xl border border-slate-200 bg-white p-4">
                        <div className="flex items-center justify-between mb-2">
                          <h3 className="text-xs font-bold uppercase text-slate-700">
                            Bills ({matchedBills.length})
                          </h3>
                          <button
                            type="button"
                            onClick={() => {
                              setPanelOpen(false);
                              onNavigateToBills();
                            }}
                            className="text-xs font-semibold text-emerald-700 hover:underline"
                          >
                            View Bills
                          </button>
                        </div>
                        <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto text-xs">
                          {matchedBills.slice(0, 6).map((b) => (
                            <div key={b.id} className="py-1.5 flex justify-between">
                              <span>
                                <strong>{b.bill_number}</strong> &middot; {b.customer_name_snapshot}{' '}
                                ({formatDateTime(b.created_at)})
                              </span>
                              <span className="font-semibold">
                                {formatCurrency(b.final_amount, currency)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {(matchedCategories.length > 0 || matchedCustomers.length > 0 || matchedSuppliers.length > 0) && (
                      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs space-y-1.5 max-h-48 overflow-y-auto">
                        <h3 className="font-bold uppercase text-slate-700 mb-2">
                          Other Matches
                        </h3>
                        {matchedCategories.map((c) => (
                          <div key={c.id} className="flex justify-between py-1 border-b border-slate-100">
                            <span className="font-medium">{c.name}</span>
                            <span className="text-slate-400">Category</span>
                          </div>
                        ))}
                        {matchedCustomers.map((c) => (
                          <div key={c.id} className="flex justify-between py-1 border-b border-slate-100">
                            <span className="font-medium">{c.name}</span>
                            <span className="text-slate-500">Customer {c.phone}</span>
                          </div>
                        ))}
                        {matchedSuppliers.map((s) => (
                          <div key={s.id} className="flex justify-between py-1 border-b border-slate-100">
                            <span className="font-medium">{s.name}</span>
                            <span className="text-slate-500">Supplier {s.phone}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
