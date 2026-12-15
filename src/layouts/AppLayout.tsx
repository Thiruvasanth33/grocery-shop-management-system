import React from 'react';
import {
  Home,
  Package,
  Tags,
  Star,
  Receipt,
  LogOut,
  Wifi,
  WifiOff,
  ShoppingBag,
  Radio,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useShopData } from '../contexts/ShopDataContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { Product } from '../types/database';
import { TopBarSearch } from '../components/TopBarSearch';

export type NavTab =
  | 'home'
  | 'products'
  | 'categories'
  | 'favourites'
  | 'bills'
  | 'settings';

interface AppLayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onAddToBill: (product: Product) => void;
  cartCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'categories', label: 'Categories', icon: Tags },
  { id: 'favourites', label: 'Favourites', icon: Star },
  { id: 'bills', label: 'Bills', icon: Receipt },
];

export function AppLayout({
  activeTab,
  onSelectTab,
  onAddToBill,
  cartCount,
  children,
}: AppLayoutProps) {
  const { memberships, activeShop, selectShop, isOwner, profile, signOut } = useAuth();
  const { realtimeConnected } = useShopData();
  const isOnline = useOnlineStatus();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Desktop Sidebar (Home, Products, Categories, Favourites, Bills) */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200 z-40">
        <div className="p-5 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-slate-900 truncate">FreshLedger</div>
              <div className="text-[11px] text-slate-500">
                {isOwner ? 'Owner Access' : 'Worker Access'}
              </div>
            </div>
          </div>

          {memberships.length > 0 && (
            <div className="mt-4">
              <select
                value={activeShop?.id ?? ''}
                onChange={(e) => selectShop(e.target.value)}
                aria-label="Select shop"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
              >
                {memberships.map((m) => (
                  <option key={m.shop_id} value={m.shop_id}>
                    {m.shop?.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.id === 'bills' && cartCount > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      active ? 'bg-white text-emerald-700' : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {cartCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-3 text-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="flex items-center gap-1.5">
              {isOnline ? (
                <Wifi className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-red-600" />
              )}
              {isOnline ? 'Online' : 'Offline'}
            </span>
            <span className="flex items-center gap-1">
              <Radio
                className={`h-3.5 w-3.5 ${
                  realtimeConnected ? 'text-emerald-600' : 'text-slate-400'
                }`}
              />
              {realtimeConnected ? 'Live Sync' : 'Connecting'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="truncate font-medium text-slate-700">
              {profile?.full_name || profile?.email}
            </span>
            <button
              type="button"
              onClick={signOut}
              title="Sign Out"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area with Persistent Top Search & Settings Bar */}
      <div className="flex-1 md:pl-64 flex flex-col min-w-0">
        <TopBarSearch
          isSettingsActive={activeTab === 'settings'}
          onOpenSettings={() => onSelectTab('settings')}
          onAddToBill={onAddToBill}
          onNavigateToBills={() => onSelectTab('bills')}
        />

        <main className="flex-1 pb-20 md:pb-8">
          <div className="max-w-7xl mx-auto p-4 sm:p-6">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Nav (5 main items: Home, Products, Categories, Favourites, Bills) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 flex">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex-1 flex flex-col items-center justify-center py-2 text-[10px] font-medium relative ${
                active ? 'text-emerald-600' : 'text-slate-500'
              }`}
            >
              <Icon className="h-4 w-4 mb-0.5" />
              <span>{item.label}</span>
              {item.id === 'bills' && cartCount > 0 && (
                <span className="absolute top-1 right-3 rounded-full bg-emerald-600 px-1.5 text-[9px] font-bold text-white">
                  {cartCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
