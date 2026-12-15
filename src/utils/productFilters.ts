import type { Category, Product, Subcategory } from '../types/database';
import { formatPackSize, normalizePackageSize } from './units';

export interface ProductFilterState {
  query: string;
  categoryId: string;
  subcategoryId: string;
  sizeKey: string;
  brand: string;
  stockStatus?: 'all' | 'low' | 'out';
}

export const DEFAULT_PRODUCT_FILTERS: ProductFilterState = {
  query: '',
  categoryId: 'all',
  subcategoryId: 'all',
  sizeKey: 'all',
  brand: 'all',
  stockStatus: 'all',
};

export interface SizeOption {
  key: string;
  label: string;
  sortOrder: number;
}

export function getDynamicFilterOptions(
  products: Product[],
  subcategories: Subcategory[],
  selectedCategoryId: string
): {
  subcategories: Subcategory[];
  sizes: SizeOption[];
  brands: string[];
} {
  const scopedProducts =
    selectedCategoryId !== 'all'
      ? products.filter((p) => p.category_id === selectedCategoryId)
      : products;

  const filteredSubs =
    selectedCategoryId !== 'all'
      ? subcategories.filter((s) => s.category_id === selectedCategoryId)
      : subcategories;

  const sizeMap = new Map<string, SizeOption>();
  const brandSet = new Set<string>();

  for (const p of scopedProducts) {
    const norm = normalizePackageSize(p.size_quantity, p.unit);
    if (norm && !sizeMap.has(norm.key)) {
      sizeMap.set(norm.key, norm);
    }
    const b = p.brand.trim();
    if (b) {
      brandSet.add(b);
    }
  }

  const sizes = [...sizeMap.values()].sort((a, b) => a.sortOrder - b.sortOrder);
  const brands = [...brandSet].sort((a, b) => a.localeCompare(b));

  return { subcategories: filteredSubs, sizes, brands };
}

export function filterProducts(products: Product[], filters: ProductFilterState): Product[] {
  const q = filters.query.trim().toLowerCase();

  return products.filter((p) => {
    if (filters.categoryId !== 'all' && p.category_id !== filters.categoryId) {
      return false;
    }
    if (filters.subcategoryId !== 'all' && p.subcategory_id !== filters.subcategoryId) {
      return false;
    }
    if (filters.sizeKey !== 'all') {
      const norm = normalizePackageSize(p.size_quantity, p.unit);
      if (!norm || norm.key !== filters.sizeKey) {
        return false;
      }
    }
    if (
      filters.brand !== 'all' &&
      p.brand.trim().toLowerCase() !== filters.brand.trim().toLowerCase()
    ) {
      return false;
    }
    if (filters.stockStatus === 'out' && p.available_stock > 0) {
      return false;
    }
    if (
      filters.stockStatus === 'low' &&
      (p.available_stock <= 0 || p.available_stock > p.low_stock_threshold)
    ) {
      return false;
    }

    if (!q) return true;

    const packSize = formatPackSize(p.size_quantity, p.unit).toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.product_code.toLowerCase().includes(q) ||
      p.barcode_sku.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      p.variant.toLowerCase().includes(q) ||
      packSize.includes(q) ||
      (p.category?.name.toLowerCase().includes(q) ?? false) ||
      (p.subcategory?.name.toLowerCase().includes(q) ?? false)
    );
  });
}

export function countActiveProductFilters(filters: ProductFilterState): number {
  let count = 0;
  if (filters.categoryId !== 'all') count++;
  if (filters.subcategoryId !== 'all') count++;
  if (filters.sizeKey !== 'all') count++;
  if (filters.brand !== 'all') count++;
  if (filters.stockStatus && filters.stockStatus !== 'all') count++;
  return count;
}

export function getActiveFilterChips(
  filters: ProductFilterState,
  categories: Category[],
  subcategories: Subcategory[],
  sizes: SizeOption[]
): Array<{ key: keyof ProductFilterState; label: string }> {
  const chips: Array<{ key: keyof ProductFilterState; label: string }> = [];
  if (filters.categoryId !== 'all') {
    const cat = categories.find((c) => c.id === filters.categoryId);
    chips.push({ key: 'categoryId', label: `Category: ${cat?.name ?? filters.categoryId}` });
  }
  if (filters.subcategoryId !== 'all') {
    const sub = subcategories.find((s) => s.id === filters.subcategoryId);
    chips.push({ key: 'subcategoryId', label: `Subcategory: ${sub?.name ?? filters.subcategoryId}` });
  }
  if (filters.sizeKey !== 'all') {
    const size = sizes.find((s) => s.key === filters.sizeKey);
    chips.push({ key: 'sizeKey', label: `Size: ${size?.label ?? filters.sizeKey}` });
  }
  if (filters.brand !== 'all') {
    chips.push({ key: 'brand', label: `Brand: ${filters.brand}` });
  }
  if (filters.stockStatus && filters.stockStatus !== 'all') {
    chips.push({
      key: 'stockStatus',
      label: filters.stockStatus === 'low' ? 'Low Stock' : 'Out of Stock',
    });
  }
  return chips;
}
