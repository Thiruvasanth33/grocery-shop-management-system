import { useEffect, useState } from 'react';
import { Search, Mic, MicOff, ShoppingCart } from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { useAuth } from '../contexts/AuthContext';
import { useShopData } from '../contexts/ShopDataContext';
import { useToast } from '../contexts/ToastContext';
import type { Bill, Product, Supplier } from '../types/database';
import { formatCurrency, formatDateTime } from '../utils/format';
import { formatPackSize, formatQuantityWithUnit } from '../utils/units';

interface SearchPageProps {
  onAddToBill: (product: Product) => void;
  onNavigate: (tab: string) => void;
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

export function SearchPage({ onAddToBill, onNavigate }: SearchPageProps) {
  const { activeShop, isOwner } = useAuth();
  const { products, categories, customers } = useShopData();
  const { showToast } = useToast();
  const currency = activeShop?.currency_symbol || '₹';

  const [query, setQuery] = useState('');
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'ta-IN'>('en-IN');
  const [listening, setListening] = useState(false);
  const [bills, setBills] = useState<Bill[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  const speechSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  useEffect(() => {
    if (!activeShop?.id) return;
    supabase
      .from('bills')
      .select('*')
      .eq('shop_id', activeShop.id)
      .order('created_at', { ascending: false })
      .limit(200)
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
  }, [activeShop?.id, isOwner]);

  const startVoiceSearch = () => {
    if (!speechSupported) {
      showToast('Voice search is not supported in this browser. Please type to search.', 'info');
      return;
    }

    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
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
      setQuery(transcript);
      setListening(false);
    };
    recognition.onerror = (event) => {
      setListening(false);
      showToast(`Voice recognition error: ${event.error}`, 'error');
    };
    recognition.onend = () => {
      setListening(false);
    };
    recognition.start();
  };

  const q = query.trim().toLowerCase();

  const matchedProducts = q
    ? products.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.product_code.toLowerCase().includes(q) ||
          p.barcode_sku.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q)
      )
    : [];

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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Global &amp; Voice Search</h1>
        <p className="text-sm text-slate-500">
          Search across products, categories, bills, customers{isOwner ? ', and suppliers' : ''}
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type or speak product name, bill number, customer..."
            className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>

        <select
          value={voiceLang}
          onChange={(e) => setVoiceLang(e.target.value as 'en-IN' | 'ta-IN')}
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-700"
          aria-label="Voice language"
        >
          <option value="en-IN">English (India)</option>
          <option value="ta-IN">Tamil (தமிழ்)</option>
        </select>

        <button
          type="button"
          onClick={startVoiceSearch}
          disabled={!speechSupported || listening}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white transition ${
            listening
              ? 'bg-red-600 animate-pulse'
              : speechSupported
              ? 'bg-emerald-600 hover:bg-emerald-700'
              : 'bg-slate-400 cursor-not-allowed'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          {listening ? 'Listening...' : speechSupported ? 'Voice Search' : 'Voice Unsupported'}
        </button>
      </div>

      {!q ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Enter a keyword or use Voice Search (English / Tamil) to find records across your shop.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Products */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              Products ({matchedProducts.length})
            </h2>
            {matchedProducts.length === 0 ? (
              <p className="text-xs text-slate-400">No matching products.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {matchedProducts.map((p) => (
                  <div key={p.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                    <div>
                      <div className="font-medium text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-500">
                        {p.product_code}
                        {p.size_quantity ? ` · ${formatPackSize(p.size_quantity, p.unit)}` : ''} &middot; Stock:{' '}
                        {formatQuantityWithUnit(p.available_stock, p.unit)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">
                        {formatCurrency(p.selling_price, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onAddToBill(p)}
                        className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                        title="Add to Bill"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bills */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Bills ({matchedBills.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('bills')}
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                View All Bills
              </button>
            </div>
            {matchedBills.length === 0 ? (
              <p className="text-xs text-slate-400">No matching bills.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {matchedBills.map((b) => (
                  <div key={b.id} className="py-2 flex items-center justify-between text-sm">
                    <div>
                      <div className="font-medium text-slate-900">{b.bill_number}</div>
                      <div className="text-xs text-slate-500">
                        {b.customer_name_snapshot} &middot; {formatDateTime(b.created_at)}
                      </div>
                    </div>
                    <div className="font-semibold text-slate-900">
                      {formatCurrency(b.final_amount, currency)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Categories & Customers */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              Categories ({matchedCategories.length}) &amp; Customers ({matchedCustomers.length})
            </h2>
            <div className="space-y-3 text-sm">
              {matchedCategories.map((c) => (
                <div key={c.id} className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="font-medium text-slate-800">{c.name}</span>
                  <span className="text-xs text-slate-400">Category</span>
                </div>
              ))}
              {matchedCustomers.map((c) => (
                <div key={c.id} className="flex justify-between border-b border-slate-100 pb-1.5">
                  <span className="font-medium text-slate-800">{c.name}</span>
                  <span className="text-xs text-slate-500">{c.phone || 'Customer'}</span>
                </div>
              ))}
              {matchedCategories.length === 0 && matchedCustomers.length === 0 && (
                <p className="text-xs text-slate-400">No matching categories or customers.</p>
              )}
            </div>
          </div>

          {/* Suppliers (Owner Only) */}
          {isOwner && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h2 className="text-sm font-semibold text-slate-900 mb-3">
                Suppliers ({matchedSuppliers.length})
              </h2>
              {matchedSuppliers.length === 0 ? (
                <p className="text-xs text-slate-400">No matching suppliers.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {matchedSuppliers.map((s) => (
                    <div key={s.id} className="py-2 flex justify-between text-sm">
                      <span className="font-medium text-slate-900">{s.name}</span>
                      <span className="text-xs text-slate-500">{s.phone}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
