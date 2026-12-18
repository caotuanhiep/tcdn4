import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getServerSupabase, requireAdmin } from "@/lib/supabase/requestAuth";
import { BUCKET_NAME, NO_CACHE_HEADERS } from "@/lib/alumni-server";

export const DEFAULT_REUNION_DRIVE_URL =
  "https://drive.google.com/drive/folders/1YTqU2QTtq-_DpoZcILfS7rzNLC9-Wo8l?usp=sharing";

const YEARBOOK_STORAGE_PATH = "settings/yearbook-15y.json";
const YEARBOOK_CACHE_TTL_MS = 30_000;
let cachedYearbook: { data: YearbookConfig; at: number } | null = null;
const PUBLIC_SHORT_CACHE_HEADERS = {
  "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=300",
};

export interface YearbookVideoItem {
  id: string;
  title: string;
  url: string;
  description?: string;
  createdAt: string;
}

export interface HeroBannerSlide {
  id: string;
  type: "image" | "video";
  url: string;
  caption?: string;
}

export interface HeroReelVideo {
  id: string;
  title: string;
  url: string;
  thumbnailUrl?: string;
  duration?: string;
  createdAt?: string;
}

export interface YearbookConfig {
  driveUrl: string;
  heroBannerUrl?: string;
  heroSlides?: HeroBannerSlide[];
  heroVideos?: HeroReelVideo[];
  videos: YearbookVideoItem[];
  updatedAt?: string;
}

const DEFAULT_HERO_CAPTION = "Hội ngộ 15 Năm TCDN4 • UEH Cơ sở B (12/12/2026)";

const DEFAULT_YEARBOOK: YearbookConfig = {
  driveUrl: DEFAULT_REUNION_DRIVE_URL,
  heroBannerUrl: "",
  heroSlides: [],
  heroVideos: [],
  videos: [],
};

function normalizeHeroVideos(raw: unknown): HeroReelVideo[] {
  const cleaned: HeroReelVideo[] = [];
  const seenIds = new Set<string>();
  if (!Array.isArray(raw)) return cleaned;

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const url = String((item as any).url || "").trim();
    if (!url) continue;
    const rawId = String((item as any).id || "").trim();
    const id = rawId || `hv-${cleaned.length + 1}-${Date.now()}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    const title = String((item as any).title || "").trim() || `Video kỷ niệm #${cleaned.length + 1}`;
    const thumbnailUrl = String((item as any).thumbnailUrl || "").trim();
    const duration = String((item as any).duration || "").trim();
    const createdAt = String((item as any).createdAt || "").trim();
    cleaned.push({
      id,
      title,
      url,
      ...(thumbnailUrl ? { thumbnailUrl } : {}),
      ...(duration ? { duration } : {}),
      ...(createdAt ? { createdAt } : {}),
    });
  }
  return cleaned;
}

function normalizeHeroSlides(raw: unknown, fallbackBannerUrl?: string): HeroBannerSlide[] {
  const cleaned: HeroBannerSlide[] = [];
  const seenIds = new Set<string>();

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const type = (item as any).type === "video" ? "video" : "image";
      const url = String((item as any).url || "").trim();
      if (!url) continue;
      const rawId = String((item as any).id || "").trim();
      const id = rawId || `hero-${type}-${cleaned.length + 1}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      const caption = String((item as any).caption || "").trim();
      cleaned.push({
        id,
        type,
        url,
        ...(caption ? { caption } : {}),
      });
    }
  }

  if (cleaned.length === 0 && fallbackBannerUrl && fallbackBannerUrl.trim()) {
    cleaned.push({
      id: "hero-img-1",
      type: "image",
      url: fallbackBannerUrl.trim(),
      caption: DEFAULT_HERO_CAPTION,
    });
  }

  return cleaned;
}

function parseYearbookConfig(parsed: any): YearbookConfig {
  const heroBannerUrl = typeof parsed?.heroBannerUrl === "string" ? parsed.heroBannerUrl.trim() : "";
  const heroSlides = normalizeHeroSlides(parsed?.heroSlides, heroBannerUrl);
  const heroVideos = normalizeHeroVideos(parsed?.heroVideos);
  const firstImage = heroSlides.find((s) => s.type === "image");
  return {
    driveUrl: String(parsed?.driveUrl || DEFAULT_REUNION_DRIVE_URL).trim() || DEFAULT_REUNION_DRIVE_URL,
    heroBannerUrl: firstImage?.url || heroBannerUrl,
    heroSlides,
    heroVideos,
    videos: Array.isArray(parsed?.videos) ? parsed.videos : [],
    updatedAt: parsed?.updatedAt,
  };
}

async function loadYearbookCloud(supabase: SupabaseClient, bypassCache = false): Promise<YearbookConfig> {
  if (!bypassCache && cachedYearbook && Date.now() - cachedYearbook.at < YEARBOOK_CACHE_TTL_MS) {
    return cachedYearbook.data;
  }
  // Ưu tiên tải trực tiếp qua Supabase SDK để tránh CDN trả bản JSON cache cũ khi upload liên tiếp
  try {
    const { data, error } = await supabase.storage.from(BUCKET_NAME).download(YEARBOOK_STORAGE_PATH);
    if (!error && data) {
      const parsed = JSON.parse(await data.text());
      if (parsed && typeof parsed === "object") {
        const cfg = parseYearbookConfig(parsed);
        cachedYearbook = { data: cfg, at: Date.now() };
        return cfg;
      }
    }
  } catch {}

  try {
    const { data: pub } = supabase.storage.from(BUCKET_NAME).getPublicUrl(YEARBOOK_STORAGE_PATH);
    if (pub?.publicUrl) {
      const res = await fetch(`${pub.publicUrl}?t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const parsed = JSON.parse(await res.text());
        if (parsed && typeof parsed === "object") {
          const cfg = parseYearbookConfig(parsed);
          cachedYearbook = { data: cfg, at: Date.now() };
          return cfg;
        }
      }
    }
  } catch {}

  return { ...DEFAULT_YEARBOOK };
}

