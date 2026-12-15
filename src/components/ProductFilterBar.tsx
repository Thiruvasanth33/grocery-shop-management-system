import { useState } from 'react';
import { Filter, Search, X, RotateCcw } from 'lucide-react';
import type { Category, Product, Subcategory } from '../types/database';
import {
  countActiveProductFilters,
  DEFAULT_PRODUCT_FILTERS,
  getActiveFilterChips,
  getDynamicFilterOptions,
  type ProductFilterState,
} from '../utils/productFilters';

interface ProductFilterBarProps {
  filters: ProductFilterState;
  onChange: (next: ProductFilterState) => void;
  products: Product[];
  categories: Category[];
  subcategories: Subcategory[];
  showSearchInput?: boolean;
  showStockStatus?: boolean;
  sortSlot?: React.ReactNode;
}

export function ProductFilterBar({
  filters,
  onChange,
  products,
  categories,
  subcategories,
  showSearchInput = true,
  showStockStatus = false,
  sortSlot,
}: ProductFilterBarProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const options = getDynamicFilterOptions(products, subcategories, filters.categoryId);
  const activeCount = countActiveProductFilters(filters);
  const chips = getActiveFilterChips(filters, categories, subcategories, options.sizes);

  const handleCategoryChange = (categoryId: string) => {
    const validSubs =
      categoryId === 'all'
        ? subcategories
        : subcategories.filter((s) => s.category_id === categoryId);
    const keepSub = validSubs.some((s) => s.id === filters.subcategoryId);

    const nextOptions = getDynamicFilterOptions(products, subcategories, categoryId);
    const keepSize = nextOptions.sizes.some((s) => s.key === filters.sizeKey);
    const keepBrand = nextOptions.brands.some(
      (b) => b.toLowerCase() === filters.brand.toLowerCase()
    );

    onChange({
      ...filters,
      categoryId,
      subcategoryId: keepSub ? filters.subcategoryId : 'all',
      sizeKey: keepSize ? filters.sizeKey : 'all',
      brand: keepBrand ? filters.brand : 'all',
    });
  };

  const removeFilter = (key: keyof ProductFilterState) => {
    if (key === 'categoryId') {
      handleCategoryChange('all');
      return;
    }
    onChange({
      ...filters,
      [key]: key === 'query' ? '' : 'all',
    });
  };

  const clearAll = () => {
    onChange({
      ...DEFAULT_PRODUCT_FILTERS,
      query: showSearchInput ? '' : filters.query,
    });
  };

  return (
    <div className="bg-white p-3.5 rounded-2xl border border-slate-200 space-y-3">
      <div className="flex flex-wrap items-center gap-2.5">
        {showSearchInput && (
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={filters.query}
              onChange={(e) => onChange({ ...filters, query: e.target.value })}
              placeholder="Search name, code, barcode, brand, size..."
              className="w-full rounded-xl border border-slate-200 pl-9 pr-8 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
            {filters.query && (
              <button
                type="button"
                onClick={() => onChange({ ...filters, query: '' })}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setMobileExpanded((v) => !v)}
          className="md:hidden inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Filter className="h-3.5 w-3.5" />
          Filters
          {activeCount > 0 && (
            <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] text-white">
              {activeCount}
            </span>
          )}
        </button>

        {sortSlot}

        {(activeCount > 0 || (showSearchInput && filters.query)) && (
          <button
            type="button"
            onClick={clearAll}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear All
          </button>
        )}
      </div>

      {/* Filter Dropdowns: always visible on md+, expandable on mobile */}
      <div
        className={`${
          mobileExpanded ? 'grid' : 'hidden md:grid'
        } grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5`}
      >
        <select
          value={filters.categoryId}
          onChange={(e) => handleCategoryChange(e.target.value)}
          aria-label="Filter by category"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:outline-none"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={filters.subcategoryId}
          onChange={(e) => onChange({ ...filters, subcategoryId: e.target.value })}
          aria-label="Filter by subcategory"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:outline-none"
        >
          <option value="all">All Subcategories</option>
          {options.subcategories.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={filters.sizeKey}
          onChange={(e) => onChange({ ...filters, sizeKey: e.target.value })}
          aria-label="Filter by package size"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:outline-none"
        >
          <option value="all">All Package Sizes</option>
          {options.sizes.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>

        <select
          value={filters.brand}
          onChange={(e) => onChange({ ...filters, brand: e.target.value })}
          aria-label="Filter by brand"
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:outline-none"
        >
          <option value="all">All Brands</option>
          {options.brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>

        {showStockStatus && (
          <select
            value={filters.stockStatus ?? 'all'}
            onChange={(e) =>
              onChange({
                ...filters,
                stockStatus: e.target.value as 'all' | 'low' | 'out',
              })
            }
            aria-label="Filter by stock status"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">All Stock Status</option>
            <option value="low">Low Stock</option>
            <option value="out">Out of Stock</option>
          </select>
        )}
      </div>

      {/* Individual removable filter chips */}
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {chips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-medium text-emerald-800"
            >
              {chip.label}
              <button
                type="button"
                onClick={() => removeFilter(chip.key)}
                aria-label={`Remove ${chip.label}`}
                className="rounded-full p-0.5 hover:bg-emerald-200/70"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
