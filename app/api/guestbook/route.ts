import { NextRequest, NextResponse } from "next/server";
import { getRequestUser, getServerSupabase, requireAdmin } from "@/lib/supabase/requestAuth";
import { BUCKET_NAME, NO_CACHE_HEADERS } from "@/lib/alumni-server";
import { checkRateLimit } from "@/lib/rate-limit";

const GUESTBOOK_PATH = "settings/guestbook.json";

export interface GuestbookEntry {
  id: string;
  userId?: string;
  name: string;
  className: string;
  time: string;
  createdAt?: string;
  message: string;
  likes: number;
}

async function loadGuestbook(req?: NextRequest): Promise<GuestbookEntry[]> {
  const supabase = getServerSupabase(req);
  try {
    const { data: pub } = supabase.storage.from(BUCKET_NAME).getPublicUrl(GUESTBOOK_PATH);
    if (pub?.publicUrl) {
      const res = await fetch(`${pub.publicUrl}?t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const parsed = JSON.parse(await res.text());
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch {}

  try {
    const { data, error } = await supabase.storage.from(BUCKET_NAME).download(GUESTBOOK_PATH);
    if (!error && data) {
      const parsed = JSON.parse(await data.text());
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}

  return [];
}

async function saveGuestbook(entries: GuestbookEntry[], req?: NextRequest) {
  const supabase = getServerSupabase(req);
  const { error } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(GUESTBOOK_PATH, Buffer.from(JSON.stringify(entries, null, 2), "utf-8"), {
      contentType: "application/json; charset=utf-8",
      upsert: true,
      cacheControl: "0",
    });
  return { ok: !error, error: error?.message };
}

export async function GET(req: NextRequest) {
  const messages = await loadGuestbook(req);
  return NextResponse.json({ success: true, messages }, { headers: NO_CACHE_HEADERS });
}

export async function POST(req: NextRequest) {
  const rl = checkRateLimit(req, "guestbook-post", { limit: 10, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json({ success: false, error: "Quá nhiều yêu cầu, vui lòng thử lại sau." }, { status: 429, headers: NO_CACHE_HEADERS });
  }
  try {
    const user = await getRequestUser(req);
    const isDevAdmin =
      process.env.NODE_ENV === "development" &&
      req.cookies.get("tcdn4_dev_mode")?.value === "admin";
    if (!user && !isDevAdmin) {
      return NextResponse.json(
        { success: false, error: "Vui lòng đăng nhập để ghi lời nhắn vào Sổ Lưu Bút" },
        { status: 401, headers: NO_CACHE_HEADERS }
      );
    }

    const body = await req.json();
    const name = String(body?.name || "").trim();
    const message = String(body?.message || "").trim();
    const className = String(body?.className || "TC10").trim();

    if (!name || !message) {
      return NextResponse.json(
        { success: false, error: "Thiếu tên hoặc nội dung lời nhắn" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const now = new Date();
    const entry: GuestbookEntry = {
      id: `gb-${Date.now()}`,
      userId: user?.id,
      name,
      className,
      time: now.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }),
      createdAt: now.toISOString(),
      message,
      likes: 1,
    };

    const current = await loadGuestbook(req);

    // Chống gửi trùng lặp khi bấm nhanh 2 lần trong vòng 2 phút
    const normName = name.toLowerCase();
    const normMsg = message.toLowerCase();
    const recentDup = current.find((m) => {
      if ((m.name || "").trim().toLowerCase() !== normName) return false;
      if ((m.message || "").trim().toLowerCase() !== normMsg) return false;
      if (!m.createdAt) return true;
      const diffMs = Math.abs(now.getTime() - new Date(m.createdAt).getTime());
      return diffMs < 120_000;
    });
    if (recentDup) {
      return NextResponse.json(
        { success: true, entry: recentDup, messages: current, deduplicated: true },
        { headers: NO_CACHE_HEADERS }
      );
    }

    const updated = [entry, ...current].slice(0, 200);
    const saved = await saveGuestbook(updated, req);

    if (!saved.ok) {
      return NextResponse.json(
        { success: false, error: `Không thể lưu lời nhắn lên Cloud: ${saved.error}` },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json({ success: true, entry, messages: updated }, { headers: NO_CACHE_HEADERS });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi gửi lưu bút" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

export async function PUT(req: NextRequest) {
  const rl = checkRateLimit(req, "guestbook-like", { limit: 30, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json({ success: false, error: "Quá nhiều thao tác thả tim" }, { status: 429, headers: NO_CACHE_HEADERS });
  }
  try {
    const body = await req.json();
    const id = String(body?.id || "");
    const delta = body?.delta === -1 ? -1 : 1;
    if (!id) {
      return NextResponse.json({ success: false, error: "Thiếu ID" }, { status: 400 });
    }

    const current = await loadGuestbook(req);
    const updated = current.map((m) =>
      m.id === id ? { ...m, likes: Math.max(0, (m.likes || 0) + delta) } : m
    );
    await saveGuestbook(updated, req);
    return NextResponse.json({ success: true, messages: updated }, { headers: NO_CACHE_HEADERS });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Lỗi thả tim" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status, headers: NO_CACHE_HEADERS }
    );
  }

  try {
    let id = req.nextUrl.searchParams.get("id") || "";
    if (!id) {
      const body = await req.json().catch(() => ({}));
      id = String(body?.id || "").trim();
    }

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Thiếu ID lời nhắn cần xóa" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const current = await loadGuestbook(req);
    const exists = current.some((m) => m.id === id);
    if (!exists) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy lời nhắn cần xóa" },
        { status: 404, headers: NO_CACHE_HEADERS }
      );
    }

    const updated = current.filter((m) => m.id !== id);
    const saved = await saveGuestbook(updated, req);
    if (!saved.ok) {
      return NextResponse.json(
        { success: false, error: `Không thể xóa lời nhắn trên Cloud: ${saved.error}` },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, deletedId: id, messages: updated },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi xóa lưu bút" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
