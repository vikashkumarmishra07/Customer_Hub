'use client';

import React from 'react';
import Link from 'next/link';
import { Trash2, Star, GitCompare, ShoppingBag } from 'lucide-react';
import { useStoreExtras } from '@/hooks/useStoreExtras';
import { useCart } from '@/hooks/useCart';
import { useAuth } from '@/hooks/useAuth';
import { formatINR } from '@/services/api';

export default function ComparePage() {
  const { compareProducts, toggleCompare, clearCompare, showToast } = useStoreExtras();
  const { addItem } = useCart();
  const { user } = useAuth();

  const allSpecKeys = Array.from(
    new Set(compareProducts.flatMap((p) => Object.keys(p.specifications || {})))
  );

  const handleAdd = async (productId: string, name: string) => {
    if (!user) {
      showToast('Please sign in to add items to cart', 'info');
      return;
    }
    try {
      await addItem(productId, 1);
      showToast(`Added "${name}" to cart`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add item', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">
            Side-by-Side Specs
          </p>
          <h1 className="text-3xl font-extrabold text-slate-900 mt-1">Product Comparison</h1>
        </div>
        {compareProducts.length > 0 && (
          <button
            type="button"
            onClick={clearCompare}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear All
          </button>
        )}
      </div>

      {compareProducts.length === 0 ? (
        <div className="mt-12 rounded-3xl border border-slate-200 bg-slate-50 p-14 text-center space-y-4">
          <GitCompare className="h-10 w-10 text-slate-400 mx-auto" />
          <h2 className="text-xl font-bold text-slate-900">Your comparison tray is empty</h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Click the compare icon on any product card to compare specifications, pricing, and
            ratings side by side.
          </p>
          <Link
            href="/products"
            className="inline-block rounded-full bg-indigo-600 px-6 py-3 text-sm font-bold text-white"
          >
            Browse Products
          </Link>
        </div>
      ) : (
        <div className="mt-8 overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full min-w-[680px] text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="p-4 text-xs font-bold uppercase text-slate-500 w-44">Feature</th>
                {compareProducts.map((p) => (
                  <th key={p.id} className="p-4 align-top min-w-[220px]">
                    <div className="space-y-3">
                      <img
                        src={p.images[0]}
                        alt={p.name}
                        className="h-36 w-full object-cover rounded-xl bg-slate-100"
                      />
                      <Link
                        href={`/products/${p.slug}`}
                        className="block text-sm font-bold text-slate-900 hover:text-indigo-600"
                      >
                        {p.name}
                      </Link>
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => handleAdd(p.id, p.name)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-600"
                        >
                          <ShoppingBag className="h-3.5 w-3.5" /> Add
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleCompare(p)}
                          className="text-xs font-semibold text-rose-600 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              <tr>
                <td className="p-4 font-semibold text-slate-500 bg-slate-50/50">Price</td>
                {compareProducts.map((p) => (
                  <td key={p.id} className="p-4 font-extrabold text-slate-900">
                    {formatINR(p.discountPrice ?? p.price)}
                    {p.discountPrice && (
                      <span className="ml-2 text-xs text-slate-400 line-through font-normal">
                        {formatINR(p.price)}
                      </span>
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-slate-500 bg-slate-50/50">Rating</td>
                {compareProducts.map((p) => (
                  <td key={p.id} className="p-4">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                      {p.averageRating > 0 ? p.averageRating.toFixed(1) : 'New'} ({p.reviewCount})
                    </span>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-slate-500 bg-slate-50/50">Availability</td>
                {compareProducts.map((p) => (
                  <td key={p.id} className="p-4">
                    {(p.inventory?.quantity ?? 0) > 0
                      ? `${p.inventory?.quantity} in stock`
                      : 'Out of stock'}
                  </td>
                ))}
              </tr>
              {allSpecKeys.map((spec) => (
                <tr key={spec}>
                  <td className="p-4 font-semibold text-slate-500 bg-slate-50/50">{spec}</td>
                  {compareProducts.map((p) => (
                    <td key={p.id} className="p-4 text-slate-700">
                      {p.specifications?.[spec] ? String(p.specifications[spec]) : '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
