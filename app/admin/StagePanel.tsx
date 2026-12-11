"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  Baby,
  Cake,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Dices,
  Film,
  Heart,
  Loader2,
  Lock,
  Mic,
  Music,
  Plane,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Trash2,
  UserCheck,
  Video,
  X,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import { useAlumniData } from "@/components/AlumniDataProvider";
import { useToast } from "@/components/ToastProvider";
import {
  createDefaultStageConfig,
  extractYouTubeId,
  isDecemberBirthday,
  mergeStageConfig,
  STAGE_SECTIONS,
  type AwardNominee,
  type BirthdayMember,
  type RemoteWishVideo,
  type SingleMemberCard,
  type StageConfig,
  type StageSectionId,
  type TransformationPair,
} from "@/lib/stage";
import MediaPickerField from "./stage/MediaPickerField";
import AudioTrimEditor from "./stage/AudioTrimEditor";
import MemoryChaptersEditor from "./stage/MemoryChaptersEditor";
import LiveQaAdminPanel from "./stage/LiveQaAdminPanel";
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
  live_qa: QrCode,
  random_spotlight: Dices,
};

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export default function StagePanel() {
  const { profiles, registrations } = useAlumniData();
  const toast = useToast();

  const [config, setConfig] = useState<StageConfig>(() => createDefaultStageConfig());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [editingSection, setEditingSection] = useState<StageSectionId | null>(null);
  const [audioExpanded, setAudioExpanded] = useState(false);
  const autoHydratedRef = useRef(false);

  const toggleEditingSection = useCallback((secId: StageSectionId) => {
    setAudioExpanded(false);
    setEditingSection((prev) => (prev === secId ? null : secId));
  }, []);

  // Fullscreen Stage Presenter state
  const [presenterOpen, setPresenterOpen] = useState(false);
  const [presenterSection, setPresenterSection] = useState<StageSectionId>("gala_journey_video");

  // Client-side Local File Overrides
  const [localOverrides, setLocalOverrides] = useState<Record<string, string>>({});
  const [localFileNames, setLocalFileNames] = useState<Record<string, string>>({});
  const localOverridesRef = useRef<Record<string, string>>({});

  // Quick Gallery Picker modal
  const [galleryPickerTarget, setGalleryPickerTarget] = useState<{
    onPick: (url: string, title?: string) => void;
  } | null>(null);
  const [galleryItems, setGalleryItems] = useState<GalleryQuickItem[]>([]);
  const [loadingGallery, setLoadingGallery] = useState(false);
  const [liveQaCount, setLiveQaCount] = useState<number>(0);

  useEffect(() => {
    fetch(`/api/stage-qa?t=${Date.now()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.items)) setLiveQaCount(d.items.length);
      })
      .catch(() => {});
  }, []);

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
      const cleanedPrompts = (config.randomSpotlight.introPrompts || [])
        .map((s) => s.trim())
        .filter(Boolean);
      const payloadConfig: StageConfig = {
        ...config,
        randomSpotlight: {
          ...config.randomSpotlight,
          introPrompts: cleanedPrompts,
        },
      };
      const res = await authFetch("/api/admin/stage", {
        method: "PUT",
        body: JSON.stringify({ config: payloadConfig }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        toast.error(data?.error || "Không lưu được cấu hình sân khấu");
        return;
      }
      setConfig(mergeStageConfig(data.config));
      setDirty(false);
      toast.success("Đã lưu cấu hình sân khấu lên Cloud kín!");
    } catch {
      toast.error("Lỗi kết nối khi lưu cấu hình sân khấu");
    } finally {
      setSaving(false);
    }
  };

  const handleSetLocalOverride = useCallback(
    (key: string, blobUrl: string, fileName: string) => {
      setLocalOverrides((prev) => {
        if (prev[key]?.startsWith("blob:")) URL.revokeObjectURL(prev[key]);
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

  // Build non-HCM attending members list (including provinces & overseas)
  const buildFarAwayMembers = useCallback((): AwardNominee[] => {
    const hcmRegex =
      /hồ chí minh|ho chi minh|tp\.?\s*hcm|\bhcm\b|sài gòn|sai gon|thủ đức|thu duc|quận\s*\d+|q\.\s*\d+|bình thạnh|tân bình|tân phú|phú nhuận|gò vấp|bình tân|nhà bè|hóc môn|củ chi|bình chánh|cần giờ/i;

    const attendingRegIds = new Set<string>();
    const attendingRegPhones = new Set<string>();
    registrations.forEach((r) => {
      if (r.registrationType !== "shirt_only") {
        if (r.id) attendingRegIds.add(r.id.toLowerCase());
        const digits = (r.phone || "").replace(/\D/g, "");
        if (digits.length >= 9) attendingRegPhones.add(digits);
      }
    });

    const candidates = profiles.filter((p) => {
      const pid = (p.id || "").toLowerCase();
      const pPhone = (p.phone || "").replace(/\D/g, "");
      const isAttending =
        p.attendance_status === "attending" ||
        p.attendance_status === "attending_free" ||
        attendingRegIds.has(pid) ||
        (pPhone.length >= 9 && attendingRegPhones.has(pPhone));

      if (!isAttending) return false;

      const region = (p.location_region || "").toLowerCase();
      const spec = (p.specific_location || "").trim();
      const addr = (p.delivery_address || "").trim();
      const locText = spec || addr;

      if (region === "overseas" || region === "hn" || region === "other" || region === "dn") {
        return true;
      }
      if (p.attendance_status === "attending_free") return true;
      if (locText && !hcmRegex.test(locText) && region !== "hcm") {
        return true;
      }
      if (spec && !hcmRegex.test(spec) && spec.length >= 3) {
        return true;
      }
      return false;
    });

    return candidates.map((p) => {
      const regionLabel =
        p.location_region === "overseas"
          ? "Từ nước ngoài trở về"
          : p.location_region === "hn"
          ? "Hà Nội / Miền Bắc"
          : p.specific_location || "Tỉnh xa về dự";
      return {
        id: `far-${p.id}`,
        profileId: p.id,
        fullName: p.full_name || "Cựu SV TCDN4",
        className: p.class_name || "",
        avatarUrl: p.avatar_url || "",
        highlight: p.specific_location || regionLabel,
        note: [p.job_title, p.company].filter(Boolean).join(" • "),
      };
    });
  }, [profiles, registrations]);

  const buildSinglesMembers = useCallback((): SingleMemberCard[] => {
    return profiles
      .filter((p) => p.marital_status === "single")
      .map((p) => ({
        id: `single-${p.id}`,
        profileId: p.id,
        fullName: p.full_name || "Cựu SV TCDN4",
        className: p.class_name || "",
        avatarUrl: p.avatar_url || "",
        jobInfo: [p.job_title, p.company].filter(Boolean).join(" tại "),
        location: p.specific_location || "",
        slogan: "",
      }));
  }, [profiles]);

  // Auto-populate Team từ xa (không ở HCM nhưng vẫn về dự) & Team độc thân khi mở Admin nếu danh sách đang trống
  useEffect(() => {
    if (loading || profiles.length === 0 || autoHydratedRef.current) return;
    autoHydratedRef.current = true;

    setConfig((prev) => {
      let changed = false;
      const next = { ...prev };
      if (prev.farAway.members.length === 0) {
        const autoFar = buildFarAwayMembers();
        if (autoFar.length > 0) {
          next.farAway = { ...prev.farAway, members: autoFar };
          changed = true;
        }
      }
      if (prev.singles.members.length === 0) {
        const autoSingles = buildSinglesMembers();
        if (autoSingles.length > 0) {
          next.singles = { ...prev.singles, members: autoSingles };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [loading, profiles.length, buildFarAwayMembers, buildSinglesMembers]);

  // Sync helpers (Team từ xa, Độc thân, Sinh nhật T12 — riêng Top F1 KHÔNG tự lấy từ danh bạ)
  const syncFarAwayFromProfiles = () => {
    const mapped = buildFarAwayMembers();
    if (mapped.length === 0) {
      toast.info("Chưa tìm thấy thành viên ngoài TP.HCM đã đăng ký tham dự trong Danh bạ.");
      return;
    }

    updateConfig((prev) => ({
      ...prev,
      farAway: { ...prev.farAway, members: mapped },
    }));
    toast.success(`Đã nạp ${mapped.length} thành viên ở tỉnh / nước ngoài về dự!`);
  };

  const syncSinglesFromProfiles = () => {
    const mapped = buildSinglesMembers();
    if (mapped.length === 0) {
      toast.info("Chưa có thành viên nào để trạng thái 'Độc thân' trong Danh bạ.");
      return;
    }

    updateConfig((prev) => ({
      ...prev,
      singles: { ...prev.singles, members: mapped },
    }));
    toast.success(`Đã nạp ${mapped.length} thành viên Team Độc thân!`);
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

  const getSectionStatus = useCallback(
    (id: StageSectionId) => {
      const hasMusic = Boolean(localOverrides[`audio:${id}`] || config.audio[id]?.musicUrl);
      switch (id) {
        case "lecture_polaroid": {
          const allChapterItems = (config.lecture.chapters || []).flatMap((c) => c.items || []);
          const sourceItems =
            allChapterItems.length > 0 ? allChapterItems : config.lecture.frames || [];
          const imgs = sourceItems.filter((f) => f.mediaType === "image").length;
          const vids = sourceItems.filter((f) => f.mediaType === "video").length;
          const activeFolders = (config.lecture.chapters || []).filter((c) => c.items.length > 0).length;
          return {
            summary: `${activeFolders}/${(config.lecture.chapters || []).length} bộ · ${imgs} ảnh${
              vids > 0 ? ` · ${vids} video` : ""
            }`,
            hasMusic,
          };
        }
        case "gala_journey_video": {
          const url = localOverrides["gala:journey_video"] || config.galaJourney.videoUrl;
          const isYt = Boolean(extractYouTubeId(url));
          return {
            summary: isYt ? "Đã gắn link YouTube" : url ? "Đã gắn video" : "Chưa gắn link YouTube",
            hasMusic,
          };
        }
        case "award_far_away":
          return {
            summary: `${config.farAway.members.length} thành viên`,
            hasMusic,
          };
        case "award_top_f1":
          return {
            summary: `${config.topF1.winners.length} hạng giải`,
            hasMusic,
          };
        case "award_transformation": {
          const changed = config.transformation.pairs.filter(
            (p) => p.category === "most_changed"
          ).length;
          const unchanged = config.transformation.pairs.filter(
            (p) => p.category === "unchanged"
          ).length;
          return {
            summary: `${changed} thay đổi · ${unchanged} không đổi`,
            hasMusic,
          };
        }
        case "team_singles":
          return {
            summary: `${config.singles.members.length} hồ sơ`,
            hasMusic,
          };
        case "birthday_dec":
          return {
            summary: `${config.birthdayDec.members.length} mem T12`,
            hasMusic,
          };
        case "remote_wishes_video":
          return {
            summary: `${config.remoteWishes.videos.length} video`,
            hasMusic,
          };
        case "live_qa":
          return {
            summary: `QR /qa · ${liveQaCount} câu hỏi & lời chúc`,
            hasMusic,
          };
        case "random_spotlight": {
          const attendingPool = registrations.filter((r) => r.registrationType !== "shirt_only").length;
          return {
            summary: `${attendingPool} bạn tham dự sẵn sàng quay`,
            hasMusic,
          };
        }
      }
    },
    [config, localOverrides, liveQaCount, registrations]
  );

  const sortedProfiles = useMemo(() => {
    return [...profiles]
      .filter((p) => (p.full_name || "").trim().length > 0)
      .sort((a, b) =>
        (a.full_name || "").localeCompare(b.full_name || "", "vi", { sensitivity: "base" })
      );
  }, [profiles]);

  const profileById = useMemo(() => {
    const map = new Map<string, (typeof profiles)[number]>();
    profiles.forEach((p) => {
      if (p.id) map.set(p.id, p);
    });
    return map;
  }, [profiles]);

  const lectureSections = useMemo(
    () => STAGE_SECTIONS.filter((s) => s.venue === "lecture"),
    []
  );
  const restaurantSections = useMemo(
    () => STAGE_SECTIONS.filter((s) => s.venue === "restaurant"),
    []
  );

  const activeMeta = editingSection
    ? STAGE_SECTIONS.find((s) => s.id === editingSection) || STAGE_SECTIONS[0]
    : null;
  const activeAudio = editingSection ? config.audio[editingSection] : null;

  const renderSectionCopyEditor = (opts: {
    title: string;
    subtitle: string;
    mcPrompt: string;
    onChangeTitle: (v: string) => void;
    onChangeSubtitle: (v: string) => void;
    onChangeMcPrompt: (v: string) => void;
  }) => (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">
            Tiêu đề lớn trên màn chiếu
          </label>
          <input
            type="text"
            value={opts.title}
            onChange={(e) => opts.onChangeTitle(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-ueh focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-slate-700">
            Tagline / Miêu tả ngắn gọn
          </label>
          <input
            type="text"
            value={opts.subtitle}
            onChange={(e) => opts.onChangeSubtitle(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-ueh focus:outline-none"
          />
        </div>
      </div>
      <div>
        <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <Mic size={13} className="text-ueh-orange" />
          <span>Câu dẫn MC vui nhộn (gọi các bạn lên sân khấu giao lưu chụp hình)</span>
        </label>
        <input
          type="text"
          value={opts.mcPrompt}
          onChange={(e) => opts.onChangeMcPrompt(e.target.value)}
          placeholder="VD: Mời các bạn bước lên sân khấu giao lưu và chụp tấm hình kỷ niệm thật rực rỡ nào!"
          className="w-full rounded-lg border border-amber-200/90 bg-amber-50/40 px-3 py-2 text-xs font-medium text-slate-800 focus:border-ueh focus:bg-white focus:outline-none"
        />
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <Loader2 className="h-7 w-7 animate-spin text-ueh" />
      </div>
    );
  }

  // Nội dung cấu hình chi tiết của slide đang được mở toggle (mặc định đóng tất cả)
  const expandedEditorPanel =
    editingSection && activeMeta && activeAudio ? (
      <div className="border-t border-slate-200 bg-slate-50/55 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 pb-3">
          <p className="text-xs text-slate-600">{activeMeta.description}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => launchStage(editingSection)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-ueh bg-white px-3 py-1.5 text-xs font-bold text-ueh hover:bg-slate-50"
            >
              <Play size={12} />
              <span>Xem thử mục này</span>
            </button>
            <button
              type="button"
              onClick={() => setEditingSection(null)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              <ChevronUp size={13} />
              <span>Thu gọn</span>
            </button>
          </div>
        </div>

        {/* SECTION AUDIO BAR (Mặc định thu gọn, bấm để mở cài đặt nhạc nền) */}
        <div className="mb-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setAudioExpanded((prev) => !prev)}
            className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left transition hover:bg-slate-50"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Music size={14} className="shrink-0 text-ueh" />
              <span className="truncate text-xs font-black uppercase tracking-wider text-slate-800">
                Nhạc nền · {activeAudio.musicTitle || activeMeta.shortLabel}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  activeAudio.musicUrl || localOverrides[`audio:${editingSection}`]
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                {activeAudio.musicUrl || localOverrides[`audio:${editingSection}`]
                  ? "Đã gắn nhạc"
                  : "Chưa nhạc"}
              </span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-slate-500">
              <span>{audioExpanded ? "Đóng" : "Chỉnh nhạc"}</span>
              {audioExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </span>
          </button>

          {audioExpanded && (
            <div className="border-t border-slate-100 bg-slate-50/70 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-end gap-3 text-xs font-semibold text-slate-600">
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
                placeholder="VD: Thanh Xuân - Da LAB"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-ueh focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <MediaPickerField
                label="Tệp / Link nhạc MP3 (tự phát khi mở slide)"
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
          )}
        </div>

        {/* 1. DÒNG KÝ ỨC 15 NĂM (QUẢN LÝ THEO BỘ ẢNH / THƯ MỤC & MỐC THỜI GIAN) */}
        {editingSection === "lecture_polaroid" && (
          <MemoryChaptersEditor
            lecture={config.lecture}
            localOverrides={localOverrides}
            localFileNames={localFileNames}
            onUpdateLecture={(updater) =>
              updateConfig((prev) => ({
                ...prev,
                lecture: updater(prev.lecture),
              }))
            }
            onSetLocalOverride={handleSetLocalOverride}
            onClearLocalOverride={handleClearLocalOverride}
            onOpenGalleryPicker={(onPick) => void openGalleryPicker(onPick)}
          />
        )}

        {/* 1. NGƯỢC VỀ THANH XUÂN TC4 (CHIẾU VIDEO YOUTUBE TẠI GIẢNG ĐƯỜNG UEH) */}
        {editingSection === "gala_journey_video" && (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Tiêu đề màn chiếu</label>
                <input
                  type="text"
                  value={config.galaJourney.title}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      galaJourney: { ...prev.galaJourney, title: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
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
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                />
              </div>
            </div>

            <MediaPickerField
              label="Link Video YouTube — Ngược Về Thanh Xuân TC4 (dán link YouTube, MP4 hoặc nạp trực tiếp từ máy tính)"
              accept="video/*"
              kind="video"
              value={config.galaJourney.videoUrl}
              overrideKey="gala:journey_video"
              localOverrideUrl={localOverrides["gala:journey_video"]}
              localFileName={localFileNames["gala:journey_video"]}
              placeholder="Dán link YouTube (VD: https://youtu.be/... hoặc https://youtube.com/watch?v=...)"
              onChangeUrl={(url) =>
                updateConfig((prev) => ({
                  ...prev,
                  galaJourney: { ...prev.galaJourney, videoUrl: url },
                }))
              }
              onSetLocalOverride={(k, blob, name) => handleSetLocalOverride(k, blob, name)}
              onClearLocalOverride={handleClearLocalOverride}
            />

            {(() => {
              const ytId = extractYouTubeId(config.galaJourney.videoUrl);
              if (!ytId) return null;
              return (
                <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                  <img
                    src={`https://img.youtube.com/vi/${ytId}/mqdefault.jpg`}
                    alt="YouTube preview"
                    className="h-14 w-24 shrink-0 rounded-lg object-cover ring-1 ring-emerald-200"
                  />
                  <div className="min-w-0 text-xs">
                    <p className="font-black text-emerald-900">
                      ✓ Đã nhận diện Video YouTube hợp lệ (ID: {ytId})
                    </p>
                    <p className="mt-0.5 text-[11px] text-emerald-700">
                      Khi lên Giảng đường UEH, bấm <strong>Bật tại Giảng đường</strong> để mở toàn màn hình, sau đó bấm <strong>Play</strong> trên video khi sẵn sàng phát (nhạc nền sẽ tự tắt để tiếng YouTube rõ nét).
                    </p>
                  </div>
                </div>
              );
            })()}

            <MediaPickerField
              label="Ảnh bìa (Poster) khi dùng file MP4"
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

        {/* 3. TEAM TỪ XA TRỞ VỀ */}
        {editingSection === "award_far_away" && (
          <div className="space-y-5">
            {renderSectionCopyEditor({
              title: config.farAway.title,
              subtitle: config.farAway.subtitle,
              mcPrompt: config.farAway.mcPrompt,
              onChangeTitle: (v) =>
                updateConfig((prev) => ({ ...prev, farAway: { ...prev.farAway, title: v } })),
              onChangeSubtitle: (v) =>
                updateConfig((prev) => ({ ...prev, farAway: { ...prev.farAway, subtitle: v } })),
              onChangeMcPrompt: (v) =>
                updateConfig((prev) => ({ ...prev, farAway: { ...prev.farAway, mcPrompt: v } })),
            })}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-600">
                Danh sách thành viên từ xa trở về ({config.farAway.members.length})
              </h4>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={syncFarAwayFromProfiles}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw size={12} /> Đồng bộ từ Danh bạ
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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-ueh px-3 py-1.5 text-xs font-bold text-white"
                >
                  <Plus size={12} /> Thêm thành viên
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {config.farAway.members.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <img
                        src={m.avatarUrl || "/images/avatar-boy.png"}
                        alt={m.fullName}
                        className="h-8 w-8 rounded-full object-cover ring-1 ring-slate-200"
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
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-900"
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
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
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
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-ueh"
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
                      placeholder="Ghi chú"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. TOP F1 (CHỌN ĐÚNG CỰU SINH VIÊN TỪ DANH BẠ ĐỂ ĐỒNG BỘ ẢNH) */}
        {editingSection === "award_top_f1" && (
          <div className="space-y-5">
            {renderSectionCopyEditor({
              title: config.topF1.title,
              subtitle: config.topF1.subtitle,
              mcPrompt: config.topF1.mcPrompt,
              onChangeTitle: (v) =>
                updateConfig((prev) => ({ ...prev, topF1: { ...prev.topF1, title: v } })),
              onChangeSubtitle: (v) =>
                updateConfig((prev) => ({ ...prev, topF1: { ...prev.topF1, subtitle: v } })),
              onChangeMcPrompt: (v) =>
                updateConfig((prev) => ({ ...prev, topF1: { ...prev.topF1, mcPrompt: v } })),
            })}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-600">
                  Danh sách vinh danh Top F1 ({config.topF1.winners.length})
                </h4>
                <p className="text-[11px] text-slate-500">
                  Chọn đúng thành viên từ danh sách cựu sinh viên để tự động đồng bộ ảnh đại diện &amp; lớp lên sân khấu.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value=""
                  onChange={(e) => {
                    const pid = e.target.value;
                    if (!pid) return;
                    const chosen = profileById.get(pid);
                    if (!chosen) return;
                    const f1Count = Number(chosen.children_count) > 0 ? Number(chosen.children_count) : 2;
                    updateConfig((prev) => ({
                      ...prev,
                      topF1: {
                        ...prev.topF1,
                        winners: [
                          ...prev.topF1.winners,
                          {
                            id: uid("f1"),
                            profileId: chosen.id,
                            fullName: chosen.full_name || "Cựu SV TCDN4",
                            className: chosen.class_name || "",
                            avatarUrl: chosen.avatar_url || "",
                            rank: prev.topF1.winners.length + 1,
                            highlight: `${f1Count} bé F1 được ghi nhận`,
                            metricValue: f1Count,
                            note: "",
                          },
                        ],
                      },
                    }));
                    toast.success(`Đã thêm ${chosen.full_name} và đồng bộ ảnh đại diện!`);
                  }}
                  className="rounded-lg border border-ueh/40 bg-blue-50/60 px-3 py-1.5 text-xs font-bold text-ueh focus:border-ueh focus:outline-none"
                >
                  <option value="">+ Chọn nhanh từ Danh bạ CSV...</option>
                  {sortedProfiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                      {p.class_name ? ` (${p.class_name})` : ""}
                      {Number(p.children_count) > 0 ? ` • ${p.children_count} F1` : ""}
                    </option>
                  ))}
                </select>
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
                            profileId: "",
                            fullName: "",
                            className: "TC12",
                            avatarUrl: "",
                            rank: prev.topF1.winners.length + 1,
                            highlight: "3 bé F1",
                            metricValue: 3,
                            note: "",
                          },
                        ],
                      },
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-ueh px-3 py-1.5 text-xs font-bold text-white hover:bg-ueh-light"
                >
                  <Plus size={12} /> Thêm hạng giải
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {config.topF1.winners.map((w) => {
                const linkedProfile = w.profileId ? profileById.get(w.profileId) : undefined;
                const resolvedAvatar = linkedProfile?.avatar_url || w.avatarUrl || "/images/avatar-boy.png";
                return (
                  <div
                    key={w.id}
                    className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <img
                          src={resolvedAvatar}
                          alt={w.fullName || "Avatar"}
                          className="h-11 w-11 shrink-0 rounded-full object-cover object-top ring-2 ring-amber-300/70"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-bold text-slate-500">Hạng</span>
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
                              className="w-12 rounded-lg border border-slate-200 px-2 py-0.5 text-xs font-black text-slate-900"
                            />
                            {linkedProfile ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                                <UserCheck size={10} /> Đã đồng bộ ảnh
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200">
                                Chọn CSV để lấy ảnh
                              </span>
                            )}
                          </div>

                          {/* Chọn đúng cựu sinh viên trong danh bạ để đồng bộ ảnh & lớp */}
                          <select
                            value={w.profileId || ""}
                            onChange={(e) => {
                              const pid = e.target.value;
                              const chosen = pid ? profileById.get(pid) : undefined;
                              updateConfig((prev) => ({
                                ...prev,
                                topF1: {
                                  ...prev.topF1,
                                  winners: prev.topF1.winners.map((x) => {
                                    if (x.id !== w.id) return x;
                                    if (!chosen) {
                                      return { ...x, profileId: "" };
                                    }
                                    return {
                                      ...x,
                                      profileId: chosen.id,
                                      fullName: chosen.full_name || x.fullName,
                                      className: chosen.class_name || x.className,
                                      avatarUrl: chosen.avatar_url || x.avatarUrl || "",
                                    };
                                  }),
                                },
                              }));
                            }}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:border-ueh focus:bg-white focus:outline-none"
                          >
                            <option value="">-- Chọn cựu sinh viên từ Danh bạ --</option>
                            {sortedProfiles.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.full_name}
                                {p.class_name ? ` (${p.class_name})` : ""}
                                {Number(p.children_count) > 0 ? ` • ${p.children_count} F1` : ""}
                              </option>
                            ))}
                          </select>
                        </div>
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
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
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
                        placeholder="Tên hiển thị trên sân khấu"
                        className="col-span-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-900"
                      />
                      <input
                        type="text"
                        value={w.className || ""}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            topF1: {
                              ...prev.topF1,
                              winners: prev.topF1.winners.map((x) =>
                                x.id === w.id ? { ...x, className: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        placeholder="Lớp (TC12)"
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700"
                      />
                    </div>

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
                      placeholder="VD: 4 F1 (boys) được ghi nhận chính thức"
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-ueh"
                    />

                    <input
                      type="text"
                      value={w.note || ""}
                      onChange={(e) =>
                        updateConfig((prev) => ({
                          ...prev,
                          topF1: {
                            ...prev.topF1,
                            winners: prev.topF1.winners.map((x) =>
                              x.id === w.id ? { ...x, note: e.target.value } : x
                            ),
                          },
                        }))
                      }
                      placeholder="Lời chú thích vui khi phóng to ảnh gia đình (tùy chọn)"
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
                    />

                    {/* Ảnh lớn nhân vật & các bé F1 khi click vào thẻ trên sân khấu */}
                    <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-2.5 space-y-2">
                      <MediaPickerField
                        label="Ảnh lớn gia đình & các con F1 (bấm vào thẻ trên sân khấu để phóng to)"
                        accept="image/*"
                        kind="image"
                        value={w.familyPhotoUrl || ""}
                        overrideKey={`f1:family:${w.id}`}
                        localOverrideUrl={localOverrides[`f1:family:${w.id}`]}
                        localFileName={localFileNames[`f1:family:${w.id}`]}
                        placeholder="Dán link ảnh hoặc Upload / Chọn từ Gallery / Nạp từ máy..."
                        onChangeUrl={(url) =>
                          updateConfig((prev) => ({
                            ...prev,
                            topF1: {
                              ...prev.topF1,
                              winners: prev.topF1.winners.map((x) =>
                                x.id === w.id ? { ...x, familyPhotoUrl: url } : x
                              ),
                            },
                          }))
                        }
                        onSetLocalOverride={(k, blob, name) => handleSetLocalOverride(k, blob, name)}
                        onClearLocalOverride={handleClearLocalOverride}
                      />

                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            void openGalleryPicker((url) =>
                              updateConfig((prev) => ({
                                ...prev,
                                topF1: {
                                  ...prev.topF1,
                                  winners: prev.topF1.winners.map((x) =>
                                    x.id === w.id ? { ...x, familyPhotoUrl: url } : x
                                  ),
                                },
                              }))
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-50 cursor-pointer"
                        >
                          <Camera size={12} /> Chọn từ Thư viện Gallery
                        </button>
                      </div>

                      {(localOverrides[`f1:family:${w.id}`] || w.familyPhotoUrl) && (
                        <div className="flex items-center gap-2.5 rounded-lg border border-amber-200 bg-white p-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={localOverrides[`f1:family:${w.id}`] || w.familyPhotoUrl}
                            alt={`Ảnh gia đình ${w.fullName}`}
                            className="h-14 w-20 shrink-0 rounded-md object-cover ring-1 ring-amber-200"
                          />
                          <div className="min-w-0 flex-1 text-[11px]">
                            <p className="font-bold text-emerald-700">✓ Đã gắn ảnh gia đình &amp; F1</p>
                            <p className="text-slate-500">
                              Trên sân khấu sau khi bóc tem, bấm trực tiếp vào thẻ sẽ phóng to bức ảnh này!
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 5. BEFORE / AFTER */}
        {editingSection === "award_transformation" && (
          <div className="space-y-5">
            {renderSectionCopyEditor({
              title: config.transformation.title,
              subtitle: config.transformation.subtitle,
              mcPrompt: config.transformation.mcPrompt,
              onChangeTitle: (v) =>
                updateConfig((prev) => ({
                  ...prev,
                  transformation: { ...prev.transformation, title: v },
                })),
              onChangeSubtitle: (v) =>
                updateConfig((prev) => ({
                  ...prev,
                  transformation: { ...prev.transformation, subtitle: v },
                })),
              onChangeMcPrompt: (v) =>
                updateConfig((prev) => ({
                  ...prev,
                  transformation: { ...prev.transformation, mcPrompt: v },
                })),
            })}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-600">
                  Các cặp ảnh Before / After (mặc định 2 thay đổi rõ rệt · 1 không thay đổi)
                </h4>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const newPair: TransformationPair = {
                      id: uid("pair"),
                      category: "most_changed",
                      fullName: "Người thay đổi rõ rệt",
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
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
                >
                  <Plus size={12} /> + Thay đổi rõ rệt
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const newPair: TransformationPair = {
                      id: uid("pair"),
                      category: "unchanged",
                      fullName: "Người không thay đổi",
                      className: "TC12",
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
                  className="inline-flex items-center gap-1 rounded-lg bg-ueh px-3 py-1.5 text-xs font-bold text-white"
                >
                  <Plus size={12} /> + Không thay đổi
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {config.transformation.pairs.map((pair, idx) => (
                <div
                  key={pair.id}
                  className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-900 px-2 py-0.5 text-[11px] font-black text-white">
                        #{idx + 1}
                      </span>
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
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800"
                      >
                        <option value="most_changed">Thay đổi rõ rệt</option>
                        <option value="unchanged">Không thay đổi</option>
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
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold"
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
                        placeholder="Ghi chú hài hước..."
                        className="min-w-[200px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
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
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 size={13} />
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

        {/* 6. TEAM ĐỘC THÂN */}
        {editingSection === "team_singles" && (
          <div className="space-y-5">
            {renderSectionCopyEditor({
              title: config.singles.title,
              subtitle: config.singles.subtitle,
              mcPrompt: config.singles.mcPrompt,
              onChangeTitle: (v) =>
                updateConfig((prev) => ({ ...prev, singles: { ...prev.singles, title: v } })),
              onChangeSubtitle: (v) =>
                updateConfig((prev) => ({ ...prev, singles: { ...prev.singles, subtitle: v } })),
              onChangeMcPrompt: (v) =>
                updateConfig((prev) => ({ ...prev, singles: { ...prev.singles, mcPrompt: v } })),
            })}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-600">
                Danh sách Team Độc Thân ({config.singles.members.length})
              </h4>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={syncSinglesFromProfiles}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw size={12} /> Đồng bộ từ Danh bạ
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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-ueh px-3 py-1.5 text-xs font-bold text-white"
                >
                  <Plus size={12} /> Thêm thủ công
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {config.singles.members.map((m) => (
                <div
                  key={m.id}
                  className="space-y-2 rounded-xl border border-slate-200 bg-white p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <img
                        src={m.avatarUrl || "/images/avatar-girl.png"}
                        alt={m.fullName}
                        className="h-8 w-8 rounded-full object-cover ring-1 ring-slate-200"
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
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold"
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
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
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
                    placeholder="Slogan giới thiệu..."
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs italic"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 7. SINH NHẬT MEM THÁNG 12 */}
        {editingSection === "birthday_dec" && (
          <div className="space-y-4">
            {renderSectionCopyEditor({
              title: config.birthdayDec.title,
              subtitle: config.birthdayDec.wishMessage,
              mcPrompt: config.birthdayDec.mcPrompt,
              onChangeTitle: (v) =>
                updateConfig((prev) => ({ ...prev, birthdayDec: { ...prev.birthdayDec, title: v } })),
              onChangeSubtitle: (v) =>
                updateConfig((prev) => ({
                  ...prev,
                  birthdayDec: { ...prev.birthdayDec, wishMessage: v, subtitle: v },
                })),
              onChangeMcPrompt: (v) =>
                updateConfig((prev) => ({
                  ...prev,
                  birthdayDec: { ...prev.birthdayDec, mcPrompt: v },
                })),
            })}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                Tự lọc thành viên sinh tháng 12 từ Danh bạ. Trên sân khấu có bánh kem thổi nến + pháo hoa + Happy Birthday.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={syncBirthdayDecFromProfiles}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw size={12} /> Đồng bộ Sinh nhật T12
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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-ueh px-3 py-1.5 text-xs font-bold text-white"
                >
                  <Plus size={12} /> Thêm thủ công
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
              {config.birthdayDec.members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <img
                      src={m.avatarUrl || "/images/avatar-girl.png"}
                      alt={m.fullName}
                      className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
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
                        className="w-full rounded border border-slate-200 px-2 py-0.5 text-xs font-bold"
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
                        className="w-24 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-bold text-ueh"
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
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 8. VIDEO BẠN Ở XA */}
        {editingSection === "remote_wishes_video" && (
          <div className="space-y-4">
            {renderSectionCopyEditor({
              title: config.remoteWishes.title,
              subtitle: config.remoteWishes.subtitle,
              mcPrompt: config.remoteWishes.mcPrompt,
              onChangeTitle: (v) =>
                updateConfig((prev) => ({
                  ...prev,
                  remoteWishes: { ...prev.remoteWishes, title: v },
                })),
              onChangeSubtitle: (v) =>
                updateConfig((prev) => ({
                  ...prev,
                  remoteWishes: { ...prev.remoteWishes, subtitle: v },
                })),
              onChangeMcPrompt: (v) =>
                updateConfig((prev) => ({
                  ...prev,
                  remoteWishes: { ...prev.remoteWishes, mcPrompt: v },
                })),
            })}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                Thêm từng video lời chúc của các bạn ở xa (YouTube ẩn, Upload Cloud kín hoặc Nạp file MP4 từ máy tính).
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-ueh px-3 py-1.5 text-xs font-bold text-white"
              >
                <Plus size={12} /> Thêm video chia sẻ
              </button>
            </div>

            <div className="space-y-3">
              {config.remoteWishes.videos.map((v, idx) => (
                <div
                  key={v.id}
                  className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-900 px-2 py-0.5 text-[11px] font-black text-white">
                        #{idx + 1}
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
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold"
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
                        placeholder="Đang ở đâu?"
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-ueh"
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
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 size={13} />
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
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs italic"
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

        {/* 9. HỎI ĐÁP & LỜI CHÚC TRỰC TIẾP QUA MÃ QR */}
        {editingSection === "live_qa" && (
          <div className="space-y-4">
            {renderSectionCopyEditor({
              title: config.liveQa.title,
              subtitle: config.liveQa.subtitle,
              mcPrompt: config.liveQa.mcPrompt,
              onChangeTitle: (v) =>
                updateConfig((prev) => ({ ...prev, liveQa: { ...prev.liveQa, title: v } })),
              onChangeSubtitle: (v) =>
                updateConfig((prev) => ({ ...prev, liveQa: { ...prev.liveQa, subtitle: v } })),
              onChangeMcPrompt: (v) =>
                updateConfig((prev) => ({ ...prev, liveQa: { ...prev.liveQa, mcPrompt: v } })),
            })}

            <LiveQaAdminPanel
              customBaseUrl={config.liveQa.customBaseUrl}
              onChangeCustomBaseUrl={(val) =>
                updateConfig((prev) => ({
                  ...prev,
                  liveQa: { ...prev.liveQa, customBaseUrl: val },
                }))
              }
              onItemsCountChange={setLiveQaCount}
            />
          </div>
        )}

        {/* 10. VÒNG QUAY GƯƠNG MẶT BẤT NGỜ (RANDOM TỰ GIỚI THIỆU) */}
        {editingSection === "random_spotlight" && (
          <div className="space-y-4">
            {renderSectionCopyEditor({
              title: config.randomSpotlight.title,
              subtitle: config.randomSpotlight.subtitle,
              mcPrompt: config.randomSpotlight.mcPrompt,
              onChangeTitle: (v) =>
                updateConfig((prev) => ({
                  ...prev,
                  randomSpotlight: { ...prev.randomSpotlight, title: v },
                })),
              onChangeSubtitle: (v) =>
                updateConfig((prev) => ({
                  ...prev,
                  randomSpotlight: { ...prev.randomSpotlight, subtitle: v },
                })),
              onChangeMcPrompt: (v) =>
                updateConfig((prev) => ({
                  ...prev,
                  randomSpotlight: { ...prev.randomSpotlight, mcPrompt: v },
                })),
            })}

            <div className="rounded-xl border border-fuchsia-200/80 bg-fuchsia-50/40 p-4 text-xs text-slate-700">
              <p className="font-black text-fuchsia-950">
                Danh sách quay tự động đồng bộ từ Danh sách tham dự ({registrations.filter((r) => r.registrationType !== "shirt_only").length} thành viên)
              </p>
              <p className="mt-1 text-[11px] text-slate-600">
                Chỉ lấy các bạn đăng ký tham gia trực tiếp (tự loại bỏ nhóm chỉ nhận áo). Trên màn chiếu có bộ lọc theo lớp (TC10/TC11/TC12), chống quay trùng và phím tắt <strong>Space</strong> để quay cực nhanh khi cần bật!
              </p>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-xs font-bold text-slate-700">
                  Danh sách câu hỏi gợi ý giao lưu (mỗi dòng 1 câu — tự bốc ngẫu nhiên khi quay trúng)
                </label>
                <span className="rounded-full bg-fuchsia-100 px-2 py-0.5 text-[10px] font-black text-fuchsia-800">
                  {(config.randomSpotlight.introPrompts || []).filter((s) => s.trim()).length} câu
                </span>
              </div>
              <textarea
                rows={10}
                value={(config.randomSpotlight.introPrompts || []).join("\n")}
                onChange={(e) =>
                  updateConfig((prev) => ({
                    ...prev,
                    randomSpotlight: {
                      ...prev.randomSpotlight,
                      introPrompts: e.target.value.split("\n"),
                    },
                  }))
                }
                placeholder="Nhập mỗi câu hỏi trên 1 dòng, bấm Enter để thêm câu mới..."
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs font-medium leading-relaxed text-slate-800 focus:border-ueh focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* BOTTOM SAVE BAR */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3.5">
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <CheckCircle2 size={14} className="text-emerald-600" />
            Lưu kín trong bucket <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px]">alumni-private</code> (chỉ Admin &amp; Ban Liên Lạc truy cập).
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditingSection(null)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              <ChevronUp size={13} />
              <span>Thu gọn</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-2 rounded-xl bg-ueh px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-ueh-light disabled:opacity-60"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>{saving ? "Đang lưu..." : "Lưu tất cả thay đổi"}</span>
            </button>
          </div>
        </div>
      </div>
    ) : null;

  return (
    <div className="space-y-5">
      {/* CLEAN PROFESSIONAL HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-4 sm:px-5 py-4 shadow-2xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
              <Lock size={11} /> Kín · Admin &amp; Ban Liên Lạc
            </span>
            {dirty && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 ring-1 ring-amber-200">
                Có thay đổi chưa lưu
              </span>
            )}
          </div>
          <h1 className="mt-1.5 flex items-center gap-2 text-lg font-black tracking-tight text-slate-900 sm:text-xl">
            <Clapperboard size={20} className="text-ueh" />
            Điều Khiển Sân Khấu &amp; Trình Chiếu
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Quản lý tập trung slide, danh sách vinh danh, câu dẫn MC, video và nhạc nền (Mục 1 – 10). Bấm <strong>Cấu hình</strong> để mở chi tiết từng slide, hoặc <strong>Trình chiếu</strong> để bật toàn màn hình.
          </p>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-2 rounded-xl bg-ueh px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-ueh-light disabled:opacity-60"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          <span>{saving ? "Đang lưu..." : "Lưu cấu hình"}</span>
        </button>
      </div>

      {/* ZONE 1: CLEAN BROADCAST CUE SHEET WITH INLINE COLLAPSIBLE SETTINGS PER SLIDE */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-800">
              Kịch bản bấm nhanh (Run-of-Show)
            </h2>
            <p className="text-xs text-slate-500">
              Phím tắt khi chiếu: <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px]">F</kbd> Fullscreen · <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px]">M</kbd> Tắt tiếng · <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px]">Esc</kbd> Thoát
            </p>
          </div>
          {editingSection && (
            <button
              type="button"
              onClick={() => setEditingSection(null)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
            >
              <ChevronUp size={13} />
              <span>Đóng tất cả cài đặt</span>
            </button>
          )}
        </div>

        {/* Venue 1: Giảng đường */}
        <div className="mb-4">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Địa điểm 1 · Giảng đường UEH (Chiếu video YouTube mở màn)
          </p>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
            {lectureSections.map((sec) => {
              const Icon = SECTION_ICONS[sec.id];
              const st = getSectionStatus(sec.id);
              const isEditing = editingSection === sec.id;
              return (
                <div key={sec.id} className="bg-white">
                  <div
                    className={`flex flex-col justify-between gap-3 px-4 py-3 transition sm:flex-row sm:items-center ${
                      isEditing ? "bg-blue-50/40" : "bg-white hover:bg-slate-50/60"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-ueh text-xs font-black text-white">
                        {sec.code}
                      </span>
                      <Icon size={17} className="shrink-0 text-ueh" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-bold text-slate-900">{sec.label}</p>
                          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 ring-1 ring-rose-200">
                            Video YouTube
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span>{st.summary}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleEditingSection(sec.id)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                          isEditing
                            ? "border-ueh bg-ueh/5 text-ueh"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <span>{isEditing ? "Thu gọn" : "Cấu hình"}</span>
                        {isEditing ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => launchStage(sec.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-ueh px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-ueh-light"
                      >
                        <Play size={12} className="fill-white" />
                        <span>Bật tại Giảng đường</span>
                      </button>
                    </div>
                  </div>
                  {isEditing && expandedEditorPanel}
                </div>
              );
            })}
          </div>
        </div>

        {/* Venue 2: Nhà hàng */}
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Địa điểm 2 · Nhà hàng Ẩm Thực Quê Nhà (TV chạy nền Mục 2 &amp; xen kẽ giao lưu Mục 3 – 10)
            </p>
            <button
              type="button"
              onClick={() => launchStage("lecture_polaroid")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-ueh-orange px-3 py-1 text-[11px] font-black text-white shadow-2xs transition hover:brightness-105 cursor-pointer"
            >
              <Play size={11} className="fill-white" />
              <span>Bật TV Nhà hàng (Chạy nền Dòng Ký Ức)</span>
            </button>
          </div>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
            {restaurantSections.map((sec) => {
              const Icon = SECTION_ICONS[sec.id];
              const st = getSectionStatus(sec.id);
              const isEditing = editingSection === sec.id;
              const isDefaultBackdrop = sec.id === "lecture_polaroid";
              return (
                <div key={sec.id} className="bg-white">
                  <div
                    className={`flex flex-col justify-between gap-2.5 px-4 py-2.5 transition sm:flex-row sm:items-center ${
                      isEditing
                        ? "bg-blue-50/40"
                        : isDefaultBackdrop
                        ? "bg-amber-50/45 hover:bg-amber-50/70"
                        : "bg-white hover:bg-slate-50/60"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-black ${
                          isEditing
                            ? "bg-ueh text-white"
                            : isDefaultBackdrop
                            ? "bg-ueh-orange text-white"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {sec.code}
                      </span>
                      <Icon
                        size={16}
                        className={`shrink-0 ${isDefaultBackdrop ? "text-ueh-orange" : "text-slate-400"}`}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-bold text-slate-900">{sec.label}</p>
                          {isDefaultBackdrop ? (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-900">
                              Mặc định chạy nền TV
                            </span>
                          ) : sec.optional ? (
                            <span className="rounded-full bg-fuchsia-50 px-2 py-0.5 text-[10px] font-bold text-fuchsia-700 ring-1 ring-fuchsia-200">
                              Tùy chọn • Bật khi cần
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                              Xen kẽ giao lưu
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span>{st.summary}</span>
                          <span>·</span>
                          <span className={st.hasMusic ? "font-semibold text-emerald-700" : ""}>
                            {st.hasMusic ? "Có nhạc" : "Chưa nhạc"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleEditingSection(sec.id)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                          isEditing
                            ? "border-ueh bg-ueh/5 text-ueh"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <span>{isEditing ? "Thu gọn" : "Cấu hình"}</span>
                        {isEditing ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => launchStage(sec.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-ueh"
                      >
                        <Play size={12} className="fill-white" />
                        <span>Trình chiếu</span>
                      </button>
                    </div>
                  </div>
                  {isEditing && expandedEditorPanel}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* GALLERY PICKER OVERLAY */}
      {galleryPickerTarget && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[82vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <h3 className="text-sm font-black text-slate-900">Chọn ảnh từ Thư viện Kỷ niệm</h3>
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
                      className="group overflow-hidden rounded-xl border border-slate-200 text-left transition hover:border-ueh"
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

      {/* FULLSCREEN STAGE PRESENTER — Chỉ mount khi người dùng bấm mở trình chiếu (tránh tự chạy YouTube/video nền khi vừa vào Admin) */}
      {presenterOpen && (
        <StagePresenter
          open={presenterOpen}
          initialSection={presenterSection}
          config={config}
          profiles={profiles}
          registrations={registrations}
          localOverrides={localOverrides}
          onClose={() => setPresenterOpen(false)}
        />
      )}
    </div>
  );
}
