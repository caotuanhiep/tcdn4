"use client";

import { useMemo, useState } from "react";
import {
  Briefcase,
  Building,
  Cake,
  CheckCircle2,
  ChevronDown,
  Clock,
  Edit3,
  ExternalLink,
  Globe,
  GraduationCap,
  Home,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Save,
  Search,
  StickyNote,
  Tag,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useAlumniData } from "@/components/AlumniDataProvider";
import { useToast } from "@/components/ToastProvider";
import { authFetch, broadcastDataUpdate } from "@/lib/api";
import { getAvatarInitials } from "@/lib/avatar";
import {
  CAREER_FIELDS,
  type DirectoryMember,
  type DirectoryRegion,
  formatDirectoryBirthday,
  getDirectoryRegionLabel,
  normalizeVietnameseText,
} from "@/lib/alumni-directory";

const ZALO_GROUP_URL = "https://zalo.me/g/yodibu606";

interface AlumniDirectoryProps {
  selectedRegion?: string;
  onSelectRegion?: (region: string) => void;
}

interface QuickEditForm {
  id: string;
  full_name: string;
  class_name: "TC10" | "TC11" | "TC12";
  birthday: string;
  career_field: string;
  job_title: string;
  company: string;
  location_region: DirectoryRegion;
  specific_location: string;
  hometown: string;
  phone: string;
  email: string;
  facebook_url: string;
  address: string;
  education: string;
  marital_status: string;
  children_count: string;
  bio: string;
  admin_note: string;
}

function toQuickEditForm(m: DirectoryMember): QuickEditForm {
  return {
    id: m.id,
    full_name: m.full_name || m.official_name || "",
    class_name: m.class_name || "TC10",
    birthday: m.birthday || "",
    career_field: m.career_field || CAREER_FIELDS[0],
    job_title: m.job_title || "",
    company: m.company || "",
    location_region: m.location_region || "unknown",
    specific_location: m.specific_location || "",
    hometown: m.hometown || "",
    phone: m.phone || "",
    email: m.email || "",
    facebook_url: m.facebook_url || "",
    address: m.address || "",
    education: m.education || "",
    marital_status: m.marital_status || "",
    children_count: typeof m.children_count === "number" ? String(m.children_count) : "",
    bio: m.bio || "",
    admin_note: m.admin_note || "",
  };
}

