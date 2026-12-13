import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Download, FolderTree, ChevronRight } from 'lucide-react';
import { supabase } from '../integrations/supabase/client';
import { useAuth } from '../contexts/AuthContext';
import { useShopData } from '../contexts/ShopDataContext';
import { useToast } from '../contexts/ToastContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { Category } from '../types/database';
import { exportToCsv, formatCurrency } from '../utils/format';
import { formatPackSize, formatQuantityWithUnit } from '../utils/units';

export function CategoriesPage() {
  const { activeShop, isOwner } = useAuth();
  const { categories, subcategories, products, refreshAll } = useShopData();
  const { showToast } = useToast();
  const currency = activeShop?.currency_symbol || '₹';

  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [editingCat, setEditingCat] = useState<Category | null>(null);

  const [subName, setSubName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeCategory =
    categories.find((c) => c.id === selectedCatId) ?? categories[0] ?? null;

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShop?.id || !isOwner || !catName.trim()) return;

    if (editingCat) {
      const { error } = await supabase
        .from('categories')
        .update({ name: catName.trim(), description: catDesc.trim() })
        .eq('id', editingCat.id)
        .eq('shop_id', activeShop.id);
      if (error) {
        showToast(error.message, 'error');
        return;
      }
      showToast('Category updated.', 'success');
      setEditingCat(null);
    } else {
      const { error } = await supabase.from('categories').insert({
        shop_id: activeShop.id,
        name: catName.trim(),
        description: catDesc.trim(),
      });
      if (error) {
        showToast(error.message, 'error');
        return;
      }
      showToast('Category created.', 'success');
    }

    setCatName('');
    setCatDesc('');
    await refreshAll();
  };

  const handleDeleteCategory = async () => {
    if (!deleteTarget || !activeShop?.id || !isOwner) return;
    const count = products.filter((p) => p.category_id === deleteTarget.id).length;
    if (count > 0) {
      showToast(
        `Cannot delete "${deleteTarget.name}" because ${count} products belong to it. Move or delete those products first.`,
        'error'
      );
      setDeleteTarget(null);
      return;
    }

    setDeleting(true);
    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('id', deleteTarget.id)
      .eq('shop_id', activeShop.id);
    setDeleting(false);

    if (error) {
      showToast(error.message, 'error');
    } else {
      showToast('Category deleted.', 'success');
      setDeleteTarget(null);
      await refreshAll();
    }
  };

  const handleAddSubcategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShop?.id || !activeCategory || !isOwner || !subName.trim()) return;

    const { error } = await supabase.from('subcategories').insert({
      shop_id: activeShop.id,
      category_id: activeCategory.id,
      name: subName.trim(),
    });
    if (error) {
      showToast(error.message, 'error');
    } else {
      showToast('Subcategory added.', 'success');
      setSubName('');
      await refreshAll();
    }
  };

  const handleDeleteSubcategory = async (subId: string) => {
    if (!activeShop?.id || !isOwner) return;
    const { error } = await supabase
      .from('subcategories')
      .delete()
      .eq('id', subId)
      .eq('shop_id', activeShop.id);
    if (error) {
      showToast(error.message, 'error');
    } else {
      showToast('Subcategory removed.', 'success');
      await refreshAll();
    }
  };

  const handleExportCategories = () => {
    exportToCsv(
      `categories-${activeShop?.code || 'shop'}.csv`,
      ['name', 'description', 'product_count'],
      categories.map((c) => [
        c.name,
        c.description,
        products.filter((p) => p.category_id === c.id).length,
      ])
    );
  };

  const catProducts = activeCategory
    ? products.filter((p) => p.category_id === activeCategory.id)
    : [];
  const catSubcategories = activeCategory
    ? subcategories.filter((s) => s.category_id === activeCategory.id)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Categories</h1>
          <p className="text-sm text-slate-500">Organize products into categories &amp; subcategories</p>
        </div>

        <button
          type="button"
          onClick={handleExportCategories}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </button>
      </div>

      {isOwner && (
        <form
          onSubmit={handleSaveCategory}
          className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-end gap-3"
        >
          <div className="flex-1 min-w-[180px]">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {editingCat ? `Edit Category: ${editingCat.name}` : 'New Category Name'}
            </label>
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="e.g. Grains & Pulses"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
            <input
              type="text"
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Optional description"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            {editingCat ? 'Update' : 'Add Category'}
          </button>
          {editingCat && (
            <button
              type="button"
              onClick={() => {
                setEditingCat(null);
                setCatName('');
                setCatDesc('');
              }}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-600"
            >
              Cancel
            </button>
          )}
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
          <h2 className="text-sm font-semibold text-slate-800 mb-2 flex items-center gap-2">
            <FolderTree className="h-4 w-4 text-emerald-600" />
            All Categories ({categories.length})
          </h2>

          {categories.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">No categories yet.</p>
          ) : (
            categories.map((cat) => {
              const count = products.filter((p) => p.category_id === cat.id).length;
              const selected = activeCategory?.id === cat.id;
              return (
                <div
                  key={cat.id}
                  onClick={() => setSelectedCatId(cat.id)}
                  className={`cursor-pointer rounded-xl border p-3 flex items-center justify-between transition ${
                    selected
                      ? 'border-emerald-500 bg-emerald-50/70'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{cat.name}</div>
                    <div className="text-xs text-slate-500">{count} products</div>
                  </div>
                  <div className="flex items-center gap-1">
                    {isOwner && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingCat(cat);
                            setCatName(cat.name);
                            setCatDesc(cat.description);
                          }}
                          className="p-1 text-slate-400 hover:text-sky-600"
                          aria-label="Edit category"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(cat);
                          }}
                          className="p-1 text-slate-400 hover:text-red-600"
                          aria-label="Delete category"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 space-y-5">
          {!activeCategory ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              Select or create a category to manage subcategories and view products.
            </p>
          ) : (
            <>
              <div>
                <h2 className="text-lg font-bold text-slate-900">{activeCategory.name}</h2>
                {activeCategory.description && (
                  <p className="text-xs text-slate-500">{activeCategory.description}</p>
                )}
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                  Subcategories ({catSubcategories.length})
                </h3>
                <div className="flex flex-wrap gap-2 mb-3">
                  {catSubcategories.map((sub) => (
                    <span
                      key={sub.id}
                      className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
                    >
                      {sub.name}
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => handleDeleteSubcategory(sub.id)}
                          className="text-slate-400 hover:text-red-600"
                        >
                          &times;
                        </button>
                      )}
                    </span>
                  ))}
                  {catSubcategories.length === 0 && (
                    <span className="text-xs text-slate-400">No subcategories added.</span>
                  )}
                </div>

                {isOwner && (
                  <form onSubmit={handleAddSubcategory} className="flex gap-2">
                    <input
                      type="text"
                      value={subName}
                      onChange={(e) => setSubName(e.target.value)}
                      placeholder="Add subcategory..."
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Add
                    </button>
                  </form>
                )}
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-3">
                  Products in {activeCategory.name} ({catProducts.length})
                </h3>
                {catProducts.length === 0 ? (
                  <p className="text-sm text-slate-400">No products in this category yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {catProducts.map((p) => (
                      <div key={p.id} className="py-2 flex items-center justify-between text-sm">
                        <div>
                          <span className="font-medium text-slate-900">{p.name}</span>
                          <span className="ml-2 text-xs text-slate-400">
                            {p.product_code}
                            {p.size_quantity ? ` · ${formatPackSize(p.size_quantity, p.unit)}` : ''}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="font-semibold text-slate-900">
                            {formatCurrency(p.selling_price, currency)} / {p.unit}
                          </span>
                          <span className="ml-3 text-xs text-slate-500">
                            Stock: {formatQuantityWithUnit(p.available_stock, p.unit)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Category"
        message={`Delete category "${deleteTarget?.name}"? Categories with products cannot be deleted.`}
        onConfirm={handleDeleteCategory}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  );
}
