import { NextRequest, NextResponse } from "next/server";
import { getRequestUser, getServerSupabase, isAdminUser } from "@/lib/supabase/requestAuth";
import {
  NO_CACHE_HEADERS,
  computeAlumniStats,
  loadAuthEmailMap,
  loadDirectoryMaster,
  loadMergedRegistrations,
  loadProfilesFromDb,
  mergeDirectoryWithProfiles,
} from "@/lib/alumni-server";
import { checkRateLimit, isSuspiciousScraperRequest } from "@/lib/rate-limit";

/**
 * GET /api/alumni-data
 * Nguồn dữ liệu hợp nhất duy nhất cho toàn website (Hero stats, EventSection, AlumniDirectory, MigrationMap, DirectoryView).
 * Chống cào dữ liệu & ẩn toàn bộ PII nhạy cảm (SĐT, email, địa chỉ, Facebook, ngày sinh, ghi chú BLL) với khách chưa đăng nhập.
 */
export async function GET(req: NextRequest) {
  if (isSuspiciousScraperRequest(req)) {
    return NextResponse.json(
      { success: false, error: "Forbidden" },
      { status: 403, headers: NO_CACHE_HEADERS }
    );
  }

  const rl = checkRateLimit(req, "alumni-data", { limit: 60, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { success: false, error: "Quá nhiều yêu cầu, vui lòng thử lại sau ít phút." },
      {
        status: 429,
        headers: { ...NO_CACHE_HEADERS, "Retry-After": String(rl.retryAfterSec) },
      }
    );
  }

  try {
    const supabase = getServerSupabase(req);
    const viewer = await getRequestUser(req);
    const isDevAdmin =
      process.env.NODE_ENV === "development" &&
      req.cookies.get("tcdn4_dev_mode")?.value === "admin";
    const canSeePrivateMemberInfo = Boolean(viewer || isDevAdmin);

    const [rawProfiles, masterDirectory, authEmailMap, canSeeAdminNotes] = await Promise.all([
      loadProfilesFromDb(supabase),
      loadDirectoryMaster(supabase),
      canSeePrivateMemberInfo ? loadAuthEmailMap(supabase) : Promise.resolve(new Map<string, string>()),
      isDevAdmin ? Promise.resolve(true) : isAdminUser(viewer, req),
    ]);

    const registrations = await loadMergedRegistrations(supabase, rawProfiles);
    const mergedDirectory = mergeDirectoryWithProfiles(masterDirectory, rawProfiles, authEmailMap);
    const stats = computeAlumniStats(rawProfiles, registrations, mergedDirectory);

    // Ẩn toàn bộ dữ liệu cá nhân nhạy cảm (SĐT, địa chỉ, ngày sinh, email, Facebook, ghi chú BLL) đối với khách chưa đăng nhập
    const profiles = rawProfiles.map((p) => ({
      ...p,
      has_phone: Boolean(p.phone && p.phone.trim().length > 0),
      phone: canSeePrivateMemberInfo ? p.phone : null,
      delivery_address: canSeePrivateMemberInfo ? p.delivery_address : null,
      birthday: canSeePrivateMemberInfo ? p.birthday : null,
    }));

    const directory = mergedDirectory.map((d) => ({
      ...d,
      has_phone: d.has_phone,
      phone: canSeePrivateMemberInfo ? d.phone : null,
      email: canSeePrivateMemberInfo ? d.email : null,
      address: canSeePrivateMemberInfo ? d.address : null,
      birthday: canSeePrivateMemberInfo ? d.birthday : null,
      facebook_url: canSeePrivateMemberInfo ? d.facebook_url : null,
      admin_note: canSeeAdminNotes ? d.admin_note : null,
    }));

    const safeRegistrations = registrations.map((r) => ({
      ...r,
      phone: canSeePrivateMemberInfo ? r.phone : "",
      address: canSeePrivateMemberInfo ? r.address : "",
      paymentRef: canSeeAdminNotes ? r.paymentRef : undefined,
      note: canSeeAdminNotes ? r.note : undefined,
    }));

    return NextResponse.json(
      {
        success: true,
        profiles,
        directory,
        registrations: safeRegistrations,
        stats,
        fetchedAt: Date.now(),
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error("[GET /api/alumni-data] error:", err);
    return NextResponse.json(
      { success: false, error: "Lỗi tải dữ liệu tổng hợp" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
