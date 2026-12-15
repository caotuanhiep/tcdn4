import type { SupabaseClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { Profile } from "@/types/database";
import {
  type DirectoryMember,
  type MasterDirectoryEntry,
  cleanPhoneDigitsDir,
  normalizeCareerField,
  normalizeDirectoryRegion,
  normalizeVietnameseText,
} from "@/lib/alumni-directory";

export const BUCKET_NAME = "alumni-media";
export const REGISTRATIONS_MANIFEST_PATH = "registrations/registrations-manifest.json";
export const DIRECTORY_MASTER_PATH = "directory/alumni-master.json";
const LOCAL_DIRECTORY_MASTER_PATH = path.join(process.cwd(), "data", "alumni-master.json");

export const VALID_PROFILE_COLUMNS = [
  "id",
  "full_name",
  "class_name",
  "job_title",
  "company",
  "location_region",
  "specific_location",
  "phone",
  "avatar_url",
  "birthday",
  "marital_status",
  "children_count",
  "attendance_status",
  "shirt_size",
  "delivery_address",
  "bio",
  "role",
] as const;

export const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

export interface ExtraShirtItem {
  size: string;
  quantity: number;
  note?: string;
}

export interface RegistrationItem {
  id: string;
  fullName: string;
  className: "TC10" | "TC11" | "TC12";
  phone: string;
  shirtSize: string;
  extraShirts?: ExtraShirtItem[];
  address: string;
  avatarUrl?: string;
  guestsCount?: number;
  registrationType?: "attending" | "attending_free" | "shirt_only";
  status: "confirmed" | "pending";
  paidAmount: number;
  createdAt: string;
  confirmedAt?: string;
  paymentRef?: string;
  note?: string;
  drinkOrder?: string;
  drinkNote?: string;
}

export function normalizeExtraShirts(raw: unknown): ExtraShirtItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned: ExtraShirtItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const size = String((entry as any).size || "").trim();
    const quantity = Math.max(0, Math.floor(Number((entry as any).quantity) || 0));
    if (!size || quantity <= 0) continue;
    const note = String((entry as any).note || "").trim();
    cleaned.push(note ? { size, quantity, note } : { size, quantity });
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

export function getRegistrationShirtCount(reg?: Pick<RegistrationItem, "extraShirts"> | null): number {
  const extraCount = Array.isArray(reg?.extraShirts)
    ? reg!.extraShirts.reduce((sum, item) => sum + Math.max(0, Math.floor(Number(item.quantity) || 0)), 0)
    : 0;
  return 1 + extraCount;
}

export interface AlumniStats {
  totalCohortCount: number;
  checkedInCount: number;
  searchingCount: number;
  attendingCount: number;
  shirtOnlyCount: number;
  confirmedCount: number;
  pendingCount: number;
  singleCount: number;
  classCounts: {
    all: number;
    TC10: number;
    TC11: number;
    TC12: number;
  };
  regionCounts: {
    all: number;
    hcm: number;
    hn: number;
    other: number;
    overseas: number;
  };
}

export function cleanPhoneDigits(phone?: string | null): string {
  return (phone || "").replace(/[^0-9]/g, "");
}

export function normalizeRegion(
  region?: string | null,
  specificLocation?: string | null
): "hcm" | "hn" | "other" | "overseas" {
  const r = (region || "").trim().toLowerCase();
  const s = (specificLocation || "").trim().toLowerCase();

  // 1. Ưu tiên tuyệt đối giá trị location_region rõ ràng từ DB (tránh nhầm "Thủ Đức" -> "Đức", "Mỹ Tho" -> "Mỹ"...)
  if (r === "hcm" || r.includes("hồ chí minh") || r.includes("sài gòn")) return "hcm";
  if (r === "hn" || r.includes("hà nội")) return "hn";
  if (r === "overseas" || r.includes("nước ngoài") || r.includes("ngoại") || r.includes("quốc tế")) {
    return "overseas";
  }
  if (r === "dn" || r === "other" || r.includes("đà nẵng") || r.includes("tỉnh")) {
    return "other";
  }

  // 2. Chỉ suy đoán theo specificLocation khi location_region bị bỏ trống
  if (s.includes("hà nội")) return "hn";
  if (s.includes("hồ chí minh") || s.includes("sài gòn") || s.includes("thủ đức")) return "hcm";
  if (
    /quốc tế|nước ngoài|australia|singapore|canada|nhật bản|hàn quốc|châu âu|hoa kỳ|united states|\b(usa|uk|us|germany|france|japan|korea)\b/i.test(
      s
    )
  ) {
    return "overseas";
  }
  if (
    /đà nẵng|nha trang|khánh hòa|huế|cần thơ|hải phòng|bình dương|đồng nai|vũng tàu|đà lạt|lâm đồng|quảng nam|quy nhơn|bình định/i.test(
      s
    )
  ) {
    return "other";
  }
  return "hcm";
}

export function formatShortDate(isoOrStr?: string | null): string {
  if (!isoOrStr) {
    return new Date().toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
  }
  if (isoOrStr.includes("T") || isoOrStr.length > 10) {
    const d = new Date(isoOrStr);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
    }
  }
  return isoOrStr;
}

