import { NextRequest, NextResponse } from "next/server";
import { getRequestUser, getServerSupabase, isAdminUser } from "@/lib/supabase/requestAuth";
import {
  NO_CACHE_HEADERS,
  type RegistrationItem,
  cleanPhoneDigits,
  formatShortDate,
  loadManifestRegistrations,
  loadMergedRegistrations,
  saveManifestRegistrations,
} from "@/lib/alumni-server";

/**
 * POST /api/drink-order
 * Lưu/cập nhật nhanh món nước Cafe LIFE (Cơ sở B) cho thành viên ĐÃ ĐĂNG KÝ THAM GIA họp lớp.
 * Chặn tuyệt đối các trường hợp chưa đăng ký đi, không đi hoặc chỉ nhận áo (shirt_only).
 */
export async function POST(req: NextRequest) {
  try {
    const requestUser = await getRequestUser(req);
    const isDevAdmin =
      process.env.NODE_ENV === "development" &&
      req.cookies.get("tcdn4_dev_mode")?.value === "admin";

    const body = await req.json();
    const targetId: string | undefined = body?.id || requestUser?.id;
    const drinkOrder = String(body?.drinkOrder ?? body?.drink_order ?? "").trim().slice(0, 120);
    const drinkNote = String(body?.drinkNote ?? body?.drink_note ?? "").trim().slice(0, 160);

    if (!targetId) {
      return NextResponse.json(
        { success: false, error: "Bạn cần đăng nhập để chọn món nước Cafe LIFE." },
        { status: 401, headers: NO_CACHE_HEADERS }
      );
    }

    const callerIsAdmin = isDevAdmin || (await isAdminUser(requestUser, req));
    if (!isDevAdmin && (!requestUser || (requestUser.id !== targetId && !callerIsAdmin))) {
      return NextResponse.json(
        { success: false, error: "Bạn không có quyền cập nhật món nước của thành viên này." },
        { status: 403, headers: NO_CACHE_HEADERS }
      );
    }

    if (!drinkOrder) {
      return NextResponse.json(
        { success: false, error: "Vui lòng chọn một món nước trong menu Cafe LIFE." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const supabase = getServerSupabase(req);
    const merged = await loadMergedRegistrations(supabase);

    const targetReg = merged.find(
      (r) => (r.id || "").toLowerCase() === targetId.toLowerCase()
    );

    if (!targetReg || targetReg.registrationType === "shirt_only") {
      return NextResponse.json(
        {
          success: false,
          error: "Chỉ thành viên đã đăng ký tham gia trực tiếp ngày họp lớp mới có thể gọi nước tại Cafe LIFE.",
        },
        { status: 403, headers: NO_CACHE_HEADERS }
      );
    }

    const manifest = await loadManifestRegistrations(supabase);
    const targetPhone = cleanPhoneDigits(targetReg.phone);

    const updatedItem: RegistrationItem = {
      ...targetReg,
      createdAt: targetReg.createdAt || formatShortDate(new Date().toISOString()),
      drinkOrder,
      drinkNote: drinkNote || undefined,
    };

    const nextManifest = [
      updatedItem,
      ...manifest.filter((item) => {
        if ((item.id || "").toLowerCase() === targetId.toLowerCase()) return false;
        const iPhone = cleanPhoneDigits(item.phone);
        if (targetPhone.length >= 9 && iPhone === targetPhone) return false;
        return true;
      }),
    ];

    const saved = await saveManifestRegistrations(nextManifest, supabase);
    if (!saved.ok) {
      return NextResponse.json(
        {
          success: false,
          error: `Không thể lưu món nước lên Cloud: ${saved.error || "lỗi storage"}`,
        },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        drinkOrder: updatedItem.drinkOrder,
        drinkNote: updatedItem.drinkNote || "",
        registration: updatedItem,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error("[POST /api/drink-order] error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi máy chủ khi lưu món nước" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
