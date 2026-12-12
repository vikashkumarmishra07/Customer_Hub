import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { AppError } from '../utils/errors';

const execFileAsync = promisify(execFile);

export interface AuditMetricsResult {
  url: string;
  strategy: 'mobile' | 'desktop';
  source: 'pagespeed_insights' | 'lighthouse_local';
  lcpMs: number | null;
  inpMs: number | null;
  cls: number | null;
  fcpMs: number | null;
  ttfbMs: number | null;
  performanceScore: number | null;
  seoScore: number | null;
  accessibilityScore: number | null;
  bestPracticesScore: number | null;
}

function findLocalChromiumPath(): string | null {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function isLocalhostUrl(targetUrl: string): boolean {
  try {
    const parsed = new URL(targetUrl);
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '::1'
    );
  } catch {
    return false;
  }
}

async function runPageSpeedInsightsApi(
  targetUrl: string,
  strategy: 'mobile' | 'desktop'
): Promise<AuditMetricsResult> {
  const params = new URLSearchParams({
    url: targetUrl,
    strategy,
  });
  params.append('category', 'performance');
  params.append('category', 'seo');
  params.append('category', 'accessibility');
  params.append('category', 'best-practices');
  const apiKey = env.PAGESPEED_API_KEY?.trim().replace(/^['"]|['"]$/g, '');
  if (apiKey) {
    params.set('key', apiKey);
  }

  const res = await fetch(
    `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params.toString()}`
  );
  const json = (await res.json()) as {
    error?: { message?: string };
    loadingExperience?: {
      metrics?: {
        INTERACTION_TO_NEXT_PAINT?: { percentile?: number };
        LARGEST_CONTENTFUL_PAINT_MS?: { percentile?: number };
        CUMULATIVE_LAYOUT_SHIFT_SCORE?: { percentile?: number };
      };
    };
    lighthouseResult?: {
      categories?: {
        performance?: { score?: number };
        seo?: { score?: number };
        accessibility?: { score?: number };
        'best-practices'?: { score?: number };
      };
      audits?: {
        'largest-contentful-paint'?: { numericValue?: number };
        'interaction-to-next-paint'?: { numericValue?: number };
        'experimental-interaction-to-next-paint'?: { numericValue?: number };
        'max-potential-fid'?: { numericValue?: number };
        'total-blocking-time'?: { numericValue?: number };
        'cumulative-layout-shift'?: { numericValue?: number };
        'first-contentful-paint'?: { numericValue?: number };
        'server-response-time'?: { numericValue?: number };
      };
    };
  };

  if (!res.ok || json.error) {
    const rawMsg = json.error?.message || `PageSpeed Insights API returned HTTP ${res.status}`;
    const isAnonQuota = rawMsg.includes('Quota exceeded') && !apiKey;
    throw new AppError(
      isAnonQuota
        ? 'PAGESPEED_API_KEY is not active on the backend server yet, so Google hit the shared anonymous IP quota. Add PAGESPEED_API_KEY in Render → Environment and wait for Render to redeploy.'
        : rawMsg,
      502,
      'PSI_API_ERROR'
    );
  }

  const lh = json.lighthouseResult;
  const audits = lh?.audits;
  const fieldMetrics = json.loadingExperience?.metrics;

  const lcpMs =
    fieldMetrics?.LARGEST_CONTENTFUL_PAINT_MS?.percentile ??
    audits?.['largest-contentful-paint']?.numericValue ??
    null;

  // Real INP from CrUX field data when available, or Lighthouse INP/TBT lab proxy
  const inpMs =
    fieldMetrics?.INTERACTION_TO_NEXT_PAINT?.percentile ??
    audits?.['interaction-to-next-paint']?.numericValue ??
    audits?.['experimental-interaction-to-next-paint']?.numericValue ??
    audits?.['total-blocking-time']?.numericValue ??
    null;

  const cls =
    fieldMetrics?.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile !== undefined
      ? fieldMetrics.CUMULATIVE_LAYOUT_SHIFT_SCORE.percentile / 100
      : (audits?.['cumulative-layout-shift']?.numericValue ?? null);

  return {
    url: targetUrl,
    strategy,
    source: 'pagespeed_insights',
    lcpMs: lcpMs !== null ? Math.round(lcpMs) : null,
    inpMs: inpMs !== null ? Math.round(inpMs) : null,
    cls: cls !== null ? Math.round(cls * 1000) / 1000 : null,
    fcpMs: audits?.['first-contentful-paint']?.numericValue
      ? Math.round(audits['first-contentful-paint'].numericValue)
      : null,
    ttfbMs: audits?.['server-response-time']?.numericValue
      ? Math.round(audits['server-response-time'].numericValue)
      : null,
    performanceScore:
      lh?.categories?.performance?.score !== undefined
        ? Math.round(lh.categories.performance.score * 100)
        : null,
    seoScore:
      lh?.categories?.seo?.score !== undefined ? Math.round(lh.categories.seo.score * 100) : null,
    accessibilityScore:
      lh?.categories?.accessibility?.score !== undefined
        ? Math.round(lh.categories.accessibility.score * 100)
        : null,
    bestPracticesScore:
      lh?.categories?.['best-practices']?.score !== undefined
        ? Math.round(lh.categories['best-practices'].score * 100)
        : null,
  };
}

async function runLocalLighthouseCli(
  targetUrl: string,
  strategy: 'mobile' | 'desktop'
): Promise<AuditMetricsResult> {
  const chromePath = findLocalChromiumPath();
  if (!chromePath) {
    throw new AppError(
      'No local Chrome/Edge browser found for Lighthouse audit. Install Chrome/Edge or provide a public URL with PAGESPEED_API_KEY.',
      400,
      'LIGHTHOUSE_BROWSER_MISSING'
    );
  }

  const outFile = path.join(os.tmpdir(), `ch-lighthouse-${Date.now()}.json`);
  const lighthouseCliJs = path.resolve(
    process.cwd(),
    'node_modules',
    'lighthouse',
    'cli',
    'index.js'
  );
  if (!fs.existsSync(lighthouseCliJs)) {
    throw new AppError(
      'Lighthouse CLI is not installed in backend/node_modules. Run `npm install -D lighthouse` or audit a public URL.',
      400,
      'LIGHTHOUSE_NOT_INSTALLED'
    );
  }

  const args = [
    lighthouseCliJs,
    targetUrl,
    '--output=json',
    `--output-path=${outFile}`,
    '--quiet',
    '--only-categories=performance,seo,accessibility,best-practices',
    ...(strategy === 'desktop' ? ['--preset=desktop'] : []),
    '--chrome-flags=--headless --no-sandbox --disable-gpu',
  ];

  try {
    await execFileAsync(process.execPath, args, {
      env: { ...process.env, CHROME_PATH: chromePath },
      timeout: 90_000,
    });

    const raw = fs.readFileSync(outFile, 'utf8');
    const lhr = JSON.parse(raw) as {
      categories?: Record<string, { score?: number }>;
      audits?: Record<string, { numericValue?: number }>;
    };

    const audits = lhr.audits || {};
    const cats = lhr.categories || {};

    return {
      url: targetUrl,
      strategy,
      source: 'lighthouse_local',
      lcpMs: audits['largest-contentful-paint']?.numericValue
        ? Math.round(audits['largest-contentful-paint'].numericValue)
        : null,
      inpMs:
        audits['interaction-to-next-paint']?.numericValue !== undefined
          ? Math.round(audits['interaction-to-next-paint'].numericValue)
          : audits['total-blocking-time']?.numericValue !== undefined
            ? Math.round(audits['total-blocking-time'].numericValue)
            : null,
      cls:
        audits['cumulative-layout-shift']?.numericValue !== undefined
          ? Math.round(audits['cumulative-layout-shift'].numericValue * 1000) / 1000
          : null,
      fcpMs: audits['first-contentful-paint']?.numericValue
        ? Math.round(audits['first-contentful-paint'].numericValue)
        : null,
      ttfbMs: audits['server-response-time']?.numericValue
        ? Math.round(audits['server-response-time'].numericValue)
        : null,
      performanceScore:
        cats.performance?.score !== undefined ? Math.round(cats.performance.score * 100) : null,
      seoScore: cats.seo?.score !== undefined ? Math.round(cats.seo.score * 100) : null,
      accessibilityScore:
        cats.accessibility?.score !== undefined ? Math.round(cats.accessibility.score * 100) : null,
      bestPracticesScore:
        cats['best-practices']?.score !== undefined
          ? Math.round(cats['best-practices'].score * 100)
          : null,
    };
  } catch (err) {
    throw new AppError(
      `Lighthouse execution failed: ${err instanceof Error ? err.message : 'Ensure lighthouse package is installed (npm i -D lighthouse) or use a public URL with Google PageSpeed Insights API.'}`,
      500,
      'LIGHTHOUSE_EXEC_ERROR'
    );
  } finally {
    if (fs.existsSync(outFile)) {
      fs.unlinkSync(outFile);
    }
  }
}

export async function runRealPerformanceAudit(
  targetUrl: string,
  strategy: 'mobile' | 'desktop' = 'mobile'
) {
  const result = isLocalhostUrl(targetUrl)
    ? await runLocalLighthouseCli(targetUrl, strategy)
    : await runPageSpeedInsightsApi(targetUrl, strategy);

  const snapshot = await prisma.performanceSnapshot.create({
    data: {
      url: result.url,
      strategy: result.strategy,
      source: result.source,
      lcpMs: result.lcpMs,
      inpMs: result.inpMs,
      cls: result.cls,
      fcpMs: result.fcpMs,
      ttfbMs: result.ttfbMs,
      performanceScore: result.performanceScore,
      seoScore: result.seoScore,
      accessibilityScore: result.accessibilityScore,
      bestPracticesScore: result.bestPracticesScore,
      rawSummary: {
        cwvTargets: {
          lcpPass: result.lcpMs !== null ? result.lcpMs <= 2500 : null,
          inpPass: result.inpMs !== null ? result.inpMs <= 200 : null,
          clsPass: result.cls !== null ? result.cls <= 0.1 : null,
        },
      },
    },
  });

  return snapshot;
}
