import fs from "fs";
import path from "path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  PRIVATE_STORAGE_BUCKET,
  ensurePrivateBucket,
  readPrivateJson,
  writePrivateJson,
} from "@/lib/private-storage";
import { loadBankConfigServer } from "@/lib/bank-server";
import {
  type CharityDonationItem,
  type CharityFundConfig,
  type CharityFundStore,
  type CharityPhotoItem,
  type PublicCharityFundData,
  DEFAULT_CHARITY_FUND_CONFIG,
  DEFAULT_CHARITY_PHOTOS,
  computeCharityStats,
  formatDeadlineDisplay,
} from "@/lib/charity-fund";

/** File cấu hình Quỹ riêng biệt — chỉ Admin mới ghi, webhook SePay tuyệt đối không bao giờ ghi đè */
export const CHARITY_CONFIG_STORAGE_PATH = "charity/config.json";
/** Thư mục chứa MỖI giao dịch là 1 file JSON bất biến — chống mất giao dịch & race condition 100% */
export const CHARITY_DONATIONS_PREFIX = "charity/donations";
/** Đường dẫn legacy cũ (chỉ đọc fallback khi chưa di cư xong) */
export const CHARITY_FUND_STORAGE_PATH = "charity/fund-data.json";
const LOCAL_CHARITY_FUND_PATH = path.join(process.cwd(), "data", "charity-fund-data.json");

/** Cache trong bộ nhớ cho các file giao dịch bất biến (mỗi file donation không bao giờ bị sửa sau khi tạo) */
const immutableDonationCache = new Map<string, CharityDonationItem>();

