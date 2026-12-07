import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getServerSupabase, requireAdmin } from "@/lib/supabase/requestAuth";
import { BUCKET_NAME, NO_CACHE_HEADERS } from "@/lib/alumni-server";

const MAX_AVATAR_BYTES = 8 * 1024 * 1024; // 8MB

// POST /api/admin/users/avatar - Admin tải lên & cập nhật ảnh đại diện (avatar) cho bất kỳ thành viên nào
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status, headers: NO_CACHE_HEADERS }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const userId = String(formData.get("userId") || "").trim();

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy tệp ảnh đại diện cần tải lên" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    if (file.size <= 0 || file.size > MAX_AVATAR_BYTES) {
      return NextResponse.json(
        { success: false, error: "Dung lượng ảnh đại diện phải nhỏ hơn 8MB" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const mime = (file.type || "").toLowerCase();
    if (!mime.startsWith("image/")) {
      return NextResponse.json(
        { success: false, error: "Chỉ hỗ trợ định dạng ảnh (JPG, PNG, WEBP, HEIC)" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const rawExt = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const safeExt = rawExt || "jpg";
    const safeId = (userId || "member").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 36);
    const storagePath = `avatars/admin_${safeId}_${Date.now()}_${crypto.randomBytes(3).toString("hex")}.${safeExt}`;

    const supabase = getServerSupabase(req);
    const arrayBuffer = await file.arrayBuffer();

    const { error: uploadError } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(storagePath, Buffer.from(arrayBuffer), {
        contentType: file.type || "image/jpeg",
        upsert: false,
        cacheControl: "31536000",
      });

    if (uploadError) {
      return NextResponse.json(
        { success: false, error: `Không tải được ảnh lên Storage: ${uploadError.message}` },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    const { data: pub } = supabase.storage.from(BUCKET_NAME).getPublicUrl(storagePath);
    const publicUrl = pub.publicUrl;

    let updatedUser = null;
    if (userId) {
      const { data: profileRow, error: updateErr } = await supabase
        .from("profiles")
        .update({
          avatar_url: publicUrl,
          updated_at: new Date().toISOString(),
        })
        .eq("id", userId)
        .select("*")
        .maybeSingle();

      if (updateErr) {
        return NextResponse.json(
          { success: false, error: `Đã tải ảnh nhưng lỗi lưu DB: ${updateErr.message}` },
          { status: 500, headers: NO_CACHE_HEADERS }
        );
      }
      updatedUser = profileRow;
    }

    return NextResponse.json(
      {
        success: true,
        url: publicUrl,
        user: updatedUser,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi tải ảnh đại diện";
    return NextResponse.json(
      { success: false, error: msg },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
