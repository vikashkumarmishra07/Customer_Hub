'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  ShoppingBag,
  Heart,
  User as UserIcon,
  Menu,
  X,
  GitCompare,
  ShieldCheck,
  LogOut,
  LayoutDashboard,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useCart } from '@/hooks/useCart';
import { useStoreExtras } from '@/hooks/useStoreExtras';
import { apiRequest, formatINR } from '@/services/api';

interface Suggestion {
  id: string;
  name: string;
  slug: string;
  price: string | number;
  discountPrice?: string | number | null;
  images: string[];
  category: { name: string };
}

export function Navbar() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { cart } = useCart();
  const { wishlistIds, compareProducts, showToast } = useStoreExtras();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const cartCount = cart?.summary.totalQuantity ?? 0;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      apiRequest<{ suggestions: Suggestion[] }>(
        `/products/search/suggestions?q=${encodeURIComponent(q)}`
      )
        .then((res) => {
          setSuggestions(res.suggestions);
          setShowSuggestions(true);
        })
        .catch(() => undefined);
    }, 220);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    if (searchQuery.trim()) {
      router.push(`/products?search=${encodeURIComponent(searchQuery.trim())}`);
    } else {
      router.push('/products');
    }
  };

  const handleLogout = async () => {
    await logout();
    showToast('Signed out successfully', 'info');
    router.push('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 glass-surface">
      {/* Top D2C Announcement Bar (fixed height prevents CLS) */}
      <div className="bg-slate-950 text-white text-xs min-h-[30px] flex items-center justify-center px-4 text-center font-medium tracking-wide">
        <span>
          Direct-to-Consumer Pricing • Free Express Shipping on orders above ₹999 • Use code{' '}
          <span className="text-amber-300 font-semibold">WELCOME15</span> for 15% off
        </span>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            <div className="h-9 w-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-extrabold text-lg shadow-sm group-hover:bg-indigo-700 transition-colors">
              C
            </div>
            <div className="flex flex-col leading-none">
              <span className="text-lg font-extrabold tracking-tight text-slate-900">
                Consumer<span className="text-indigo-600">Hub</span>
              </span>
              <span className="text-[10px] font-medium uppercase tracking-widest text-slate-400">
                Direct Craft
              </span>
            </div>
          </Link>

          {/* Desktop Nav Links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold text-slate-700">
            <Link href="/products" className="hover:text-indigo-600 transition-colors">
              Shop All
            </Link>
            <Link
              href="/products?category=audio-tech"
              className="hover:text-indigo-600 transition-colors"
            >
              Audio &amp; Tech
            </Link>
            <Link
              href="/products?category=home-living"
              className="hover:text-indigo-600 transition-colors"
            >
              Home &amp; Living
            </Link>
            <Link
              href="/products?category=everyday-carry"
              className="hover:text-indigo-600 transition-colors"
            >
              Everyday Carry
            </Link>
            <Link
              href="/products?category=personal-care"
              className="hover:text-indigo-600 transition-colors"
            >
              Personal Care
            </Link>
          </nav>

          {/* Smart Product Search */}
          <div ref={searchRef} className="relative hidden md:block flex-1 max-w-sm">
            <form onSubmit={handleSearchSubmit}>
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                placeholder="Search headphones, backpacks..."
                className="w-full rounded-full border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all"
              />
            </form>

            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 mt-2 rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden z-50">
                {suggestions.map((item) => (
                  <Link
                    key={item.id}
                    href={`/products/${item.slug}`}
                    onClick={() => setShowSuggestions(false)}
                    className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 transition-colors"
                  >
                    <Image
                      src={item.images[0]}
                      alt={item.name}
                      width={40}
                      height={40}
                      className="h-10 w-10 rounded-lg object-cover bg-slate-100 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{item.name}</p>
                      <p className="text-xs text-slate-500">{item.category.name}</p>
                    </div>
                    <span className="text-sm font-bold text-indigo-600">
                      {formatINR(item.discountPrice ?? item.price)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Right Action Icons */}
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/compare"
              title="Compare Products"
              className="relative p-2 rounded-full text-slate-600 hover:bg-slate-100 hover:text-indigo-600 transition-colors"
            >
              <GitCompare className="h-5 w-5" />
              {compareProducts.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {compareProducts.length}
                </span>
              )}
            </Link>

            <Link
              href="/dashboard?tab=wishlist"
              title="Wishlist"
              className="relative p-2 rounded-full text-slate-600 hover:bg-slate-100 hover:text-rose-600 transition-colors hidden sm:flex"
            >
              <Heart className="h-5 w-5" />
              {wishlistIds.size > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {wishlistIds.size}
                </span>
              )}
            </Link>

            <Link
              href="/cart"
              title="Shopping Cart"
              className="relative p-2 rounded-full text-slate-600 hover:bg-slate-100 hover:text-indigo-600 transition-colors"
            >
              <ShoppingBag className="h-5 w-5" />
              {cartCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </Link>

            {user ? (
              <div className="hidden sm:flex items-center gap-1.5 pl-2 border-l border-slate-200">
                {user.role !== 'CUSTOMER' && (
                  <Link
                    href="/admin"
                    className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 text-white px-3 py-1.5 text-xs font-semibold hover:bg-indigo-600 transition-colors"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {user.role === 'ADMIN' ? 'Admin' : 'Ops Portal'}
                  </Link>
                )}
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 transition-colors"
                >
                  <LayoutDashboard className="h-3.5 w-3.5" />
                  <span className="max-w-[90px] truncate">{user.name.split(' ')[0]}</span>
                </Link>
                <button
                  onClick={handleLogout}
                  title="Sign out"
                  className="p-2 rounded-full text-slate-500 hover:bg-slate-100 hover:text-rose-600 transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link
                  href="/admin/login"
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-slate-900 hover:text-slate-900 transition-colors"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                  Admin
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors shadow-sm"
                >
                  <UserIcon className="h-3.5 w-3.5" />
                  Sign In
                </Link>
              </div>
            )}

            <button
              onClick={() => setMobileOpen((prev) => !prev)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Toggle Menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-4">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-sm"
            />
          </form>
          <div className="grid grid-cols-2 gap-2 text-sm font-semibold text-slate-700">
            <Link href="/products" onClick={() => setMobileOpen(false)} className="py-2">
              Shop All
            </Link>
            <Link
              href="/products?category=audio-tech"
              onClick={() => setMobileOpen(false)}
              className="py-2"
            >
              Audio &amp; Tech
            </Link>
            <Link
              href="/products?category=home-living"
              onClick={() => setMobileOpen(false)}
              className="py-2"
            >
              Home &amp; Living
            </Link>
            <Link
              href="/products?category=everyday-carry"
              onClick={() => setMobileOpen(false)}
              className="py-2"
            >
              Everyday Carry
            </Link>
            <Link href="/compare" onClick={() => setMobileOpen(false)} className="py-2">
              Compare ({compareProducts.length})
            </Link>
            <Link href="/dashboard" onClick={() => setMobileOpen(false)} className="py-2">
              Dashboard
            </Link>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            {user ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">{user.name}</span>
                  {user.role !== 'CUSTOMER' && (
                    <Link
                      href="/admin"
                      onClick={() => setMobileOpen(false)}
                      className="text-xs font-semibold text-indigo-600 underline"
                    >
                      Ops Portal
                    </Link>
                  )}
                </div>
                <button
                  onClick={handleLogout}
                  className="text-sm font-semibold text-rose-600"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <div className="flex gap-2 w-full">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-700"
                >
                  Register
                </Link>
                <Link
                  href="/admin/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white"
                >
                  Admin
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