function removeVietnameseTones(str: string): string {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

function normalizeUpper(str: string): string {
  return removeVietnameseTones(str).toUpperCase().replace(/\s+/g, " ").trim();
}

function sanitizeFileToken(str: string): string {
  return String(str || "")
    .replace(/[^A-Za-z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 64);
}

/**
 * Tạo tên file bất biến, xác định (deterministic) cho mỗi giao dịch:
 * - SePay có referenceCode: `sepay__<REF>__<AMOUNT>.json` -> upload với `upsert: false` tự chống trùng nguyên tử!
 * - Manual / Demo: `<source>__<ID>__<AMOUNT>.json` -> mỗi khoản là 1 file riêng, không bao giờ ghi đè nhau!
 */
export function buildDonationFileName(donation: Pick<CharityDonationItem, "id" | "source" | "referenceCode" | "amount">): string {
  const amt = Math.max(0, Math.round(Number(donation.amount) || 0));
  if (donation.source === "sepay" && donation.referenceCode && donation.referenceCode.trim()) {
    const refToken = sanitizeFileToken(donation.referenceCode.trim());
    if (refToken) {
      return `sepay__${refToken}__${amt}.json`;
    }
  }
  const src = donation.source === "manual" ? "manual" : donation.source === "demo" ? "demo" : "sepay";
  const idToken = sanitizeFileToken(donation.id || `tx-${Date.now()}`);
  return `${src}__${idToken}__${amt}.json`;
}

function parseFallbackDonationFromFileName(
  fileName: string,
  fallbackCreatedAt?: string
): CharityDonationItem | null {
  const m = fileName.match(/^(sepay|manual|demo)__(.+)__(\d+)\.json$/);
  if (!m) return null;
  const source = m[1] as "sepay" | "manual" | "demo";
  const token = m[2];
  const amount = Number(m[3]) || 0;
  if (amount <= 0) return null;
  return {
    id: source === "sepay" ? `sepay-${token}` : token,
    amount,
    createdAt: fallbackCreatedAt || new Date().toISOString(),
    source,
    referenceCode: source === "sepay" ? token : undefined,
    isDemo: source === "demo",
  };
}

export function normalizeCharityConfig(raw: any): CharityFundConfig {
  const base = { ...DEFAULT_CHARITY_FUND_CONFIG };
  if (!raw || typeof raw !== "object") return base;

  const deadlineDate =
    typeof raw.deadlineDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(raw.deadlineDate.trim())
      ? raw.deadlineDate.trim().slice(0, 10)
      : base.deadlineDate;

  const storyParagraphs = Array.isArray(raw.storyParagraphs)
    ? raw.storyParagraphs.map((s: any) => String(s || "").trim()).filter(Boolean)
    : base.storyParagraphs;

  const matchKeywords = Array.isArray(raw.matchKeywords)
    ? raw.matchKeywords.map((s: any) => String(s || "").trim().toUpperCase()).filter(Boolean)
    : base.matchKeywords;

  const excludeKeywords = Array.isArray(raw.excludeKeywords)
    ? raw.excludeKeywords.map((s: any) => String(s || "").trim().toUpperCase()).filter(Boolean)
    : base.excludeKeywords;

  const zaloMainGroupIds = Array.isArray(raw.zaloMainGroupIds)
    ? raw.zaloMainGroupIds.map((s: any) => String(s || "").trim()).filter(Boolean)
    : base.zaloMainGroupIds;

  const status =
    raw.status === "paused" || raw.status === "closed" || raw.status === "active"
      ? raw.status
      : base.status;

  const zaloNotifyMode =
    raw.zaloNotifyMode === "bll_demo" ||
    raw.zaloNotifyMode === "main_group" ||
    raw.zaloNotifyMode === "off"
      ? raw.zaloNotifyMode
      : base.zaloNotifyMode;

  const galleryPhotos: CharityPhotoItem[] = Array.isArray(raw.galleryPhotos)
    ? raw.galleryPhotos
        .filter((p: any) => p && typeof p.url === "string" && p.url.trim())
        .map((p: any) => ({
          url: String(p.url).trim(),
          caption: typeof p.caption === "string" ? p.caption.trim() : undefined,
        }))
    : DEFAULT_CHARITY_PHOTOS;

  return {
    id: String(raw.id || base.id),
    status,
    title: String(raw.title || base.title).trim() || base.title,
    badgeText: String(raw.badgeText || base.badgeText).trim() || base.badgeText,
    recipientName: String(raw.recipientName || base.recipientName).trim() || base.recipientName,
    recipientClass: String(raw.recipientClass || base.recipientClass).trim() || base.recipientClass,
    bannerUrl: typeof raw.bannerUrl === "string" ? raw.bannerUrl.trim() : base.bannerUrl,
    galleryPhotos: galleryPhotos.length > 0 ? galleryPhotos : DEFAULT_CHARITY_PHOTOS,
    heroHeadline: String(raw.heroHeadline || base.heroHeadline).trim() || base.heroHeadline,
    heroLead: String(raw.heroLead || base.heroLead).trim() || base.heroLead,
    showInHero: raw.showInHero !== undefined ? Boolean(raw.showInHero) : base.showInHero,
    showOnHome: raw.showOnHome !== undefined ? Boolean(raw.showOnHome) : base.showOnHome,
    storyParagraphs: storyParagraphs.length > 0 ? storyParagraphs : base.storyParagraphs,
    calloutQuote: String(raw.calloutQuote || base.calloutQuote).trim() || base.calloutQuote,
    deadlineDate,
    deadlineDisplay:
      typeof raw.deadlineDisplay === "string" && raw.deadlineDisplay.trim()
        ? raw.deadlineDisplay.trim()
        : formatDeadlineDisplay(deadlineDate),
    targetAmount: Math.max(0, Number(raw.targetAmount) || 0),
    syntaxHint: String(raw.syntaxHint || base.syntaxHint).trim().toUpperCase() || base.syntaxHint,
    routeAllIncomingToFund:
      raw.routeAllIncomingToFund !== undefined
        ? Boolean(raw.routeAllIncomingToFund)
        : base.routeAllIncomingToFund,
    matchKeywords: matchKeywords.length > 0 ? matchKeywords : base.matchKeywords,
    excludeKeywords,
    zaloNotifyMode,
    zaloMainGroupIds: zaloMainGroupIds.length > 0 ? zaloMainGroupIds : base.zaloMainGroupIds,
    showAmountInZalo:
      raw.showAmountInZalo !== undefined ? Boolean(raw.showAmountInZalo) : base.showAmountInZalo,
    zaloTemplate:
      typeof raw.zaloTemplate === "string" && raw.zaloTemplate.trim()
        ? raw.zaloTemplate
        : base.zaloTemplate,
    openingBalance: Math.max(0, Number(raw.openingBalance) || 0),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : undefined,
    updatedBy: typeof raw.updatedBy === "string" ? raw.updatedBy : undefined,
  };
}

function normalizeSingleDonation(item: any): CharityDonationItem | null {
  if (!item || typeof item !== "object") return null;
  const id = String(item.id || "").trim();
  const amount = Math.round(Number(item.amount) || 0);
  if (!id || amount <= 0) return null;
  const source: "sepay" | "manual" | "demo" =
    item.source === "manual" ? "manual" : item.source === "demo" ? "demo" : "sepay";
  return {
    id,
    amount,
    createdAt: String(item.createdAt || new Date().toISOString()),
    source,
    rawContent: item.rawContent ? String(item.rawContent) : undefined,
    referenceCode: item.referenceCode ? String(item.referenceCode).trim() : undefined,
    bankGateway: item.bankGateway ? String(item.bankGateway) : undefined,
    note: item.note ? String(item.note) : undefined,
    isDemo: Boolean(item.isDemo || source === "demo"),
  };
}

function normalizeDonations(raw: unknown): CharityDonationItem[] {
  if (!Array.isArray(raw)) return [];
  const list: CharityDonationItem[] = [];
  const seenIds = new Set<string>();
  const seenRefs = new Set<string>();

  for (const item of raw) {
    const normalized = normalizeSingleDonation(item);
    if (!normalized) continue;
    if (seenIds.has(normalized.id)) continue;
    const refKey =
      normalized.source === "sepay" && normalized.referenceCode
        ? normalized.referenceCode.toUpperCase()
        : "";
    if (refKey && seenRefs.has(refKey)) continue;

    seenIds.add(normalized.id);
    if (refKey) seenRefs.add(refKey);
    list.push(normalized);
  }
  return list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

async function listDonationFiles(
  supabase: SupabaseClient
): Promise<{ name: string; created_at?: string }[]> {
  const results: { name: string; created_at?: string }[] = [];
  let offset = 0;
  const limit = 1000;

  while (true) {
    const { data, error } = await supabase.storage
      .from(PRIVATE_STORAGE_BUCKET)
      .list(CHARITY_DONATIONS_PREFIX, {
        limit,
        offset,
        sortBy: { column: "created_at", order: "desc" },
      });

    if (error || !Array.isArray(data) || data.length === 0) break;

    for (const obj of data) {
      if (obj?.name && obj.name.endsWith(".json")) {
        results.push({ name: obj.name, created_at: obj.created_at ?? undefined });
      }
    }

    if (data.length < limit) break;
    offset += limit;
  }

  return results;
}

async function downloadImmutableDonation(
  fileName: string,
  fallbackCreatedAt: string | undefined,
  supabase: SupabaseClient
): Promise<CharityDonationItem | null> {
  const cached = immutableDonationCache.get(fileName);
  if (cached) return cached;

  const fullPath = `${CHARITY_DONATIONS_PREFIX}/${fileName}`;
  try {
    const { data, error } = await supabase.storage
      .from(PRIVATE_STORAGE_BUCKET)
      .download(fullPath);
    if (!error && data) {
      const text = await data.text();
      if (text) {
        const parsed = normalizeSingleDonation(JSON.parse(text));
        if (parsed) {
          immutableDonationCache.set(fileName, parsed);
          return parsed;
        }
      }
    }
  } catch {}

  // Fallback an toàn từ tên file để không bao giờ sót số tiền khỏi tổng quỹ
  return parseFallbackDonationFromFileName(fileName, fallbackCreatedAt);
}

/**
 * Đọc toàn bộ danh sách giao dịch từ các file bất biến trong `charity/donations/`
 * (truy vấn trực tiếp Postgres `storage.objects` qua `list()`, tuyệt đối không dính stale CDN cache).
 */
export async function loadPerFileCharityDonations(
  client?: SupabaseClient
): Promise<CharityDonationItem[]> {
  const supabase = client || getSupabaseAdmin();
  const files = await listDonationFiles(supabase);
  if (files.length === 0) return [];

  const items: CharityDonationItem[] = [];
  const batchSize = 12;
  for (let i = 0; i < files.length; i += batchSize) {
    const batch = files.slice(i, i + batchSize);
    const resolved = await Promise.all(
      batch.map((f) => downloadImmutableDonation(f.name, f.created_at, supabase))
    );
    for (const item of resolved) {
      if (item) items.push(item);
    }
  }

  return normalizeDonations(items);
}

/**
 * Đọc cấu hình Quỹ từ `charity/config.json` (ưu tiên) -> legacy `charity/fund-data.json` -> Local -> Default.
 */
export async function loadCharityConfig(client?: SupabaseClient): Promise<CharityFundConfig> {
  const supabase = client || getSupabaseAdmin();

  try {
    const remoteCfg = await readPrivateJson<any>(CHARITY_CONFIG_STORAGE_PATH, supabase);
    if (remoteCfg && typeof remoteCfg === "object") {
      return normalizeCharityConfig(remoteCfg.config || remoteCfg);
    }
  } catch {}

  try {
    const legacy = await readPrivateJson<any>(CHARITY_FUND_STORAGE_PATH, supabase);
    if (legacy && typeof legacy === "object" && legacy.config) {
      return normalizeCharityConfig(legacy.config);
    }
  } catch {}

  try {
    if (fs.existsSync(LOCAL_CHARITY_FUND_PATH)) {
      const local = JSON.parse(fs.readFileSync(LOCAL_CHARITY_FUND_PATH, "utf-8"));
      if (local && typeof local === "object" && local.config) {
        return normalizeCharityConfig(local.config);
      }
    }
  } catch {}

  return { ...DEFAULT_CHARITY_FUND_CONFIG };
}

/**
 * Lưu riêng cấu hình Quỹ vào `charity/config.json` (KHÔNG BAO GIỜ chạm vào sổ giao dịch).
 */
export async function saveCharityConfig(
  config: CharityFundConfig,
  client?: SupabaseClient
): Promise<{ ok: boolean; config: CharityFundConfig; error?: string }> {
  const supabase = client || getSupabaseAdmin();
  const normalized = normalizeCharityConfig(config);

  const cloudRes = await writePrivateJson(CHARITY_CONFIG_STORAGE_PATH, normalized, supabase);
  if (!cloudRes.ok) {
    return {
      ok: false,
      config: normalized,
      error: cloudRes.error || "Không lưu được cấu hình quỹ lên Cloud",
    };
  }
  return { ok: true, config: normalized };
}

/**
 * Đọc dữ liệu Quỹ Đồng Hành TC4 (cấu hình từ `charity/config.json` + sổ giao dịch nguyên tử từ `charity/donations/`).
 * Tự động gộp các bản ghi cũ từ `charity/fund-data.json` nếu chưa di cư xong.
 */
export async function loadCharityFundStore(client?: SupabaseClient): Promise<CharityFundStore> {
  const supabase = client || getSupabaseAdmin();

  const [config, perFileDonations, legacy] = await Promise.all([
    loadCharityConfig(supabase),
    loadPerFileCharityDonations(supabase),
    readPrivateJson<any>(CHARITY_FUND_STORAGE_PATH, supabase).catch(() => null),
  ]);

  let mergedDonations = perFileDonations;

  // Nếu legacy `charity/fund-data.json` vẫn còn bản ghi chưa đánh dấu đã di cư -> gộp chống trùng an toàn
  if (
    legacy &&
    typeof legacy === "object" &&
    !legacy.migratedToPerFile &&
    Array.isArray(legacy.donations) &&
    legacy.donations.length > 0
  ) {
    mergedDonations = normalizeDonations([...perFileDonations, ...legacy.donations]);
  }

  return {
    config,
    donations: mergedDonations,
  };
}

/**
 * Lưu cấu hình (giữ tương thích với các caller cũ gọi saveCharityFundStore).
 */
export async function saveCharityFundStore(
  store: CharityFundStore,
  client?: SupabaseClient
): Promise<{ ok: boolean; error?: string }> {
  const res = await saveCharityConfig(store.config, client);
  return { ok: res.ok, error: res.error };
}

/**
 * Xây dựng dữ liệu công khai (TUYỆT ĐỐI ẨN DANH người chuyển khoản — không trả rawContent/referenceCode/sender).
 */
export async function buildPublicCharityFundPayload(
  client?: SupabaseClient
): Promise<PublicCharityFundData> {
  const [store, bankLoaded] = await Promise.all([
    loadCharityFundStore(client),
    loadBankConfigServer(client),
  ]);
  const { config, donations } = store;
  const stats = computeCharityStats(config, donations);

  const publicDonations = donations
    .filter((d) => !d.isDemo && d.source !== "demo")
    .slice(0, 30)
    .map((d) => ({
      id: d.id,
      amount: d.amount,
      createdAt: d.createdAt,
      label: "Một tấm lòng TCDN4",
      source: (d.source === "manual" ? "manual" : "sepay") as "sepay" | "manual",
    }));

  return {
    config: {
      id: config.id,
      status: config.status,
      title: config.title,
      badgeText: config.badgeText,
      recipientName: config.recipientName,
      recipientClass: config.recipientClass,
      bannerUrl: config.bannerUrl,
      galleryPhotos: config.galleryPhotos,
      heroHeadline: config.heroHeadline,
      heroLead: config.heroLead,
      showInHero: config.showInHero,
      showOnHome: config.showOnHome,
      storyParagraphs: config.storyParagraphs,
      calloutQuote: config.calloutQuote,
      deadlineDate: config.deadlineDate,
      deadlineDisplay: config.deadlineDisplay || formatDeadlineDisplay(config.deadlineDate),
      targetAmount: config.targetAmount,
      syntaxHint: config.syntaxHint,
      updatedAt: config.updatedAt,
    },
    stats: {
      totalAmount: stats.totalAmount,
      donationCount: stats.donationCount,
      daysRemaining: stats.daysRemaining,
      isExpired: stats.isExpired,
    },
    recentDonations: publicDonations,
    bank: {
      bankCode: bankLoaded.config.bankCode,
      bankName: bankLoaded.config.bankName,
      accountNumber: bankLoaded.config.accountNumber,
      accountName: bankLoaded.config.accountName,
      phoneReceive: bankLoaded.config.phoneReceive,
    },
  };
}

/**
 * Kiểm tra xem một giao dịch SePay tiền vào có thuộc Quỹ Đồng Hành TC4 hay không.
 */
export function shouldRouteSepayToCharityFund(
  config: CharityFundConfig,
  rawContent: string,
  amount: number
): { match: boolean; reason: string } {
  if (amount <= 0) return { match: false, reason: "zero_amount" };
  if (config.status !== "active") return { match: false, reason: `fund_${config.status}` };

  const stats = computeCharityStats(config, []);
  if (stats.isExpired) return { match: false, reason: "fund_expired" };

  const normContent = normalizeUpper(rawContent);
  const compactContent = normContent.replace(/[^A-Z0-9]/g, "");

  // 1. Kiểm tra từ khóa loại trừ (VD: nếu có ai đó vẫn ghi rõ mua áo polo họp lớp)
  for (const kw of config.excludeKeywords || []) {
    const cleanKw = normalizeUpper(kw);
    if (!cleanKw) continue;
    if (normContent.includes(cleanKw) || compactContent.includes(cleanKw.replace(/\s+/g, ""))) {
      return { match: false, reason: `excluded_keyword:${cleanKw}` };
    }
  }

  // 2. Nếu có chứa rõ từ khóa ủng hộ Sơn -> luôn khớp ưu tiên cao nhất
  for (const kw of config.matchKeywords || []) {
    const cleanKw = normalizeUpper(kw);
    if (!cleanKw) continue;
    if (cleanKw.length <= 4 && !cleanKw.includes(" ")) {
      const regex = new RegExp(`(^|[^A-Z0-9])${cleanKw}([^A-Z0-9]|$)`);
      if (regex.test(normContent)) {
        return { match: true, reason: `keyword:${cleanKw}` };
      }
    } else if (normContent.includes(cleanKw) || compactContent.includes(cleanKw.replace(/\s+/g, ""))) {
      return { match: true, reason: `keyword:${cleanKw}` };
    }
  }

  // 3. Nếu Admin bật chế độ nhận toàn bộ tiền vào TK TPBank cho quỹ (vì sự kiện 12/12 đã xong)
  if (config.routeAllIncomingToFund) {
    return { match: true, reason: "route_all_active_fund" };
  }

  return { match: false, reason: "no_charity_keyword" };
}

/**
 * Ghi nhận 1 giao dịch ủng hộ dưới dạng 1 FILE BẤT BIẾN RIÊNG trong `charity/donations/`.
 * - Tuyệt đối không ghi đè nhau khi nhiều người chuyển khoản cùng lúc.
 * - Chống trùng lặp nguyên tử (upsert: false) theo `referenceCode` của SePay.
 * - Tuyệt đối không bao giờ ghi đè cấu hình Quỹ (`charity/config.json`).
 */
export async function recordCharityDonation(params: {
  amount: number;
  source: "sepay" | "manual" | "demo";
  rawContent?: string;
  referenceCode?: string;
  bankGateway?: string;
  note?: string;
  isDemo?: boolean;
  createdAt?: string;
  client?: SupabaseClient;
}): Promise<{
  ok: boolean;
  duplicate: boolean;
  donation: CharityDonationItem;
  store: CharityFundStore;
  totalAmount: number;
  donationCount: number;
  error?: string;
}> {
  const supabase = params.client || getSupabaseAdmin();
  const cleanRef = (params.referenceCode || "").trim();
  const amount = Math.round(Number(params.amount) || 0);

  const donation: CharityDonationItem = {
    id:
      params.source === "sepay" && cleanRef
        ? `sepay-${sanitizeFileToken(cleanRef)}`
        : `ch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    amount,
    createdAt: params.createdAt || new Date().toISOString(),
    source: params.source,
    rawContent: params.rawContent ? String(params.rawContent).slice(0, 300) : undefined,
    referenceCode: cleanRef || undefined,
    bankGateway: params.bankGateway ? String(params.bankGateway).slice(0, 60) : undefined,
    note: params.note ? String(params.note).slice(0, 240) : undefined,
    isDemo: Boolean(params.isDemo || params.source === "demo"),
  };

  await ensurePrivateBucket(supabase);
  const fileName = buildDonationFileName(donation);
  const fullPath = `${CHARITY_DONATIONS_PREFIX}/${fileName}`;
  const payload = Buffer.from(JSON.stringify(donation, null, 2), "utf-8");

  const { error: uploadErr } = await supabase.storage
    .from(PRIVATE_STORAGE_BUCKET)
    .upload(fullPath, payload, {
      contentType: "application/json; charset=utf-8",
      upsert: false,
      cacheControl: "0",
    });

  if (uploadErr) {
    const errMsg = uploadErr.message || "";
    const statusCode = String((uploadErr as any).statusCode || (uploadErr as any).status || "");
    const isDuplicate =
      statusCode === "409" || /already exists|duplicate/i.test(errMsg);

    const store = await loadCharityFundStore(supabase);
    const stats = computeCharityStats(store.config, store.donations);

    if (isDuplicate) {
      const existing =
        store.donations.find(
          (d) =>
            d.id === donation.id ||
            (cleanRef && d.referenceCode && d.referenceCode.trim().toUpperCase() === cleanRef.toUpperCase())
        ) || donation;
      return {
        ok: true,
        duplicate: true,
        donation: existing,
        store,
        totalAmount: stats.totalAmount,
        donationCount: stats.donationCount,
      };
    }

    return {
      ok: false,
      duplicate: false,
      donation,
      store,
      totalAmount: stats.totalAmount,
      donationCount: stats.donationCount,
      error: errMsg || "Không ghi được giao dịch Quỹ lên Cloud",
    };
  }

  // Đưa ngay vào cache bộ nhớ & tải lại tổng thực tế từ Postgres `storage.objects` (mạnh nhất quán)
  immutableDonationCache.set(fileName, donation);
  const store = await loadCharityFundStore(supabase);
  const stats = computeCharityStats(store.config, store.donations);

  return {
    ok: true,
    duplicate: false,
    donation,
    store,
    totalAmount: stats.totalAmount,
    donationCount: stats.donationCount,
  };
}

/**
 * Xóa 1 giao dịch theo ID hoặc dọn toàn bộ giao dịch Demo từ `charity/donations/` (an toàn tuyệt đối, không ảnh hưởng giao dịch đang đổ vào).
 */
export async function deleteCharityDonations(params: {
  id?: string;
  clearDemos?: boolean;
  client?: SupabaseClient;
}): Promise<{
  ok: boolean;
  store: CharityFundStore;
  removedCount: number;
  error?: string;
}> {
  const supabase = params.client || getSupabaseAdmin();
  const files = await listDonationFiles(supabase);
  const pathsToRemove: string[] = [];

  for (const f of files) {
    const item = await downloadImmutableDonation(f.name, f.created_at, supabase);
    if (!item) continue;
    const match = params.clearDemos
      ? Boolean(item.isDemo || item.source === "demo")
      : Boolean(params.id && item.id === params.id);
    if (match) {
      pathsToRemove.push(`${CHARITY_DONATIONS_PREFIX}/${f.name}`);
      immutableDonationCache.delete(f.name);
    }
  }

  if (pathsToRemove.length > 0) {
    const { error } = await supabase.storage
      .from(PRIVATE_STORAGE_BUCKET)
      .remove(pathsToRemove);
    if (error) {
      const store = await loadCharityFundStore(supabase);
      return {
        ok: false,
        store,
        removedCount: 0,
        error: error.message || "Không xóa được file giao dịch Quỹ",
      };
    }
  }

  // Đồng thời làm sạch trong legacy `charity/fund-data.json` nếu còn bản ghi cũ chưa di cư
  try {
    const legacy = await readPrivateJson<any>(CHARITY_FUND_STORAGE_PATH, supabase);
    if (legacy && !legacy.migratedToPerFile && Array.isArray(legacy.donations) && legacy.donations.length > 0) {
      const nextLegacyDonations = params.clearDemos
        ? legacy.donations.filter((d: any) => !d?.isDemo && d?.source !== "demo")
        : legacy.donations.filter((d: any) => d?.id !== params.id);
      if (nextLegacyDonations.length !== legacy.donations.length) {
        await writePrivateJson(
          CHARITY_FUND_STORAGE_PATH,
          { ...legacy, donations: nextLegacyDonations },
          supabase
        );
      }
    }
  } catch {}

  const store = await loadCharityFundStore(supabase);
  return {
    ok: true,
    store,
    removedCount: pathsToRemove.length,
  };
}
