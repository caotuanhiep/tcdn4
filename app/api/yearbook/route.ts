import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getServerSupabase, requireAdmin } from "@/lib/supabase/requestAuth";
import { BUCKET_NAME, NO_CACHE_HEADERS } from "@/lib/alumni-server";

export const DEFAULT_REUNION_DRIVE_URL =
  "https://drive.google.com/drive/folders/1YTqU2QTtq-_DpoZcILfS7rzNLC9-Wo8l?usp=sharing";

const YEARBOOK_STORAGE_PATH = "settings/yearbook-15y.json";

export interface YearbookVideoItem {
  id: string;
  title: string;
  url: string;
  description?: string;
  createdAt: string;
}

export interface YearbookConfig {
  driveUrl: string;
  heroBannerUrl?: string;
  videos: YearbookVideoItem[];
  updatedAt?: string;
}

const DEFAULT_YEARBOOK: YearbookConfig = {
  driveUrl: DEFAULT_REUNION_DRIVE_URL,
  heroBannerUrl: "",
  videos: [],
};

async function loadYearbookCloud(supabase: SupabaseClient): Promise<YearbookConfig> {
  try {
    const { data: pub } = supabase.storage.from(BUCKET_NAME).getPublicUrl(YEARBOOK_STORAGE_PATH);
    if (pub?.publicUrl) {
      const res = await fetch(`${pub.publicUrl}?t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const parsed = JSON.parse(await res.text());
        if (parsed && typeof parsed === "object") {
          return {
            driveUrl: String(parsed.driveUrl || DEFAULT_REUNION_DRIVE_URL).trim() || DEFAULT_REUNION_DRIVE_URL,
            heroBannerUrl: typeof parsed.heroBannerUrl === "string" ? parsed.heroBannerUrl.trim() : "",
            videos: Array.isArray(parsed.videos) ? parsed.videos : [],
            updatedAt: parsed.updatedAt,
          };
        }
      }
    }
  } catch {}

  try {
    const { data, error } = await supabase.storage.from(BUCKET_NAME).download(YEARBOOK_STORAGE_PATH);
    if (!error && data) {
      const parsed = JSON.parse(await data.text());
      if (parsed && typeof parsed === "object") {
        return {
          driveUrl: String(parsed.driveUrl || DEFAULT_REUNION_DRIVE_URL).trim() || DEFAULT_REUNION_DRIVE_URL,
          heroBannerUrl: typeof parsed.heroBannerUrl === "string" ? parsed.heroBannerUrl.trim() : "",
          videos: Array.isArray(parsed.videos) ? parsed.videos : [],
          updatedAt: parsed.updatedAt,
        };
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
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) };
  }
}

// GET /api/yearbook - Đọc cấu hình Sổ Kỷ Yếu 15 năm (link Drive ảnh gốc & danh sách video kỷ niệm)
export async function GET(req: NextRequest) {
  try {
    const supabase = getServerSupabase(req);
    const yearbook = await loadYearbookCloud(supabase);
    return NextResponse.json({ success: true, yearbook }, { headers: NO_CACHE_HEADERS });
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

      if (kind === "banner") {
        if (!file || !(file instanceof File)) {
          return NextResponse.json(
            { success: false, error: "Vui lòng chọn file ảnh banner gốc" },
            { status: 400, headers: NO_CACHE_HEADERS }
          );
        }
        if (file.size > 25 * 1024 * 1024) {
          return NextResponse.json(
            { success: false, error: "Ảnh vượt quá 25MB" },
            { status: 400, headers: NO_CACHE_HEADERS }
          );
        }
        const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        const filePath = `yearbook/hero-banner-${Date.now()}.${ext}`;
        const arrayBuffer = await file.arrayBuffer();
        const { error: upErr } = await supabase.storage
          .from(BUCKET_NAME)
          .upload(filePath, Buffer.from(arrayBuffer), {
            contentType: file.type || "image/jpeg",
            upsert: false,
            cacheControl: "3600",
          });
        if (upErr) {
          return NextResponse.json(
            { success: false, error: `Lỗi tải ảnh banner lên Cloud: ${upErr.message}` },
            { status: 500, headers: NO_CACHE_HEADERS }
          );
        }
        const { data: pub } = supabase.storage.from(BUCKET_NAME).getPublicUrl(filePath);
        const next: YearbookConfig = {
          ...current,
          heroBannerUrl: pub.publicUrl,
          updatedAt: new Date().toISOString(),
        };
        const saved = await saveYearbookCloud(next, supabase);
        if (!saved.ok) {
          return NextResponse.json(
            { success: false, error: `Không lưu được ảnh banner: ${saved.error}` },
            { status: 500, headers: NO_CACHE_HEADERS }
          );
        }
        return NextResponse.json({ success: true, yearbook: next }, { headers: NO_CACHE_HEADERS });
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

    const next: YearbookConfig = {
      driveUrl:
        typeof body?.driveUrl === "string" && body.driveUrl.trim()
          ? body.driveUrl.trim()
          : current.driveUrl || DEFAULT_REUNION_DRIVE_URL,
      heroBannerUrl:
        typeof body?.heroBannerUrl === "string"
          ? body.heroBannerUrl.trim()
          : current.heroBannerUrl || "",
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
