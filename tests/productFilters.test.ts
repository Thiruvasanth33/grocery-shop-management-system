import { describe, it, expect } from 'vitest';
import {
  DEFAULT_PRODUCT_FILTERS,
  filterProducts,
  getDynamicFilterOptions,
} from '../src/utils/productFilters';
import { normalizePackageSize } from '../src/utils/units';
import type { Product, Subcategory } from '../src/types/database';

const makeProduct = (overrides: Partial<Product>): Product => ({
  id: 'p-1',
  shop_id: 'shop-1',
  category_id: 'cat-oil',
  subcategory_id: 'sub-cooking',
  name: 'Gold Winner Oil',
  product_code: 'OIL-001',
  barcode_sku: '',
  brand: 'Gold Winner',
  variant: '',
  size_quantity: '100 ml',
  unit: 'ml',
  selling_price: 45,
  available_stock: 100,
  low_stock_threshold: 5,
  description: '',
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

const SUBCATEGORIES: Subcategory[] = [
  { id: 'sub-cooking', shop_id: 'shop-1', category_id: 'cat-oil', name: 'Cooking Oil', created_at: '', updated_at: '' },
  { id: 'sub-hair', shop_id: 'shop-1', category_id: 'cat-oil', name: 'Hair Oil', created_at: '', updated_at: '' },
  { id: 'sub-basmati', shop_id: 'shop-1', category_id: 'cat-rice', name: 'Basmati', created_at: '', updated_at: '' },
];

const PRODUCTS: Product[] = [
  makeProduct({ id: '1', name: 'MSR Oil', brand: 'MSR', size_quantity: '100 ml', unit: 'ml', available_stock: 500 }),
  makeProduct({ id: '2', name: 'RMS Oil', brand: 'RMS', size_quantity: '100', unit: 'ml', available_stock: 12 }),
  makeProduct({ id: '3', name: 'Parachute Oil', brand: 'Parachute', subcategory_id: 'sub-hair', size_quantity: '100ml', unit: 'ml', available_stock: 20 }),
  makeProduct({ id: '4', name: 'Gold Winner Oil', brand: 'Gold Winner', size_quantity: '100 ml', unit: 'ml', available_stock: 30 }),
  makeProduct({ id: '5', name: 'Groundnut Oil', brand: 'Local', size_quantity: '500 ml', unit: 'ml', available_stock: 100 }),
  makeProduct({ id: '6', name: 'Turmeric Powder', category_id: 'cat-spice', subcategory_id: null, brand: 'Sakthi', size_quantity: '100 g', unit: 'g', available_stock: 100 }),
  makeProduct({ id: '7', name: 'Chilli Powder', category_id: 'cat-spice', subcategory_id: null, brand: 'Sakthi', size_quantity: '500 g', unit: 'g', available_stock: 15 }),
  makeProduct({ id: '8', name: 'India Gate Classic', category_id: 'cat-rice', subcategory_id: 'sub-basmati', brand: 'India Gate', size_quantity: '1 kg', unit: 'kg', available_stock: 40 }),
  makeProduct({ id: '9', name: 'India Gate Feast', category_id: 'cat-rice', subcategory_id: 'sub-basmati', brand: 'India Gate', size_quantity: '10 kg', unit: 'kg', available_stock: 10 }),
  makeProduct({ id: '10', name: 'Sunflower Oil', brand: 'Gold Winner', size_quantity: '1 litre', unit: 'litre', available_stock: 15 }),
];

describe('package size normalization', () => {
  it('never mixes 100 ml with 100 g or 1 kg with 1 litre', () => {
    const ml100 = normalizePackageSize('100 ml', 'ml');
    const g100 = normalizePackageSize('100 g', 'g');
    const kg1 = normalizePackageSize('1 kg', 'kg');
    const l1 = normalizePackageSize('1 litre', 'litre');

    expect(ml100?.key).not.toBe(g100?.key);
    expect(kg1?.key).not.toBe(l1?.key);
  });

  it('normalizes equivalent weight and volume units', () => {
    expect(normalizePackageSize('1000 g', 'g')?.key).toBe(normalizePackageSize('1 kg', 'kg')?.key);
    expect(normalizePackageSize('0.5 kg', 'kg')?.key).toBe(normalizePackageSize('500 g', 'g')?.key);
    expect(normalizePackageSize('1000 ml', 'ml')?.key).toBe(normalizePackageSize('1 litre', 'litre')?.key);
  });
});

describe('advanced product filtering', () => {
  it('filters by category (Oil only)', () => {
    const res = filterProducts(PRODUCTS, { ...DEFAULT_PRODUCT_FILTERS, categoryId: 'cat-oil' });
    expect(res.every((p) => p.category_id === 'cat-oil')).toBe(true);
    expect(res).toHaveLength(6);
  });

  it('filters by subcategory', () => {
    const res = filterProducts(PRODUCTS, { ...DEFAULT_PRODUCT_FILTERS, categoryId: 'cat-oil', subcategoryId: 'sub-hair' });
    expect(res.map((p) => p.name)).toEqual(['Parachute Oil']);
  });

  it('filters by exact package size 100 ml without mixing 100 g or matching stock=100', () => {
    const res = filterProducts(PRODUCTS, { ...DEFAULT_PRODUCT_FILTERS, sizeKey: 'volume:100' });
    expect(res.map((p) => p.name)).toEqual(['MSR Oil', 'RMS Oil', 'Parachute Oil', 'Gold Winner Oil']);
  });

  it('filters by 500 g, 1 kg, and 10 kg accurately', () => {
    expect(filterProducts(PRODUCTS, { ...DEFAULT_PRODUCT_FILTERS, sizeKey: 'weight:500' }).map((p) => p.name)).toEqual(['Chilli Powder']);
    expect(filterProducts(PRODUCTS, { ...DEFAULT_PRODUCT_FILTERS, sizeKey: 'weight:1000' }).map((p) => p.name)).toEqual(['India Gate Classic']);
    expect(filterProducts(PRODUCTS, { ...DEFAULT_PRODUCT_FILTERS, sizeKey: 'weight:10000' }).map((p) => p.name)).toEqual(['India Gate Feast']);
  });

  it('filters by brand (India Gate)', () => {
    const res = filterProducts(PRODUCTS, { ...DEFAULT_PRODUCT_FILTERS, brand: 'India Gate' });
    expect(res).toHaveLength(2);
    expect(res.every((p) => p.brand === 'India Gate')).toBe(true);
  });

  it('combines category + subcategory + package size + brand with AND logic', () => {
    const res = filterProducts(PRODUCTS, {
      query: '',
      categoryId: 'cat-oil',
      subcategoryId: 'sub-cooking',
      sizeKey: 'volume:100',
      brand: 'Gold Winner',
    });
    expect(res.map((p) => p.name)).toEqual(['Gold Winner Oil']);
  });

  it('populates dynamic filter options scoped to selected category', () => {
    const oilOptions = getDynamicFilterOptions(PRODUCTS, SUBCATEGORIES, 'cat-oil');
    expect(oilOptions.subcategories.map((s) => s.name)).toEqual(['Cooking Oil', 'Hair Oil']);
    expect(oilOptions.brands).toEqual(['Gold Winner', 'Local', 'MSR', 'Parachute', 'RMS']);
    expect(oilOptions.sizes.map((s) => s.label)).toEqual(['100 ml', '500 ml', '1 litre']);
  });
});
