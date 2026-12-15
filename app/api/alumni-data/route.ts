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

/**
 * GET /api/alumni-data
 * Nguồn dữ liệu hợp nhất duy nhất cho toàn website (Hero stats, EventSection, AlumniDirectory, MigrationMap, DirectoryView).
 */
export async function GET(req: NextRequest) {
  try {
    const supabase = getServerSupabase(req);
    const [viewer, rawProfiles, masterDirectory, authEmailMap] = await Promise.all([
      getRequestUser(req),
      loadProfilesFromDb(supabase),
      loadDirectoryMaster(supabase),
      loadAuthEmailMap(supabase),
    ]);

    const isDevAdmin =
      process.env.NODE_ENV === "development" &&
      req.cookies.get("tcdn4_dev_mode")?.value === "admin";
    const canSeePhone = Boolean(viewer || isDevAdmin);
    const canSeeAdminNotes = isDevAdmin || (await isAdminUser(viewer, req));

    const registrations = await loadMergedRegistrations(supabase, rawProfiles);
    const mergedDirectory = mergeDirectoryWithProfiles(masterDirectory, rawProfiles, authEmailMap);
    const stats = computeAlumniStats(rawProfiles, registrations, mergedDirectory);

    // Ẩn số điện thoại ở tầng API đối với khách chưa đăng nhập để bảo mật danh bạ
    const profiles = rawProfiles.map((p) => ({
      ...p,
      has_phone: Boolean(p.phone && p.phone.trim().length > 0),
      phone: canSeePhone ? p.phone : null,
    }));

    const directory = mergedDirectory.map((d) => ({
      ...d,
      has_phone: d.has_phone,
      phone: canSeePhone ? d.phone : null,
      email: canSeePhone ? d.email : null,
      address: canSeePhone ? d.address : null,
      admin_note: canSeeAdminNotes ? d.admin_note : null,
    }));

    const safeRegistrations = registrations.map((r) => ({
      ...r,
      phone: canSeePhone ? r.phone : "",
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
      { success: false, error: err?.message || "Lỗi tải dữ liệu tổng hợp" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
