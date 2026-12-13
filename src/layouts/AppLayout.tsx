import React from 'react';
import {
  Home,
  Package,
  Tags,
  Star,
  Receipt,
  Search,
  Settings,
  LogOut,
  Wifi,
  WifiOff,
  ShoppingBag,
  Radio,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useShopData } from '../contexts/ShopDataContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export type NavTab =
  | 'home'
  | 'products'
  | 'categories'
  | 'favourites'
  | 'bills'
  | 'search'
  | 'settings';

interface AppLayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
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
  { id: 'search', label: 'Search', icon: Search },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AppLayout({ activeTab, onSelectTab, cartCount, children }: AppLayoutProps) {
  const { memberships, activeShop, selectShop, isOwner, profile, signOut } = useAuth();
  const { realtimeConnected } = useShopData();
  const isOnline = useOnlineStatus();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200 z-30">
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

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white shrink-0">
            <ShoppingBag className="h-4 w-4" />
          </div>
          <select
            value={activeShop?.id ?? ''}
            onChange={(e) => selectShop(e.target.value)}
            aria-label="Select shop"
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-800 max-w-[160px] truncate"
          >
            {memberships.map((m) => (
              <option key={m.shop_id} value={m.shop_id}>
                {m.shop?.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          {!isOnline && (
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700">
              Offline
            </span>
          )}
          <button
            type="button"
            onClick={signOut}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Sign Out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-64 pb-20 md:pb-8">
        <div className="max-w-7xl mx-auto p-4 sm:p-6">{children}</div>
      </main>

      {/* Mobile Bottom Nav (7 items scrollable) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 flex overflow-x-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex-1 min-w-[64px] flex flex-col items-center justify-center py-2 text-[10px] font-medium ${
                active ? 'text-emerald-600' : 'text-slate-500'
              }`}
            >
              <Icon className="h-4 w-4 mb-0.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
