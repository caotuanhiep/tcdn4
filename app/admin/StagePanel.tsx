"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Award,
  Baby,
  Cake,
  Camera,
  Clapperboard,
  Film,
  Gamepad2,
  Heart,
  Image as ImageIcon,
  Loader2,
  Lock,
  Music,
  Plane,
  Play,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Video,
  CheckCircle2,
  FolderOpen,
  X,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import { useAlumniData } from "@/components/AlumniDataProvider";
import { useToast } from "@/components/ToastProvider";
import {
  createDefaultStageConfig,
  isDecemberBirthday,
  mergeStageConfig,
  STAGE_SECTIONS,
  type AwardNominee,
  type BirthdayMember,
  type GuessNameRound,
  type PolaroidFrame,
  type RemoteWishVideo,
  type SingleMemberCard,
  type StageConfig,
  type StageSectionId,
  type TransformationPair,
} from "@/lib/stage";
import MediaPickerField from "./stage/MediaPickerField";
import AudioTrimEditor from "./stage/AudioTrimEditor";
import StagePresenter from "./stage/StagePresenter";

interface GalleryQuickItem {
  id: string;
  image_url: string;
  title?: string;
  category?: string;
}

const SECTION_ICONS: Record<StageSectionId, typeof Clapperboard> = {
  lecture_polaroid: Camera,
  gala_journey_video: Film,
  award_far_away: Plane,
  award_top_f1: Baby,
  award_transformation: Award,
  team_singles: Heart,
  birthday_dec: Cake,
  remote_wishes_video: Video,
  game_guess_name: Gamepad2,
};

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export default function StagePanel() {
  const { profiles } = useAlumniData();
  const toast = useToast();

  const [config, setConfig] = useState<StageConfig>(() => createDefaultStageConfig());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [editingSection, setEditingSection] = useState<StageSectionId>("lecture_polaroid");

  // Fullscreen Stage Presenter state
  const [presenterOpen, setPresenterOpen] = useState(false);
  const [presenterSection, setPresenterSection] = useState<StageSectionId>("lecture_polaroid");

  // Client-side Local File Overrides (zero upload limit, zero restaurant Wi-Fi lag)
  const [localOverrides, setLocalOverrides] = useState<Record<string, string>>({});
  const [localFileNames, setLocalFileNames] = useState<Record<string, string>>({});
  const localOverridesRef = useRef<Record<string, string>>({});

  // Quick Gallery Picker modal
  const [galleryPickerTarget, setGalleryPickerTarget] = useState<{
    onPick: (url: string, title?: string) => void;
  } | null>(null);
  const [galleryItems, setGalleryItems] = useState<GalleryQuickItem[]>([]);
  const [loadingGallery, setLoadingGallery] = useState(false);

  // Load saved stage config from private admin API
  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/admin/stage?t=${Date.now()}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.success && data.config) {
          setConfig(mergeStageConfig(data.config));
          setDirty(false);
        }
      }
    } catch {
      toast.error("Không tải được cấu hình sân khấu");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  // Revoke object URLs on unmount
  useEffect(() => {
    localOverridesRef.current = localOverrides;
  }, [localOverrides]);

  useEffect(() => {
    return () => {
      Object.values(localOverridesRef.current).forEach((u) => {
        if (u.startsWith("blob:")) URL.revokeObjectURL(u);
      });
    };
  }, []);

  const updateConfig = useCallback((updater: (prev: StageConfig) => StageConfig) => {
    setConfig((prev) => updater(prev));
    setDirty(true);
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await authFetch("/api/admin/stage", {
        method: "PUT",
        body: JSON.stringify({ config }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        toast.error(data?.error || "Không lưu được cấu hình sân khấu");
        return;
      }
      setConfig(mergeStageConfig(data.config));
      setDirty(false);
      toast.success("Đã lưu kịch bản sân khấu lên Cloud kín (chỉ Admin thấy)!");
    } catch {
      toast.error("Lỗi kết nối khi lưu cấu hình sân khấu");
    } finally {
      setSaving(false);
    }
  };

  const handleSetLocalOverride = useCallback(
    (key: string, blobUrl: string, fileName: string) => {
      setLocalOverrides((prev) => {
        if (prev[key]?.startsWith("blob:")) {
          URL.revokeObjectURL(prev[key]);
        }
        return { ...prev, [key]: blobUrl };
      });
      setLocalFileNames((prev) => ({ ...prev, [key]: fileName }));
    },
    []
  );

  const handleClearLocalOverride = useCallback((key: string) => {
    setLocalOverrides((prev) => {
      const next = { ...prev };
      if (next[key]?.startsWith("blob:")) URL.revokeObjectURL(next[key]);
      delete next[key];
      return next;
    });
    setLocalFileNames((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const launchStage = (target: StageSectionId) => {
    setPresenterSection(target);
    setPresenterOpen(true);
  };

  // Load existing website gallery photos for quick picking
  const openGalleryPicker = async (onPick: (url: string, title?: string) => void) => {
    setGalleryPickerTarget({ onPick });
    if (galleryItems.length > 0) return;
    setLoadingGallery(true);
    try {
      const res = await authFetch("/api/gallery");
      if (res.ok) {
        const data = await res.json();
        const items = Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.photos)
          ? data.photos
          : [];
        setGalleryItems(items);
      }
    } catch {
      // ignore
    } finally {
      setLoadingGallery(false);
    }
  };

  // --- AUTO-SYNC FROM ALUMNI DIRECTORY (REAL DATABASE) ---
  const syncFarAwayFromProfiles = () => {
    const candidates = profiles.filter((p) => {
      const region = (p.location_region || "").toLowerCase();
      const spec = (p.specific_location || "").toLowerCase();
      const attending =
        p.attendance_status === "attending" || p.attendance_status === "attending_free";
      const isFar =
        region === "overseas" ||
        region === "hn" ||
        region === "other" ||
        (region !== "hcm" && Boolean(spec) && !spec.includes("hồ chí minh") && !spec.includes("hcm") && !spec.includes("sài gòn"));
      return isFar && (attending || !p.attendance_status);
    });

    if (candidates.length === 0) {
      toast.info("Chưa tìm thấy thành viên nào có khu vực ngoài TP.HCM trong Danh bạ.");
      return;
    }

    const mapped: AwardNominee[] = candidates.map((p) => {
      const regionLabel =
        p.location_region === "overseas"
          ? "Từ nước ngoài trở về"
          : p.location_region === "hn"
          ? "Hà Nội / Miền Bắc"
          : p.specific_location || "Tỉnh/Thành khác";
      return {
        id: uid("far"),
        profileId: p.id,
        fullName: p.full_name || "Cựu SV TCDN4",
        className: p.class_name || "",
        avatarUrl: p.avatar_url || "",
        highlight: p.specific_location || regionLabel,
        note: [p.job_title, p.company].filter(Boolean).join(" • "),
      };
    });

    updateConfig((prev) => ({
      ...prev,
      farAway: { ...prev.farAway, members: mapped },
    }));
    toast.success(`Đã đồng bộ ${mapped.length} thành viên từ xa từ Danh bạ!`);
  };

  const syncTopF1FromProfiles = () => {
    const withKids = profiles
      .filter((p) => (p.children_count || 0) > 0)
      .sort((a, b) => (b.children_count || 0) - (a.children_count || 0))
      .slice(0, 3);

    if (withKids.length === 0) {
      toast.info("Chưa có dữ liệu số con (F1) trong Danh bạ.");
      return;
    }

    const mapped: AwardNominee[] = withKids.map((p, idx) => ({
      id: uid("f1"),
      profileId: p.id,
      fullName: p.full_name || "Cựu SV TCDN4",
      className: p.class_name || "",
      avatarUrl: p.avatar_url || "",
      rank: idx + 1,
      metricValue: p.children_count || 0,
      highlight: `${p.children_count} bé F1`,
      note: p.specific_location || "",
    }));

    updateConfig((prev) => ({
      ...prev,
      topF1: { ...prev.topF1, winners: mapped },
    }));
    toast.success(`Đã đồng bộ Top ${mapped.length} gia đình F1 từ Danh bạ!`);
  };

  const syncSinglesFromProfiles = () => {
    const singles = profiles.filter((p) => p.marital_status === "single");
    if (singles.length === 0) {
      toast.info("Chưa có thành viên nào để trạng thái 'Độc thân' trong Danh bạ.");
      return;
    }

    const mapped: SingleMemberCard[] = singles.map((p) => ({
      id: uid("single"),
      profileId: p.id,
      fullName: p.full_name || "Cựu SV TCDN4",
      className: p.class_name || "",
      avatarUrl: p.avatar_url || "",
      jobInfo: [p.job_title, p.company].filter(Boolean).join(" tại "),
      location: p.specific_location || "",
      slogan: p.bio || "Độc thân vui tính — luôn sẵn sàng cháy hết mình cùng TCDN4!",
    }));

    updateConfig((prev) => ({
      ...prev,
      singles: { ...prev.singles, members: mapped },
    }));
    toast.success(`Đã đồng bộ ${mapped.length} thành viên Team Độc thân từ Danh bạ!`);
  };

  const syncBirthdayDecFromProfiles = () => {
    const decMembers: BirthdayMember[] = [];
    for (const p of profiles) {
      const check = isDecemberBirthday(p.birthday);
      if (check.match) {
        decMembers.push({
          id: uid("bday"),
          profileId: p.id,
          fullName: p.full_name || "Cựu SV TCDN4",
          className: p.class_name || "",
          avatarUrl: p.avatar_url || "",
          birthdayLabel: check.label,
        });
      }
    }

    if (decMembers.length === 0) {
      toast.info("Chưa có thành viên nào cập nhật ngày sinh tháng 12 trong Danh bạ.");
      return;
    }

    updateConfig((prev) => ({
      ...prev,
      birthdayDec: { ...prev.birthdayDec, members: decMembers },
    }));
    toast.success(`Đã đồng bộ ${decMembers.length} thành viên sinh nhật tháng 12!`);
  };

  // Status badge helper per section for the Quick Launch Deck
  const getSectionSummary = useCallback(
    (id: StageSectionId) => {
      const hasMusic = Boolean(localOverrides[`audio:${id}`] || config.audio[id]?.musicUrl);
      switch (id) {
        case "lecture_polaroid":
          return {
            count: `${config.lecture.frames.length} khung Polaroid`,
            hasMusic,
          };
        case "gala_journey_video":
          return {
            count:
              localOverrides["gala:journey_video"] || config.galaJourney.videoUrl
                ? "Đã gắn video"
                : "Chưa gắn video",
            hasMusic,
          };
        case "award_far_away":
          return {
            count: `${config.farAway.members.length} thành viên`,
            hasMusic,
          };
        case "award_top_f1":
          return {
            count: `${config.topF1.winners.length} hạng giải`,
            hasMusic,
          };
        case "award_transformation":
          return {
            count: `${config.transformation.pairs.length} cặp ảnh`,
            hasMusic,
          };
        case "team_singles":
          return {
            count: `${config.singles.members.length} cực phẩm`,
            hasMusic,
          };
        case "birthday_dec":
          return {
            count: `${config.birthdayDec.members.length} mem tháng 12`,
            hasMusic,
          };
        case "remote_wishes_video":
          return {
            count: `${config.remoteWishes.videos.length} video lời chúc`,
            hasMusic,
          };
        case "game_guess_name":
          return {
            count: `${config.guessGame.rounds.length} vòng chơi`,
            hasMusic,
          };
      }
    },
    [config, localOverrides]
  );

  const lectureSections = useMemo(
    () => STAGE_SECTIONS.filter((s) => s.venue === "lecture"),
    []
  );
  const restaurantSections = useMemo(
    () => STAGE_SECTIONS.filter((s) => s.venue === "restaurant"),
    []
  );

  const activeMeta =
    STAGE_SECTIONS.find((s) => s.id === editingSection) || STAGE_SECTIONS[0];
  const activeAudio = config.audio[editingSection];

  if (loading) {
    return (
      <div className="flex min-h-[360px] items-center justify-center rounded-3xl border border-slate-200 bg-white">
        <Loader2 className="h-8 w-8 animate-spin text-ueh" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* HEADER BAR */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200/80 bg-gradient-to-r from-[#003B5C] via-[#004A73] to-[#0D2E4D] p-5 text-white shadow-sm">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300 ring-1 ring-amber-300/40">
              <Lock size={12} /> Chế độ Kín — Chỉ Admin
            </span>
            {dirty && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/25 px-2.5 py-0.5 text-[11px] font-bold text-rose-200">
                • Có thay đổi chưa lưu
              </span>
            )}
          </div>
          <h1 className="mt-2 flex items-center gap-2 text-xl font-black tracking-tight sm:text-2xl">
            <Clapperboard className="text-amber-300" size={24} />
            Trung Tâm Điều Khiển Sân Khấu & Trình Chiếu 15 Năm
          </h1>
          <p className="mt-1 text-xs text-sky-100/85 sm:text-sm">
            Gắn ảnh, video, nhạc nền tập trung tại đây. Tới từng địa điểm chỉ cần bấm nút là bật ngay slide toàn màn hình kèm nhạc tương ứng!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-black text-slate-950 shadow-lg transition hover:bg-amber-300 disabled:opacity-60"
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            <span>{saving ? "Đang lưu..." : "Lưu cấu hình Cloud kín"}</span>
          </button>
        </div>
      </div>

      {/* ZONE 1: BẢNG BẤM TRÌNH CHIẾU NHANH (1-CLICK STAGE DECK) */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-black text-ueh">
              <Sparkles size={18} className="text-ueh-gold" />
              Bảng Bấm Trình Chiếu Nhanh (1 chạm = Mở Slide + Tự phát nhạc)
            </h2>
            <p className="text-xs text-slate-500">
              Dùng trực tiếp khi cắm laptop lên máy chiếu giảng đường hoặc màn LED nhà hàng. Nhấn phím <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px]">F</kbd> để Fullscreen, <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px]">Esc</kbd> để thoát.
            </p>
          </div>
        </div>

        {/* Venue 1: Giảng đường */}
        <div className="mb-5">
          <p className="mb-2 text-[11px] font-black uppercase tracking-wider text-amber-600">
            📍 Địa điểm 1 — Tại Giảng Đường UEH
          </p>
          <div className="grid grid-cols-1 gap-3">
            {lectureSections.map((sec) => {
              const Icon = SECTION_ICONS[sec.id];
              const summary = getSectionSummary(sec.id);
              return (
                <div
                  key={sec.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-200/80 bg-gradient-to-r from-amber-50/90 via-orange-50/60 to-white p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${sec.accent} text-white shadow-md`}
                    >
                      <Icon size={22} />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-amber-500 px-1.5 py-0.5 text-[10px] font-black text-white">
                          MỤC {sec.code}
                        </span>
                        <h3 className="text-sm font-black text-slate-900 sm:text-base">
                          {sec.label}
                        </h3>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">{sec.description}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-slate-700 ring-1 ring-slate-200">
                          {summary.count}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${
                            summary.hasMusic
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          <Music size={11} />
                          {summary.hasMusic ? "Đã gắn nhạc nền" : "Chưa gắn nhạc"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingSection(sec.id)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Chỉnh sửa
                    </button>
                    <button
                      type="button"
                      onClick={() => launchStage(sec.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r ${sec.accent} px-4 py-2.5 text-xs font-black text-white shadow-md transition hover:scale-[1.02] hover:brightness-105`}
                    >
                      <Play size={14} className="fill-white" />
                      <span>Mở trình chiếu</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Venue 2: Nhà hàng */}
        <div>
          <p className="mb-2 text-[11px] font-black uppercase tracking-wider text-ueh">
            🍽️ Địa điểm 2 — Tại Nhà Hàng Gala (Video 15 Năm & Các Tiết Mục 2a → 2g)
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {restaurantSections.map((sec) => {
              const Icon = SECTION_ICONS[sec.id];
              const summary = getSectionSummary(sec.id);
              const isSelectedForEdit = editingSection === sec.id;
              return (
                <div
                  key={sec.id}
                  className={`flex flex-col justify-between rounded-2xl border p-3.5 transition ${
                    isSelectedForEdit
                      ? "border-ueh bg-sky-50/40 ring-1 ring-ueh/20"
                      : "border-slate-200/80 bg-slate-50/40 hover:border-slate-300"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${sec.accent} text-white shadow-xs`}
                      >
                        <Icon size={18} />
                      </div>
                      <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-black text-slate-700">
                        {sec.code}
                      </span>
                    </div>

                    <h3 className="mt-2.5 text-sm font-black text-slate-900">{sec.shortLabel}</h3>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                      {sec.description}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                      <span className="rounded-full bg-white px-2 py-0.5 text-slate-600 ring-1 ring-slate-200">
                        {summary.count}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
                          summary.hasMusic
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-200/70 text-slate-500"
                        }`}
                      >
                        <Music size={10} />
                        {summary.hasMusic ? "Có nhạc" : "Chưa nhạc"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingSection(sec.id)}
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Soạn
                    </button>
                    <button
                      type="button"
                      onClick={() => launchStage(sec.id)}
                      className={`inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-gradient-to-r ${sec.accent} px-3 py-2 text-[11px] font-black text-white shadow-xs transition hover:brightness-110`}
                    >
                      <Play size={12} className="fill-white" />
                      <span>Bật Slide + Nhạc</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ZONE 2: TRÌNH SOẠN THẢO NỘI DUNG & NHẠC NỀN TẬP TRUNG */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
        {/* Section Tabs */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {STAGE_SECTIONS.map((sec) => {
              const active = sec.id === editingSection;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setEditingSection(sec.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                    active
                      ? "bg-ueh text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                  }`}
                >
                  <span className={active ? "text-amber-300" : "text-slate-400"}>{sec.code}.</span>
                  <span>{sec.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => launchStage(editingSection)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-black text-white shadow-xs hover:bg-emerald-500"
          >
            <Play size={13} className="fill-white" />
            <span>Xem thử mục này</span>
          </button>
        </div>

        {/* COMMON MUSIC BAR FOR THE SELECTED SECTION */}
        <div className="mb-6 rounded-2xl border border-sky-200/80 bg-sky-50/60 p-4">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-black text-ueh">
              <Music size={16} className="text-ueh-orange" />
              Nhạc nền riêng cho mục [{activeMeta.code}] {activeMeta.label}
            </h3>
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={activeAudio.loop}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      audio: {
                        ...prev.audio,
                        [editingSection]: { ...prev.audio[editingSection], loop: e.target.checked },
                      },
                    }))
                  }
                  className="rounded accent-ueh"
                />
                Lặp lại
              </label>
              <label className="flex items-center gap-1.5">
                <span>Âm lượng: {Math.round(activeAudio.volume * 100)}%</span>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={activeAudio.volume}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      audio: {
                        ...prev.audio,
                        [editingSection]: {
                          ...prev.audio[editingSection],
                          volume: Number(e.target.value),
                        },
                      },
                    }))
                  }
                  className="w-20 accent-ueh"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Tên bài nhạc</label>
              <input
                type="text"
                value={activeAudio.musicTitle}
                onChange={(e) =>
                  updateConfig((prev) => ({
                    ...prev,
                    audio: {
                      ...prev.audio,
                      [editingSection]: {
                        ...prev.audio[editingSection],
                        musicTitle: e.target.value,
                      },
                    },
                  }))
                }
                placeholder="VD: Ngày ấy bạn và tôi (MP3)"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-ueh focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <MediaPickerField
                label="Tệp / Link nhạc MP3 (tự phát khi bấm mở slide này)"
                accept="audio/*"
                kind="audio"
                value={activeAudio.musicUrl}
                overrideKey={`audio:${editingSection}`}
                localOverrideUrl={localOverrides[`audio:${editingSection}`]}
                localFileName={localFileNames[`audio:${editingSection}`]}
                placeholder="Dán link MP3 hoặc bấm Upload Cloud kín / Nạp từ máy..."
                onChangeUrl={(url) =>
                  updateConfig((prev) => ({
                    ...prev,
                    audio: {
                      ...prev.audio,
                      [editingSection]: { ...prev.audio[editingSection], musicUrl: url },
                    },
                  }))
                }
                onSetLocalOverride={(k, blob, name) => {
                  handleSetLocalOverride(k, blob, name);
                  if (!activeAudio.musicTitle) {
                    updateConfig((prev) => ({
                      ...prev,
                      audio: {
                        ...prev.audio,
                        [editingSection]: { ...prev.audio[editingSection], musicTitle: name },
                      },
                    }));
                  }
                }}
                onClearLocalOverride={handleClearLocalOverride}
              />
            </div>
          </div>

          <AudioTrimEditor
            audioConfig={activeAudio}
            resolvedAudioUrl={
              localOverrides[`audio:${editingSection}`] || activeAudio.musicUrl || ""
            }
            onChange={(patch) =>
              updateConfig((prev) => ({
                ...prev,
                audio: {
                  ...prev.audio,
                  [editingSection]: {
                    ...prev.audio[editingSection],
                    ...patch,
                  },
                },
              }))
            }
          />
        </div>

        {/* SECTION-SPECIFIC EDITORS */}

        {/* 1. GIẢNG ĐƯỜNG: BANNER + POLAROID TIMELINE */}
        {editingSection === "lecture_polaroid" && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Tiêu đề Banner chào mừng giảng đường
                </label>
                <input
                  type="text"
                  value={config.lecture.bannerTitle}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      lecture: { ...prev.lecture, bannerTitle: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Dòng phụ Banner
                </label>
                <input
                  type="text"
                  value={config.lecture.bannerSubtitle}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      lecture: { ...prev.lecture, bannerSubtitle: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
                />
              </div>
              <div>
                <MediaPickerField
                  label="Ảnh nền Banner chào mừng"
                  accept="image/*"
                  kind="image"
                  value={config.lecture.bannerImageUrl}
                  overrideKey="lecture:banner"
                  localOverrideUrl={localOverrides["lecture:banner"]}
                  localFileName={localFileNames["lecture:banner"]}
                  onChangeUrl={(url) =>
                    updateConfig((prev) => ({
                      ...prev,
                      lecture: { ...prev.lecture, bannerImageUrl: url },
                    }))
                  }
                  onSetLocalOverride={(k, blob, name) => handleSetLocalOverride(k, blob, name)}
                  onClearLocalOverride={handleClearLocalOverride}
                />
              </div>
              <div className="flex flex-wrap items-end gap-4">
                <div className="flex-1">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Tốc độ tự trượt mặc định (giây / khung)
                  </label>
                  <input
                    type="number"
                    min={3}
                    max={30}
                    value={config.lecture.slideIntervalSec}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        lecture: {
                          ...prev.lecture,
                          slideIntervalSec: Math.max(3, Number(e.target.value) || 6),
                        },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800"
                  />
                </div>
                <label className="flex items-center gap-2 pb-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={config.lecture.autoSlideEnabled}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        lecture: { ...prev.lecture, autoSlideEnabled: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 rounded accent-ueh"
                  />
                  Tự động trượt khi bấm Chạy
                </label>
              </div>
            </div>

            {/* Polaroid Frames List */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-black text-slate-900">
                  Danh sách Khung Polaroid ({config.lecture.frames.length} khung)
                </h4>
                <p className="text-xs text-slate-500">
                  Mỗi khung có thể gắn <strong>Ảnh</strong> hoặc <strong>Video</strong> kèm mốc thời gian & ghi chú. Khi chiếu video trong khung, slide tự đợi chạy hết video rồi mới trượt tiếp!
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const nextIdx = config.lecture.frames.length + 1;
                  const newFrame: PolaroidFrame = {
                    id: uid("frame"),
                    mediaType: "image",
                    mediaUrl: "",
                    milestone: `Mốc #${nextIdx}`,
                    caption: "",
                    tiltDeg: nextIdx % 2 === 0 ? 2 : -2,
                    durationSec: config.lecture.slideIntervalSec || 6,
                  };
                  updateConfig((prev) => ({
                    ...prev,
                    lecture: { ...prev.lecture, frames: [...prev.lecture.frames, newFrame] },
                  }));
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-ueh px-3.5 py-2 text-xs font-black text-white hover:bg-ueh-light"
              >
                <Plus size={14} /> Thêm khung Polaroid
              </button>
            </div>

            <div className="space-y-3">
              {config.lecture.frames.map((frame, idx) => {
                const previewUrl = localOverrides[`lecture:frame:${frame.id}`] || frame.mediaUrl;
                return (
                  <div
                    key={frame.id}
                    className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs md:grid-cols-12"
                  >
                    {/* Preview Polaroid Thumbnail */}
                    <div className="flex flex-col items-center gap-2 md:col-span-3">
                      <div className="aspect-[16/10] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                        {previewUrl ? (
                          frame.mediaType === "video" ? (
                            <video src={previewUrl} muted className="h-full w-full object-cover" />
                          ) : (
                            <img
                              src={previewUrl}
                              alt={frame.milestone}
                              className="h-full w-full object-cover"
                            />
                          )
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                            Chưa có media
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void openGalleryPicker((url, title) => {
                            updateConfig((prev) => ({
                              ...prev,
                              lecture: {
                                ...prev.lecture,
                                frames: prev.lecture.frames.map((f) =>
                                  f.id === frame.id
                                    ? {
                                        ...f,
                                        mediaType: "image",
                                        mediaUrl: url,
                                        caption: f.caption || title || "",
                                      }
                                    : f
                                ),
                              },
                            }));
                          })
                        }
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
                      >
                        <FolderOpen size={12} /> Chọn từ Thư viện ảnh web
                      </button>
                    </div>

                    {/* Fields */}
                    <div className="space-y-3 md:col-span-9">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-ueh px-2 py-0.5 text-[11px] font-black text-amber-300">
                            #{idx + 1}
                          </span>
                          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
                            <button
                              type="button"
                              onClick={() =>
                                updateConfig((prev) => ({
                                  ...prev,
                                  lecture: {
                                    ...prev.lecture,
                                    frames: prev.lecture.frames.map((f) =>
                                      f.id === frame.id ? { ...f, mediaType: "image" } : f
                                    ),
                                  },
                                }))
                              }
                              className={`rounded-md px-2.5 py-1 ${
                                frame.mediaType === "image"
                                  ? "bg-white text-ueh shadow-2xs"
                                  : "text-slate-500"
                              }`}
                            >
                              📷 Ảnh
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateConfig((prev) => ({
                                  ...prev,
                                  lecture: {
                                    ...prev.lecture,
                                    frames: prev.lecture.frames.map((f) =>
                                      f.id === frame.id ? { ...f, mediaType: "video" } : f
                                    ),
                                  },
                                }))
                              }
                              className={`rounded-md px-2.5 py-1 ${
                                frame.mediaType === "video"
                                  ? "bg-white text-ueh shadow-2xs"
                                  : "text-slate-500"
                              }`}
                            >
                              🎬 Video
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              updateConfig((prev) => {
                                const arr = [...prev.lecture.frames];
                                [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                                return { ...prev, lecture: { ...prev.lecture, frames: arr } };
                              })
                            }
                            className="rounded-lg bg-slate-100 p-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-35"
                            title="Lên trước"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === config.lecture.frames.length - 1}
                            onClick={() =>
                              updateConfig((prev) => {
                                const arr = [...prev.lecture.frames];
                                [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
                                return { ...prev, lecture: { ...prev.lecture, frames: arr } };
                              })
                            }
                            className="rounded-lg bg-slate-100 p-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-35"
                            title="Xuống sau"
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateConfig((prev) => ({
                                ...prev,
                                lecture: {
                                  ...prev.lecture,
                                  frames: prev.lecture.frames.filter((f) => f.id !== frame.id),
                                },
                              }))
                            }
                            className="rounded-lg bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                            title="Xóa khung"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Mốc thời gian / Tiêu đề khung
                          </label>
                          <input
                            type="text"
                            value={frame.milestone}
                            onChange={(e) =>
                              updateConfig((prev) => ({
                                ...prev,
                                lecture: {
                                  ...prev.lecture,
                                  frames: prev.lecture.frames.map((f) =>
                                    f.id === frame.id ? { ...f, milestone: e.target.value } : f
                                  ),
                                },
                              }))
                            }
                            placeholder="VD: 2008 • Mùa hè xanh"
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-800"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Ghi chú viết dưới khung Polaroid
                          </label>
                          <input
                            type="text"
                            value={frame.caption}
                            onChange={(e) =>
                              updateConfig((prev) => ({
                                ...prev,
                                lecture: {
                                  ...prev.lecture,
                                  frames: prev.lecture.frames.map((f) =>
                                    f.id === frame.id ? { ...f, caption: e.target.value } : f
                                  ),
                                },
                              }))
                            }
                            placeholder="VD: Cả đám trốn học đi trà sữa cổng B..."
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800"
                          />
                        </div>
                      </div>

                      <MediaPickerField
                        label={frame.mediaType === "video" ? "Video cho khung Polaroid" : "Ảnh cho khung Polaroid"}
                        accept={frame.mediaType === "video" ? "video/*" : "image/*,video/*"}
                        kind={frame.mediaType}
                        value={frame.mediaUrl}
                        overrideKey={`lecture:frame:${frame.id}`}
                        localOverrideUrl={localOverrides[`lecture:frame:${frame.id}`]}
                        localFileName={localFileNames[`lecture:frame:${frame.id}`]}
                        onChangeUrl={(url, detected) =>
                          updateConfig((prev) => ({
                            ...prev,
                            lecture: {
                              ...prev.lecture,
                              frames: prev.lecture.frames.map((f) =>
                                f.id === frame.id
                                  ? { ...f, mediaUrl: url, mediaType: detected || f.mediaType }
                                  : f
                              ),
                            },
                          }))
                        }
                        onSetLocalOverride={(k, blob, name, detected) => {
                          handleSetLocalOverride(k, blob, name);
                          if (detected) {
                            updateConfig((prev) => ({
                              ...prev,
                              lecture: {
                                ...prev.lecture,
                                frames: prev.lecture.frames.map((f) =>
                                  f.id === frame.id ? { ...f, mediaType: detected } : f
                                ),
                              },
                            }));
                          }
                        }}
                        onClearLocalOverride={handleClearLocalOverride}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 2. VIDEO HÀNH TRÌNH 15 NĂM */}
        {editingSection === "gala_journey_video" && (
          <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Tiêu đề Video</label>
                <input
                  type="text"
                  value={config.galaJourney.title}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      galaJourney: { ...prev.galaJourney, title: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Dòng mô tả phụ</label>
                <input
                  type="text"
                  value={config.galaJourney.subtitle}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      galaJourney: { ...prev.galaJourney, subtitle: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                />
              </div>
            </div>

            <MediaPickerField
              label="Video Hành Trình 15 Năm (MP4 / Link YouTube ẩn / hoặc Nạp trực tiếp file nặng từ máy tính)"
              accept="video/*"
              kind="video"
              value={config.galaJourney.videoUrl}
              overrideKey="gala:journey_video"
              localOverrideUrl={localOverrides["gala:journey_video"]}
              localFileName={localFileNames["gala:journey_video"]}
              placeholder="Dán link MP4, link YouTube Unlisted, Upload (<50MB) hoặc bấm Nạp từ máy (không giới hạn MB)..."
              onChangeUrl={(url) =>
                updateConfig((prev) => ({
                  ...prev,
                  galaJourney: { ...prev.galaJourney, videoUrl: url },
                }))
              }
              onSetLocalOverride={(k, blob, name) => handleSetLocalOverride(k, blob, name)}
              onClearLocalOverride={handleClearLocalOverride}
            />

            <MediaPickerField
              label="Ảnh bìa (Poster) trước khi bấm Play"
              accept="image/*"
              kind="image"
              value={config.galaJourney.posterUrl}
              overrideKey="gala:journey_poster"
              localOverrideUrl={localOverrides["gala:journey_poster"]}
              localFileName={localFileNames["gala:journey_poster"]}
              onChangeUrl={(url) =>
                updateConfig((prev) => ({
                  ...prev,
                  galaJourney: { ...prev.galaJourney, posterUrl: url },
                }))
              }
              onSetLocalOverride={(k, blob, name) => handleSetLocalOverride(k, blob, name)}
              onClearLocalOverride={handleClearLocalOverride}
            />
          </div>
        )}

        {/* 2a. TEAM TỪ XA TRỞ VỀ */}
        {editingSection === "award_far_away" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                Tự động lọc các bạn ở tỉnh xa / Hà Nội / nước ngoài từ Danh bạ, hoặc thêm chỉnh tay tùy ý.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={syncFarAwayFromProfiles}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-black text-white hover:bg-emerald-500"
                >
                  <RefreshCw size={13} /> Đồng bộ từ Danh bạ
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateConfig((prev) => ({
                      ...prev,
                      farAway: {
                        ...prev.farAway,
                        members: [
                          ...prev.farAway.members,
                          {
                            id: uid("far"),
                            fullName: "Tên thành viên",
                            className: "TC10",
                            highlight: "Từ phương xa trở về",
                            note: "",
                          },
                        ],
                      },
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-ueh px-3 py-2 text-xs font-black text-white hover:bg-ueh-light"
                >
                  <Plus size={13} /> Thêm thủ công
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {config.farAway.members.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <img
                        src={m.avatarUrl || "/images/avatar-boy.png"}
                        alt={m.fullName}
                        className="h-9 w-9 rounded-full object-cover ring-1 ring-slate-200"
                      />
                      <input
                        type="text"
                        value={m.fullName}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            farAway: {
                              ...prev.farAway,
                              members: prev.farAway.members.map((x) =>
                                x.id === m.id ? { ...x, fullName: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-black text-slate-900"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig((prev) => ({
                          ...prev,
                          farAway: {
                            ...prev.farAway,
                            members: prev.farAway.members.filter((x) => x.id !== m.id),
                          },
                        }))
                      }
                      className="rounded-lg bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={m.highlight}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          farAway: {
                            ...prev.farAway,
                            members: prev.farAway.members.map((x) =>
                              x.id === m.id ? { ...x, highlight: e.target.value } : x
                            ),
                          },
                        }))
                      }
                      placeholder="VD: Bay từ Úc về"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-emerald-700"
                    />
                    <input
                      type="text"
                      value={m.note || ""}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          farAway: {
                            ...prev.farAway,
                            members: prev.farAway.members.map((x) =>
                              x.id === m.id ? { ...x, note: e.target.value } : x
                            ),
                          },
                        }))
                      }
                      placeholder="Lời tri ân / Ghi chú"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 2b. TOP F1 */}
        {editingSection === "award_top_f1" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                Trên màn hình sân khấu các hạng giải sẽ được niêm phong bí mật — bấm <strong>Bóc tem</strong> sẽ đổ trống dồn + mở tên + pháo hoa!
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={syncTopF1FromProfiles}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-black text-slate-950 hover:bg-amber-400"
                >
                  <RefreshCw size={13} /> Đồng bộ Top F1 từ Danh bạ
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateConfig((prev) => ({
                      ...prev,
                      topF1: {
                        ...prev.topF1,
                        winners: [
                          ...prev.topF1.winners,
                          {
                            id: uid("f1"),
                            fullName: "Tên thành viên",
                            rank: prev.topF1.winners.length + 1,
                            highlight: "3 bé F1",
                            metricValue: 3,
                          },
                        ],
                      },
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-ueh px-3 py-2 text-xs font-black text-white"
                >
                  <Plus size={13} /> Thêm hạng giải
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {config.topF1.winners.map((w) => (
                <div
                  key={w.id}
                  className="space-y-2 rounded-2xl border border-amber-200/80 bg-amber-50/40 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-amber-700">Hạng</span>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={w.rank || 1}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            topF1: {
                              ...prev.topF1,
                              winners: prev.topF1.winners.map((x) =>
                                x.id === w.id ? { ...x, rank: Number(e.target.value) || 1 } : x
                              ),
                            },
                          }))
                        }
                        className="w-12 rounded-lg border border-amber-300 bg-white px-2 py-1 text-xs font-black"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig((prev) => ({
                          ...prev,
                          topF1: {
                            ...prev.topF1,
                            winners: prev.topF1.winners.filter((x) => x.id !== w.id),
                          },
                        }))
                      }
                      className="rounded-lg bg-rose-50 p-1.5 text-rose-600"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={w.fullName}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        topF1: {
                          ...prev.topF1,
                          winners: prev.topF1.winners.map((x) =>
                            x.id === w.id ? { ...x, fullName: e.target.value } : x
                          ),
                        },
                      }))
                    }
                    placeholder="Họ và tên"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-black"
                  />
                  <input
                    type="text"
                    value={w.highlight}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        topF1: {
                          ...prev.topF1,
                          winners: prev.topF1.winners.map((x) =>
                            x.id === w.id ? { ...x, highlight: e.target.value } : x
                          ),
                        },
                      }))
                    }
                    placeholder="VD: 4 bé F1 siêu đáng yêu"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-amber-700"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 2c. THAY ĐỔI NHIỀU NHẤT VS KHÔNG THAY ĐỔI GÌ */}
        {editingSection === "award_transformation" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                Gắn cặp ảnh 2011 (ngày ấy) & 2026 (bây giờ). Trên sân khấu ảnh 2026 sẽ được che lại để cả lớp đoán trước khi bấm lật!
              </p>
              <button
                type="button"
                onClick={() => {
                  const newPair: TransformationPair = {
                    id: uid("pair"),
                    category: "most_changed",
                    fullName: "Tên ứng viên",
                    className: "TC10",
                    beforeImageUrl: "",
                    beforeLabel: "2011 • Thời sinh viên",
                    afterImageUrl: "",
                    afterLabel: "2026 • Hiện tại",
                    funCaption: "",
                  };
                  updateConfig((prev) => ({
                    ...prev,
                    transformation: {
                      ...prev.transformation,
                      pairs: [...prev.transformation.pairs, newPair],
                    },
                  }));
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-ueh px-3.5 py-2 text-xs font-black text-white"
              >
                <Plus size={14} /> Thêm cặp ảnh Before / After
              </button>
            </div>

            <div className="space-y-4">
              {config.transformation.pairs.map((pair) => (
                <div
                  key={pair.id}
                  className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={pair.category}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            transformation: {
                              ...prev.transformation,
                              pairs: prev.transformation.pairs.map((x) =>
                                x.id === pair.id
                                  ? {
                                      ...x,
                                      category: e.target.value as "most_changed" | "unchanged",
                                    }
                                  : x
                              ),
                            },
                          }))
                        }
                        className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-xs font-black text-violet-800"
                      >
                        <option value="most_changed">🦋 Thay đổi nhiều nhất</option>
                        <option value="unchanged">🧊 Không thay đổi gì</option>
                      </select>
                      <input
                        type="text"
                        value={pair.fullName}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            transformation: {
                              ...prev.transformation,
                              pairs: prev.transformation.pairs.map((x) =>
                                x.id === pair.id ? { ...x, fullName: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        placeholder="Họ và tên"
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-black"
                      />
                      <input
                        type="text"
                        value={pair.funCaption}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            transformation: {
                              ...prev.transformation,
                              pairs: prev.transformation.pairs.map((x) =>
                                x.id === pair.id ? { ...x, funCaption: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        placeholder="Câu bình luận hài hước..."
                        className="min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig((prev) => ({
                          ...prev,
                          transformation: {
                            ...prev.transformation,
                            pairs: prev.transformation.pairs.filter((x) => x.id !== pair.id),
                          },
                        }))
                      }
                      className="rounded-lg bg-rose-50 p-1.5 text-rose-600"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <MediaPickerField
                      label="Ảnh Ngày ấy (2011)"
                      accept="image/*"
                      kind="image"
                      value={pair.beforeImageUrl}
                      overrideKey={`transform:before:${pair.id}`}
                      localOverrideUrl={localOverrides[`transform:before:${pair.id}`]}
                      localFileName={localFileNames[`transform:before:${pair.id}`]}
                      onChangeUrl={(url) =>
                        updateConfig((prev) => ({
                          ...prev,
                          transformation: {
                            ...prev.transformation,
                            pairs: prev.transformation.pairs.map((x) =>
                              x.id === pair.id ? { ...x, beforeImageUrl: url } : x
                            ),
                          },
                        }))
                      }
                      onSetLocalOverride={(k, blob, name) => handleSetLocalOverride(k, blob, name)}
                      onClearLocalOverride={handleClearLocalOverride}
                    />
                    <MediaPickerField
                      label="Ảnh Bây giờ (2026)"
                      accept="image/*"
                      kind="image"
                      value={pair.afterImageUrl}
                      overrideKey={`transform:after:${pair.id}`}
                      localOverrideUrl={localOverrides[`transform:after:${pair.id}`]}
                      localFileName={localFileNames[`transform:after:${pair.id}`]}
                      onChangeUrl={(url) =>
                        updateConfig((prev) => ({
                          ...prev,
                          transformation: {
                            ...prev.transformation,
                            pairs: prev.transformation.pairs.map((x) =>
                              x.id === pair.id ? { ...x, afterImageUrl: url } : x
                            ),
                          },
                        }))
                      }
                      onSetLocalOverride={(k, blob, name) => handleSetLocalOverride(k, blob, name)}
                      onClearLocalOverride={handleClearLocalOverride}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 2d. TEAM ĐỘC THÂN VUI TÍNH TC4 */}
        {editingSection === "team_singles" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                Đồng bộ từ Danh bạ (những bạn chọn Độc thân), sau đó Admin duyệt & chỉnh slogan vui trước khi chiếu.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={syncSinglesFromProfiles}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-pink-600 px-3 py-2 text-xs font-black text-white hover:bg-pink-500"
                >
                  <RefreshCw size={13} /> Đồng bộ Team Độc thân
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateConfig((prev) => ({
                      ...prev,
                      singles: {
                        ...prev.singles,
                        members: [
                          ...prev.singles.members,
                          {
                            id: uid("single"),
                            fullName: "Tên thành viên",
                            className: "TC11",
                            slogan: "Vui tính, tự do, luôn hết mình vì đồng đội TC4!",
                          },
                        ],
                      },
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-ueh px-3 py-2 text-xs font-black text-white"
                >
                  <Plus size={13} /> Thêm thủ công
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {config.singles.members.map((m) => (
                <div
                  key={m.id}
                  className="space-y-2 rounded-2xl border border-pink-200/70 bg-pink-50/30 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <img
                        src={m.avatarUrl || "/images/avatar-girl.png"}
                        alt={m.fullName}
                        className="h-9 w-9 rounded-full object-cover ring-1 ring-pink-200"
                      />
                      <input
                        type="text"
                        value={m.fullName}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            singles: {
                              ...prev.singles,
                              members: prev.singles.members.map((x) =>
                                x.id === m.id ? { ...x, fullName: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-black"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig((prev) => ({
                          ...prev,
                          singles: {
                            ...prev.singles,
                            members: prev.singles.members.filter((x) => x.id !== m.id),
                          },
                        }))
                      }
                      className="rounded-lg bg-rose-50 p-1.5 text-rose-600"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={m.slogan}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        singles: {
                          ...prev.singles,
                          members: prev.singles.members.map((x) =>
                            x.id === m.id ? { ...x, slogan: e.target.value } : x
                          ),
                        },
                      }))
                    }
                    placeholder="Slogan giới thiệu vui tính..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs italic"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 2e. SINH NHẬT MEM THÁNG 12 */}
        {editingSection === "birthday_dec" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                Tự lọc tất cả thành viên sinh tháng 12 từ Danh bạ. Trên sân khấu có bánh kem 3 nến thổi tắt trực tiếp + pháo hoa + giai điệu Happy Birthday!
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={syncBirthdayDecFromProfiles}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-3 py-2 text-xs font-black text-white hover:bg-rose-400"
                >
                  <RefreshCw size={13} /> Đồng bộ Sinh nhật T12
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateConfig((prev) => ({
                      ...prev,
                      birthdayDec: {
                        ...prev.birthdayDec,
                        members: [
                          ...prev.birthdayDec.members,
                          {
                            id: uid("bday"),
                            fullName: "Tên thành viên",
                            className: "TC12",
                            birthdayLabel: "12/12",
                          },
                        ],
                      },
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-ueh px-3 py-2 text-xs font-black text-white"
                >
                  <Plus size={13} /> Thêm thủ công
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Lời chúc hiển thị dưới tiêu đề sinh nhật
              </label>
              <input
                type="text"
                value={config.birthdayDec.wishMessage}
                onChange={(e) =>
                  updateConfig((prev) => ({
                    ...prev,
                    birthdayDec: { ...prev.birthdayDec, wishMessage: e.target.value },
                  }))
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
              {config.birthdayDec.members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-rose-200/70 bg-rose-50/40 p-3"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <img
                      src={m.avatarUrl || "/images/avatar-girl.png"}
                      alt={m.fullName}
                      className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-rose-300"
                    />
                    <div className="min-w-0 space-y-1">
                      <input
                        type="text"
                        value={m.fullName}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            birthdayDec: {
                              ...prev.birthdayDec,
                              members: prev.birthdayDec.members.map((x) =>
                                x.id === m.id ? { ...x, fullName: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        className="w-full rounded border border-slate-200 bg-white px-2 py-0.5 text-xs font-black"
                      />
                      <input
                        type="text"
                        value={m.birthdayLabel}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            birthdayDec: {
                              ...prev.birthdayDec,
                              members: prev.birthdayDec.members.map((x) =>
                                x.id === m.id ? { ...x, birthdayLabel: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        placeholder="VD: 15/12"
                        className="w-24 rounded border border-rose-200 bg-white px-2 py-0.5 text-[11px] font-bold text-rose-600"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateConfig((prev) => ({
                        ...prev,
                        birthdayDec: {
                          ...prev.birthdayDec,
                          members: prev.birthdayDec.members.filter((x) => x.id !== m.id),
                        },
                      }))
                    }
                    className="rounded-lg bg-white p-1.5 text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 2f. VIDEO CÁC BẠN Ở XA KHÔNG VỀ ĐƯỢC */}
        {editingSection === "remote_wishes_video" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                Thêm từng video lời chúc của các bạn ở xa (hỗ trợ link YouTube ẩn, Upload Cloud kín hoặc Nạp file MP4 từ máy tính).
              </p>
              <button
                type="button"
                onClick={() => {
                  const next: RemoteWishVideo = {
                    id: uid("rem"),
                    senderName: "Tên bạn ở xa",
                    className: "TC10",
                    location: "Mỹ / Úc / Hà Nội...",
                    videoUrl: "",
                    message: "Chúc cả lớp TCDN4 hội ngộ 15 năm thật bùng nổ!",
                  };
                  updateConfig((prev) => ({
                    ...prev,
                    remoteWishes: {
                      ...prev.remoteWishes,
                      videos: [...prev.remoteWishes.videos, next],
                    },
                  }));
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-ueh px-3.5 py-2 text-xs font-black text-white"
              >
                <Plus size={14} /> Thêm video chia sẻ
              </button>
            </div>

            <div className="space-y-3">
              {config.remoteWishes.videos.map((v, idx) => (
                <div
                  key={v.id}
                  className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-cyan-600 px-2 py-0.5 text-[11px] font-black text-white">
                        Video #{idx + 1}
                      </span>
                      <input
                        type="text"
                        value={v.senderName}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            remoteWishes: {
                              ...prev.remoteWishes,
                              videos: prev.remoteWishes.videos.map((x) =>
                                x.id === v.id ? { ...x, senderName: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        placeholder="Tên người gửi"
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-black"
                      />
                      <input
                        type="text"
                        value={v.location}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            remoteWishes: {
                              ...prev.remoteWishes,
                              videos: prev.remoteWishes.videos.map((x) =>
                                x.id === v.id ? { ...x, location: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        placeholder="Đang ở đâu? (VD: California, Mỹ)"
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-cyan-700"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig((prev) => ({
                          ...prev,
                          remoteWishes: {
                            ...prev.remoteWishes,
                            videos: prev.remoteWishes.videos.filter((x) => x.id !== v.id),
                          },
                        }))
                      }
                      className="rounded-lg bg-rose-50 p-1.5 text-rose-600"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <input
                    type="text"
                    value={v.message}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        remoteWishes: {
                          ...prev.remoteWishes,
                          videos: prev.remoteWishes.videos.map((x) =>
                            x.id === v.id ? { ...x, message: e.target.value } : x
                          ),
                        },
                      }))
                    }
                    placeholder="Lời nhắn hiển thị dưới video..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs italic"
                  />

                  <MediaPickerField
                    label="Video chia sẻ"
                    accept="video/*"
                    kind="video"
                    value={v.videoUrl}
                    overrideKey={`remote:video:${v.id}`}
                    localOverrideUrl={localOverrides[`remote:video:${v.id}`]}
                    localFileName={localFileNames[`remote:video:${v.id}`]}
                    onChangeUrl={(url) =>
                      updateConfig((prev) => ({
                        ...prev,
                        remoteWishes: {
                          ...prev.remoteWishes,
                          videos: prev.remoteWishes.videos.map((x) =>
                            x.id === v.id ? { ...x, videoUrl: url } : x
                          ),
                        },
                      }))
                    }
                    onSetLocalOverride={(k, blob, name) => handleSetLocalOverride(k, blob, name)}
                    onClearLocalOverride={handleClearLocalOverride}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 2g. GAME ĐOÁN TÊN NHẬN THƯỞNG */}
        {editingSection === "game_guess_name" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                Mỗi vòng gồm 1 bức ảnh kỷ niệm và danh sách tên đáp án (mỗi dòng 1 tên). Lúc chơi có đồng hồ đếm ngược, nút Lộ đáp án & hiệu ứng âm thanh Đúng/Sai!
              </p>
              <button
                type="button"
                onClick={() => {
                  const nextRound: GuessNameRound = {
                    id: uid("round"),
                    title: `Vòng ${config.guessGame.rounds.length + 1} • Ảnh kỷ niệm`,
                    imageUrl: "",
                    hint: "",
                    timeLimitSec: 45,
                    answers: ["Tên bạn 1", "Tên bạn 2"],
                  };
                  updateConfig((prev) => ({
                    ...prev,
                    guessGame: {
                      ...prev.guessGame,
                      rounds: [...prev.guessGame.rounds, nextRound],
                    },
                  }));
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-ueh px-3.5 py-2 text-xs font-black text-white"
              >
                <Plus size={14} /> Thêm vòng chơi
              </button>
            </div>

            <div className="space-y-4">
              {config.guessGame.rounds.map((r, idx) => (
                <div
                  key={r.id}
                  className="space-y-3 rounded-2xl border border-indigo-200/70 bg-indigo-50/30 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-indigo-600 px-2 py-0.5 text-[11px] font-black text-white">
                        Vòng #{idx + 1}
                      </span>
                      <input
                        type="text"
                        value={r.title}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            guessGame: {
                              ...prev.guessGame,
                              rounds: prev.guessGame.rounds.map((x) =>
                                x.id === r.id ? { ...x, title: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-black"
                      />
                      <label className="flex items-center gap-1 text-xs font-bold text-slate-600">
                        <span>Đếm ngược (giây):</span>
                        <input
                          type="number"
                          min={10}
                          max={180}
                          value={r.timeLimitSec}
                          onChange={(e) =>
                            updateConfig((prev) => ({
                              ...prev,
                              guessGame: {
                                ...prev.guessGame,
                                rounds: prev.guessGame.rounds.map((x) =>
                                  x.id === r.id
                                    ? { ...x, timeLimitSec: Number(e.target.value) || 45 }
                                    : x
                                ),
                              },
                            }))
                          }
                          className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-black"
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig((prev) => ({
                          ...prev,
                          guessGame: {
                            ...prev.guessGame,
                            rounds: prev.guessGame.rounds.filter((x) => x.id !== r.id),
                          },
                        }))
                      }
                      className="rounded-lg bg-rose-50 p-1.5 text-rose-600"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="space-y-2.5">
                      <MediaPickerField
                        label="Bức ảnh cần đoán tên"
                        accept="image/*"
                        kind="image"
                        value={r.imageUrl}
                        overrideKey={`game:round:${r.id}`}
                        localOverrideUrl={localOverrides[`game:round:${r.id}`]}
                        localFileName={localFileNames[`game:round:${r.id}`]}
                        onChangeUrl={(url) =>
                          updateConfig((prev) => ({
                            ...prev,
                            guessGame: {
                              ...prev.guessGame,
                              rounds: prev.guessGame.rounds.map((x) =>
                                x.id === r.id ? { ...x, imageUrl: url } : x
                              ),
                            },
                          }))
                        }
                        onSetLocalOverride={(k, blob, name) => handleSetLocalOverride(k, blob, name)}
                        onClearLocalOverride={handleClearLocalOverride}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void openGalleryPicker((url) => {
                            updateConfig((prev) => ({
                              ...prev,
                              guessGame: {
                                ...prev.guessGame,
                                rounds: prev.guessGame.rounds.map((x) =>
                                  x.id === r.id ? { ...x, imageUrl: url } : x
                                ),
                              },
                            }));
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
                      >
                        <ImageIcon size={12} /> Chọn ảnh từ Thư viện web
                      </button>
                      <input
                        type="text"
                        value={r.hint}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            guessGame: {
                              ...prev.guessGame,
                              rounds: prev.guessGame.rounds.map((x) =>
                                x.id === r.id ? { ...x, hint: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        placeholder="Gợi ý (VD: Ảnh chụp tại Đà Lạt năm 2010)"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Danh sách đáp án tên trong ảnh (mỗi dòng 1 tên)
                      </label>
                      <textarea
                        rows={5}
                        value={r.answers.join("\n")}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            guessGame: {
                              ...prev.guessGame,
                              rounds: prev.guessGame.rounds.map((x) =>
                                x.id === r.id
                                  ? {
                                      ...x,
                                      answers: e.target.value
                                        .split("\n")
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    }
                                  : x
                              ),
                            },
                          }))
                        }
                        placeholder={"Nguyễn Văn A\nTrần Thị B\nLê Văn C"}
                        className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs font-semibold text-slate-800"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Bottom Save Footer */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <CheckCircle2 size={14} className="text-emerald-600" />
            Dữ liệu cấu hình & media upload được lưu trong bucket kín <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px]">alumni-private</code> (người ngoài không xem được).
          </p>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-2 rounded-xl bg-ueh px-5 py-2.5 text-xs font-black text-white shadow-sm hover:bg-ueh-light disabled:opacity-60"
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            <span>{saving ? "Đang lưu..." : "Lưu tất cả thay đổi"}</span>
          </button>
        </div>
      </div>

      {/* GALLERY PICKER OVERLAY */}
      {galleryPickerTarget && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[82vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 className="text-sm font-black text-ueh">Chọn ảnh từ Thư viện Kỷ niệm của website</h3>
              <button
                type="button"
                onClick={() => setGalleryPickerTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {loadingGallery ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-7 w-7 animate-spin text-ueh" />
                </div>
              ) : galleryItems.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  Chưa có ảnh nào trong Thư viện Gallery.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {galleryItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        galleryPickerTarget.onPick(item.image_url, item.title);
                        setGalleryPickerTarget(null);
                      }}
                      className="group overflow-hidden rounded-xl border border-slate-200 text-left transition hover:border-ueh hover:shadow-md"
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
                        <img
                          src={item.image_url}
                          alt={item.title || "Ảnh kỷ niệm"}
                          className="h-full w-full object-cover transition group-hover:scale-105"
                        />
                      </div>
                      {item.title && (
                        <p className="truncate px-2 py-1.5 text-[11px] font-bold text-slate-700">
                          {item.title}
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FULLSCREEN STAGE PRESENTER (Native <dialog> top-layer) */}
      <StagePresenter
        open={presenterOpen}
        initialSection={presenterSection}
        config={config}
        localOverrides={localOverrides}
        onClose={() => setPresenterOpen(false)}
      />
    </div>
  );
}