/**
 * Nhận diện dòng hồ sơ trắng mới tạo bởi trigger Đăng nhập Google (chưa từng điền thông tin hay bấm Lưu)
 * nhưng bị cột DB mặc định `DEFAULT 'attending'` tự gắn trạng thái tham dự 15 năm.
 */
export function isUntouchedGoogleLoginProfile(p?: Partial<Profile> | null): boolean {
  if (!p) return false;
  if (p.attendance_status !== "attending") return false;
  const hasPhone = cleanPhoneDigits(p.phone).length > 0;
  const hasAnyFilledField =
    hasPhone ||
    Boolean((p.delivery_address || "").trim()) ||
    Boolean((p.job_title || "").trim()) ||
    Boolean((p.company || "").trim()) ||
    Boolean((p.specific_location || "").trim()) ||
    Boolean((p.bio || "").trim());
  if (hasAnyFilledField) return false;
  const created = (p as any).created_at;
  const updated = (p as any).updated_at;
  return Boolean(created && updated && String(created) === String(updated));
}

/**
 * Đọc toàn bộ hồ sơ cựu sinh viên trực tiếp từ bảng public.profiles trên Supabase.
 * Nguồn chân lý duy nhất (không trộn file local/localStorage).
 */
export async function loadProfilesFromDb(client?: SupabaseClient): Promise<Profile[]> {
  const supabase = client || getSupabaseAdmin();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .order("updated_at", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[loadProfilesFromDb] Supabase error:", error.message);
    return [];
  }
  return ((data || []) as Profile[]).map((p) =>
    isUntouchedGoogleLoginProfile(p) ? { ...p, attendance_status: null } : p
  );
}

/**
 * Đọc danh sách manifest đăng ký/thanh toán từ Supabase Storage (Cloud).
 */
