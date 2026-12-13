import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Star,
  Pencil,
  Trash2,
  Download,
  Upload,
  SlidersHorizontal,
  X,
  ArrowUpDown,
} from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { useAuth } from '../contexts/AuthContext';
import { useShopData } from '../contexts/ShopDataContext';
import { useToast } from '../contexts/ToastContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { Product, ProductUnit } from '../types/database';
import { exportToCsv, formatCurrency, parseCsv } from '../utils/format';
import { formatNumericValue, formatPackSize } from '../utils/units';

const UNITS: ProductUnit[] = ['kg', 'g', 'litre', 'ml', 'packet', 'piece', 'box', 'dozen'];

interface ProductFormState {
  name: string;
  product_code: string;
  barcode_sku: string;
  category_id: string;
  subcategory_id: string;
  brand: string;
  variant: string;
  size_quantity: string;
  unit: ProductUnit;
  selling_price: string;
  purchase_price: string;
  available_stock: string;
  low_stock_threshold: string;
  description: string;
}

const emptyForm = (defaultCatId = ''): ProductFormState => ({
  name: '',
  product_code: '',
  barcode_sku: '',
  category_id: defaultCatId,
  subcategory_id: '',
  brand: '',
  variant: '',
  size_quantity: '',
  unit: 'kg',
  selling_price: '',
  purchase_price: '0',
  available_stock: '0',
  low_stock_threshold: '5',
  description: '',
});

