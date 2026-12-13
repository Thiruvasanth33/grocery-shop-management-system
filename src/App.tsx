import { useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ShopDataProvider } from './contexts/ShopDataContext';
import { ToastProvider, useToast } from './contexts/ToastContext';
import { AppLayout, type NavTab } from './layouts/AppLayout';
import { AuthPage } from './pages/AuthPage';
import { ShopOnboardingPage } from './pages/ShopOnboardingPage';
import { HomePage } from './pages/HomePage';
import { ProductsPage } from './pages/ProductsPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { FavouritesPage } from './pages/FavouritesPage';
import { BillsPage, type CartItem } from './pages/BillsPage';
import { SearchPage } from './pages/SearchPage';
import { SettingsPage } from './pages/SettingsPage';
import type { Product } from './types/database';

function AppShell() {
  const { user, activeShop, loading } = useAuth();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [cart, setCart] = useState<CartItem[]>([]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Connecting to FreshLedger...
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  if (!activeShop) {
    return <ShopOnboardingPage />;
  }

  const handleAddToBill = (product: Product) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { product, quantity: 1 }];
    });
    showToast(`Added "${product.name}" to current bill.`, 'success');
    setActiveTab('bills');
  };

  return (
    <AppLayout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      cartCount={cart.length}
    >
      {activeTab === 'home' && <HomePage onNavigate={(t) => setActiveTab(t as NavTab)} />}
      {activeTab === 'products' && <ProductsPage />}
      {activeTab === 'categories' && <CategoriesPage />}
      {activeTab === 'favourites' && <FavouritesPage onAddToBill={handleAddToBill} />}
      {activeTab === 'bills' && <BillsPage cart={cart} setCart={setCart} />}
      {activeTab === 'search' && (
        <SearchPage
          onAddToBill={handleAddToBill}
          onNavigate={(t) => setActiveTab(t as NavTab)}
        />
      )}
      {activeTab === 'settings' && <SettingsPage />}
    </AppLayout>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <ShopDataProvider>
          <AppShell />
        </ShopDataProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