export async function loadManifestRegistrations(client?: SupabaseClient): Promise<RegistrationItem[]> {
  const supabase = client || getSupabaseAdmin();

  try {
    const { data: pub } = supabase.storage.from(BUCKET_NAME).getPublicUrl(REGISTRATIONS_MANIFEST_PATH);
    if (pub?.publicUrl) {
      const res = await fetch(`${pub.publicUrl}?t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const parsed = JSON.parse(await res.text());
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch {
    // fallback download SDK
  }

  try {
    const { data, error } = await supabase.storage.from(BUCKET_NAME).download(REGISTRATIONS_MANIFEST_PATH);
    if (!error && data) {
      const parsed = JSON.parse(await data.text());
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // empty
  }

  return [];
}

/**
 * Lưu manifest đăng ký/thanh toán lên Supabase Storage (Cloud).
 */
export async function saveManifestRegistrations(
  items: RegistrationItem[],
  client?: SupabaseClient
): Promise<{ ok: boolean; error?: string }> {
  const supabase = client || getSupabaseAdmin();
  const json = JSON.stringify(items, null, 2);

  try {
    const { error } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(REGISTRATIONS_MANIFEST_PATH, Buffer.from(json, "utf-8"), {
        contentType: "application/json; charset=utf-8",
        upsert: true,
        cacheControl: "0",
      });
    if (error) {
      console.error("[saveManifestRegistrations] Storage upload error:", error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    console.error("[saveManifestRegistrations] Exception:", err?.message || err);
    return { ok: false, error: err?.message || String(err) };
  }
}

/**
 * Hợp nhất sạch sẽ giữa bảng public.profiles (nguồn chân lý về danh tính, size áo, địa chỉ, tham gia)
 * và manifest thanh toán (trạng thái confirmed/pending, số tiền, mã GD SePay, số khách F1).
 */
export async function loadMergedRegistrations(
  client?: SupabaseClient,
  preloadedProfiles?: Profile[]
): Promise<RegistrationItem[]> {
  const [profiles, manifest] = await Promise.all([
    preloadedProfiles ? Promise.resolve(preloadedProfiles) : loadProfilesFromDb(client),
    loadManifestRegistrations(client),
  ]);

  const result: RegistrationItem[] = [];
  const consumedManifestIndexes = new Set<number>();

  // 1. Duyệt từng thành viên trong database profiles
  for (const p of profiles) {
    const pId = (p.id || "").toLowerCase();
    const pPhone = cleanPhoneDigits(p.phone);

    // Tìm phiếu thanh toán tương ứng trong manifest (theo ID hoặc SĐT >= 9 số)
    const manifestIdx = manifest.findIndex((m, idx) => {
      if (consumedManifestIndexes.has(idx)) return false;
      const mId = (m.id || "").toLowerCase();
      const mPhone = cleanPhoneDigits(m.phone);
      if (pId && mId && pId === mId) return true;
      if (pPhone.length >= 9 && mPhone && pPhone === mPhone) return true;
      return false;
    });

    const matchedManifest = manifestIdx >= 0 ? manifest[manifestIdx] : null;
    if (manifestIdx >= 0) {
      consumedManifestIndexes.add(manifestIdx);
    }

    // Nếu người dùng đã chủ động chọn KHÔNG tham gia (và không đặt áo) -> loại bỏ khỏi danh sách
    if (p.attendance_status === "not_attending") {
      continue;
    }

    // Chặn hồ sơ "ảo" do mới đăng nhập Google (trigger DB tạo dòng mới với DEFAULT attendance_status = 'attending',
    // nhưng thành viên chưa hề nhập SĐT, chưa điền địa chỉ/nghề nghiệp và chưa bấm nút Lưu hay Đăng ký).
    if (!matchedManifest && isUntouchedGoogleLoginProfile(p)) {
      continue;
    }

    // Chỉ đưa vào danh sách đăng ký nếu:
    // - Người dùng đã chọn attendance_status === "attending", "attending_free" hoặc "shirt_only" trong DB, HOẶC
    // - Đã có phiếu đăng ký (đặc biệt là đã xác nhận thanh toán) trong manifest
    const shouldInclude =
      p.attendance_status === "attending" ||
      p.attendance_status === "attending_free" ||
      p.attendance_status === "shirt_only" ||
      Boolean(matchedManifest);
    if (!shouldInclude) continue;

    const resolvedType: "attending" | "attending_free" | "shirt_only" =
      p.attendance_status === "attending_free"
        ? "attending_free"
        : p.attendance_status === "shirt_only"
        ? "shirt_only"
        : p.attendance_status === "attending"
        ? "attending"
        : matchedManifest?.registrationType === "attending_free"
        ? "attending_free"
        : matchedManifest?.registrationType === "shirt_only"
        ? "shirt_only"
        : "attending";
    const defaultFee =
      resolvedType === "attending_free" ? 0 : resolvedType === "shirt_only" ? 250000 : 1000000;

    const resolvedName = (p.full_name || matchedManifest?.fullName || "").trim();
    if (!resolvedName) continue;

    const resolvedAddress =
      (p.delivery_address || "").trim() ||
      (matchedManifest?.address || "").trim() ||
      (p.specific_location || "").trim() ||
      (p.location_region === "hn"
        ? "Hà Nội"
        : p.location_region === "overseas"
        ? "Nước ngoài"
        : "TP. Hồ Chí Minh");

    const resolvedPaidAmount =
      resolvedType === "attending_free"
        ? 0
        : Number(matchedManifest?.paidAmount) > 0
        ? Number(matchedManifest?.paidAmount)
        : defaultFee;

    result.push({
      id: p.id,
      fullName: resolvedName,
      className: ((p.class_name || matchedManifest?.className || "TC10") as "TC10" | "TC11" | "TC12"),
      phone: (p.phone || matchedManifest?.phone || "").trim(),
      shirtSize: (p.shirt_size || matchedManifest?.shirtSize || "L (Nam)").trim(),
      extraShirts: normalizeExtraShirts(matchedManifest?.extraShirts),
      address: resolvedAddress,
      avatarUrl: p.avatar_url || matchedManifest?.avatarUrl || undefined,
      guestsCount:
        resolvedType === "shirt_only"
          ? 0
          : typeof matchedManifest?.guestsCount === "number"
          ? matchedManifest.guestsCount
          : 0,
      registrationType: resolvedType,
      status:
        resolvedType === "attending_free" || matchedManifest?.status === "confirmed"
          ? "confirmed"
          : "pending",
      paidAmount: resolvedPaidAmount,
      createdAt: matchedManifest?.createdAt || formatShortDate((p as any).created_at),
      confirmedAt: matchedManifest?.confirmedAt,
      paymentRef: matchedManifest?.paymentRef,
      note: matchedManifest?.note,
      drinkOrder: resolvedType === "shirt_only" ? undefined : matchedManifest?.drinkOrder,
      drinkNote: resolvedType === "shirt_only" ? undefined : matchedManifest?.drinkNote,
    });
  }

  // 2. Giữ lại các phiếu đăng ký khách/cũ trong manifest chưa gắn với profile nào
  manifest.forEach((m, idx) => {
    if (consumedManifestIndexes.has(idx)) return;
    if (!m.fullName) return;
    const regType: "attending" | "attending_free" | "shirt_only" =
      m.registrationType === "attending_free"
        ? "attending_free"
        : m.registrationType === "shirt_only"
        ? "shirt_only"
        : "attending";
    result.push({
      ...m,
      registrationType: regType,
      status: regType === "attending_free" ? "confirmed" : m.status,
      guestsCount: regType === "shirt_only" ? 0 : typeof m.guestsCount === "number" ? m.guestsCount : 0,
      paidAmount:
        regType === "attending_free"
          ? 0
          : Number(m.paidAmount) > 0
          ? Number(m.paidAmount)
          : regType === "shirt_only"
          ? 250000
          : 1000000,
    });
  });

  return result;
}

/**
 * Đồng bộ thay đổi từ hồ sơ thành viên (Profile / Admin Edit) sang manifest đăng ký sự kiện.
 */
export async function syncProfileToRegistrations(
  profile: Partial<Profile> & { id: string },
  client?: SupabaseClient,
  options?: { guestsCount?: number; drinkOrder?: string; drinkNote?: string }
): Promise<void> {
  const manifest = await loadManifestRegistrations(client);
  const pId = profile.id.toLowerCase();
  const pPhone = cleanPhoneDigits(profile.phone);

  const existingIdx = manifest.findIndex((item) => {
    const iId = (item.id || "").toLowerCase();
    const iPhone = cleanPhoneDigits(item.phone);
    if (pId && iId === pId) return true;
    if (pPhone.length >= 9 && iPhone && pPhone === iPhone) return true;
    return false;
  });

  let changed = false;

  if (profile.attendance_status === "not_attending") {
    if (existingIdx >= 0) {
      manifest.splice(existingIdx, 1);
      changed = true;
    }
  } else if (profile.attendance_status === null || profile.attendance_status === "") {
    // Khi Admin/thành viên đưa về trạng thái "Chưa chốt tham dự" -> gỡ phiếu pending khỏi manifest (giữ nếu đã xác nhận CK)
    if (existingIdx >= 0 && manifest[existingIdx].status !== "confirmed") {
      manifest.splice(existingIdx, 1);
      changed = true;
    }
  } else if (
    profile.attendance_status === "attending" ||
    profile.attendance_status === "attending_free" ||
    profile.attendance_status === "shirt_only"
  ) {
    const existing = existingIdx >= 0 ? manifest[existingIdx] : null;
    const isFree = profile.attendance_status === "attending_free";
    const isShirtOnly = profile.attendance_status === "shirt_only";
    const resolvedGuestsCount = isShirtOnly
      ? 0
      : typeof options?.guestsCount === "number" && Number.isFinite(options.guestsCount)
      ? Math.max(0, Math.floor(options.guestsCount))
      : existing?.guestsCount ?? 0;
    const expectedFee = isFree ? 0 : isShirtOnly ? 250000 : 1000000;
    const wasFreeWithZero =
      existing?.registrationType === "attending_free" && Number(existing?.paidAmount || 0) === 0;
    const nextStatus: "confirmed" | "pending" = isFree
      ? "confirmed"
      : existing?.status === "confirmed" && !wasFreeWithZero
      ? "confirmed"
      : "pending";
    const nextPaidAmount = isFree
      ? 0
      : nextStatus === "confirmed" && Number(existing?.paidAmount) > 0
      ? Number(existing?.paidAmount)
      : expectedFee;
    const entry: RegistrationItem = {
      id: profile.id,
      fullName: (profile.full_name || existing?.fullName || "Thành viên K33").trim(),
      className: ((profile.class_name || existing?.className || "TC10") as "TC10" | "TC11" | "TC12"),
      phone: (profile.phone || existing?.phone || "").trim(),
      shirtSize: (profile.shirt_size || existing?.shirtSize || "L (Nam)").trim(),
      extraShirts: normalizeExtraShirts(existing?.extraShirts),
      address:
        (profile.delivery_address || "").trim() ||
        existing?.address ||
        (profile.specific_location || "").trim() ||
        "TP. Hồ Chí Minh",
      avatarUrl: profile.avatar_url || existing?.avatarUrl || undefined,
      guestsCount: resolvedGuestsCount,
      registrationType: isFree ? "attending_free" : isShirtOnly ? "shirt_only" : "attending",
      status: nextStatus,
      paidAmount: nextPaidAmount,
      createdAt: existing?.createdAt || formatShortDate(new Date().toISOString()),
      confirmedAt: isFree ? existing?.confirmedAt || new Date().toISOString() : nextStatus === "confirmed" ? existing?.confirmedAt : undefined,
      paymentRef: isFree ? "MIEN_PHI_TINH_XA" : existing?.paymentRef,
      note: isFree
        ? existing?.note || "Miễn chi phí họp lớp (thành viên tỉnh xa)"
        : existing?.note,
      drinkOrder: isShirtOnly
        ? undefined
        : options?.drinkOrder !== undefined
        ? options.drinkOrder.trim() || undefined
        : existing?.drinkOrder,
      drinkNote: isShirtOnly
        ? undefined
        : options?.drinkNote !== undefined
        ? options.drinkNote.trim() || undefined
        : existing?.drinkNote,
    };

    if (existingIdx >= 0) {
      manifest[existingIdx] = entry;
    } else {
      manifest.unshift(entry);
    }
    changed = true;
  } else if (existingIdx >= 0) {
    // Chỉ cập nhật thông tin cá nhân nếu thành viên này đã có phiếu đăng ký từ trước
    const item = manifest[existingIdx];
    if (profile.full_name) item.fullName = profile.full_name.trim();
    if (profile.class_name) item.className = profile.class_name as any;
    if (profile.phone !== undefined) item.phone = (profile.phone || "").trim();
    if (profile.avatar_url !== undefined) item.avatarUrl = profile.avatar_url || undefined;
    if (profile.shirt_size) item.shirtSize = profile.shirt_size.trim();
    if (typeof options?.guestsCount === "number" && Number.isFinite(options.guestsCount)) {
      item.guestsCount = Math.max(0, Math.floor(options.guestsCount));
    }
    if (options?.drinkOrder !== undefined && item.registrationType !== "shirt_only") {
      item.drinkOrder = options.drinkOrder.trim() || undefined;
    }
    if (options?.drinkNote !== undefined && item.registrationType !== "shirt_only") {
      item.drinkNote = options.drinkNote.trim() || undefined;
    }
    if (profile.delivery_address !== undefined && profile.delivery_address !== null) {
      const addr = profile.delivery_address.trim();
      if (addr) item.address = addr;
    }
    item.id = profile.id;
    changed = true;
  }

  if (changed) {
    await saveManifestRegistrations(manifest, client);
  }
}

/**
 * Xóa phiếu đăng ký khỏi manifest theo ID hoặc SĐT (khi Admin xóa thành viên hoặc xóa phiếu đăng ký).
 */
export async function removeRegistrationFromManifest(
  id: string,
  client?: SupabaseClient,
  phone?: string | null
): Promise<{ ok: boolean; error?: string; registrations: RegistrationItem[] }> {
  const manifest = await loadManifestRegistrations(client);
  const targetId = id.toLowerCase();
  const targetPhone = cleanPhoneDigits(phone);

  const next = manifest.filter((item) => {
    if ((item.id || "").toLowerCase() === targetId) return false;
    if (targetPhone.length >= 9 && cleanPhoneDigits(item.phone) === targetPhone) return false;
    return true;
  });

  const saved = await saveManifestRegistrations(next, client);
  return { ok: saved.ok, error: saved.error, registrations: next };
}

const ZALO_CHECKINS_PATH = "settings/zalo-checkins.json";
const ZALO_REGISTRATIONS_NOTIFIED_PATH = "settings/zalo-registrations.json";

/**
 * Xóa dấu vết đã báo Zalo điểm danh & đăng ký 15 năm của thành viên (dùng khi Admin xóa thành viên để tạo lại / test lại).
 */
export async function removeZaloCheckinRecords(
  info: { id?: string | null; phone?: string | null; fullName?: string | null },
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseAdmin();
  const keysToRemove = new Set<string>();
  if (info.id) keysToRemove.add(`user_${info.id}`);
  const digits = cleanPhoneDigits(info.phone);
  if (digits) keysToRemove.add(`phone_${digits}`);
  const cleanName = (info.fullName || "").toLowerCase().trim();
  if (cleanName) keysToRemove.add(`name_${cleanName}`);

  if (keysToRemove.size === 0) return;

  for (const storagePath of [ZALO_CHECKINS_PATH, ZALO_REGISTRATIONS_NOTIFIED_PATH]) {
    try {
      let list: string[] = [];
      const { data: pub } = supabase.storage.from(BUCKET_NAME).getPublicUrl(storagePath);
      if (pub?.publicUrl) {
        const res = await fetch(`${pub.publicUrl}?t=${Date.now()}`, { cache: "no-store" });
        if (res.ok) {
          const parsed = JSON.parse(await res.text());
          if (Array.isArray(parsed)) list = parsed;
        }
      }
      if (list.length === 0) continue;

      const next = list.filter((k) => !keysToRemove.has(k));
      if (next.length === list.length) continue;

      await supabase.storage
        .from(BUCKET_NAME)
        .upload(storagePath, Buffer.from(JSON.stringify(next, null, 2), "utf-8"), {
          contentType: "application/json; charset=utf-8",
          upsert: true,
          cacheControl: "0",
        });
    } catch {}
  }
}

export async function loadDirectoryMaster(client?: SupabaseClient): Promise<MasterDirectoryEntry[]> {
  const supabase = client || getSupabaseAdmin();

  try {
    const { data, error } = await supabase.storage.from(BUCKET_NAME).download(DIRECTORY_MASTER_PATH);
    if (!error && data) {
      const parsed = JSON.parse(await data.text());
      if (Array.isArray(parsed) && parsed.length > 0) return parsed as MasterDirectoryEntry[];
    }
  } catch {}

  try {
    const { data: pub } = supabase.storage.from(BUCKET_NAME).getPublicUrl(DIRECTORY_MASTER_PATH);
    if (pub?.publicUrl) {
      const res = await fetch(`${pub.publicUrl}?t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const parsed = JSON.parse(await res.text());
        if (Array.isArray(parsed) && parsed.length > 0) return parsed as MasterDirectoryEntry[];
      }
    }
  } catch {}

  try {
    if (fs.existsSync(LOCAL_DIRECTORY_MASTER_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_DIRECTORY_MASTER_PATH, "utf-8"));
      if (Array.isArray(parsed)) return parsed as MasterDirectoryEntry[];
    }
  } catch {}

  return [];
}