async function saveYearbookCloud(
  config: YearbookConfig,
  supabase: SupabaseClient
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { error } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(YEARBOOK_STORAGE_PATH, Buffer.from(JSON.stringify(config, null, 2), "utf-8"), {
        contentType: "application/json; charset=utf-8",
        upsert: true,
        cacheControl: "0",
      });
    if (error) return { ok: false, error: error.message };
    cachedYearbook = { data: config, at: Date.now() };
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) };
  }
}

// GET /api/yearbook - Đọc cấu hình Sổ Kỷ Yếu 15 năm (link Drive ảnh gốc & danh sách video kỷ niệm)
export async function GET(req: NextRequest) {
  try {
    const bypass = req.nextUrl.searchParams.has("t");
    const supabase = getServerSupabase(req);
    const yearbook = await loadYearbookCloud(supabase, bypass);
    return NextResponse.json(
      { success: true, yearbook },
      { headers: bypass ? NO_CACHE_HEADERS : PUBLIC_SHORT_CACHE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Không tải được dữ liệu Sổ Kỷ Yếu" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

// POST /api/yearbook - Admin/Ban Liên Lạc thêm video (YouTube/Drive/URL hoặc upload MP4)
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status, headers: NO_CACHE_HEADERS }
    );
  }

  try {
    const supabase = getServerSupabase(req);
    const current = await loadYearbookCloud(supabase);
    const contentType = req.headers.get("content-type") || "";

    let title = "";
    let url = "";
    let description = "";

    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData();
      const kind = String(fd.get("kind") || "video").trim().toLowerCase();
      const file = fd.get("file");

      if (kind === "banner" || kind === "hero-slide") {
        const slotId = String(fd.get("slotId") || "hero-img-1").trim() || "hero-img-1";
        const mediaType = String(fd.get("mediaType") || "image").trim() === "video" ? "video" : "image";
        const caption = String(fd.get("caption") || "").trim();
        const maxBytes = mediaType === "video" ? 50 * 1024 * 1024 : 25 * 1024 * 1024;

        if (!file || !(file instanceof File)) {
          return NextResponse.json(
            { success: false, error: mediaType === "video" ? "Vui lòng chọn file video" : "Vui lòng chọn file ảnh banner gốc" },
            { status: 400, headers: NO_CACHE_HEADERS }
          );
        }
        if (file.size > maxBytes) {
          return NextResponse.json(
            { success: false, error: mediaType === "video" ? "Video vượt quá 50MB" : "Ảnh vượt quá 25MB" },
            { status: 400, headers: NO_CACHE_HEADERS }
          );
        }
        const defaultExt = mediaType === "video" ? "mp4" : "jpg";
        const ext = (file.name.split(".").pop() || defaultExt).toLowerCase().replace(/[^a-z0-9]/g, "") || defaultExt;
        const safeSlot = slotId.replace(/[^a-z0-9_-]/gi, "") || "hero";
        const filePath = `yearbook/${safeSlot}-${Date.now()}.${ext}`;
        const arrayBuffer = await file.arrayBuffer();
        const { error: upErr } = await supabase.storage
          .from(BUCKET_NAME)
          .upload(filePath, Buffer.from(arrayBuffer), {
            contentType: file.type || (mediaType === "video" ? "video/mp4" : "image/jpeg"),
            upsert: false,
            cacheControl: "3600",
          });
        if (upErr) {
          return NextResponse.json(
            { success: false, error: `Lỗi tải file lên Cloud: ${upErr.message}` },
            { status: 500, headers: NO_CACHE_HEADERS }
          );
        }
        const { data: pub } = supabase.storage.from(BUCKET_NAME).getPublicUrl(filePath);
        const currentSlides = normalizeHeroSlides(current.heroSlides, current.heroBannerUrl);
        const existingIdx = currentSlides.findIndex((s) => s.id === slotId);
        const updatedSlide: HeroBannerSlide = {
          id: slotId,
          type: mediaType,
          url: pub.publicUrl,
          ...(caption ? { caption } : existingIdx >= 0 && currentSlides[existingIdx].caption ? { caption: currentSlides[existingIdx].caption } : {}),
        };
        const nextSlides =
          existingIdx >= 0
            ? currentSlides.map((s, idx) => (idx === existingIdx ? updatedSlide : s))
            : [...currentSlides, updatedSlide];
        const firstImg = nextSlides.find((s) => s.type === "image");
        const next: YearbookConfig = {
          ...current,
          heroBannerUrl: firstImg?.url || current.heroBannerUrl || "",
          heroSlides: nextSlides,
          updatedAt: new Date().toISOString(),
        };
        const saved = await saveYearbookCloud(next, supabase);
        if (!saved.ok) {
          return NextResponse.json(
            { success: false, error: `Không lưu được cấu hình Banner: ${saved.error}` },
            { status: 500, headers: NO_CACHE_HEADERS }
          );
        }
        return NextResponse.json({ success: true, yearbook: next, slide: updatedSlide }, { headers: NO_CACHE_HEADERS });
      }

      title = String(fd.get("title") || "").trim();
      description = String(fd.get("description") || "").trim();

      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { success: false, error: "Vui lòng chọn file video cần tải lên" },
          { status: 400, headers: NO_CACHE_HEADERS }
        );
      }
      if (file.size > 50 * 1024 * 1024) {
        return NextResponse.json(
          {
            success: false,
            error: "Video vượt quá 50MB. Bạn hãy đăng lên YouTube (chế độ Không công khai) rồi dán link vào để phát siêu mượt nhé!",
          },
          { status: 400, headers: NO_CACHE_HEADERS }
        );
      }
      const ext = (file.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "") || "mp4";
      const filePath = `yearbook/video-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
      const arrayBuffer = await file.arrayBuffer();
      const { error: upErr } = await supabase.storage
        .from(BUCKET_NAME)
        .upload(filePath, Buffer.from(arrayBuffer), {
          contentType: file.type || "video/mp4",
          upsert: false,
          cacheControl: "3600",
        });
      if (upErr) {
        return NextResponse.json(
          { success: false, error: `Lỗi tải video lên Cloud: ${upErr.message}` },
          { status: 500, headers: NO_CACHE_HEADERS }
        );
      }
      const { data: pub } = supabase.storage.from(BUCKET_NAME).getPublicUrl(filePath);
      url = pub.publicUrl;
      if (!title) title = file.name.replace(/\.[^.]+$/, "");
    } else {
      const body = await req.json();

      // Cấp Signed Upload URL để trình duyệt upload thẳng file dung lượng lớn (ảnh gốc 25MB / video 50MB) lên Supabase Storage, bỏ qua giới hạn 4.5MB của Vercel
      if (body?.action === "sign-hero-upload") {
        const slotId = String(body?.slotId || "hero-img-1").trim().replace(/[^a-z0-9_-]/gi, "") || "hero";
        const mediaType = body?.mediaType === "video" ? "video" : "image";
        const fileName = String(body?.fileName || (mediaType === "video" ? "video.mp4" : "banner.jpg"));
        const defaultExt = mediaType === "video" ? "mp4" : "jpg";
        const ext = (fileName.split(".").pop() || defaultExt).toLowerCase().replace(/[^a-z0-9]/g, "") || defaultExt;
        const filePath = `yearbook/${slotId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;

        const { data: signed, error: signErr } = await supabase.storage
          .from(BUCKET_NAME)
          .createSignedUploadUrl(filePath);

        if (signErr || !signed?.signedUrl) {
          return NextResponse.json(
            { success: false, error: signErr?.message || "Không tạo được phiên tải lên Cloud" },
            { status: 500, headers: NO_CACHE_HEADERS }
          );
        }

        const { data: pub } = supabase.storage.from(BUCKET_NAME).getPublicUrl(filePath);
        return NextResponse.json(
          {
            success: true,
            path: signed.path || filePath,
            token: signed.token,
            signedUrl: signed.signedUrl,
            publicUrl: pub.publicUrl,
          },
          { headers: NO_CACHE_HEADERS }
        );
      }

      title = String(body?.title || "").trim() || "Video Kỷ Niệm Hội Ngộ 15 Năm TCDN4";
      url = String(body?.url || "").trim();
      description = String(body?.description || "").trim();
    }

    if (!url || (!url.startsWith("http://") && !url.startsWith("https://") && !url.startsWith("/"))) {
      return NextResponse.json(
        { success: false, error: "Vui lòng nhập đường dẫn video hợp lệ (YouTube, Google Drive hoặc MP4)" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const newVideo: YearbookVideoItem = {
      id: `yb-vid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      url,
      description: description || undefined,
      createdAt: new Date().toISOString(),
    };

    const next: YearbookConfig = {
      ...current,
      videos: [newVideo, ...current.videos],
      updatedAt: new Date().toISOString(),
    };

    const saved = await saveYearbookCloud(next, supabase);
    if (!saved.ok) {
      return NextResponse.json(
        { success: false, error: `Không lưu được cấu hình Kỷ yếu: ${saved.error}` },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json({ success: true, yearbook: next, video: newVideo }, { headers: NO_CACHE_HEADERS });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi thêm video kỷ yếu" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

// PUT /api/yearbook - Admin/Ban Liên Lạc cập nhật link Drive hoặc danh sách video
export async function PUT(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status, headers: NO_CACHE_HEADERS }
    );
  }

  try {
    const body = await req.json();
    const supabase = getServerSupabase(req);
    const current = await loadYearbookCloud(supabase);

    const hasIncomingSlides = Array.isArray(body?.heroSlides);
    const nextHeroSlides = hasIncomingSlides
      ? normalizeHeroSlides(body.heroSlides)
      : normalizeHeroSlides(current.heroSlides, current.heroBannerUrl);
    const hasIncomingHeroVideos = Array.isArray(body?.heroVideos);
    const nextHeroVideos = hasIncomingHeroVideos
      ? normalizeHeroVideos(body.heroVideos)
      : normalizeHeroVideos(current.heroVideos);
    const firstImageSlide = nextHeroSlides.find((s) => s.type === "image");

    const next: YearbookConfig = {
      driveUrl:
        typeof body?.driveUrl === "string" && body.driveUrl.trim()
          ? body.driveUrl.trim()
          : current.driveUrl || DEFAULT_REUNION_DRIVE_URL,
      heroBannerUrl:
        hasIncomingSlides
          ? firstImageSlide?.url || ""
          : typeof body?.heroBannerUrl === "string"
            ? body.heroBannerUrl.trim()
            : current.heroBannerUrl || "",
      heroSlides: nextHeroSlides,
      heroVideos: nextHeroVideos,
      videos: Array.isArray(body?.videos) ? body.videos : current.videos,
      updatedAt: new Date().toISOString(),
    };

    const saved = await saveYearbookCloud(next, supabase);
    if (!saved.ok) {
      return NextResponse.json(
        { success: false, error: `Không lưu được cấu hình Kỷ yếu: ${saved.error}` },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json({ success: true, yearbook: next }, { headers: NO_CACHE_HEADERS });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi cập nhật Sổ Kỷ Yếu" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

// DELETE /api/yearbook?videoId=... - Admin/Ban Liên Lạc xóa video kỷ yếu
export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status, headers: NO_CACHE_HEADERS }
    );
  }

  try {
    const videoId = new URL(req.url).searchParams.get("videoId") || "";
    if (!videoId) {
      return NextResponse.json(
        { success: false, error: "Thiếu ID video cần xóa" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }
    const supabase = getServerSupabase(req);
    const current = await loadYearbookCloud(supabase);
    const next: YearbookConfig = {
      ...current,
      videos: current.videos.filter((v) => v.id !== videoId),
      updatedAt: new Date().toISOString(),
    };
    const saved = await saveYearbookCloud(next, supabase);
    if (!saved.ok) {
      return NextResponse.json(
        { success: false, error: `Không xóa được video: ${saved.error}` },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }
    return NextResponse.json({ success: true, yearbook: next }, { headers: NO_CACHE_HEADERS });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi xóa video kỷ yếu" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
