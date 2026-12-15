export type DirectoryRegion = "hcm" | "hn" | "other" | "overseas" | "unknown";

export const CAREER_FIELDS = [
  "Ngân hàng",
  "Tài chính - Chứng khoán",
  "Kiểm toán - Kế toán",
  "Bảo hiểm",
  "Doanh nghiệp & Kinh doanh",
  "Công nghệ / Khác",
] as const;

export interface MasterDirectoryEntry {
  id: string;
  stt: number;
  official_name: string;
  full_name: string;
  class_name: "TC10" | "TC11" | "TC12";
  matched_profile_id?: string | null;
  birthday?: string | null;
  phone?: string | null;
  email?: string | null;
  facebook_url?: string | null;
  nickname?: string | null;
  hometown?: string | null;
  career_field?: string | null;
  job_title?: string | null;
  company?: string | null;
  education?: string | null;
  location_region: DirectoryRegion;
  specific_location?: string | null;
  address?: string | null;
  marital_status?: "single" | "married" | string | null;
  children_count?: number | null;
  bio?: string | null;
  admin_note?: string | null;
  ai_summary?: string | null;
  avatar_url?: string | null;
  attendance_status?: string | null;
  role?: string | null;
  updated_at?: string | null;
}

export interface DirectoryMember extends MasterDirectoryEntry {
  is_checked_in: boolean;
  has_phone: boolean;
  is_verified: boolean;
}

export function normalizeVietnameseText(s?: string | null): string {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanPhoneDigitsDir(phone?: string | null): string {
  let d = String(phone || "").replace(/[^0-9]/g, "");
  if (d.startsWith("84") && d.length >= 11) d = "0" + d.slice(2);
  if (d.length === 9 && !d.startsWith("0")) d = "0" + d;
  return d;
}

export function normalizeDirectoryRegion(
  region?: string | null,
  specificLocation?: string | null,
  hasProfile = false
): DirectoryRegion {
  const r = (region || "").trim().toLowerCase();
  const s = (specificLocation || "").trim().toLowerCase();

  if (r === "unknown" || (!r && (!s || s === "chưa xác định"))) {
    return hasProfile ? "hcm" : "unknown";
  }
  if (r === "hcm" || r.includes("hồ chí minh") || r.includes("sài gòn")) return "hcm";
  if (r === "hn" || r.includes("hà nội")) return "hn";
  if (r === "overseas" || r.includes("nước ngoài") || r.includes("ngoại") || r.includes("quốc tế")) {
    return "overseas";
  }
  if (r === "dn" || r === "other" || r.includes("đà nẵng") || r.includes("tỉnh")) {
    return "other";
  }

  if (s === "chưa xác định" || !s) return hasProfile ? "hcm" : "unknown";
  if (s.includes("hà nội")) return "hn";
  if (
    /châu âu|mỹ|usa|texas|nước ngoài|singapore|canada|úc|australia|nhật|hàn|pháp|france|đức|anh|\b(uk|us)\b/i.test(
      s
    )
  ) {
    return "overseas";
  }
  if (
    s.includes("tp.hcm") ||
    s.includes("hồ chí minh") ||
    s.includes("sài gòn") ||
    /^quận\s*\d+/i.test(s) ||
    s.includes("thủ đức") ||
    s.includes("tân phú") ||
    s.includes("tân bình") ||
    s.includes("bình thạnh")
  ) {
    return "hcm";
  }
  return "other";
}

export function getDirectoryRegionLabel(region?: DirectoryRegion | string | null): string {
  switch (region) {
    case "hcm":
      return "TP. Hồ Chí Minh";
    case "hn":
      return "Hà Nội";
    case "other":
      return "Tỉnh khác";
    case "overseas":
      return "Nước ngoài";
    case "unknown":
      return "Chưa cập nhật";
    default:
      return "Chưa cập nhật";
  }
}

function matchIndustryText(text: string): string | null {
  const s = text.toLowerCase();
  if (/bảo hiểm|prudential|sunlife|sun life|manulife|aia|chubb|bảo việt|cathay/i.test(s)) {
    return "Bảo hiểm";
  }
  if (/kiểm toán|kế toán|ey|pwc|deloitte|kpmg|audit|tax|thuế/i.test(s)) {
    return "Kiểm toán - Kế toán";
  }
  if (/chứng khoán|đầu tư|quỹ|ssc|ssi|vndirect|hsc|vcsc|mirae|capital|fund/i.test(s)) {
    return "Tài chính - Chứng khoán";
  }
  if (
    /ngân hàng|bank|vietcombank|vietinbank|bidv|techcombank|sacombank|acb|mbbank|vpbank|tpbank|hdbank|shb|ocb|eximbank|hsbc|vib|seabank|msb|agribank/i.test(
      s
    )
  ) {
    return "Ngân hàng";
  }
  if (/công nghệ|software|it|developer|engineer|data|ai|tech|fpt|vng|viettel/i.test(s)) {
    return "Công nghệ / Khác";
  }
  if (
    /doanh nghiệp|kinh doanh|giám đốc|manager|trưởng phòng|supply|sales|marketing|bất động sản|nhà hàng|sách|startup|công ty|ofi|decathlon|ford|đồ nhà quơ|ở đợ/i.test(
      s
    )
  ) {
    return "Doanh nghiệp & Kinh doanh";
  }
  return null;
}

export function normalizeCareerField(
  rawTrack?: string | null,
  jobTitle?: string | null,
  company?: string | null
): string {
  const currentCareer = `${jobTitle || ""} ${company || ""}`.trim();
  if (currentCareer) {
    const matchedCurrent = matchIndustryText(currentCareer);
    if (matchedCurrent) return matchedCurrent;
    // Nếu đã có công việc/công ty hiện tại nhưng không thuộc nhóm tài chính-ngân hàng -> Doanh nghiệp & Kinh doanh
    return "Doanh nghiệp & Kinh doanh";
  }
  const track = (rawTrack || "").trim();
  if (track) {
    const matchedTrack = matchIndustryText(track);
    if (matchedTrack) return matchedTrack;
  }
  return "Công nghệ / Khác";
}

export function formatDirectoryBirthday(raw?: string | null): string {
  if (!raw) return "";
  const str = String(raw).trim();
  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[3].padStart(2, "0")}/${isoMatch[2].padStart(2, "0")}/${isoMatch[1]}`;
  }
  const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmyMatch) {
    return `${dmyMatch[1].padStart(2, "0")}/${dmyMatch[2].padStart(2, "0")}/${dmyMatch[3]}`;
  }
  return str;
}