export async function saveDirectoryMaster(
  entries: MasterDirectoryEntry[],
  client?: SupabaseClient
): Promise<{ ok: boolean; error?: string }> {
  const json = JSON.stringify(entries, null, 2);
  let cloudOk = false;
  let cloudErr: string | undefined;

  try {
    const supabase = client || getSupabaseAdmin();
    const { error } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(DIRECTORY_MASTER_PATH, Buffer.from(json, "utf-8"), {
        contentType: "application/json; charset=utf-8",
        upsert: true,
        cacheControl: "0",
      });
    if (error) {
      cloudErr = error.message;
    } else {
      cloudOk = true;
    }
  } catch (err: any) {
    cloudErr = err?.message || String(err);
  }

  let localOk = false;
  try {
    const dir = path.dirname(LOCAL_DIRECTORY_MASTER_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(LOCAL_DIRECTORY_MASTER_PATH, json, "utf-8");
    localOk = true;
  } catch {}

  return cloudOk || localOk ? { ok: true } : { ok: false, error: cloudErr || "Lỗi lưu danh bạ" };
}

export async function loadAuthEmailMap(client?: SupabaseClient): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return map;
  try {
    const supabase = client || getSupabaseAdmin();
    const { data, error } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (!error && data?.users) {
      for (const u of data.users) {
        if (u.id && u.email) map.set(u.id, u.email.toLowerCase());
      }
    }
  } catch {}
  return map;
}

