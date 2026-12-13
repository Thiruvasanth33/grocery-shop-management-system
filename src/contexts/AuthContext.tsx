import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../integrations/supabase/client';
import type { Profile, Shop, ShopMembership, ShopSettings } from '../types/database';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  memberships: ShopMembership[];
  activeMembership: ShopMembership | null;
  activeShop: Shop | null;
  shopSettings: ShopSettings | null;
  isOwner: boolean;
  loading: boolean;
  schemaError: string | null;
  selectShop: (shopId: string) => void;
  refreshShops: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
  createShop: (input: {
    name: string;
    address?: string;
    phone?: string;
    gst_number?: string;
    currency_symbol?: string;
  }) => Promise<{ shop: Shop | null; error: string | null }>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const ACTIVE_SHOP_STORAGE_KEY = 'freshledger_active_shop_id';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [memberships, setMemberships] = useState<ShopMembership[]>([]);
  const [activeShopId, setActiveShopId] = useState<string | null>(() =>
    localStorage.getItem(ACTIVE_SHOP_STORAGE_KEY)
  );
  const [shopSettings, setShopSettings] = useState<ShopSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [schemaError, setSchemaError] = useState<string | null>(null);

  const loadUserContext = useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setProfile(null);
      setMemberships([]);
      setShopSettings(null);
      setSchemaError(null);
      setLoading(false);
      return;
    }

    try {
      setSchemaError(null);
      // Automatically accept any pending shop invitations matching the authenticated user's email
      try {
        await supabase.rpc('accept_my_pending_invitations');
      } catch {
        // Ignore if migration 004 has not been applied yet
      }

      const { data: profileData, error: profileErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', currentUser.id)
        .maybeSingle();

      if (profileErr) {
        if (profileErr.message.includes('relation') || profileErr.code === '42P01') {
          setSchemaError(
            'Database tables are not initialized yet. Please run the SQL migrations in supabase/migrations/ inside your Supabase SQL Editor.'
          );
        }
      } else if (profileData) {
        setProfile(profileData as Profile);
      }

      const { data: memberData, error: memberErr } = await supabase
        .from('shop_memberships')
        .select('*, shop:shops(*)')
        .eq('user_id', currentUser.id)
        .eq('is_active', true)
        .order('created_at', { ascending: true });

      if (memberErr) {
        if (memberErr.message.includes('relation') || memberErr.code === '42P01') {
          setSchemaError(
            'Database tables are not initialized yet. Please run the SQL migrations in supabase/migrations/ inside your Supabase SQL Editor.'
          );
        }
        setMemberships([]);
      } else {
        const list = (memberData ?? []) as ShopMembership[];
        setMemberships(list);
        setActiveShopId((prev) => {
          if (prev && list.some((m) => m.shop_id === prev)) return prev;
          const first = list[0]?.shop_id ?? null;
          if (first) localStorage.setItem(ACTIVE_SHOP_STORAGE_KEY, first);
          return first;
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      loadUserContext(data.session?.user ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      loadUserContext(nextSession?.user ?? null);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadUserContext]);

  const activeMembership =
    memberships.find((m) => m.shop_id === activeShopId) ?? memberships[0] ?? null;
  const activeShop = activeMembership?.shop ?? null;
  const isOwner = activeMembership?.role === 'owner';

  const refreshSettings = useCallback(async () => {
    if (!activeShop?.id) {
      setShopSettings(null);
      return;
    }
    const { data } = await supabase
      .from('shop_settings')
      .select('*')
      .eq('shop_id', activeShop.id)
      .maybeSingle();
    if (data) setShopSettings(data as ShopSettings);
  }, [activeShop?.id]);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  const selectShop = useCallback((shopId: string) => {
    setActiveShopId(shopId);
    localStorage.setItem(ACTIVE_SHOP_STORAGE_KEY, shopId);
  }, []);

  const refreshShops = useCallback(async () => {
    await loadUserContext(user);
  }, [loadUserContext, user]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: window.location.origin,
      },
    });
    return { error: error?.message ?? null };
  };

  const signOut = async () => {
    localStorage.removeItem(ACTIVE_SHOP_STORAGE_KEY);
    await supabase.auth.signOut();
  };

  const resetPassword = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    return { error: error?.message ?? null };
  };

  const createShop = async (input: {
    name: string;
    address?: string;
    phone?: string;
    gst_number?: string;
    currency_symbol?: string;
  }) => {
    const { data, error } = await supabase.rpc('create_shop_with_owner', {
      p_name: input.name,
      p_address: input.address ?? '',
      p_phone: input.phone ?? '',
      p_gst_number: input.gst_number ?? '',
      p_currency_symbol: input.currency_symbol ?? '₹',
    });

    if (error) {
      return { shop: null, error: error.message };
    }

    const created = data as Shop;
    localStorage.setItem(ACTIVE_SHOP_STORAGE_KEY, created.id);
    setActiveShopId(created.id);
    await loadUserContext(user);
    return { shop: created, error: null };
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        memberships,
        activeMembership,
        activeShop,
        shopSettings,
        isOwner,
        loading,
        schemaError,
        selectShop,
        refreshShops,
        refreshSettings,
        signIn,
        signUp,
        signOut,
        resetPassword,
        createShop,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
