import { NextRequest, NextResponse } from "next/server";
import { getServerSupabase, requireAdmin } from "@/lib/supabase/requestAuth";
import { PRIVATE_STORAGE_BUCKET } from "@/lib/private-storage";

// GET /api/admin/stage/media?path=stage-media/... - Cấp signed URL ngắn hạn chỉ cho Admin xem ảnh/nhạc/video kín
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }

  const rawPath = req.nextUrl.searchParams.get("path") || "";
  if (!rawPath || !rawPath.startsWith("stage-media/") || rawPath.includes("..")) {
    return NextResponse.json({ success: false, error: "Đường dẫn tệp không hợp lệ" }, { status: 400 });
  }

  try {
    const supabase = getServerSupabase(req);
    const { data, error } = await supabase.storage
      .from(PRIVATE_STORAGE_BUCKET)
      .createSignedUrl(rawPath, 60 * 60); // 1 giờ

    if (error || !data?.signedUrl) {
      return NextResponse.json(
        { success: false, error: error?.message || "Không tìm thấy tệp" },
        { status: 404 }
      );
    }

    return NextResponse.redirect(data.signedUrl, {
      status: 302,
      headers: {
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi tải tệp kín";
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
