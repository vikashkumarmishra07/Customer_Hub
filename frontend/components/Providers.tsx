'use client';

import React from 'react';
import { AuthProvider } from '@/hooks/useAuth';
import { CartProvider } from '@/hooks/useCart';
import { StoreExtrasProvider } from '@/hooks/useStoreExtras';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <CartProvider>
        <StoreExtrasProvider>{children}</StoreExtrasProvider>
      </CartProvider>
    </AuthProvider>
  );
}
