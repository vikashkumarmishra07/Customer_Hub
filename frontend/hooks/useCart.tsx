'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '@/services/api';
import { CartResponse } from '@/types';
import { useAuth } from './useAuth';

interface CartContextValue {
  cart: CartResponse | null;
  loading: boolean;
  refreshCart: () => Promise<void>;
  addItem: (productId: string, quantity?: number) => Promise<void>;
  updateQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
  clearCart: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [cart, setCart] = useState<CartResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const refreshCart = useCallback(async () => {
    if (!user) {
      setCart(null);
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest<CartResponse>('/cart');
      setCart(data);
    } catch {
      setCart(null);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  const addItem = useCallback(async (productId: string, quantity = 1) => {
    const data = await apiRequest<CartResponse>('/cart', {
      method: 'POST',
      body: JSON.stringify({ productId, quantity }),
    });
    setCart(data);
  }, []);

  const updateQuantity = useCallback(async (itemId: string, quantity: number) => {
    const data = await apiRequest<CartResponse>(`/cart/${itemId}`, {
      method: 'PUT',
      body: JSON.stringify({ quantity }),
    });
    setCart(data);
  }, []);

  const removeItem = useCallback(async (itemId: string) => {
    const data = await apiRequest<CartResponse>(`/cart/${itemId}`, {
      method: 'DELETE',
    });
    setCart(data);
  }, []);

  const clearCart = useCallback(async () => {
    const data = await apiRequest<CartResponse>('/cart', { method: 'DELETE' });
    setCart(data);
  }, []);

  const value = useMemo(
    () => ({ cart, loading, refreshCart, addItem, updateQuantity, removeItem, clearCart }),
    [cart, loading, refreshCart, addItem, updateQuantity, removeItem, clearCart]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
