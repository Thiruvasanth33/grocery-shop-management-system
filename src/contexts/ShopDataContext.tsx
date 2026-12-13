import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../integrations/supabase/client';
import { useAuth } from './AuthContext';
import type { Category, Customer, Favourite, Product, Subcategory } from '../types/database';

interface ShopDataContextValue {
  categories: Category[];
  subcategories: Subcategory[];
  products: Product[];
  favourites: Favourite[];
  favouriteIds: Set<string>;
  customers: Customer[];
  loading: boolean;
  realtimeConnected: boolean;
  lastBillEventAt: number;
  refreshAll: () => Promise<void>;
  toggleFavourite: (productId: string) => Promise<void>;
}

const ShopDataContext = createContext<ShopDataContextValue | undefined>(undefined);

export function ShopDataProvider({ children }: { children: React.ReactNode }) {
  const { activeShop, user, isOwner } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [favourites, setFavourites] = useState<Favourite[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(false);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [lastBillEventAt, setLastBillEventAt] = useState(0);

  const shopId = activeShop?.id ?? null;

  const refreshAll = useCallback(async () => {
    if (!shopId || !user) {
      setCategories([]);
      setSubcategories([]);
      setProducts([]);
      setFavourites([]);
      setCustomers([]);
      return;
    }

    setLoading(true);
    try {
      const [catRes, subRes, prodRes, favRes, custRes, costRes] = await Promise.all([
        supabase.from('categories').select('*').eq('shop_id', shopId).order('name'),
        supabase.from('subcategories').select('*').eq('shop_id', shopId).order('name'),
        supabase.from('products').select('*').eq('shop_id', shopId).order('name'),
        supabase
          .from('favourites')
          .select('*')
          .eq('shop_id', shopId)
          .eq('user_id', user.id),
        supabase.from('customers').select('*').eq('shop_id', shopId).order('name'),
        isOwner
          ? supabase.from('product_costs').select('product_id, purchase_price').eq('shop_id', shopId)
          : Promise.resolve({ data: [], error: null }),
      ]);

      const cats = (catRes.data ?? []) as Category[];
      const subs = (subRes.data ?? []) as Subcategory[];
      const catMap = new Map(cats.map((c) => [c.id, c]));
      const subMap = new Map(subs.map((s) => [s.id, s]));
      const costMap = new Map(
        ((costRes.data ?? []) as Array<{ product_id: string; purchase_price: number }>).map((c) => [
          c.product_id,
          Number(c.purchase_price),
        ])
      );

      const enrichedProducts = ((prodRes.data ?? []) as Product[]).map((p) => ({
        ...p,
        selling_price: Number(p.selling_price),
        available_stock: Number(p.available_stock),
        low_stock_threshold: Number(p.low_stock_threshold),
        category: catMap.get(p.category_id),
        subcategory: p.subcategory_id ? subMap.get(p.subcategory_id) ?? null : null,
        purchase_price: isOwner ? costMap.get(p.id) ?? 0 : undefined,
      }));

      setCategories(cats);
      setSubcategories(subs);
      setProducts(enrichedProducts);
      setFavourites((favRes.data ?? []) as Favourite[]);
      setCustomers((custRes.data ?? []) as Customer[]);
    } finally {
      setLoading(false);
    }
  }, [shopId, user, isOwner]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!shopId || !user) {
      setRealtimeConnected(false);
      return;
    }

    const channel = supabase
      .channel(`shop-realtime-${shopId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products', filter: `shop_id=eq.${shopId}` },
        () => {
          refreshAll();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'categories', filter: `shop_id=eq.${shopId}` },
        () => {
          refreshAll();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'subcategories', filter: `shop_id=eq.${shopId}` },
        () => {
          refreshAll();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'favourites', filter: `shop_id=eq.${shopId}` },
        () => {
          refreshAll();
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'bills', filter: `shop_id=eq.${shopId}` },
        () => {
          setLastBillEventAt(Date.now());
          refreshAll();
        }
      )
      .subscribe((status) => {
        setRealtimeConnected(status === 'SUBSCRIBED');
      });

    return () => {
      supabase.removeChannel(channel);
      setRealtimeConnected(false);
    };
  }, [shopId, user, refreshAll]);

  const favouriteIds = new Set(favourites.map((f) => f.product_id));

  const toggleFavourite = async (productId: string) => {
    if (!shopId || !user) return;
    if (favouriteIds.has(productId)) {
      await supabase
        .from('favourites')
        .delete()
        .eq('shop_id', shopId)
        .eq('user_id', user.id)
        .eq('product_id', productId);
    } else {
      await supabase.from('favourites').insert({
        shop_id: shopId,
        user_id: user.id,
        product_id: productId,
      });
    }
    await refreshAll();
  };

  return (
    <ShopDataContext.Provider
      value={{
        categories,
        subcategories,
        products,
        favourites,
        favouriteIds,
        customers,
        loading,
        realtimeConnected,
        lastBillEventAt,
        refreshAll,
        toggleFavourite,
      }}
    >
      {children}
    </ShopDataContext.Provider>
  );
}

export function useShopData() {
  const ctx = useContext(ShopDataContext);
  if (!ctx) throw new Error('useShopData must be used within ShopDataProvider');
  return ctx;
}
