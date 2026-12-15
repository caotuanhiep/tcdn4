import { NextRequest, NextResponse } from "next/server";
import {
  getRequestUser,
  getServerSupabase,
  isAdminUser,
  requireAdmin,
  SUPER_ADMIN_EMAIL,
} from "@/lib/supabase/requestAuth";
import {
  NO_CACHE_HEADERS,
  VALID_PROFILE_COLUMNS,
  loadDirectoryMaster,
  loadProfilesFromDb,
  saveDirectoryMaster,
  syncProfileToRegistrations,
} from "@/lib/alumni-server";
import { normalizeDirectoryRegion } from "@/lib/alumni-directory";
import { checkRateLimit, isSuspiciousScraperRequest } from "@/lib/rate-limit";

// GET /api/profile?id=... hoặc /api/profile?all=true (chỉ Admin)
export async function GET(req: NextRequest) {
  if (isSuspiciousScraperRequest(req)) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403, headers: NO_CACHE_HEADERS });
  }
  const rl = checkRateLimit(req, "profile-get", { limit: 40, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json({ success: false, error: "Quá nhiều yêu cầu" }, { status: 429, headers: NO_CACHE_HEADERS });
  }

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const all = searchParams.get("all") === "true";
    const supabase = getServerSupabase(req);

    if (all) {
      const auth = await requireAdmin(req);
      if (!auth.ok) {
        return NextResponse.json(
          { success: false, error: auth.error },
          { status: auth.status, headers: NO_CACHE_HEADERS }
        );
      }
      const profiles = await loadProfilesFromDb(supabase);
      return NextResponse.json(
        { success: true, profiles },
        { headers: NO_CACHE_HEADERS }
      );
    }

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Thiếu ID thành viên" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const viewer = await getRequestUser(req);
    const isDevAdmin =
      process.env.NODE_ENV === "development" &&
      req.cookies.get("tcdn4_dev_mode")?.value === "admin";
    const canSeePii = Boolean(viewer || isDevAdmin);

    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    if (!data) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy hồ sơ", profile: null },
        { status: 404, headers: NO_CACHE_HEADERS }
      );
    }

    const safeProfile = canSeePii
      ? data
      : { ...data, phone: null, delivery_address: null, birthday: null };

    return NextResponse.json(
      { success: true, profile: safeProfile },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi đọc hồ sơ" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

// POST /api/profile - Ghi trực tiếp & ghi đè vào bảng public.profiles trên Supabase DB
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const requestUser = await getRequestUser(req);
    const isDevAdmin =
      process.env.NODE_ENV === "development" &&
      req.cookies.get("tcdn4_dev_mode")?.value === "admin";

    const targetId: string | undefined = body?.id || requestUser?.id;
    if (!targetId) {
      return NextResponse.json(
        { success: false, error: "Bạn cần đăng nhập để lưu hồ sơ" },
        { status: 401, headers: NO_CACHE_HEADERS }
      );
    }

    // Kiểm tra quyền: chỉ chính chủ hoặc Admin mới được cập nhật hồ sơ này
    const callerIsAdmin = isDevAdmin || (await isAdminUser(requestUser, req));
    if (!isDevAdmin && (!requestUser || (requestUser.id !== targetId && !callerIsAdmin))) {
      return NextResponse.json(
        { success: false, error: "Bạn không có quyền chỉnh sửa hồ sơ này" },
        { status: 403, headers: NO_CACHE_HEADERS }
      );
    }

    const supabase = getServerSupabase(req);

    // Đọc bản ghi hiện tại trong DB (nếu đã có) để giữ nguyên role & các trường không gửi lên
    const { data: existingRow } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", targetId)
      .maybeSingle();

    const cleanUpdates: Record<string, any> = {
      id: targetId,
      updated_at: new Date().toISOString(),
    };

    for (const key of VALID_PROFILE_COLUMNS) {
      if (key === "id" || key === "role") continue;
      if (body[key] !== undefined) {
        // Chuẩn hóa giá trị rỗng cho trường DATE (birthday) tránh lỗi PostgreSQL invalid input syntax for type date
        if (key === "birthday" && body[key] === "") {
          cleanUpdates[key] = null;
        } else if (key === "children_count" && body[key] !== null && body[key] !== "") {
          cleanUpdates[key] = Number(body[key]);
        } else {
          cleanUpdates[key] = body[key];
        }
      }
    }

    // QUAN TRỌNG: Bảng profiles trên Supabase có thể đang đặt DEFAULT 'attending' cho cột attendance_status.
    // Khi thành viên lần đầu lưu Bước 1 (chưa có dòng hoặc chưa từng lưu SĐT) và chưa chọn tham gia ở Bước 2,
    // gán rõ NULL để không bị tự đánh dấu đã đăng ký 15 năm trước khi sang Bước 2!
    const isUntouchedDefaultAttending =
      existingRow?.attendance_status === "attending" &&
      !existingRow?.phone?.trim() &&
      !existingRow?.delivery_address?.trim();
    const isFirstCheckin = !existingRow || !existingRow.phone?.trim();
    if ((isFirstCheckin || isUntouchedDefaultAttending) && body.attendance_status === undefined) {
      cleanUpdates.attendance_status = null;
    }

    // Bảo vệ role: thành viên thường không thể tự đổi role, giữ role hiện có trong DB
    if (callerIsAdmin && body.role && ["member", "committee", "admin"].includes(body.role)) {
      cleanUpdates.role = body.role;
    } else if (existingRow?.role) {
      cleanUpdates.role = existingRow.role;
    } else if ((requestUser?.email || "").toLowerCase() === SUPER_ADMIN_EMAIL) {
      cleanUpdates.role = "admin";
    } else {
      cleanUpdates.role = "member";
    }

    const { data: savedProfile, error: saveError } = await supabase
      .from("profiles")
      .upsert(cleanUpdates, { onConflict: "id" })
      .select()
      .single();

    if (saveError || !savedProfile) {
      console.error("[POST /api/profile] Supabase upsert failed:", saveError);
      return NextResponse.json(
        {
          success: false,
          error:
            saveError?.message ||
            "Không thể ghi hồ sơ vào database gốc (kiểm tra quyền RLS hoặc đăng nhập lại)",
        },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    // Đồng bộ tên, lớp, size áo, địa chỉ, số người thân đi cùng, món nước Cafe LIFE, trạng thái tham gia sang danh sách đăng ký 15 năm
    const rawGuests = body.guests_count ?? body.guestsCount;
    const parsedGuestsCount =
      rawGuests !== undefined && rawGuests !== null && rawGuests !== "" && Number.isFinite(Number(rawGuests))
        ? Math.max(0, Math.min(20, Math.floor(Number(rawGuests))))
        : undefined;
    const rawDrinkOrder = body.drink_order ?? body.drinkOrder;
    const rawDrinkNote = body.drink_note ?? body.drinkNote;
    try {
      await syncProfileToRegistrations(savedProfile, supabase, {
        guestsCount: parsedGuestsCount,
        drinkOrder: typeof rawDrinkOrder === "string" ? rawDrinkOrder.slice(0, 120) : undefined,
        drinkNote: typeof rawDrinkNote === "string" ? rawDrinkNote.slice(0, 160) : undefined,
      });
    } catch (syncErr) {
      console.warn("[POST /api/profile] syncProfileToRegistrations warning:", syncErr);
    }

    // Khớp & đồng bộ hồ sơ vừa lưu vào đúng thẻ trong danh bạ 132 thành viên (alumni-master.json)
    const claimedDirectoryId =
      typeof body?.claimed_directory_id === "string" ? body.claimed_directory_id.trim() : "";
    try {
      const master = await loadDirectoryMaster(supabase);
      if (master.length > 0) {
        let idx = master.findIndex((m) => m.matched_profile_id === targetId);
        if (idx < 0 && claimedDirectoryId) {
          const candIdx = master.findIndex((m) => m.id === claimedDirectoryId);
          if (
            candIdx >= 0 &&
            (!master[candIdx].matched_profile_id || master[candIdx].matched_profile_id === targetId)
          ) {
            idx = candIdx;
          }
        }
        if (idx < 0 && requestUser?.email) {
          const uEmail = requestUser.email.toLowerCase();
          const emailIdx = master.findIndex(
            (m) => !m.matched_profile_id && (m.email || "").toLowerCase() === uEmail
          );
          if (emailIdx >= 0) idx = emailIdx;
        }

        if (idx >= 0) {
          const cur = master[idx];
          master[idx] = {
            ...cur,
            matched_profile_id: targetId,
            full_name: (savedProfile.full_name || "").trim() || cur.full_name,
            class_name: (["TC10", "TC11", "TC12"].includes(savedProfile.class_name)
              ? savedProfile.class_name
              : cur.class_name) as "TC10" | "TC11" | "TC12",
            phone: (savedProfile.phone || "").trim() || cur.phone || null,
            email: cur.email || (requestUser?.email ? requestUser.email.toLowerCase() : null),
            facebook_url:
              typeof body?.facebook_url === "string"
                ? body.facebook_url.trim() || null
                : cur.facebook_url || null,
            birthday: savedProfile.birthday || cur.birthday || null,
            job_title: (savedProfile.job_title || "").trim() || cur.job_title || null,
            company: (savedProfile.company || "").trim() || cur.company || null,
            location_region: normalizeDirectoryRegion(
              savedProfile.location_region,
              savedProfile.specific_location,
              true
            ),
            specific_location:
              (savedProfile.specific_location || "").trim() || cur.specific_location || null,
            address: (savedProfile.delivery_address || "").trim() || cur.address || null,
            marital_status: savedProfile.marital_status || cur.marital_status || null,
            children_count:
              typeof savedProfile.children_count === "number"
                ? savedProfile.children_count
                : cur.children_count ?? null,
            bio: (savedProfile.bio || "").trim() || cur.bio || null,
            avatar_url: savedProfile.avatar_url || cur.avatar_url || null,
            attendance_status: savedProfile.attendance_status ?? cur.attendance_status ?? null,
            updated_at: savedProfile.updated_at || new Date().toISOString(),
          };
          await saveDirectoryMaster(master, supabase);
        }
      }
    } catch (dirErr) {
      console.warn("[POST /api/profile] directory claim sync warning:", dirErr);
    }

    return NextResponse.json(
      { success: true, profile: savedProfile },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error("[POST /api/profile] exception:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi cập nhật hồ sơ" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
