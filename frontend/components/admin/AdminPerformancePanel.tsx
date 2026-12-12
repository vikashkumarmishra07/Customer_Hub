'use client';

import React, { useEffect, useState } from 'react';
import { Gauge, CheckCircle2, AlertTriangle, Play, Globe, Smartphone, Monitor } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { PerformanceSnapshot } from '@/types';
import { useStoreExtras } from '@/hooks/useStoreExtras';

interface AdminPerformancePanelProps {
  snapshots: PerformanceSnapshot[];
  pagespeedConfigured?: boolean | null;
  onRefresh: () => Promise<void>;
}

function StatusBadge({ pass }: { pass: boolean | null }) {
  if (pass === null) {
    return (
      <span className="rounded-full bg-slate-100 text-slate-600 px-2.5 py-0.5 text-[11px] font-bold">
        Not Measured
      </span>
    );
  }
  return pass ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[11px] font-bold">
      <CheckCircle2 className="h-3 w-3" /> Passes Target
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[11px] font-bold">
      <AlertTriangle className="h-3 w-3" /> Needs Improvement
    </span>
  );
}

export function AdminPerformancePanel({
  snapshots,
  pagespeedConfigured,
  onRefresh,
}: AdminPerformancePanelProps) {
  const { showToast } = useStoreExtras();
  const [targetUrl, setTargetUrl] = useState('http://localhost:3000');
  const [strategy, setStrategy] = useState<'mobile' | 'desktop'>('mobile');
  const [running, setRunning] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.origin) {
      setTargetUrl(window.location.origin);
    }
  }, []);

  const latestMobile = snapshots.find((s) => s.strategy === 'mobile') ?? null;
  const latestDesktop = snapshots.find((s) => s.strategy === 'desktop') ?? null;
  const latest = snapshots[0] ?? null;

  const lcpPass = latest?.lcpMs !== null && latest?.lcpMs !== undefined ? latest.lcpMs <= 2500 : null;
  const inpPass = latest?.inpMs !== null && latest?.inpMs !== undefined ? latest.inpMs <= 200 : null;
  const clsPass = latest?.cls !== null && latest?.cls !== undefined ? latest.cls <= 0.1 : null;

  const handleRunAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setAuditError(null);
    try {
      await apiRequest<{ snapshot: PerformanceSnapshot }>('/admin/performance/run', {
        method: 'POST',
        body: JSON.stringify({ url: targetUrl, strategy }),
      });
      showToast(`Real ${strategy} audit completed and recorded!`);
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Performance audit failed';
      setAuditError(msg);
      showToast(msg, 'error');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Run Real Audit Control */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 inline-flex items-center gap-2">
              <Gauge className="h-5 w-5 text-indigo-600" /> Google Core Web Vitals &amp; Lighthouse Monitor
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Executes real Google Lighthouse audits on localhost URLs or Google PageSpeed Insights v5 API on public URLs. Zero simulated scores.
            </p>
          </div>
          {pagespeedConfigured !== null && pagespeedConfigured !== undefined && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                pagespeedConfigured
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {pagespeedConfigured ? 'PageSpeed Key: Active' : 'PageSpeed Key: Not Set on Backend'}
            </span>
          )}
        </div>

        <form onSubmit={handleRunAudit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Globe className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="url"
              required
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="http://localhost:3000 or https://your-domain.com"
              className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm"
            />
          </div>
          <select
            value={strategy}
            onChange={(e) => setStrategy(e.target.value as 'mobile' | 'desktop')}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold"
          >
            <option value="mobile">Mobile Audit</option>
            <option value="desktop">Desktop Audit</option>
          </select>
          <button
            type="submit"
            disabled={running}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {running ? 'Running Real Audit...' : 'Run Real Audit'}
          </button>
        </form>

        {auditError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 font-medium">
            {auditError}
          </div>
        )}
      </div>

      {/* Core Web Vitals Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">Largest Contentful Paint (LCP)</span>
            <StatusBadge pass={lcpPass} />
          </div>
          <p className="text-3xl font-extrabold text-slate-900">
            {latest?.lcpMs !== null && latest?.lcpMs !== undefined
              ? `${(latest.lcpMs / 1000).toFixed(2)}s`
              : '—'}
          </p>
          <p className="text-xs text-slate-500">Google Target: ≤ 2.50s</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">Interaction to Next Paint (INP / TBT)</span>
            <StatusBadge pass={inpPass} />
          </div>
          <p className="text-3xl font-extrabold text-slate-900">
            {latest?.inpMs !== null && latest?.inpMs !== undefined ? `${latest.inpMs} ms` : '—'}
          </p>
          <p className="text-xs text-slate-500">Google Target: ≤ 200 ms</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500">Cumulative Layout Shift (CLS)</span>
            <StatusBadge pass={clsPass} />
          </div>
          <p className="text-3xl font-extrabold text-slate-900">
            {latest?.cls !== null && latest?.cls !== undefined ? latest.cls.toFixed(3) : '—'}
          </p>
          <p className="text-xs text-slate-500">Google Target: ≤ 0.100</p>
        </div>
      </div>

      {/* Category Scores & Mobile vs Desktop */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold text-slate-500 inline-flex items-center gap-1">
            <Smartphone className="h-3.5 w-3.5" /> Mobile Perf
          </p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">
            {latestMobile?.performanceScore ?? '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold text-slate-500 inline-flex items-center gap-1">
            <Monitor className="h-3.5 w-3.5" /> Desktop Perf
          </p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">
            {latestDesktop?.performanceScore ?? '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold text-slate-500">Performance</p>
          <p className="text-2xl font-extrabold text-indigo-600 mt-1">
            {latest?.performanceScore ?? '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold text-slate-500">SEO</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">
            {latest?.seoScore ?? '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold text-slate-500">Accessibility</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">
            {latest?.accessibilityScore ?? '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold text-slate-500">Best Practices</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">
            {latest?.bestPracticesScore ?? '—'}
          </p>
        </div>
      </div>

      {/* Audit History */}
      {snapshots.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
              <tr>
                <th className="p-3.5">Date</th>
                <th className="p-3.5">URL</th>
                <th className="p-3.5">Strategy</th>
                <th className="p-3.5">Source</th>
                <th className="p-3.5">LCP</th>
                <th className="p-3.5">INP/TBT</th>
                <th className="p-3.5">CLS</th>
                <th className="p-3.5">Perf</th>
                <th className="p-3.5">SEO</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {snapshots.map((s) => (
                <tr key={s.id}>
                  <td className="p-3.5">{new Date(s.createdAt).toLocaleString()}</td>
                  <td className="p-3.5 font-mono">{s.url}</td>
                  <td className="p-3.5 uppercase font-bold">{s.strategy}</td>
                  <td className="p-3.5">{s.source}</td>
                  <td className="p-3.5 font-bold">{s.lcpMs !== null ? `${(s.lcpMs / 1000).toFixed(2)}s` : '—'}</td>
                  <td className="p-3.5 font-bold">{s.inpMs !== null ? `${s.inpMs}ms` : '—'}</td>
                  <td className="p-3.5 font-bold">{s.cls !== null ? s.cls.toFixed(3) : '—'}</td>
                  <td className="p-3.5 font-extrabold text-indigo-600">{s.performanceScore ?? '—'}</td>
                  <td className="p-3.5 font-bold text-emerald-600">{s.seoScore ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Setup Instructions for Google Search Console & PageSpeed Insights API */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 space-y-3 text-xs text-slate-700">
        <h3 className="text-sm font-extrabold text-slate-900">
          Google Search Console &amp; PageSpeed Insights API Setup Guide
        </h3>
        <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
          <li>
            <strong>PageSpeed Insights API Key:</strong> In Google Cloud Console, enable the{' '}
            <em>PageSpeed Insights API</em>, create an API key, and set{' '}
            <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200">PAGESPEED_API_KEY</code>{' '}
            in <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200">backend/.env</code>.
          </li>
          <li>
            <strong>Production Domain Auditing:</strong> Once deployed over HTTPS, set{' '}
            <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200">STORE_PUBLIC_URL</code>{' '}
            or enter your live HTTPS domain above to pull real Chrome UX Report (CrUX) field LCP, INP, and CLS metrics.
          </li>
          <li>
            <strong>Google Search Console Verification:</strong> Verify ownership of your ConsumerHub domain in Google Search Console using a DNS TXT record, then monitor Core Web Vitals under <em>Experience → Core Web Vitals</em>.
          </li>
        </ol>
      </div>
    </div>
  );
}
