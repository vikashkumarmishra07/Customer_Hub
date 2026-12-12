'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Star,
  ShoppingBag,
  Zap,
  Heart,
  GitCompare,
  CheckCircle2,
  ShieldCheck,
  Truck,
  Minus,
  Plus,
  AlertTriangle,
} from 'lucide-react';
import { apiRequest, formatINR } from '@/services/api';
import { Product } from '@/types';
import { useAuth } from '@/hooks/useAuth';
import { useCart } from '@/hooks/useCart';
import { useStoreExtras } from '@/hooks/useStoreExtras';
import { ProductCard } from '@/components/ProductCard';
import { PageSkeleton } from '@/components/LoadingSkeleton';

export default function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { addItem } = useCart();
  const {
    wishlistIds,
    toggleWishlist,
    toggleCompare,
    compareProducts,
    recordRecentlyViewed,
    showToast,
  } = useStoreExtras();

  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [recommendations, setRecommendations] = useState<Product[]>([]);
  const [selectedImage, setSelectedImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submittingAction, setSubmittingAction] = useState(false);

  // Review state
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadProduct = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{
        product: Product;
        relatedProducts: Product[];
        recommendations: Product[];
      }>(`/products/${slug}`);
      setProduct(data.product);
      setRelated(data.relatedProducts);
      setRecommendations(data.recommendations);
      setSelectedImage(0);
      recordRecentlyViewed(data.product);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Product not found');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (slug) loadProduct();
  }, [slug]);

  if (loading) return <PageSkeleton />;

  if (error || !product) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">Product Unavailable</h1>
        <p className="text-slate-500">{error || 'We could not locate this product.'}</p>
        <Link
          href="/products"
          className="inline-block rounded-full bg-indigo-600 px-6 py-3 text-sm font-bold text-white"
        >
          Back to Catalog
        </Link>
      </div>
    );
  }

  const regularPrice = Number(product.price);
  const salePrice = product.discountPrice ? Number(product.discountPrice) : null;
  const effectivePrice = salePrice ?? regularPrice;
  const discountPct =
    salePrice && salePrice < regularPrice
      ? Math.round(((regularPrice - salePrice) / regularPrice) * 100)
      : 0;

  const stock = product.inventory?.quantity ?? 0;
  const lowThreshold = product.inventory?.lowStockThreshold ?? 10;
  const isWishlisted = wishlistIds.has(product.id);
  const isCompared = compareProducts.some((p) => p.id === product.id);

  const handleAddToCart = async (redirectCheckout = false) => {
    if (!user) {
      showToast('Please sign in to continue with your purchase', 'info');
      router.push('/login');
      return;
    }
    setSubmittingAction(true);
    try {
      await addItem(product.id, quantity);
      showToast(redirectCheckout ? 'Proceeding to checkout...' : 'Added to your cart');
      if (redirectCheckout) {
        router.push('/checkout');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update cart', 'error');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast('Sign in to write a review', 'info');
      router.push('/login');
      return;
    }
    setSubmittingReview(true);
    try {
      await apiRequest('/reviews', {
        method: 'POST',
        body: JSON.stringify({
          productId: product.id,
          rating,
          title: reviewTitle || undefined,
          comment: reviewComment,
        }),
      });
      showToast('Thank you! Your review has been published.');
      setReviewTitle('');
      setReviewComment('');
      await loadProduct();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to submit review', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-16">
      {/* Breadcrumb */}
      <nav className="text-xs font-medium text-slate-500 flex items-center gap-2">
        <Link href="/" className="hover:text-indigo-600">
          Home
        </Link>
        <span>/</span>
        <Link href={`/products?category=${product.category.slug}`} className="hover:text-indigo-600">
          {product.category.name}
        </Link>
        <span>/</span>
        <span className="text-slate-900 font-semibold">{product.name}</span>
      </nav>

      {/* Main Product Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Image Gallery */}
        <div className="lg:col-span-6 space-y-4">
          <div className="relative aspect-square rounded-3xl overflow-hidden border border-slate-200 bg-slate-100">
            <Image
              src={product.images[selectedImage] || product.images[0]}
              alt={product.name}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
            />
          </div>
          {product.images.length > 1 && (
            <div className="grid grid-cols-4 gap-3">
              {product.images.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedImage(idx)}
                  className={`relative aspect-square rounded-2xl overflow-hidden border-2 transition-all ${
                    selectedImage === idx
                      ? 'border-indigo-600 ring-2 ring-indigo-600/20'
                      : 'border-slate-200 opacity-75 hover:opacity-100'
                  }`}
                >
                  <Image
                    src={img}
                    alt={`${product.name} view ${idx + 1}`}
                    fill
                    loading="lazy"
                    sizes="120px"
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Product Info */}
        <div className="lg:col-span-6 space-y-6">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-bold uppercase tracking-widest text-indigo-600">
                {product.category.name}
              </span>
              {product.inventory?.sku && (
                <span className="text-xs text-slate-400">SKU: {product.inventory.sku}</span>
              )}
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-2">
              {product.name}
            </h1>

            <div className="flex items-center gap-4 mt-3">
              <div className="flex items-center gap-1.5">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                <span className="text-sm font-bold text-slate-900">
                  {product.averageRating > 0 ? product.averageRating.toFixed(1) : 'New'}
                </span>
                <span className="text-sm text-slate-500">
                  ({product.reviewCount} {product.reviewCount === 1 ? 'review' : 'reviews'})
                </span>
              </div>
              <span className="text-slate-300">•</span>
              {stock === 0 ? (
                <span className="text-xs font-bold text-rose-600">Out of Stock</span>
              ) : stock <= lowThreshold ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full">
                  <AlertTriangle className="h-3.5 w-3.5" /> Low Stock: Only {stock} left
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                  <CheckCircle2 className="h-3.5 w-3.5" /> In Stock ({stock} available)
                </span>
              )}
            </div>
          </div>

          <div className="flex items-baseline gap-3 py-4 border-y border-slate-200">
            <span className="text-3xl font-extrabold text-slate-900">
              {formatINR(effectivePrice)}
            </span>
            {salePrice && salePrice < regularPrice && (
              <>
                <span className="text-lg text-slate-400 line-through">
                  {formatINR(regularPrice)}
                </span>
                <span className="rounded-full bg-emerald-100 text-emerald-800 px-3 py-1 text-xs font-bold">
                  Save {discountPct}%
                </span>
              </>
            )}
          </div>

          <p className="text-slate-600 leading-relaxed">{product.description}</p>

          {/* Quantity + Actions */}
          <div className="space-y-4 pt-2">
            <div className="flex items-center gap-4">
              <span className="text-sm font-semibold text-slate-700">Quantity</span>
              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-2.5 text-slate-600 hover:text-slate-900"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-10 text-center text-sm font-bold text-slate-900">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, stock), q + 1))}
                  className="p-2.5 text-slate-600 hover:text-slate-900"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                disabled={stock === 0 || submittingAction}
                onClick={() => handleAddToCart(false)}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-slate-900 bg-white px-6 py-3.5 text-sm font-bold text-slate-900 hover:bg-slate-50 transition-colors disabled:opacity-40"
              >
                <ShoppingBag className="h-4 w-4" />
                Add to Cart
              </button>
              <button
                type="button"
                disabled={stock === 0 || submittingAction}
                onClick={() => handleAddToCart(true)}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-700 transition-colors disabled:opacity-40"
              >
                <Zap className="h-4 w-4" />
                Buy Now
              </button>
            </div>

            <div className="flex items-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                className={`inline-flex items-center gap-2 text-sm font-semibold transition-colors ${
                  isWishlisted ? 'text-rose-600' : 'text-slate-600 hover:text-rose-600'
                }`}
              >
                <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-current' : ''}`} />
                {isWishlisted ? 'Saved in Wishlist' : 'Save to Wishlist'}
              </button>
              <button
                type="button"
                onClick={() => toggleCompare(product)}
                className={`inline-flex items-center gap-2 text-sm font-semibold transition-colors ${
                  isCompared ? 'text-amber-600' : 'text-slate-600 hover:text-indigo-600'
                }`}
              >
                <GitCompare className="h-4 w-4" />
                {isCompared ? 'In Compare List' : 'Compare'}
              </button>
            </div>
          </div>

          {/* Direct Guarantees */}
          <div className="grid grid-cols-2 gap-3 pt-4">
            <div className="rounded-xl border border-slate-200 p-3 flex items-center gap-2.5 text-xs font-semibold text-slate-700">
              <Truck className="h-4 w-4 text-indigo-600 shrink-0" />
              Free Express Shipping above ₹999
            </div>
            <div className="rounded-xl border border-slate-200 p-3 flex items-center gap-2.5 text-xs font-semibold text-slate-700">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
              Direct Manufacturer Warranty
            </div>
          </div>

          {/* Specifications Table */}
          {product.specifications && Object.keys(product.specifications).length > 0 && (
            <div className="pt-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-900 mb-3">
                Technical Specifications
              </h2>
              <div className="rounded-2xl border border-slate-200 overflow-hidden divide-y divide-slate-200">
                {Object.entries(product.specifications).map(([key, value]) => (
                  <div key={key} className="grid grid-cols-3 px-4 py-2.5 text-sm bg-white">
                    <span className="font-semibold text-slate-500">{key}</span>
                    <span className="col-span-2 font-medium text-slate-900">{String(value)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Customer Ratings & Reviews */}
      <section className="pt-10 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-5">
          <div>
            <h2 className="text-2xl font-extrabold text-slate-900">Customer Reviews</h2>
            <p className="text-sm text-slate-500 mt-1">
              Share your experience directly with the ConsumerHub team and community.
            </p>
          </div>

          <form
            onSubmit={handleReviewSubmit}
            className="rounded-2xl border border-slate-200 bg-slate-50 p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">Write a Review</h3>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1.5">
                Rating
              </label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1"
                  >
                    <Star
                      className={`h-6 w-6 ${
                        star <= rating
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Headline
              </label>
              <input
                type="text"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="Summarize your experience"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Review
              </label>
              <textarea
                rows={3}
                required
                minLength={5}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="What stood out about build quality, performance, or value?"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submittingReview}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white hover:bg-indigo-600 transition-colors disabled:opacity-50"
            >
              {submittingReview ? 'Publishing...' : 'Submit Review'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-4">
          {!product.reviews || product.reviews.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              No reviews yet. Be the first verified customer to review this product!
            </div>
          ) : (
            product.reviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{rev.user.name}</span>
                    {rev.isVerifiedPurchase && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5 text-[11px] font-semibold">
                        <CheckCircle2 className="h-3 w-3" /> Verified Buyer
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-400">
                    {new Date(rev.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-amber-400">
                  {Array.from({ length: rev.rating }).map((_, idx) => (
                    <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                  ))}
                </div>
                {rev.title && <p className="text-sm font-bold text-slate-900">{rev.title}</p>}
                <p className="text-sm text-slate-600 leading-relaxed">{rev.comment}</p>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Related & AI Recommended Products */}
      {(related.length > 0 || recommendations.length > 0) && (
        <section className="pt-10 border-t border-slate-200 space-y-8">
          <h2 className="text-2xl font-extrabold text-slate-900">
            Related &amp; AI Recommended Products
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {(related.length > 0 ? related : recommendations).slice(0, 4).map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
