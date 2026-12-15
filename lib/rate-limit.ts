import type { NextRequest } from "next/server";

interface BucketState {
  count: number;
  resetAt: number;
}

const store = new Map<string, BucketState>();
let lastPrune = 0;

function pruneExpired(now: number) {
  if (now - lastPrune < 60_000 && store.size < 2000) return;
  lastPrune = now;
  for (const [k, v] of store.entries()) {
    if (v.resetAt <= now) store.delete(k);
  }
}

export function getClientIp(req: NextRequest | Request): string {
  const headers = req.headers;
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip") || headers.get("cf-connecting-ip");
  if (realIp) return realIp.trim();
  return "unknown";
}

/**
 * Rate limiter đơn giản theo cửa sổ cố định cho các API nhạy cảm / chống spam & cào dữ liệu.
 */
export function checkRateLimit(
  req: NextRequest | Request,
  bucket: string,
  options: { limit: number; windowMs: number }
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  pruneExpired(now);

  const ip = getClientIp(req);
  const key = `${bucket}:${ip}`;
  const current = store.get(key);

  if (!current || current.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + options.windowMs });
    return { allowed: true, remaining: options.limit - 1, retryAfterSec: 0 };
  }

  if (current.count >= options.limit) {
    const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  current.count += 1;
  return { allowed: true, remaining: options.limit - current.count, retryAfterSec: 0 };
}

const SCRAPER_UA_PATTERN =
  /\b(python-requests|python-urllib|scrapy|aiohttp|httpclient|go-http-client|wget|curl\/|libwww-perl|java\/|postmanruntime|insomnia|headlesschrome|phantomjs|slimerjs|playwright|puppeteer|httrack|webcopier|sitegrabber|mj12bot|ahrefsbot|semrushbot|dotbot|bytespider|gptbot|ccbot|claudebot|anthropic-ai|oai-searchbot|meta-externalagent|dataforseobot)\b/i;

/**
 * Chặn các công cụ cào dữ liệu / bot tự động gọi trực tiếp vào API dữ liệu danh bạ.
 * Không áp dụng cho webhook ngoài (SePay, Zalo, Vercel Cron) hay trình duyệt thật.
 */
export function isSuspiciousScraperRequest(req: NextRequest | Request): boolean {
  if (process.env.NODE_ENV === "development") return false;
  const ua = (req.headers.get("user-agent") || "").trim();
  if (!ua || ua.length < 10) return true;
  if (SCRAPER_UA_PATTERN.test(ua)) return true;
  return false;
}