export function ProductsPage() {
  const { activeShop, isOwner, user } = useAuth();
  const { categories, subcategories, products, favouriteIds, toggleFavourite, refreshAll } =
    useShopData();
  const { showToast } = useToast();

  const currency = activeShop?.currency_symbol || '₹';

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'price_asc' | 'price_desc' | 'stock' | 'newest'>(
    'name'
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(() => emptyForm());
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [adjustDelta, setAdjustDelta] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  const [importErrors, setImportErrors] = useState<string[]>([]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (categoryFilter !== 'all' && p.category_id !== categoryFilter) return false;
      if (stockFilter === 'out' && p.available_stock > 0) return false;
      if (
        stockFilter === 'low' &&
        (p.available_stock <= 0 || p.available_stock > p.low_stock_threshold)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.product_code.toLowerCase().includes(q) ||
        p.barcode_sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') return a.selling_price - b.selling_price;
      if (sortBy === 'price_desc') return b.selling_price - a.selling_price;
      if (sortBy === 'stock') return a.available_stock - b.available_stock;
      if (sortBy === 'newest') return b.created_at.localeCompare(a.created_at);
      return a.name.localeCompare(b.name);
    });
  }, [products, search, categoryFilter, stockFilter, sortBy]);

  const openCreateModal = () => {
    if (categories.length === 0) {
      showToast('Please create at least one category before adding products.', 'error');
      return;
    }
    setEditingProduct(null);
    setForm(emptyForm(categories[0]?.id ?? ''));
    setModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setForm({
      name: product.name,
      product_code: product.product_code,
      barcode_sku: product.barcode_sku,
      category_id: product.category_id,
      subcategory_id: product.subcategory_id ?? '',
      brand: product.brand,
      variant: product.variant,
      size_quantity: product.size_quantity,
      unit: product.unit,
      selling_price: String(product.selling_price),
      purchase_price: String(product.purchase_price ?? 0),
      available_stock: String(product.available_stock),
      low_stock_threshold: String(product.low_stock_threshold),
      description: product.description,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShop?.id || !isOwner) return;
    setSaving(true);

    try {
      const payload = {
        shop_id: activeShop.id,
        category_id: form.category_id,
        subcategory_id: form.subcategory_id || null,
        name: form.name.trim(),
        product_code: form.product_code.trim(),
        barcode_sku: form.barcode_sku.trim(),
        brand: form.brand.trim(),
        variant: form.variant.trim(),
        size_quantity: form.size_quantity.trim(),
        unit: form.unit,
        selling_price: Number(form.selling_price),
        available_stock: Number(form.available_stock),
        low_stock_threshold: Number(form.low_stock_threshold),
        description: form.description.trim(),
      };

      let productId = editingProduct?.id;

      if (editingProduct) {
        const { error } = await supabase
          .from('products')
          .update(payload)
          .eq('id', editingProduct.id)
          .eq('shop_id', activeShop.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('products').insert(payload).select().single();
        if (error) throw error;
        productId = data.id;
      }

      if (productId) {
        await supabase.from('product_costs').upsert(
          {
            shop_id: activeShop.id,
            product_id: productId,
            purchase_price: Number(form.purchase_price || 0),
          },
          { onConflict: 'product_id' }
        );

        await supabase.from('audit_logs').insert({
          shop_id: activeShop.id,
          user_id: user?.id,
          action: editingProduct ? 'UPDATE_PRODUCT' : 'CREATE_PRODUCT',
          entity_type: 'product',
          entity_id: productId,
          details: { name: payload.name, product_code: payload.product_code },
        });
      }

      showToast(editingProduct ? 'Product updated.' : 'Product added.', 'success');
      setModalOpen(false);
      await refreshAll();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save product';
      showToast(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !activeShop?.id || !isOwner) return;
    setDeleting(true);
    try {
      const { error } = await supabase
        .from('products')
        .delete()
        .eq('id', deleteTarget.id)
        .eq('shop_id', activeShop.id);
      if (error) throw error;

      await supabase.from('audit_logs').insert({
        shop_id: activeShop.id,
        user_id: user?.id,
        action: 'DELETE_PRODUCT',
        entity_type: 'product',
        entity_id: deleteTarget.id,
        details: { name: deleteTarget.name },
      });

      showToast('Product deleted.', 'success');
      setDeleteTarget(null);
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cannot delete product', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget || !activeShop?.id || !isOwner) return;
    const delta = Number(adjustDelta);
    if (!Number.isFinite(delta) || delta === 0) {
      showToast('Enter a non-zero quantity adjustment.', 'error');
      return;
    }

    setAdjusting(true);
    try {
      const { error } = await supabase.rpc('adjust_stock_transaction', {
        p_shop_id: activeShop.id,
        p_product_id: adjustTarget.id,
        p_quantity_change: delta,
        p_reason: adjustReason.trim() || 'Manual stock adjustment',
      });
      if (error) throw error;
      showToast('Stock adjusted.', 'success');
      setAdjustTarget(null);
      setAdjustDelta('');
      setAdjustReason('');
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Adjustment failed', 'error');
    } finally {
      setAdjusting(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'product_code',
      'name',
      'category',
      'brand',
      'variant',
      'size_quantity',
      'unit',
      'selling_price',
      ...(isOwner ? ['purchase_price'] : []),
      'available_stock',
      'low_stock_threshold',
      'barcode_sku',
    ];
    const rows = filteredProducts.map((p) => [
      p.product_code,
      p.name,
      p.category?.name ?? '',
      p.brand,
      p.variant,
      p.size_quantity,
      p.unit,
      p.selling_price,
      ...(isOwner ? [p.purchase_price ?? 0] : []),
      p.available_stock,
      p.low_stock_threshold,
      p.barcode_sku,
    ]);
    exportToCsv(`products-${activeShop?.code || 'shop'}.csv`, headers, rows);
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeShop?.id || !isOwner) return;

    const text = await file.text();
    const { rows } = parseCsv(text);
    const errors: string[] = [];
    const existingCodes = new Set(products.map((p) => p.product_code.toLowerCase()));
    const catByName = new Map(categories.map((c) => [c.name.toLowerCase(), c.id]));

    let inserted = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const lineNo = i + 2;
      const name = row.name?.trim();
      const code = row.product_code?.trim();
      const unit = (row.unit?.trim().toLowerCase() || 'piece') as ProductUnit;
      const sellingPrice = Number(row.selling_price);
      const stock = Number(row.available_stock || 0);
      const catId = catByName.get((row.category || '').toLowerCase()) || categories[0]?.id;

      if (!name || !code) {
        errors.push(`Row ${lineNo}: Missing product name or product_code.`);
        continue;
      }
      if (existingCodes.has(code.toLowerCase())) {
        errors.push(`Row ${lineNo}: Duplicate product_code "${code}" skipped (existing records are never overwritten).`);
        continue;
      }
      if (!UNITS.includes(unit)) {
        errors.push(`Row ${lineNo}: Invalid unit "${unit}".`);
        continue;
      }
      if (!Number.isFinite(sellingPrice) || sellingPrice < 0) {
        errors.push(`Row ${lineNo}: Invalid selling_price.`);
        continue;
      }
      if (!catId) {
        errors.push(`Row ${lineNo}: No valid category found.`);
        continue;
      }

      const { data, error } = await supabase
        .from('products')
        .insert({
          shop_id: activeShop.id,
          category_id: catId,
          name,
          product_code: code,
          barcode_sku: row.barcode_sku || '',
          brand: row.brand || '',
          variant: row.variant || '',
          size_quantity: row.size_quantity || '',
          unit,
          selling_price: sellingPrice,
          available_stock: Number.isFinite(stock) ? stock : 0,
          low_stock_threshold: Number(row.low_stock_threshold || 5),
          description: row.description || '',
        })
        .select()
        .single();

      if (error) {
        errors.push(`Row ${lineNo}: ${error.message}`);
      } else if (data) {
        existingCodes.add(code.toLowerCase());
        inserted++;
        if (row.purchase_price !== undefined && row.purchase_price !== '') {
          await supabase.from('product_costs').upsert(
            {
              shop_id: activeShop.id,
              product_id: data.id,
              purchase_price: Math.max(0, Number(row.purchase_price) || 0),
            },
            { onConflict: 'product_id' }
          );
        }
      }
    }

    setImportErrors(errors);
    if (inserted > 0) {
      showToast(`Imported ${inserted} new products.`, 'success');
      await refreshAll();
    } else if (errors.length > 0) {
      showToast('CSV import completed with errors.', 'error');
    }
  };

  const filteredSubcategories = subcategories.filter((s) => s.category_id === form.category_id);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Products</h1>
          <p className="text-sm text-slate-500">
            Clean text-based catalog ({filteredProducts.length} items)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          {isOwner && (
            <>
              <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                <Upload className="h-4 w-4" />
                Import CSV
                <input type="file" accept=".csv" onChange={handleImportCsv} className="hidden" />
              </label>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                Add Product
              </button>
            </>
          )}
        </div>
      </div>

      {importErrors.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
          <div className="flex items-center justify-between font-semibold mb-1">
            <span>CSV Import Validation Notices ({importErrors.length})</span>
            <button type="button" onClick={() => setImportErrors([])}>
              <X className="h-4 w-4" />
            </button>
          </div>
          <ul className="list-disc pl-5 space-y-0.5 max-h-32 overflow-y-auto">
            {importErrors.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white p-3.5 rounded-2xl border border-slate-200">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, code, barcode, brand..."
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={stockFilter}
          onChange={(e) => setStockFilter(e.target.value as 'all' | 'low' | 'out')}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
        >
          <option value="all">All Stock Status</option>
          <option value="low">Low Stock</option>
          <option value="out">Out of Stock</option>
        </select>

        <div className="flex items-center gap-2">
          <ArrowUpDown className="h-4 w-4 text-slate-400 shrink-0" />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
          >
            <option value="name">Sort: Name (A-Z)</option>
            <option value="price_asc">Sort: Price Low to High</option>
            <option value="price_desc">Sort: Price High to Low</option>
            <option value="stock">Sort: Lowest Stock</option>
            <option value="newest">Sort: Oldest to Newest</option>
          </select>
        </div>
      </div>

      {filteredProducts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No products match your filter. {isOwner ? 'Click "Add Product" to create one.' : ''}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Fav</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Code / SKU</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Quantity</th>
                <th className="px-4 py-3 text-right">Selling Price</th>
                {isOwner && <th className="px-4 py-3 text-right">Purchase Price</th>}
                <th className="px-4 py-3 text-right">Stock</th>
                {isOwner && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.map((p) => {
                const isFav = favouriteIds.has(p.id);
                const isOut = p.available_stock <= 0;
                const isLow = !isOut && p.available_stock <= p.low_stock_threshold;

                return (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleFavourite(p.id)}
                        aria-label={isFav ? 'Remove from favourites' : 'Add to favourites'}
                        className={`p-1 rounded-lg ${
                          isFav ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'
                        }`}
                      >
                        <Star className={`h-4 w-4 ${isFav ? 'fill-amber-400' : ''}`} />
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-500">
                        {[p.brand, p.variant].filter(Boolean).join(' · ') || 'Standard'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-600">
                      <div>{p.product_code}</div>
                      {p.barcode_sku && <div className="text-slate-400">{p.barcode_sku}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{p.category?.name ?? '—'}</div>
                      {p.subcategory && <div className="text-slate-400">{p.subcategory.name}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {formatPackSize(p.size_quantity, p.unit) || p.unit}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                      {formatCurrency(p.selling_price, currency)}
                    </td>
                    {isOwner && (
                      <td className="px-4 py-3 text-right text-slate-600 whitespace-nowrap">
                        {formatCurrency(p.purchase_price ?? 0, currency)}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          isOut
                            ? 'bg-red-100 text-red-700'
                            : isLow
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {formatNumericValue(p.available_stock)}
                      </span>
                    </td>
                    {isOwner && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setAdjustTarget(p)}
                            title="Adjust Stock"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-700"
                          >
                            <SlidersHorizontal className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            title="Edit Product"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-sky-700"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            title="Delete Product"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add/Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                {editingProduct ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Product Code *
                </label>
                <input
                  type="text"
                  required
                  value={form.product_code}
                  onChange={(e) => setForm({ ...form, product_code: e.target.value })}
                  placeholder="e.g. RICE-001"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Barcode / SKU
                </label>
                <input
                  type="text"
                  value={form.barcode_sku}
                  onChange={(e) => setForm({ ...form, barcode_sku: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Category *
                </label>
                <select
                  required
                  value={form.category_id}
                  onChange={(e) =>
                    setForm({ ...form, category_id: e.target.value, subcategory_id: '' })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Subcategory
                </label>
                <select
                  value={form.subcategory_id}
                  onChange={(e) => setForm({ ...form, subcategory_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                >
                  <option value="">None</option>
                  {filteredSubcategories.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Brand</label>
                <input
                  type="text"
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Variant</label>
                <input
                  type="text"
                  value={form.variant}
                  onChange={(e) => setForm({ ...form, variant: e.target.value })}
                  placeholder="e.g. Classic, Organic"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Product Quantity (e.g. 100 ml, 1 kg, 25 kg, 500 g)
                </label>
                <input
                  type="text"
                  value={form.size_quantity}
                  onChange={(e) => setForm({ ...form, size_quantity: e.target.value })}
                  placeholder="e.g. 500 ml, 1 litre, 25 kg, 100 g"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Unit *</label>
                <select
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value as ProductUnit })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Selling Price ({currency}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={form.selling_price}
                  onChange={(e) => setForm({ ...form, selling_price: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Purchase Price ({currency}) (Owner Only)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.purchase_price}
                  onChange={(e) => setForm({ ...form, purchase_price: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Available Stock
                </label>
                <input
                  type="number"
                  step="0.001"
                  value={form.available_stock}
                  onChange={(e) => setForm({ ...form, available_stock: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Low-Stock Threshold
                </label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={form.low_stock_threshold}
                  onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="sm:col-span-2 flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900">Adjust Stock: {adjustTarget.name}</h3>
            <p className="text-xs text-slate-500 mt-1">
              Current Stock: {formatNumericValue(adjustTarget.available_stock)}
            </p>

            <form onSubmit={handleAdjustStock} className="mt-4 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Quantity Change (use negative to deduct, e.g. -2 or +10)
                </label>
                <input
                  type="number"
                  step="0.001"
                  required
                  value={adjustDelta}
                  onChange={(e) => setAdjustDelta(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Reason</label>
                <input
                  type="text"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="e.g. Damaged pack, physical count correction"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjusting}
                  className="rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700"
                >
                  {adjusting ? 'Updating...' : 'Apply Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Product"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? Historical bills will keep their product name snapshot.`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  );
}