export function mergeDirectoryWithProfiles(
  master: MasterDirectoryEntry[],
  profiles: Profile[],
  authEmailMap?: Map<string, string>
): DirectoryMember[] {
  const matchedProfileIds = new Set<string>();
  const profileById = new Map(profiles.map((p) => [p.id, p]));

  const findMatchingProfile = (entry: MasterDirectoryEntry): Profile | null => {
    if (entry.matched_profile_id) {
      const direct = profileById.get(entry.matched_profile_id);
      if (direct && !matchedProfileIds.has(direct.id)) return direct;
    }
    const entryEmail = (entry.email || "").trim().toLowerCase();
    if (entryEmail && authEmailMap) {
      for (const p of profiles) {
        if (matchedProfileIds.has(p.id)) continue;
        if ((authEmailMap.get(p.id) || "") === entryEmail) return p;
      }
    }
    const entryPhone = cleanPhoneDigitsDir(entry.phone);
    if (entryPhone.length >= 9) {
      for (const p of profiles) {
        if (matchedProfileIds.has(p.id)) continue;
        if (cleanPhoneDigitsDir(p.phone) === entryPhone) return p;
      }
    }
    const targetNames = [
      normalizeVietnameseText(entry.official_name),
      normalizeVietnameseText(entry.full_name),
    ].filter(Boolean);
    for (const p of profiles) {
      if (matchedProfileIds.has(p.id)) continue;
      const pName = normalizeVietnameseText(p.full_name);
      if (pName && targetNames.includes(pName)) return p;
    }
    return null;
  };

  const merged: DirectoryMember[] = master.map((m) => {
    const p = findMatchingProfile(m);
    if (p) matchedProfileIds.add(p.id);

    const isCheckedIn = Boolean(p);
    const jobTitle = (p?.job_title || "").trim() || (m.job_title || "").trim() || null;
    const company = (p?.company || "").trim() || (m.company || "").trim() || null;
    const careerField =
      (m.career_field || "").trim() || normalizeCareerField(null, jobTitle, company);
    const locationRegion = p
      ? normalizeDirectoryRegion(p.location_region, p.specific_location, true)
      : normalizeDirectoryRegion(m.location_region, m.specific_location, false);
    const specificLocation =
      (p?.specific_location || "").trim() || (m.specific_location || "").trim() || null;
    const phone = (p?.phone || "").trim() || (m.phone || "").trim() || null;
    const email =
      (p && authEmailMap?.get(p.id)) || (m.email || "").trim().toLowerCase() || null;
    const birthday = (p?.birthday || "").trim() || (m.birthday || "").trim() || null;
    const resolvedClass: "TC10" | "TC11" | "TC12" =
      p?.class_name && p.class_name !== "TC10" && ["TC10", "TC11", "TC12"].includes(p.class_name)
        ? (p.class_name as "TC10" | "TC11" | "TC12")
        : m.class_name;

    return {
      ...m,
      full_name: (p?.full_name || "").trim() || m.full_name || m.official_name,
      class_name: resolvedClass,
      matched_profile_id: p ? p.id : m.matched_profile_id || null,
      birthday,
      phone,
      email,
      career_field: careerField,
      job_title: jobTitle,
      company,
      location_region: locationRegion,
      specific_location: specificLocation,
      address: (p?.delivery_address || "").trim() || (m.address || "").trim() || null,
      marital_status: p?.marital_status || m.marital_status || null,
      children_count:
        typeof p?.children_count === "number" ? p.children_count : m.children_count ?? null,
      bio: (p?.bio || "").trim() || (m.bio || "").trim() || null,
      avatar_url: p?.avatar_url || m.avatar_url || null,
      attendance_status: p?.attendance_status ?? m.attendance_status ?? null,
      role: p?.role || m.role || "member",
      updated_at: p?.updated_at || m.updated_at || null,
      is_checked_in: isCheckedIn,
      has_phone: Boolean(phone && phone.trim().length > 0),
      is_verified: isCheckedIn,
    };
  });

  // Giữ thêm nếu có hồ sơ mới trong DB chưa nằm trong 132 thẻ gốc
  for (const p of profiles) {
    if (matchedProfileIds.has(p.id)) continue;
    const cls = ["TC10", "TC11", "TC12"].includes((p.class_name || "").toUpperCase())
      ? ((p.class_name || "TC10").toUpperCase() as "TC10" | "TC11" | "TC12")
      : "TC10";
    const phone = (p.phone || "").trim() || null;
    merged.push({
      id: p.id,
      stt: merged.length + 1,
      official_name: (p.full_name || "Thành viên K33").trim(),
      full_name: (p.full_name || "Thành viên K33").trim(),
      class_name: cls,
      matched_profile_id: p.id,
      birthday: p.birthday || null,
      phone,
      email: authEmailMap?.get(p.id) || null,
      facebook_url: null,
      nickname: null,
      hometown: null,
      career_field: normalizeCareerField(null, p.job_title, p.company),
      job_title: (p.job_title || "").trim() || null,
      company: (p.company || "").trim() || null,
      education: null,
      location_region: normalizeDirectoryRegion(p.location_region, p.specific_location, true),
      specific_location: (p.specific_location || "").trim() || null,
      address: (p.delivery_address || "").trim() || null,
      marital_status: p.marital_status || null,
      children_count: typeof p.children_count === "number" ? p.children_count : null,
      bio: (p.bio || "").trim() || null,
      admin_note: null,
      ai_summary: null,
      avatar_url: p.avatar_url || null,
      attendance_status: p.attendance_status ?? null,
      role: p.role || "member",
      updated_at: p.updated_at || null,
      is_checked_in: true,
      has_phone: Boolean(phone),
      is_verified: true,
    });
  }

  return merged;
}

