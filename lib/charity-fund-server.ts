import fs from "fs";
import path from "path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { readPrivateJson, writePrivateJson } from "@/lib/private-storage";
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

export const CHARITY_FUND_STORAGE_PATH = "charity/fund-data.json";
const LOCAL_CHARITY_FUND_PATH = path.join(process.cwd(), "data", "charity-fund-data.json");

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

function normalizeDonations(raw: unknown): CharityDonationItem[] {
  if (!Array.isArray(raw)) return [];
  const list: CharityDonationItem[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const id = String((item as any).id || "").trim();
    const amount = Number((item as any).amount) || 0;
    if (!id || amount <= 0 || seen.has(id)) continue;
    seen.add(id);
    const source =
      (item as any).source === "manual"
        ? "manual"
        : (item as any).source === "demo"
          ? "demo"
          : "sepay";
    list.push({
      id,
      amount,
      createdAt: String((item as any).createdAt || new Date().toISOString()),
      source,
      rawContent: (item as any).rawContent ? String((item as any).rawContent) : undefined,
      referenceCode: (item as any).referenceCode ? String((item as any).referenceCode) : undefined,
      bankGateway: (item as any).bankGateway ? String((item as any).bankGateway) : undefined,
      note: (item as any).note ? String((item as any).note) : undefined,
      isDemo: Boolean((item as any).isDemo || source === "demo"),
    });
  }
  return list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/**
 * Đọc dữ liệu Quỹ Đồng Hành Cùng Sơn từ Private Bucket `alumni-private` (ưu tiên) -> Local fallback -> Default.
 */
export async function loadCharityFundStore(client?: SupabaseClient): Promise<CharityFundStore> {
  const supabase = client || getSupabaseAdmin();

  try {
    const remote = await readPrivateJson<any>(CHARITY_FUND_STORAGE_PATH, supabase);
    if (remote && typeof remote === "object") {
      return {
        config: normalizeCharityConfig(remote.config),
        donations: normalizeDonations(remote.donations),
      };
    }
  } catch {}

  try {
    if (fs.existsSync(LOCAL_CHARITY_FUND_PATH)) {
      const local = JSON.parse(fs.readFileSync(LOCAL_CHARITY_FUND_PATH, "utf-8"));
      if (local && typeof local === "object") {
        return {
          config: normalizeCharityConfig(local.config),
          donations: normalizeDonations(local.donations),
        };
      }
    }
  } catch {}

  return {
    config: { ...DEFAULT_CHARITY_FUND_CONFIG },
    donations: [],
  };
}

/**
 * Lưu dữ liệu Quỹ Đồng Hành Cùng Sơn vào Private Bucket `alumni-private` + Local cache.
 */
export async function saveCharityFundStore(
  store: CharityFundStore,
  client?: SupabaseClient
): Promise<{ ok: boolean; error?: string }> {
  const supabase = client || getSupabaseAdmin();
  const normalized: CharityFundStore = {
    config: normalizeCharityConfig(store.config),
    donations: normalizeDonations(store.donations),
  };

  try {
    const dir = path.dirname(LOCAL_CHARITY_FUND_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(LOCAL_CHARITY_FUND_PATH, JSON.stringify(normalized, null, 2), "utf-8");
  } catch {}

  const cloudRes = await writePrivateJson(CHARITY_FUND_STORAGE_PATH, normalized, supabase);
  if (!cloudRes.ok) {
    return { ok: false, error: cloudRes.error || "Không lưu được dữ liệu quỹ lên Cloud" };
  }
  return { ok: true };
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
 * Kiểm tra xem một giao dịch SePay tiền vào có thuộc Quỹ TC4 Đồng Hành Cùng Sơn hay không.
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
    // Dùng word boundary cho từ ngắn như "SON" để tránh khớp nhầm từ khác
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
 * Ghi nhận 1 giao dịch ủng hộ vào sổ quỹ (chống trùng theo referenceCode).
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
  const store = await loadCharityFundStore(params.client);
  const cleanRef = (params.referenceCode || "").trim();

  if (cleanRef && params.source === "sepay") {
    const existing = store.donations.find(
      (d) => d.referenceCode && d.referenceCode.trim() === cleanRef
    );
    if (existing) {
      const stats = computeCharityStats(store.config, store.donations);
      return {
        ok: true,
        duplicate: true,
        donation: existing,
        store,
        totalAmount: stats.totalAmount,
        donationCount: stats.donationCount,
      };
    }
  }

  const donation: CharityDonationItem = {
    id: `ch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    amount: Math.round(Number(params.amount) || 0),
    createdAt: params.createdAt || new Date().toISOString(),
    source: params.source,
    rawContent: params.rawContent ? String(params.rawContent).slice(0, 300) : undefined,
    referenceCode: cleanRef || undefined,
    bankGateway: params.bankGateway ? String(params.bankGateway).slice(0, 60) : undefined,
    note: params.note ? String(params.note).slice(0, 240) : undefined,
    isDemo: Boolean(params.isDemo || params.source === "demo"),
  };

  const nextStore: CharityFundStore = {
    config: store.config,
    donations: [donation, ...store.donations],
  };

  const saved = await saveCharityFundStore(nextStore, params.client);
  const stats = computeCharityStats(nextStore.config, nextStore.donations);

  return {
    ok: saved.ok,
    duplicate: false,
    donation,
    store: nextStore,
    totalAmount: stats.totalAmount,
    donationCount: stats.donationCount,
    error: saved.error,
  };
}
