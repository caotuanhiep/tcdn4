import { NextRequest, NextResponse } from "next/server";
import { getServerSupabase, requireAdmin } from "@/lib/supabase/requestAuth";
import {
  NO_CACHE_HEADERS,
  loadAuthEmailMap,
  loadDirectoryMaster,
  loadProfilesFromDb,
  mergeDirectoryWithProfiles,
  saveDirectoryMaster,
} from "@/lib/alumni-server";
import {
  type DirectoryRegion,
  type MasterDirectoryEntry,
  normalizeCareerField,
  normalizeDirectoryRegion,
} from "@/lib/alumni-directory";

const EDITABLE_DIRECTORY_KEYS = [
  "full_name",
  "official_name",
  "class_name",
  "birthday",
  "phone",
  "email",
  "facebook_url",
  "nickname",
  "hometown",
  "career_field",
  "job_title",
  "company",
  "education",
  "location_region",
  "specific_location",
  "address",
  "marital_status",
  "children_count",
  "bio",
  "admin_note",
] as const;

// PUT /api/admin/directory - Admin cập nhật nhanh bất kỳ thẻ nào trong 132 thành viên (kể cả chưa điểm danh)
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
    const id = String(body?.id || "").trim();
    if (!id) {
      return NextResponse.json(
        { success: false, error: "Thiếu ID thành viên danh bạ" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const supabase = getServerSupabase(req);
    const master = await loadDirectoryMaster(supabase);
    const idx = master.findIndex((m) => m.id === id || m.matched_profile_id === id);

    if (idx < 0) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy thẻ cựu sinh viên này trong danh bạ gốc" },
        { status: 404, headers: NO_CACHE_HEADERS }
      );
    }

    const existing = master[idx];
    const nowIso = new Date().toISOString();
    const updatedEntry: MasterDirectoryEntry = {
      ...existing,
      updated_at: nowIso,
    };

    for (const key of EDITABLE_DIRECTORY_KEYS) {
      if (body[key] === undefined) continue;
      if (key === "class_name") {
        const cls = String(body[key] || "").toUpperCase();
        if (["TC10", "TC11", "TC12"].includes(cls)) {
          updatedEntry.class_name = cls as "TC10" | "TC11" | "TC12";
        }
      } else if (key === "children_count") {
        updatedEntry.children_count =
          body[key] === "" || body[key] === null
            ? null
            : Math.max(0, Math.floor(Number(body[key]) || 0));
      } else if (key === "location_region") {
        const rawReg = String(body[key] || "").trim();
        if (["hcm", "hn", "other", "overseas", "unknown"].includes(rawReg)) {
          updatedEntry.location_region = rawReg as DirectoryRegion;
        }
      } else {
        const val = body[key] === null ? null : String(body[key]).trim() || null;
        (updatedEntry as any)[key] = val;
      }
    }

    // Tự suy lại ngành nghề nếu Admin sửa chức danh/công ty mà không chọn lại career_field
    if (body.career_field === undefined && (body.job_title !== undefined || body.company !== undefined)) {
      updatedEntry.career_field = normalizeCareerField(
        updatedEntry.career_field,
        updatedEntry.job_title,
        updatedEntry.company
      );
    }

    // Chuẩn hóa lại vùng nếu Admin sửa specific_location mà location_region đang unknown
    if (
      body.location_region === undefined &&
      body.specific_location !== undefined &&
      updatedEntry.location_region === "unknown"
    ) {
      updatedEntry.location_region = normalizeDirectoryRegion(
        undefined,
        updatedEntry.specific_location,
        Boolean(updatedEntry.matched_profile_id)
      );
    }

    master[idx] = updatedEntry;
    const savedMaster = await saveDirectoryMaster(master, supabase);
    if (!savedMaster.ok) {
      return NextResponse.json(
        { success: false, error: savedMaster.error || "Không lưu được danh bạ lên Cloud" },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    // Nếu thẻ này đã liên kết với hồ sơ đã check-in trên public.profiles -> đồng bộ sang DB luôn
    const targetProfileId = updatedEntry.matched_profile_id || (body.matched_profile_id ? String(body.matched_profile_id) : null);
    if (targetProfileId) {
      const dbPatch: Record<string, any> = { updated_at: nowIso };
      if (body.full_name !== undefined) dbPatch.full_name = updatedEntry.full_name;
      if (body.class_name !== undefined) dbPatch.class_name = updatedEntry.class_name;
      if (body.job_title !== undefined) dbPatch.job_title = updatedEntry.job_title || "";
      if (body.company !== undefined) dbPatch.company = updatedEntry.company || "";
      if (body.phone !== undefined) dbPatch.phone = updatedEntry.phone || "";
      if (body.birthday !== undefined) dbPatch.birthday = updatedEntry.birthday || null;
      if (body.specific_location !== undefined) dbPatch.specific_location = updatedEntry.specific_location || "";
      if (body.address !== undefined) dbPatch.delivery_address = updatedEntry.address || "";
      if (body.marital_status !== undefined && (updatedEntry.marital_status === "single" || updatedEntry.marital_status === "married")) {
        dbPatch.marital_status = updatedEntry.marital_status;
      }
      if (body.children_count !== undefined && updatedEntry.children_count !== null) {
        dbPatch.children_count = updatedEntry.children_count;
      }
      if (body.bio !== undefined) dbPatch.bio = updatedEntry.bio || "";
      if (body.location_region !== undefined) {
        dbPatch.location_region =
          updatedEntry.location_region === "unknown" ? "hcm" : updatedEntry.location_region;
      }
      if (Object.keys(dbPatch).length > 1) {
        await supabase.from("profiles").update(dbPatch).eq("id", targetProfileId);
      }
    }

    const [rawProfiles, authEmailMap] = await Promise.all([
      loadProfilesFromDb(supabase),
      loadAuthEmailMap(supabase),
    ]);
    const merged = mergeDirectoryWithProfiles(master, rawProfiles, authEmailMap);
    const updatedMember = merged.find((m) => m.id === updatedEntry.id) || updatedEntry;

    return NextResponse.json(
      {
        success: true,
        message: `Đã cập nhật thông tin cho ${updatedEntry.full_name}!`,
        member: updatedMember,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi cập nhật danh bạ" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