/**
 * Tính toán toàn bộ các chỉ số thống kê chuẩn từ dữ liệu gốc DB & danh bạ 132 thành viên.
 * Dùng chung cho Hero, EventSection, AlumniDirectory, MigrationMap.
 */
export function computeAlumniStats(
  profiles: Profile[],
  registrations: RegistrationItem[],
  directory?: DirectoryMember[]
): AlumniStats {
  const sourceList = directory && directory.length > 0 ? directory : null;
  const classCounts = { all: sourceList ? sourceList.length : profiles.length, TC10: 0, TC11: 0, TC12: 0 };
  const regionCounts = { all: profiles.length, hcm: 0, hn: 0, other: 0, overseas: 0 };
  let singleCount = 0;

  if (sourceList) {
    for (const d of sourceList) {
      if (d.class_name === "TC10") classCounts.TC10++;
      else if (d.class_name === "TC11") classCounts.TC11++;
      else if (d.class_name === "TC12") classCounts.TC12++;

      if (d.location_region === "hcm") regionCounts.hcm++;
      else if (d.location_region === "hn") regionCounts.hn++;
      else if (d.location_region === "other") regionCounts.other++;
      else if (d.location_region === "overseas") regionCounts.overseas++;

      if (d.marital_status === "single") singleCount++;
    }
  } else {
    for (const p of profiles) {
      const cls = (p.class_name || "TC10").toUpperCase();
      if (cls === "TC10") classCounts.TC10++;
      else if (cls === "TC11") classCounts.TC11++;
      else if (cls === "TC12") classCounts.TC12++;

      const region = normalizeRegion(p.location_region, p.specific_location);
      regionCounts[region]++;

      if (p.marital_status === "single") {
        singleCount++;
      }
    }
  }

  const confirmedCount = registrations.filter((r) => r.status === "confirmed").length;
  const pendingCount = registrations.length - confirmedCount;
  const shirtOnlyCount = registrations.filter((r) => r.registrationType === "shirt_only").length;
  const attendingCount = registrations.length - shirtOnlyCount;

  const totalCohortCount = sourceList ? sourceList.length : Math.max(132, profiles.length);
  const checkedInCount = sourceList
    ? sourceList.filter((d) => d.is_checked_in).length
    : profiles.length;
  const searchingCount = Math.max(0, totalCohortCount - checkedInCount);

  return {
    totalCohortCount,
    checkedInCount,
    searchingCount,
    attendingCount,
    shirtOnlyCount,
    confirmedCount,
    pendingCount,
    singleCount,
    classCounts,
    regionCounts,
  };
}
