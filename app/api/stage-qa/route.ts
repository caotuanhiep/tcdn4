import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/requestAuth";
import { BUCKET_NAME, NO_CACHE_HEADERS } from "@/lib/alumni-server";
import { checkRateLimit } from "@/lib/rate-limit";

const STAGE_QA_PATH = "settings/stage-qa.json";

export interface StageQaItem {
  id: string;
  category: "question" | "wish";
  isAnonymous: boolean;
  senderName: string;
  className: string;
  targetName?: string;
  content: string;
  createdAt: string;
  answered: boolean;
}

async function loadQaItems(): Promise<StageQaItem[]> {
  const supabase = getSupabaseAdmin();
  try {
    const { data: pub } = supabase.storage.from(BUCKET_NAME).getPublicUrl(STAGE_QA_PATH);
    if (pub?.publicUrl) {
      const res = await fetch(`${pub.publicUrl}?t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const parsed = JSON.parse(await res.text());
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch {
    // fallback download
  }

  try {
    const { data, error } = await supabase.storage.from(BUCKET_NAME).download(STAGE_QA_PATH);
    if (!error && data) {
      const parsed = JSON.parse(await data.text());
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // empty
  }

  return [];
}

async function saveQaItems(items: StageQaItem[]): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(STAGE_QA_PATH, Buffer.from(JSON.stringify(items, null, 2), "utf-8"), {
      contentType: "application/json; charset=utf-8",
      upsert: true,
      cacheControl: "0",
    });
  return { ok: !error, error: error?.message };
}

// GET /api/stage-qa - Lấy danh sách câu hỏi & lời chúc realtime
export async function GET() {
  try {
    const items = await loadQaItems();
    return NextResponse.json(
      { success: true, items, total: items.length },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi tải danh sách câu hỏi" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

// POST /api/stage-qa - Khách quét QR gửi câu hỏi / lời chúc (KHÔNG cần đăng nhập, hỗ trợ Ẩn danh)
export async function POST(req: NextRequest) {
  const rl = checkRateLimit(req, "stage-qa-post", { limit: 8, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { success: false, error: "Bạn gửi quá nhanh, vui lòng đợi vài giây nhé!" },
      { status: 429, headers: NO_CACHE_HEADERS }
    );
  }
  try {
    const body = await req.json();
    const content = String(body?.content || "").trim().slice(0, 500);
    const category: "question" | "wish" = body?.category === "wish" ? "wish" : "question";
    const isAnonymous = Boolean(body?.isAnonymous);
    const rawSender = String(body?.senderName || "").trim().slice(0, 80);
    const rawClass = String(body?.className || "").trim().slice(0, 30);
    const targetName = String(body?.targetName || "").trim().slice(0, 80);

    if (content.length < 2) {
      return NextResponse.json(
        { success: false, error: "Vui lòng nhập nội dung câu hỏi hoặc lời chúc của bạn nhé!" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const senderName = isAnonymous ? "Thành viên ẩn danh" : rawSender || "Thành viên ẩn danh";
    const className = isAnonymous ? "" : rawClass;

    const item: StageQaItem = {
      id: `qa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category,
      isAnonymous: isAnonymous || !rawSender,
      senderName,
      className,
      targetName: targetName || undefined,
      content,
      createdAt: new Date().toISOString(),
      answered: false,
    };

    const current = await loadQaItems();
    const updated = [item, ...current].slice(0, 300);
    const saved = await saveQaItems(updated);

    if (!saved.ok) {
      return NextResponse.json(
        { success: false, error: `Không thể gửi lúc này: ${saved.error || "lỗi lưu trữ"}` },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, item, total: updated.length },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi gửi câu hỏi" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

// PATCH /api/stage-qa - Admin đánh dấu đã trả lời / chưa trả lời
export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status, headers: NO_CACHE_HEADERS }
    );
  }

  try {
    const body = await req.json();
    const id = String(body?.id || "");
    if (!id) {
      return NextResponse.json(
        { success: false, error: "Thiếu ID câu hỏi" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const current = await loadQaItems();
    const updated = current.map((item) =>
      item.id === id
        ? {
            ...item,
            answered: typeof body.answered === "boolean" ? body.answered : !item.answered,
          }
        : item
    );

    const saved = await saveQaItems(updated);
    if (!saved.ok) {
      return NextResponse.json(
        { success: false, error: saved.error || "Không lưu được trạng thái" },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json({ success: true, items: updated }, { headers: NO_CACHE_HEADERS });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi cập nhật câu hỏi" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

// DELETE /api/stage-qa?id=... hoặc ?all=true - Admin xóa câu hỏi
export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status, headers: NO_CACHE_HEADERS }
    );
  }

  try {
    const { searchParams } = new URL(req.url);
    const deleteAll = searchParams.get("all") === "true";
    const id = searchParams.get("id");

    const updated = deleteAll ? [] : (await loadQaItems()).filter((item) => item.id !== id);
    const saved = await saveQaItems(updated);
    if (!saved.ok) {
      return NextResponse.json(
        { success: false, error: saved.error || "Không xóa được câu hỏi" },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json({ success: true, items: updated }, { headers: NO_CACHE_HEADERS });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi xóa câu hỏi" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
