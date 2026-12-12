'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '@/services/api';
import { Product } from '@/types';
import { useAuth } from './useAuth';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface StoreExtrasContextValue {
  wishlistIds: Set<string>;
  toggleWishlist: (productId: string) => Promise<void>;
  compareProducts: Product[];
  toggleCompare: (product: Product) => void;
  clearCompare: () => void;
  recentProducts: Product[];
  recordRecentlyViewed: (product: Product) => void;
  toasts: ToastMessage[];
  showToast: (text: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
}

const StoreExtrasContext = createContext<StoreExtrasContextValue | undefined>(undefined);

export function StoreExtrasProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());
  const [compareProducts, setCompareProducts] = useState<Product[]>([]);
  const [recentProducts, setRecentProducts] = useState<Product[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((text: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    try {
      const savedCompare = localStorage.getItem('ch_compare');
      if (savedCompare) setCompareProducts(JSON.parse(savedCompare));
      const savedRecent = localStorage.getItem('ch_recent');
      if (savedRecent) setRecentProducts(JSON.parse(savedRecent));
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setWishlistIds(new Set());
      return;
    }
    apiRequest<{ items: Array<{ productId: string }> }>('/wishlist')
      .then((data) => {
        setWishlistIds(new Set(data.items.map((i) => i.productId)));
      })
      .catch(() => undefined);
  }, [user]);

  const toggleWishlist = async (productId: string) => {
    if (!user) {
      showToast('Please sign in to save items to your wishlist', 'info');
      return;
    }
    if (wishlistIds.has(productId)) {
      await apiRequest(`/wishlist/${productId}`, { method: 'DELETE' });
      setWishlistIds((prev) => {
        const next = new Set(prev);
        next.delete(productId);
        return next;
      });
      showToast('Removed from wishlist', 'info');
    } else {
      await apiRequest('/wishlist', {
        method: 'POST',
        body: JSON.stringify({ productId }),
      });
      setWishlistIds((prev) => new Set(prev).add(productId));
      showToast('Saved to wishlist');
    }
  };

  const toggleCompare = (product: Product) => {
    setCompareProducts((prev) => {
      const exists = prev.some((p) => p.id === product.id);
      let next: Product[];
      if (exists) {
        next = prev.filter((p) => p.id !== product.id);
        showToast('Removed from comparison', 'info');
      } else {
        if (prev.length >= 4) {
          showToast('You can compare up to 4 products at a time', 'info');
          return prev;
        }
        next = [...prev, product];
        showToast(`Added "${product.name}" to comparison`);
      }
      localStorage.setItem('ch_compare', JSON.stringify(next));
      return next;
    });
  };

  const clearCompare = () => {
    setCompareProducts([]);
    localStorage.removeItem('ch_compare');
  };

  const recordRecentlyViewed = useCallback((product: Product) => {
    setRecentProducts((prev) => {
      const next = [product, ...prev.filter((p) => p.id !== product.id)].slice(0, 6);
      try {
        localStorage.setItem('ch_recent', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  return (
    <StoreExtrasContext.Provider
      value={{
        wishlistIds,
        toggleWishlist,
        compareProducts,
        toggleCompare,
        clearCompare,
        recentProducts,
        recordRecentlyViewed,
        toasts,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </StoreExtrasContext.Provider>
  );
}

export function useStoreExtras() {
  const ctx = useContext(StoreExtrasContext);
  if (!ctx) throw new Error('useStoreExtras must be used inside StoreExtrasProvider');
  return ctx;
}