export default function AlumniDirectory({
  selectedRegion = "all",
  onSelectRegion,
}: AlumniDirectoryProps) {
  const { user, isAdmin, openLogin } = useAuth();
  const { directory, loading, refresh } = useAlumniData();
  const toast = useToast();

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedClass, setSelectedClass] = useState<"all" | "TC10" | "TC11" | "TC12">("all");
  const [viewingMember, setViewingMember] = useState<DirectoryMember | null>(null);
  const [isEditingModal, setIsEditingModal] = useState(false);
  const [editForm, setEditForm] = useState<QuickEditForm | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [visibleCount, setVisibleCount] = useState<number>(16);

  // Sắp xếp mặc định: Bạn đã điểm danh lên trước, tiếp theo theo tên A-Z
  const sortedDirectory = useMemo(() => {
    return [...directory].sort((a, b) => {
      if (a.is_checked_in !== b.is_checked_in) {
        return a.is_checked_in ? -1 : 1;
      }
      return (a.full_name || "").localeCompare(b.full_name || "", "vi");
    });
  }, [directory]);

  const handleRegionClick = (r: string) => {
    if (onSelectRegion) onSelectRegion(r);
    setVisibleCount(16);
  };

  // Thống kê khu vực động: chỉ hiển thị khu vực đông (ẩn khu vực trống / 1 người như Hà Nội)
  const regionChips = useMemo(() => {
    const counts: Record<DirectoryRegion, number> = {
      hcm: 0,
      other: 0,
      overseas: 0,
      hn: 0,
      unknown: 0,
    };
    for (const m of sortedDirectory) {
      const r = m.location_region || "unknown";
      counts[r] = (counts[r] || 0) + 1;
    }

    const candidates: Array<{ id: DirectoryRegion; label: string; count: number; isUnknown?: boolean }> = [
      { id: "hcm", label: "TP. Hồ Chí Minh", count: counts.hcm },
      { id: "other", label: "Tỉnh khác", count: counts.other },
      { id: "overseas", label: "Nước ngoài", count: counts.overseas },
      { id: "hn", label: "Hà Nội", count: counts.hn },
      { id: "unknown", label: "Chưa rõ nơi ở", count: counts.unknown, isUnknown: true },
    ];

    const visibleGeo = candidates
      .filter((c) => !c.isUnknown && (c.count >= 2 || selectedRegion === c.id))
      .sort((a, b) => b.count - a.count);

    const unknownChip = candidates.find(
      (c) => c.isUnknown && (c.count >= 2 || selectedRegion === "unknown")
    );

    return [
      { id: "all", label: "Tất cả khu vực", count: sortedDirectory.length, icon: Globe },
      ...visibleGeo.map((c) => ({
        id: c.id,
        label: c.label,
        count: c.count,
        icon: c.id === "overseas" ? Globe : MapPin,
      })),
      ...(unknownChip
        ? [{ id: unknownChip.id, label: unknownChip.label, count: unknownChip.count, icon: Clock }]
        : []),
    ];
  }, [sortedDirectory, selectedRegion]);

  // Tỷ lệ điểm danh thực tế của 3 lớp TC10 / TC11 / TC12 (dùng cho thanh 3 màu)
  const classCheckinStats = useMemo(() => {
    const makeStat = (cls: "TC10" | "TC11" | "TC12") => {
      const members = sortedDirectory.filter((m) => m.class_name === cls);
      const total = members.length;
      const checkedIn = members.filter((m) => m.is_checked_in).length;
      const pct = total > 0 ? Math.round((checkedIn / total) * 100) : 0;
      return { cls, total, checkedIn, pct };
    };
    const tc10 = makeStat("TC10");
    const tc11 = makeStat("TC11");
    const tc12 = makeStat("TC12");
    return {
      items: [tc10, tc11, tc12],
      totalCheckedIn: tc10.checkedIn + tc11.checkedIn + tc12.checkedIn,
      totalCohort: tc10.total + tc11.total + tc12.total,
    };
  }, [sortedDirectory]);

  // Lọc chính theo Tìm kiếm + Khu vực (trước khi lọc theo lớp)
  const baseFilteredList = useMemo(() => {
    const q = normalizeVietnameseText(searchTerm);
    return sortedDirectory.filter((member) => {
      if (selectedRegion !== "all") {
        if (selectedRegion.startsWith("province:")) {
          const targetProvince = normalizeVietnameseText(selectedRegion.slice("province:".length));
          const locNorm = normalizeVietnameseText(member.specific_location);
          if (member.location_region !== "other") return false;
          if (targetProvince && !locNorm.includes(targetProvince) && !targetProvince.includes(locNorm)) {
            return false;
          }
        } else if (member.location_region !== selectedRegion) {
          return false;
        }
      }

      if (q) {
        const haystack = normalizeVietnameseText(
          [
            member.full_name,
            member.official_name,
            member.nickname,
            member.job_title,
            member.company,
            member.career_field,
            member.specific_location,
            member.hometown,
            member.education,
            isAdmin ? member.admin_note : "",
          ]
            .filter(Boolean)
            .join(" ")
        );
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [sortedDirectory, selectedRegion, searchTerm, isAdmin]);

  const filteredList = useMemo(() => {
    if (selectedClass === "all") return baseFilteredList;
    return baseFilteredList.filter((m) => m.class_name === selectedClass);
  }, [baseFilteredList, selectedClass]);

  const displayedList = filteredList.slice(0, visibleCount);

  const openMemberModal = (member: DirectoryMember, startEdit = false) => {
    setViewingMember(member);
    if (startEdit && isAdmin) {
      setEditForm(toQuickEditForm(member));
      setIsEditingModal(true);
    } else {
      setIsEditingModal(false);
      setEditForm(null);
    }
  };

  const handleSaveQuickEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editForm || savingEdit || !isAdmin) return;
    if (!editForm.full_name.trim()) {
      toast.error("Họ và tên không được để trống");
      return;
    }

    setSavingEdit(true);
    try {
      const res = await authFetch("/api/admin/directory", {
        method: "PUT",
        body: JSON.stringify({
          ...editForm,
          children_count: editForm.children_count === "" ? null : Number(editForm.children_count),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không lưu được thay đổi");
      }

      if (data.member) {
        setViewingMember(data.member);
      }
      setIsEditingModal(false);
      await refresh();
      broadcastDataUpdate("profile");
      toast.success(data.message || "Đã cập nhật hồ sơ thành công!");
    } catch (err: any) {
      toast.error(err?.message || "Lỗi cập nhật thông tin");
    } finally {
      setSavingEdit(false);
    }
  };

  const classStyles: Record<
    "TC10" | "TC11" | "TC12",
    {
      track: string;
      fill: string;
      dot: string;
      ring: string;
      text: string;
    }
  > = {
    TC10: {
      track: "bg-blue-100/80",
      fill: "bg-gradient-to-r from-[#003B5C] to-[#0284C7]",
      dot: "bg-[#0284C7]",
      ring: "ring-2 ring-ueh",
      text: "text-ueh",
    },
    TC11: {
      track: "bg-orange-100/80",
      fill: "bg-gradient-to-r from-[#EA580C] to-[#F59E0B]",
      dot: "bg-[#F37321]",
      ring: "ring-2 ring-ueh-orange",
      text: "text-ueh-orange",
    },
    TC12: {
      track: "bg-emerald-100/80",
      fill: "bg-gradient-to-r from-[#047857] to-[#10B981]",
      dot: "bg-emerald-600",
      ring: "ring-2 ring-emerald-600",
      text: "text-emerald-700",
    },
  };

  return (
    <section
      id="directory"
      className="scroll-mt-16 bg-gradient-to-b from-white via-slate-50/90 to-white py-12 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Header */}
        <div className="mb-7 text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3.5 py-1 text-xs font-bold text-ueh uppercase tracking-wide mb-2.5">
            <Users size={14} className="text-ueh" /> Toàn khóa K33 UEH • 132 Thành Viên
          </div>
          <h2 className="text-3xl font-black text-ueh sm:text-5xl tracking-tight leading-tight">
            Danh Bạ Cựu Sinh Viên TCDN4
          </h2>
          <div className="mx-auto mt-2.5 h-1.5 w-24 rounded-full bg-gradient-to-r from-ueh to-ueh-orange" />
          <p className="mx-auto mt-2.5 max-w-2xl text-xs sm:text-sm text-slate-600">
            Đầy đủ danh sách <strong>132 thành viên</strong> của 3 lớp TC10, TC11, TC12 — tìm kiếm nhanh và kết nối bạn học cũ.
          </p>
        </div>

        {/* BỘ LỌC CHÍNH: Tìm theo tên + Khu vực */}
        <div className="mb-4 rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-sm space-y-3.5">
          {/* Ô tìm kiếm */}
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              type="text"
              placeholder="Tìm nhanh theo tên, công ty, ngành nghề, nơi ở, quê quán..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setVisibleCount(16);
              }}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 py-3 pl-11 pr-24 text-xs sm:text-sm font-medium text-slate-800 placeholder-slate-400 focus:border-ueh focus:bg-white focus:outline-none focus:ring-2 focus:ring-ueh/20 transition-all"
            />
            {searchTerm ? (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setVisibleCount(16);
                }}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                aria-label="Xóa tìm kiếm"
              >
                <X size={16} />
              </button>
            ) : (
              <span className="hidden sm:inline-flex absolute right-3.5 top-1/2 -translate-y-1/2 rounded-lg bg-slate-200/70 px-2.5 py-1 text-[11px] font-bold text-slate-600">
                {filteredList.length} / {sortedDirectory.length} bạn
              </span>
            )}
          </div>

          {/* Lọc theo Khu vực (ẩn khu vực trống, ưu tiên khu vực đông) */}
          <div className="pt-2.5 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-ueh flex items-center gap-1.5">
                <MapPin size={13} className="text-rose-500" /> Lọc theo Khu vực
              </span>
              <span className="text-[11px] text-slate-500 font-semibold sm:hidden">
                {filteredList.length} / {sortedDirectory.length} bạn
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {regionChips.map((reg) => {
                const Icon = reg.icon;
                const active = selectedRegion === reg.id;
                return (
                  <button
                    key={reg.id}
                    type="button"
                    onClick={() => handleRegionClick(reg.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? "bg-ueh-light text-white shadow-sm ring-1 ring-ueh-light"
                        : "bg-slate-100/90 text-slate-700 hover:bg-blue-50 hover:text-ueh border border-slate-200/70"
                    }`}
                  >
                    <Icon size={12} className={active ? "text-ueh-gold" : "text-slate-400"} />
                    <span>{reg.label}</span>
                    <span
                      className={`rounded-md px-1.5 py-0.2 text-[10px] font-black ${
                        active ? "bg-white/20 text-white" : "bg-white text-slate-600 border border-slate-200/80"
                      }`}
                    >
                      {reg.count}
                    </span>
                  </button>
                );
              })}

              {selectedRegion.startsWith("province:") && (
                <button
                  type="button"
                  onClick={() => handleRegionClick("all")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-ueh-orange px-3 py-1.5 text-xs font-bold text-white shadow-sm cursor-pointer"
                >
                  <MapPin size={12} className="text-ueh-gold" />
                  <span>{selectedRegion.slice("province:".length)}</span>
                  <span className="rounded-md bg-white/20 px-1.5 text-[10px] font-black">
                    {filteredList.length}
                  </span>
                  <span className="ml-0.5">×</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* THANH 3 MÀU TỶ LỆ ĐIỂM DANH 3 LỚP (Click vào màu để lọc lớp, mặc định Tất cả) */}
        <div className="mb-5">
          <div className="flex items-center justify-between px-1 mb-1.5 text-[11px] sm:text-xs">
            <span className="font-bold text-slate-600">
              Tỷ lệ điểm danh 3 lớp{" "}
              <span className="font-normal text-slate-400 hidden sm:inline">
                (chạm vào màu lớp để lọc nhanh)
              </span>
            </span>
            {selectedClass === "all" ? (
              <span className="font-semibold text-slate-500">
                {classCheckinStats.totalCheckedIn}/{classCheckinStats.totalCohort} đã điểm danh
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSelectedClass("all");
                  setVisibleCount(16);
                }}
                className="font-bold text-ueh hover:underline cursor-pointer"
              >
                Đang lọc {selectedClass} · Hiện tất cả ({baseFilteredList.length})
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Thanh tỷ lệ điểm danh theo lớp"
            className="flex h-9 sm:h-10 w-full items-stretch rounded-2xl border border-slate-200/90 bg-white p-1 gap-1 shadow-xs"
          >
            {classCheckinStats.items.map((item) => {
              const st = classStyles[item.cls];
              const isActive = selectedClass === item.cls;
              const isDimmed = selectedClass !== "all" && !isActive;

              return (
                <button
                  key={item.cls}
                  type="button"
                  onClick={() => {
                    setSelectedClass((prev) => (prev === item.cls ? "all" : item.cls));
                    setVisibleCount(16);
                  }}
                  aria-pressed={isActive}
                  title={`Lớp ${item.cls}: ${item.checkedIn}/${item.total} bạn đã điểm danh (${item.pct}%) — bấm để lọc`}
                  className={`relative flex-1 overflow-hidden rounded-xl ${st.track} transition-all duration-200 cursor-pointer ${
                    isActive ? `${st.ring} shadow-sm` : ""
                  } ${isDimmed ? "opacity-45 hover:opacity-80" : "hover:brightness-98"}`}
                >
                  {/* Phần màu tiến độ điểm danh */}
                  <div
                    className={`absolute inset-y-0 left-0 ${st.fill} transition-all duration-500`}
                    style={{ width: `${Math.max(item.pct, 6)}%` }}
                  />

                  {/* Nhãn tinh tế giữa thanh */}
                  <div className="relative z-10 flex h-full items-center justify-center px-1">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-white/92 backdrop-blur-2xs px-2 py-0.5 text-[10px] sm:text-xs font-black text-slate-800 shadow-2xs">
                      <span className={`h-2 w-2 rounded-full shrink-0 ${st.dot}`} />
                      <span className={st.text}>{item.cls}</span>
                      <span className="text-slate-600 font-bold">
                        {item.checkedIn}/{item.total}
                      </span>
                      <span className="hidden md:inline text-[10px] font-semibold text-slate-400">
                        ({item.pct}%)
                      </span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* LƯỚI THẺ SINH VIÊN GỌN GÀNG: 2 cột Mobile, 3 cột Tablet, 4 cột Desktop */}
        {loading && sortedDirectory.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white py-14 text-center">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-ueh mb-2" />
            <p className="text-xs sm:text-sm font-semibold text-slate-500">
              Đang tải danh bạ 132 thành viên TCDN4...
            </p>
          </div>
        ) : filteredList.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white py-12 text-center">
            <Users className="mx-auto h-10 w-10 text-slate-300 mb-2" />
            <h3 className="text-sm sm:text-base font-bold text-slate-700">
              Không tìm thấy cựu sinh viên phù hợp
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Thử bỏ bớt điều kiện lọc hoặc tìm kiếm với từ khóa khác.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
            {displayedList.map((member) => {
              const cardBorder =
                member.class_name === "TC10"
                  ? "border border-blue-200/90 hover:border-ueh"
                  : member.class_name === "TC11"
                  ? "border border-amber-200/90 hover:border-ueh-orange"
                  : "border border-emerald-200/90 hover:border-emerald-600";

              const gradientBg = !member.is_checked_in
                ? "bg-white"
                : member.class_name === "TC10"
                ? "bg-gradient-to-br from-white via-sky-50/40 to-blue-50/40"
                : member.class_name === "TC11"
                ? "bg-gradient-to-br from-white via-amber-50/30 to-orange-50/35"
                : "bg-gradient-to-br from-white via-emerald-50/30 to-teal-50/35";

              const hasCareerInfo = Boolean((member.job_title || "").trim() || (member.company || "").trim());
              const careerPrimary = hasCareerInfo
                ? (member.job_title || "").trim() || (member.company || "").trim()
                : `Định hướng: ${member.career_field || "Chưa cập nhật"}`;
              const careerSecondary =
                hasCareerInfo && (member.job_title || "").trim() && (member.company || "").trim()
                  ? (member.company || "").trim()
                  : member.hometown
                  ? `Quê: ${member.hometown}`
                  : "TCDN4 K33 UEH";
              const displayLocation =
                member.specific_location ||
                (member.location_region !== "unknown"
                  ? getDirectoryRegionLabel(member.location_region)
                  : member.hometown
                  ? `Quê ${member.hometown}`
                  : "Chưa cập nhật");

              return (
                <div
                  key={member.id}
                  onClick={() => openMemberModal(member)}
                  className={`group relative flex flex-col justify-between rounded-2xl ${cardBorder} ${gradientBg} p-2 sm:p-2.5 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md cursor-pointer`}
                >
                  <div>
                    {/* Avatar lớn rõ mặt */}
                    <div
                      className={`relative aspect-square w-full overflow-hidden rounded-xl border border-white/80 shadow-2xs ${
                        member.avatar_url
                          ? "bg-slate-100"
                          : member.is_checked_in
                          ? "bg-gradient-to-br from-ueh via-ueh-light to-ueh-orange"
                          : "bg-gradient-to-br from-slate-100 via-slate-200/80 to-slate-100"
                      }`}
                    >
                      {member.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={member.avatar_url}
                          alt={member.full_name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover object-[center_20%] transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center">
                          <span
                            className={`text-2xl sm:text-4xl font-black tracking-tight ${
                              member.is_checked_in ? "text-white" : "text-slate-500"
                            }`}
                          >
                            {getAvatarInitials(member.full_name)}
                          </span>
                          {!member.is_checked_in && (
                            <span className="mt-1 rounded-full bg-white/80 px-2 py-0.5 text-[9px] font-semibold text-slate-500">
                              Chưa điểm danh
                            </span>
                          )}
                        </div>
                      )}

                      {/* Badge lớp & vai trò góc trên trái */}
                      <div className="absolute left-1.5 top-1.5 flex items-center gap-1">
                        <span className="rounded-md bg-white/95 backdrop-blur-xs px-1.5 py-0.5 text-[9px] sm:text-[10px] font-black text-ueh shadow-xs">
                          {member.class_name}
                        </span>
                        {(member.role === "committee" || member.role === "admin") && (
                          <span className="rounded-md bg-amber-500/95 text-white px-1.5 py-0.5 text-[8px] sm:text-[9px] font-black uppercase shadow-xs">
                            {member.role === "admin" ? "Admin" : "BLL"}
                          </span>
                        )}
                      </div>

                      {/* Badge đã điểm danh góc trên phải */}
                      {member.is_checked_in && (
                        <span
                          className="absolute right-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white shadow-xs ring-2 ring-white"
                          title="Đã điểm danh Hub"
                        >
                          <CheckCircle2 size={12} />
                        </span>
                      )}

                      {user && member.matched_profile_id && user.id === member.matched_profile_id && (
                        <span className="absolute bottom-1.5 right-1.5 rounded-md bg-emerald-600/95 px-1.5 py-0.5 text-[9px] font-black text-white shadow-xs">
                          Bạn
                        </span>
                      )}
                    </div>

                    {/* Thông tin ngắn gọn dưới ảnh */}
                    <div className="mt-2 px-0.5">
                      <h3 className="text-xs sm:text-[13px] font-extrabold text-slate-900 group-hover:text-ueh transition-colors line-clamp-1">
                        {member.full_name}
                      </h3>
                      <p
                        className={`text-[10px] sm:text-[11px] line-clamp-1 mt-0.5 ${
                          hasCareerInfo ? "font-semibold text-slate-700" : "font-medium text-slate-500 italic"
                        }`}
                      >
                        {careerPrimary}
                      </p>
                      <p className="text-[9px] sm:text-[10px] text-slate-400 line-clamp-1">
                        {careerSecondary}
                      </p>
                    </div>
                  </div>

                  {/* Bottom bar siêu gọn */}
                  <div className="mt-2 pt-1.5 border-t border-slate-200/60 flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-0.5 text-[9px] sm:text-[10px] text-slate-500 truncate max-w-[85px] sm:max-w-[125px]">
                      <MapPin size={9} className="text-rose-500 shrink-0" />
                      <span className="truncate">{displayLocation}</span>
                    </span>

                    <div className="flex items-center gap-1 shrink-0">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openMemberModal(member, true);
                          }}
                          className={`inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[9px] font-bold cursor-pointer ${
                            member.admin_note
                              ? "bg-amber-100 border-amber-300 text-amber-900"
                              : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-amber-50 hover:text-amber-800"
                          }`}
                          title="Ban liên lạc: Ghi chú / Cập nhật nhanh"
                        >
                          <StickyNote size={9} />
                          <span>Note</span>
                        </button>
                      )}
                      {member.has_phone && (
                        user && member.phone ? (
                          <a
                            href={`https://zalo.me/${member.phone.replace(/[^0-9]/g, "")}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[9px] font-bold text-[#0068FF] border border-blue-200 hover:bg-blue-100"
                          >
                            Zalo
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toast.error("Vui lòng đăng nhập tài khoản cựu sinh viên để xem Zalo & SĐT!");
                              openLogin();
                            }}
                            className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500 hover:text-ueh border border-slate-200 cursor-pointer"
                            title="Đăng nhập để xem Zalo"
                          >
                            🔒
                          </button>
                        )
                      )}
                      <span className="text-[9px] sm:text-[10px] font-bold text-ueh">→</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Nút Xem thêm */}
        {filteredList.length > displayedList.length && (
          <div className="mt-7 text-center">
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + 16)}
              className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-6 py-2.5 text-xs sm:text-sm font-bold text-slate-700 hover:border-ueh hover:text-ueh shadow-xs transition-all cursor-pointer"
            >
              Xem thêm cựu sinh viên ({filteredList.length - displayedList.length} bạn còn lại)
              <ChevronDown size={16} />
            </button>
          </div>
        )}
      </div>

      {/* MODAL CHI TIẾT & CẬP NHẬT NHANH (Note CHỈ dành cho Ban liên lạc / Admin) */}
      {viewingMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs overflow-y-auto"
          onClick={() => {
            if (!savingEdit) setViewingMember(null);
          }}
        >
          <div
            className="relative my-auto w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-5 sm:p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setViewingMember(null)}
              disabled={savingEdit}
              className="absolute right-4 top-4 rounded-full bg-slate-100 p-1.5 text-slate-400 hover:bg-slate-200 transition-colors cursor-pointer"
              aria-label="Đóng"
            >
              <X size={18} />
            </button>

            {/* Header modal */}
            <div className="flex items-center gap-4 mb-4 pr-8">
              <div
                className={`relative flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl font-black text-2xl shadow-md overflow-hidden ${
                  viewingMember.is_checked_in
                    ? "bg-gradient-to-br from-ueh to-ueh-light text-white"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {viewingMember.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={viewingMember.avatar_url}
                    alt={viewingMember.full_name}
                    className="h-full w-full object-cover object-[center_20%]"
                  />
                ) : (
                  getAvatarInitials(viewingMember.full_name)
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="text-lg sm:text-xl font-black text-slate-900">{viewingMember.full_name}</h3>
                  {viewingMember.is_checked_in && (
                    <CheckCircle2 size={16} className="text-[#0068FF] shrink-0" />
                  )}
                </div>
                {viewingMember.official_name &&
                  viewingMember.official_name !== viewingMember.full_name && (
                    <p className="text-xs text-slate-500">
                      Tên trong danh sách lớp: {viewingMember.official_name}
                    </p>
                  )}
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-bold text-ueh">
                    Lớp {viewingMember.class_name}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                      viewingMember.is_checked_in
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {viewingMember.is_checked_in ? "✓ Đã điểm danh Hub" : "Chưa điểm danh Hub"}
                  </span>
                  {viewingMember.marital_status && (
                    <span className="rounded-md bg-orange-50 px-2 py-0.5 text-xs font-semibold text-ueh-orange">
                      {viewingMember.marital_status === "married" ? "Đã kết hôn" : "Độc thân"}
                    </span>
                  )}
                  {typeof viewingMember.children_count === "number" && viewingMember.children_count > 0 && (
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                      {viewingMember.children_count} F1
                    </span>
                  )}
                </div>
              </div>
            </div>

            {isAdmin && (
              <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl bg-amber-50/80 border border-amber-200 px-3.5 py-2.5">
                <span className="text-xs font-bold text-amber-900">
                  {isEditingModal
                    ? "Ban liên lạc: Đang chỉnh sửa & ghi chú"
                    : "Ban liên lạc: Cập nhật nhanh & ghi chú"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (isEditingModal) {
                      setIsEditingModal(false);
                    } else {
                      setEditForm(toQuickEditForm(viewingMember));
                      setIsEditingModal(true);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-600 cursor-pointer"
                >
                  <Edit3 size={12} />
                  {isEditingModal ? "Hủy sửa" : "Cập nhật nhanh"}
                </button>
              </div>
            )}

            {isAdmin && isEditingModal && editForm ? (
              <form onSubmit={handleSaveQuickEdit} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-amber-900 mb-1 flex items-center gap-1">
                    <StickyNote size={13} /> Ghi chú nội bộ (Chỉ Ban liên lạc được xem &amp; ghi)
                  </label>
                  <textarea
                    rows={3}
                    value={editForm.admin_note}
                    onChange={(e) => setEditForm({ ...editForm, admin_note: e.target.value })}
                    placeholder="VD: Gặp hôm 12/12, mới chuyển sang Techcombank, đang tìm đối tác..."
                    className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3 py-2 text-xs text-slate-800 focus:border-ueh focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Họ và tên</label>
                    <input
                      type="text"
                      required
                      value={editForm.full_name}
                      onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Lớp</label>
                    <select
                      value={editForm.class_name}
                      onChange={(e) => setEditForm({ ...editForm, class_name: e.target.value as any })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
                    >
                      <option value="TC10">TC10</option>
                      <option value="TC11">TC11</option>
                      <option value="TC12">TC12</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Ngành nghề (cho Bot kết nối)</label>
                    <select
                      value={editForm.career_field}
                      onChange={(e) => setEditForm({ ...editForm, career_field: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
                    >
                      {CAREER_FIELDS.map((cf) => (
                        <option key={cf} value={cf}>
                          {cf}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Ngày sinh (nhắc sinh nhật)</label>
                    <input
                      type="date"
                      value={editForm.birthday}
                      onChange={(e) => setEditForm({ ...editForm, birthday: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Chức danh / Công việc</label>
                    <input
                      type="text"
                      value={editForm.job_title}
                      onChange={(e) => setEditForm({ ...editForm, job_title: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Công ty / Đơn vị</label>
                    <input
                      type="text"
                      value={editForm.company}
                      onChange={(e) => setEditForm({ ...editForm, company: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Khu vực</label>
                    <select
                      value={editForm.location_region}
                      onChange={(e) =>
                        setEditForm({ ...editForm, location_region: e.target.value as DirectoryRegion })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
                    >
                      <option value="hcm">TP. Hồ Chí Minh</option>
                      <option value="other">Tỉnh khác</option>
                      <option value="overseas">Nước ngoài</option>
                      <option value="hn">Hà Nội</option>
                      <option value="unknown">Chưa rõ nơi ở</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Nơi ở cụ thể</label>
                    <input
                      type="text"
                      value={editForm.specific_location}
                      onChange={(e) => setEditForm({ ...editForm, specific_location: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Số điện thoại</label>
                    <input
                      type="text"
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Email</label>
                    <input
                      type="email"
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Quê quán</label>
                    <input
                      type="text"
                      value={editForm.hometown}
                      onChange={(e) => setEditForm({ ...editForm, hometown: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Link Facebook</label>
                    <input
                      type="text"
                      value={editForm.facebook_url}
                      onChange={(e) => setEditForm({ ...editForm, facebook_url: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Tình trạng hôn nhân</label>
                    <select
                      value={editForm.marital_status}
                      onChange={(e) => setEditForm({ ...editForm, marital_status: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
                    >
                      <option value="">Chưa cập nhật</option>
                      <option value="single">Độc thân</option>
                      <option value="married">Đã lập gia đình</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Số con (F1)</label>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={editForm.children_count}
                      onChange={(e) => setEditForm({ ...editForm, children_count: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Giới thiệu / Bio</label>
                  <textarea
                    rows={2}
                    value={editForm.bio}
                    onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingEdit}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-ueh py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-ueh-light disabled:opacity-60 cursor-pointer"
                >
                  {savingEdit ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                  {savingEdit ? "Đang lưu..." : "Lưu cập nhật vào Danh bạ"}
                </button>
              </form>
            ) : (
              <>
                <div className="space-y-2.5 rounded-2xl bg-slate-50 p-4 text-xs sm:text-sm text-slate-700 mb-4">
                  <div className="flex items-start gap-2.5">
                    <Tag size={15} className="text-ueh-orange shrink-0 mt-0.5" />
                    <span>
                      <span className="text-slate-500">Ngành nghề: </span>
                      <strong className="text-slate-900">{viewingMember.career_field || "Chưa phân loại"}</strong>
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Briefcase size={15} className="text-ueh shrink-0 mt-0.5" />
                    <span>
                      <span className="font-bold text-slate-900">
                        {viewingMember.job_title || viewingMember.company
                          ? viewingMember.job_title || viewingMember.company
                          : `Định hướng: ${viewingMember.career_field || "Chưa cập nhật"}`}
                      </span>
                      {viewingMember.job_title && viewingMember.company && (
                        <span className="block text-xs text-slate-600 mt-0.5">
                          <Building size={12} className="inline mr-1 text-slate-400" />
                          {viewingMember.company}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <MapPin size={15} className="text-rose-500 shrink-0 mt-0.5" />
                    <span>
                      <span>
                        {viewingMember.specific_location || getDirectoryRegionLabel(viewingMember.location_region)}
                      </span>
                      {viewingMember.hometown && (
                        <span className="block text-xs text-slate-500 mt-0.5">
                          <Home size={12} className="inline mr-1 text-slate-400" />
                          Quê quán: {viewingMember.hometown}
                        </span>
                      )}
                    </span>
                  </div>
                  {viewingMember.birthday && (
                    <div className="flex items-center gap-2.5">
                      <Cake size={15} className="text-pink-500 shrink-0" />
                      <span>
                        Sinh nhật: <strong>{formatDirectoryBirthday(viewingMember.birthday)}</strong>
                      </span>
                    </div>
                  )}
                  {viewingMember.education && (
                    <div className="flex items-start gap-2.5">
                      <GraduationCap size={15} className="text-indigo-500 shrink-0 mt-0.5" />
                      <span className="text-xs text-slate-600">{viewingMember.education}</span>
                    </div>
                  )}
                  {user && viewingMember.email && (
                    <div className="flex items-center gap-2.5">
                      <Mail size={15} className="text-slate-400 shrink-0" />
                      <span className="text-xs">{viewingMember.email}</span>
                    </div>
                  )}
                  {viewingMember.bio && (
                    <div className="pt-2 border-t border-slate-200/70 text-slate-600 text-xs italic">
                      &ldquo;{viewingMember.bio}&rdquo;
                    </div>
                  )}
                  {isAdmin && viewingMember.admin_note && (
                    <div className="pt-2 border-t border-amber-200 bg-amber-50/70 -mx-1 px-2.5 py-2 rounded-xl text-xs text-amber-900">
                      <strong className="inline-flex items-center gap-1 mr-1">
                        <StickyNote size={12} /> Ghi chú Ban liên lạc:
                      </strong>
                      {viewingMember.admin_note}
                    </div>
                  )}
                </div>

                {/* Nút liên hệ */}
                <div className="flex flex-wrap gap-2 mb-3">
                  {viewingMember.facebook_url && (
                    <a
                      href={viewingMember.facebook_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-50 border border-blue-200 py-2.5 text-xs font-bold text-blue-700 hover:bg-blue-100 transition-colors"
                    >
                      Facebook <ExternalLink size={12} />
                    </a>
                  )}
                  {user && viewingMember.phone && (
                    <>
                      <a
                        href={`tel:${viewingMember.phone.replace(/[^0-9]/g, "")}`}
                        className="flex-1 min-w-[110px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white border border-slate-300 py-2.5 text-xs font-bold text-slate-800 hover:border-ueh hover:text-ueh transition-colors"
                      >
                        <Phone size={14} className="text-emerald-600" /> Gọi điện
                      </a>
                      <a
                        href={`https://zalo.me/${viewingMember.phone.replace(/[^0-9]/g, "")}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-w-[110px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0068FF] py-2.5 text-xs font-bold text-white hover:bg-blue-700 transition-colors"
                      >
                        <MessageCircle size={14} /> Nhắn Zalo
                      </a>
                    </>
                  )}
                </div>

                {!user && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-center">
                    <p className="text-xs font-semibold text-amber-900 mb-2">
                      🔒 Số điện thoại, Email &amp; Zalo cá nhân chỉ hiển thị cho thành viên đã đăng nhập
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setViewingMember(null);
                        openLogin();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-ueh px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-ueh-light cursor-pointer"
                    >
                      Đăng nhập để xem thông tin liên hệ
                    </button>
                  </div>
                )}

                {user && !viewingMember.phone && (
                  <a
                    href={ZALO_GROUP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0068FF] py-2.5 text-xs font-bold text-white hover:bg-blue-700 transition-colors"
                  >
                    <MessageCircle size={14} /> Kết nối qua Nhóm Zalo TCDN4
                  </a>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
