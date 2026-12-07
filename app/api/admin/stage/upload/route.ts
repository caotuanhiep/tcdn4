import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getServerSupabase, requireAdmin } from "@/lib/supabase/requestAuth";
import { NO_CACHE_HEADERS } from "@/lib/alumni-server";
import { ensurePrivateBucket, PRIVATE_STORAGE_BUCKET } from "@/lib/private-storage";

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50MB (Supabase standard limit)

// POST /api/admin/stage/upload - Admin upload ảnh, nhạc MP3, hoặc video ngắn vào bucket kín alumni-private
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
    const kind = String(formData.get("kind") || "media").toLowerCase();

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy tệp cần tải lên" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Dung lượng tệp vượt quá 50MB. Với video dài/nặng, hãy dùng nút 'Nạp file từ máy tính' (không giới hạn dung lượng, 0 lag) hoặc dán link video!",
        },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const mime = (file.type || "").toLowerCase();
    const isValidMime =
      mime.startsWith("image/") ||
      mime.startsWith("audio/") ||
      mime.startsWith("video/") ||
      mime === "application/octet-stream";

    if (!isValidMime) {
      return NextResponse.json(
        { success: false, error: "Chỉ hỗ trợ ảnh, âm thanh (MP3/WAV/M4A) hoặc video (MP4/WEBM/MOV)" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const rawExt = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const safeExt =
      rawExt ||
      (mime.startsWith("audio/") ? "mp3" : mime.startsWith("video/") ? "mp4" : "jpg");
    const safeKind = kind.replace(/[^a-z0-9_-]/g, "") || "media";
    const uniqueName = `${safeKind}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}.${safeExt}`;
    const storagePath = `stage-media/${uniqueName}`;

    const supabase = getServerSupabase(req);
    await ensurePrivateBucket(supabase);

    const arrayBuffer = await file.arrayBuffer();
    const { error: uploadError } = await supabase.storage
      .from(PRIVATE_STORAGE_BUCKET)
      .upload(storagePath, Buffer.from(arrayBuffer), {
        contentType: file.type || "application/octet-stream",
        upsert: false,
        cacheControl: "3600",
      });

    if (uploadError) {
      return NextResponse.json(
        { success: false, error: `Không tải lên được Cloud kín: ${uploadError.message}` },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    // Trả về URL proxy nội bộ chỉ Admin truy cập được (không lộ file public)
    const proxyUrl = `/api/admin/stage/media?path=${encodeURIComponent(storagePath)}`;
    return NextResponse.json(
      {
        success: true,
        url: proxyUrl,
        storagePath,
        fileName: file.name,
        mime,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi tải tệp lên máy chủ";
    return NextResponse.json(
      { success: false, error: msg },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
