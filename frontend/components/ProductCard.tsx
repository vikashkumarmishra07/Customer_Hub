'use client';

import React, { memo, useCallback, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Heart, ShoppingBag, Star, GitCompare } from 'lucide-react';
import { Product } from '@/types';
import { formatINR } from '@/services/api';
import { useAuth } from '@/hooks/useAuth';
import { useCart } from '@/hooks/useCart';
import { useStoreExtras } from '@/hooks/useStoreExtras';

export const ProductCard = memo(function ProductCard({ product }: { product: Product }) {
  const router = useRouter();
  const { user } = useAuth();
  const { addItem } = useCart();
  const { wishlistIds, toggleWishlist, compareProducts, toggleCompare, showToast } =
    useStoreExtras();
  const [adding, setAdding] = useState(false);

  const regularPrice = Number(product.price);
  const salePrice = product.discountPrice ? Number(product.discountPrice) : null;
  const effectivePrice = salePrice ?? regularPrice;
  const discountPct =
    salePrice && salePrice < regularPrice
      ? Math.round(((regularPrice - salePrice) / regularPrice) * 100)
      : 0;

  const stockQty = product.inventory?.quantity ?? 0;
  const isLowStock =
    stockQty > 0 && stockQty <= (product.inventory?.lowStockThreshold ?? 10);
  const isWishlisted = wishlistIds.has(product.id);
  const isCompared = compareProducts.some((p) => p.id === product.id);

  const handleQuickAdd = useCallback(
    async (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!user) {
        showToast('Please sign in to add items to your cart', 'info');
        router.push('/login');
        return;
      }
      setAdding(true);
      try {
        await addItem(product.id, 1);
        showToast(`Added "${product.name}" to cart`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not add item', 'error');
      } finally {
        setAdding(false);
      }
    },
    [user, addItem, product.id, product.name, router, showToast]
  );

  const imgSrc = product.images[0] || '';
  const isDataUrl = imgSrc.startsWith('data:');

  return (
    <div className="group relative flex flex-col rounded-2xl border border-slate-200/90 bg-white overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-900/5">
      {/* Fixed aspect container prevents CLS */}
      <Link
        href={`/products/${product.slug}`}
        className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden block"
      >
        {isDataUrl ? (
          <img
            src={imgSrc}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <Image
            src={imgSrc}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            loading="lazy"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
          />
        )}

        {/* Top Badges */}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 z-10">
          {discountPct > 0 && (
            <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
              -{discountPct}%
            </span>
          )}
          {product.isBestSeller && (
            <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-bold text-slate-950 shadow-sm">
              Best Seller
            </span>
          )}
          {stockQty === 0 ? (
            <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
              Out of Stock
            </span>
          ) : isLowStock ? (
            <span className="rounded-full bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 text-[11px] font-semibold">
              Only {stockQty} left
            </span>
          ) : null}
        </div>

        {/* Quick Floating Actions */}
        <div className="absolute top-3 right-3 flex flex-col gap-1.5 z-10">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleWishlist(product.id);
            }}
            aria-label="Toggle wishlist"
            className={`p-2 rounded-full backdrop-blur-md transition-colors shadow-sm ${
              isWishlisted
                ? 'bg-rose-500 text-white'
                : 'bg-white/90 text-slate-600 hover:text-rose-500'
            }`}
          >
            <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleCompare(product);
            }}
            aria-label="Compare product"
            className={`p-2 rounded-full backdrop-blur-md transition-colors shadow-sm ${
              isCompared
                ? 'bg-amber-500 text-white'
                : 'bg-white/90 text-slate-600 hover:text-indigo-600'
            }`}
          >
            <GitCompare className="h-4 w-4" />
          </button>
        </div>
      </Link>

      {/* Details */}
      <div className="flex flex-col flex-1 p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1">
          <span className="font-medium text-indigo-600">{product.category?.name}</span>
          <div className="flex items-center gap-1">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span className="font-semibold text-slate-700">
              {product.averageRating > 0 ? product.averageRating.toFixed(1) : 'New'}
            </span>
            {product.reviewCount > 0 && <span>({product.reviewCount})</span>}
          </div>
        </div>

        <Link
          href={`/products/${product.slug}`}
          className="text-base font-bold text-slate-900 line-clamp-1 hover:text-indigo-600 transition-colors"
        >
          {product.name}
        </Link>

        <p className="text-xs text-slate-500 line-clamp-2 mt-1 flex-1">{product.description}</p>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-extrabold text-slate-900">
              {formatINR(effectivePrice)}
            </span>
            {salePrice && salePrice < regularPrice && (
              <span className="text-xs text-slate-400 line-through">
                {formatINR(regularPrice)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={stockQty === 0 || adding}
            onClick={handleQuickAdd}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            {adding ? 'Adding...' : 'Add'}
          </button>
        </div>
      </div>
    </div>
  );
});
