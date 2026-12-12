'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  Sparkles,
  Tag,
  Star,
  Copy,
  Check,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { apiRequest } from '@/services/api';
import { Category, Product } from '@/types';
import { ProductCard } from '@/components/ProductCard';
import { ProductCardSkeleton } from '@/components/LoadingSkeleton';
import { useStoreExtras } from '@/hooks/useStoreExtras';
import { useAuth } from '@/hooks/useAuth';

interface PublicReview {
  id: string;
  rating: number;
  title?: string | null;
  comment: string;
  isVerifiedPurchase: boolean;
  user: { name: string };
  product: { name: string; slug: string };
}

export default function HomePage() {
  const { user } = useAuth();
  const { showToast, recentProducts } = useStoreExtras();

  const [featured, setFeatured] = useState<Product[]>([]);
  const [bestSellers, setBestSellers] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [recommendations, setRecommendations] = useState<Product[]>([]);
  const [recentReviews, setRecentReviews] = useState<PublicReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadHome() {
      setLoading(true);
      setError(null);
      try {
        const [featRes, bestRes, catRes, recRes, revRes] = await Promise.all([
          apiRequest<{ products: Product[] }>('/products?featured=true&limit=4'),
          apiRequest<{ products: Product[] }>('/products?bestSeller=true&limit=4&sort=bestselling'),
          apiRequest<{ categories: Category[] }>('/categories'),
          apiRequest<{ products: Product[] }>('/products/recommendations?limit=4'),
          apiRequest<{ reviews: PublicReview[] }>('/reviews/recent'),
        ]);
        if (!active) return;
        setFeatured(featRes.products);
        setBestSellers(bestRes.products);
        setCategories(catRes.categories);
        setRecommendations(recRes.products);
        setRecentReviews(revRes.reviews);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load store catalog');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadHome();
    return () => {
      active = false;
    };
  }, [user]);

  const copyCoupon = () => {
    navigator.clipboard?.writeText('WELCOME15');
    setCopiedCode(true);
    showToast('Coupon WELCOME15 copied to clipboard!');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div className="bg-white">
      {/* Hero Banner */}
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-50 via-white to-indigo-50/70 border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-6 animate-fade-up">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-bold text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                DIRECT-TO-CONSUMER • NO MARKETPLACE MARKUPS
              </div>
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.08]">
                Crafted objects for <span className="text-indigo-600">modern living.</span>
              </h1>
              <p className="text-base sm:text-lg text-slate-600 max-w-xl leading-relaxed">
                ConsumerHub designs and ships studio-grade audio, everyday carry, home objects, and
                clean personal care directly from our makers to your doorstep.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link
                  href="/products"
                  className="inline-flex items-center gap-2 rounded-full bg-indigo-600 px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-700 transition-all"
                >
                  Explore Collection
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/products?sort=bestselling"
                  className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-7 py-3.5 text-sm font-bold text-slate-800 hover:border-slate-900 transition-all"
                >
                  Shop Best Sellers
                </Link>
              </div>
              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-slate-200/80 max-w-md">
                <div>
                  <p className="text-2xl font-extrabold text-slate-900">0%</p>
                  <p className="text-xs text-slate-500 font-medium">Middleman Markup</p>
                </div>
                <div>
                  <p className="text-2xl font-extrabold text-slate-900">100%</p>
                  <p className="text-xs text-slate-500 font-medium">Direct Warranty</p>
                </div>
                <div>
                  <p className="text-2xl font-extrabold text-slate-900">24h</p>
                  <p className="text-xs text-slate-500 font-medium">Fast Dispatch</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl shadow-indigo-950/10 border border-slate-200/60 aspect-[4/3] bg-slate-100">
                <Image
                  src="https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=75"
                  alt="ConsumerHub Flagship Studio Gear"
                  fill
                  priority
                  quality={75}
                  fetchPriority="high"
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between text-white">
                  <div>
                    <span className="inline-block rounded-full bg-amber-400 text-slate-950 text-[11px] font-extrabold px-2.5 py-0.5 mb-1.5">
                      FLAGSHIP DROP
                    </span>
                    <h3 className="text-xl font-bold">Aether Studio ANC Series</h3>
                    <p className="text-xs text-slate-200">Beryllium 40mm drivers • Direct at ₹9,499</p>
                  </div>
                  <Link
                    href="/products/aether-studio-anc-headphones"
                    className="rounded-full bg-white text-slate-900 px-4 py-2 text-xs font-bold hover:bg-indigo-50 transition-colors shrink-0"
                  >
                    View Drop
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 font-medium">
            {error} — Make sure the backend API is running and seeded.
          </div>
        </div>
      )}

      {/* Product Categories */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex items-end justify-between mb-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">
              Curated Departments
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
              Shop by Category
            </h2>
          </div>
          <Link
            href="/products"
            className="text-sm font-bold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
          >
            View all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/products?category=${cat.slug}`}
              className="group relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/5] flex flex-col justify-end p-4 hover:shadow-lg transition-all"
            >
              {cat.image && (
                <Image
                  src={cat.image}
                  alt={cat.name}
                  fill
                  loading="lazy"
                  sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
              <div className="relative z-10 text-white">
                <h3 className="text-base font-bold">{cat.name}</h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  {cat._count?.products ?? 0} Essentials
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Products */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-end justify-between mb-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">
              Studio Picks
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
              Featured Products
            </h2>
          </div>
          <Link
            href="/products"
            className="text-sm font-bold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
          >
            Browse Catalog <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={i} />)
            : featured.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      </section>

      {/* Special Offers Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="relative overflow-hidden rounded-3xl bg-slate-900 text-white p-8 sm:p-12 flex flex-col lg:flex-row items-center justify-between gap-8">
          <div className="space-y-3 max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/20 text-amber-300 px-3 py-1 text-xs font-bold">
              <Tag className="h-3.5 w-3.5" />
              LIMITED D2C LAUNCH OFFER
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Save 15% on your first direct order.
            </h2>
            <p className="text-slate-300 text-sm sm:text-base">
              Apply code <span className="font-bold text-white">WELCOME15</span> at checkout on
              orders over ₹999 (up to ₹1,500 instant savings), or{' '}
              <span className="font-bold text-white">SAVE500</span> on orders above ₹3,999.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={copyCoupon}
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-800 px-5 py-3.5 text-sm font-bold text-white hover:bg-slate-700 transition-colors"
            >
              {copiedCode ? (
                <Check className="h-4 w-4 text-emerald-400" />
              ) : (
                <Copy className="h-4 w-4 text-amber-300" />
              )}
              WELCOME15
            </button>
            <Link
              href="/products"
              className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3.5 text-sm font-bold text-white hover:bg-indigo-500 transition-colors"
            >
              Shop Now <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Best-Selling Products */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-end justify-between mb-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-amber-600">
              Customer Favorites
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
              Best-Selling Products
            </h2>
          </div>
          <Link
            href="/products?sort=bestselling"
            className="text-sm font-bold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
          >
            All Best Sellers <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={i} />)
            : bestSellers.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      </section>

      {/* AI-Powered Recommendations */}
      {recommendations.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="flex items-end justify-between mb-8">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-indigo-600 inline-flex items-center gap-1">
                <Zap className="h-3.5 w-3.5" /> Personalized For You
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                Recommended by ConsumerHub AI
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {recommendations.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed Products */}
      {recentProducts.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="mb-6">
            <h2 className="text-xl font-extrabold text-slate-900">Recently Viewed</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {recentProducts.slice(0, 4).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* Real Customer Reviews */}
      <section className="bg-slate-50 border-y border-slate-100 py-16 mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">
              Verified D2C Reviews
            </p>
            <h2 className="text-3xl font-extrabold text-slate-900 mt-1">
              Customer Product Feedback
            </h2>
          </div>

          {recentReviews.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 max-w-xl mx-auto">
              No verified product reviews yet. Purchase directly and share your review on any product page!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {recentReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-1 text-amber-400 mb-4">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="h-4 w-4 fill-current" />
                      ))}
                    </div>
                    {rev.title && <p className="text-sm font-bold text-slate-900 mb-1">{rev.title}</p>}
                    <p className="text-sm text-slate-700 leading-relaxed">&ldquo;{rev.comment}&rdquo;</p>
                  </div>
                  <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{rev.user.name}</p>
                      <Link
                        href={`/products/${rev.product.slug}`}
                        className="text-xs text-indigo-600 hover:underline"
                      >
                        {rev.product.name}
                      </Link>
                    </div>
                    {rev.isVerifiedPurchase && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                        <ShieldCheck className="h-3 w-3" /> Verified Buyer
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
