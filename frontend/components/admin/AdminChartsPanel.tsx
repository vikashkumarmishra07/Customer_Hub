'use client';

import React from 'react';
import { formatINR } from '@/services/api';
import { formatOrderStatus, getOrderStatusBadgeClass } from '@/services/statusColors';

export interface AdminAnalyticsPayload {
  dailyRevenue: Array<{ date: string; revenue: number; orders: number }>;
  monthlyRevenue: Array<{ month: string; revenue: number; orders: number }>;
  customerGrowth: Array<{ date: string; newCustomers: number }>;
  categoryBreakdown: Array<{ name: string; unitsSold: number; estimatedRevenue: number }>;
  topProducts: Array<{ id: string; name: string; salesCount: number; averageRating: number }>;
  orderStatusBreakdown: Array<{ status: string; count: number }>;
}

export function AdminChartsPanel({ analytics }: { analytics: AdminAnalyticsPayload | null }) {
  if (!analytics) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
        Loading analytics data from PostgreSQL...
      </div>
    );
  }

  const maxDailyRev = Math.max(...analytics.dailyRevenue.map((d) => d.revenue), 1000);
  const maxMonthlyRev = Math.max(...analytics.monthlyRevenue.map((m) => m.revenue), 1000);
  const maxGrowth = Math.max(...analytics.customerGrowth.map((g) => g.newCustomers), 1);
  const totalOrdersCount = Math.max(
    analytics.orderStatusBreakdown.reduce((acc, s) => acc + s.count, 0),
    1
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daily Sales */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Daily Sales (Last 30 Days)</h3>
            <span className="text-xs text-slate-500">Real PostgreSQL Orders</span>
          </div>
          {analytics.dailyRevenue.length === 0 ? (
            <p className="text-sm text-slate-500 py-8">No orders recorded in the last 30 days.</p>
          ) : (
            <div className="h-52 flex items-end gap-2.5 pt-6 border-b border-slate-100">
              {analytics.dailyRevenue.map((d) => {
                const heightPct = Math.max(12, Math.round((d.revenue / maxDailyRev) * 100));
                return (
                  <div key={d.date} className="flex-1 flex flex-col items-center gap-1.5 group">
                    <span className="text-[10px] font-bold text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                      {formatINR(d.revenue)}
                    </span>
                    <div
                      style={{ height: `${heightPct}%` }}
                      className="w-full max-w-[40px] rounded-t-lg bg-indigo-600 group-hover:bg-indigo-500 transition-all"
                      title={`${d.date}: ${formatINR(d.revenue)} (${d.orders} orders)`}
                    />
                    <span className="text-[10px] text-slate-400 font-medium">{d.date.slice(5)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Order Statistics */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-base font-bold text-slate-900">Order Status Distribution</h3>
          <div className="space-y-3">
            {analytics.orderStatusBreakdown.map((item) => {
              const pct = Math.round((item.count / totalOrdersCount) * 100);
              return (
                <div key={item.status} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`rounded-full px-2.5 py-0.5 font-bold ${getOrderStatusBadgeClass(item.status)}`}>
                      {formatOrderStatus(item.status)}
                    </span>
                    <span className="font-bold text-slate-700">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full rounded-full bg-slate-800"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Revenue */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-base font-bold text-slate-900">Monthly Revenue</h3>
          <div className="space-y-3">
            {analytics.monthlyRevenue.map((m) => (
              <div key={m.month} className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-slate-600">{m.month}</span>
                  <span className="text-slate-900">
                    {formatINR(m.revenue)} ({m.orders} orders)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    style={{ width: `${Math.round((m.revenue / maxMonthlyRev) * 100)}%` }}
                    className="h-full rounded-full bg-emerald-500"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Best-Selling Products */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-base font-bold text-slate-900">Best-Selling Products</h3>
          <div className="space-y-3">
            {analytics.topProducts.map((p, idx) => (
              <div key={p.id} className="flex items-center justify-between text-xs border-b border-slate-100 pb-2 last:border-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-5 w-5 rounded-full bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="font-semibold text-slate-800 truncate">{p.name}</span>
                </div>
                <span className="font-bold text-slate-900 shrink-0 ml-2">{p.salesCount} sold</span>
              </div>
            ))}
          </div>
        </div>

        {/* Customer Growth */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="text-base font-bold text-slate-900">Customer Growth</h3>
          {analytics.customerGrowth.length === 0 ? (
            <p className="text-sm text-slate-500">No recent customer signups.</p>
          ) : (
            <div className="space-y-2.5">
              {analytics.customerGrowth.map((g) => (
                <div key={g.date} className="flex items-center gap-3 text-xs">
                  <span className="w-20 text-slate-500 shrink-0">{g.date}</span>
                  <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      style={{ width: `${Math.round((g.newCustomers / maxGrowth) * 100)}%` }}
                      className="h-full rounded-full bg-amber-500"
                    />
                  </div>
                  <span className="font-bold text-slate-900 w-6 text-right">+{g.newCustomers}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
