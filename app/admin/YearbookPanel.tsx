"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CloudDownload,
  Edit3,
  ExternalLink,
  Film,
  ImageIcon,
  LayoutPanelLeft,
  Loader2,
  Play,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { authFetch, broadcastDataUpdate } from "@/lib/api";
import { getSupabase } from "@/lib/supabase/client";
import {
  extractDriveFileId,
  extractYouTubeId,
  getVideoSourceInfo,
  getVideoThumbnailCandidates,
} from "@/lib/stage";

const DEFAULT_DRIVE_URL =
  "https://drive.google.com/drive/folders/1YTqU2QTtq-_DpoZcILfS7rzNLC9-Wo8l?usp=sharing";
const DEFAULT_HERO_CAPTION = "Hội ngộ 15 Năm TCDN4 • UEH Cơ sở B (12/12/2026)";
const BUCKET_NAME = "alumni-media";

interface HeroSlide {
  id: string;
  type: "image" | "video";
  url: string;
  caption?: string;
}

interface HeroReelVideo {
  id: string;
  title: string;
  url: string;
  thumbnailUrl?: string;
  duration?: string;
  createdAt?: string;
}

const HERO_PHOTO_SLOTS: {
  id: string;
  slotIndex: number;
  label: string;
  hint: string;
}[] = [
  {
    id: "hero-img-1",
    slotIndex: 1,
    label: "Slide 1 • Ảnh Banner Chính",
    hint: "Ảnh tập thể sắc nét (≤ 25MB, giữ nguyên độ phân giải gốc)",
  },
  {
    id: "hero-img-2",
    slotIndex: 2,
    label: "Slide 2 • Ảnh Banner 2",
    hint: "Ảnh khoảnh khắc hội ngộ / giảng đường (≤ 25MB)",
  },
  {
    id: "hero-img-3",
    slotIndex: 3,
    label: "Slide 3 • Ảnh Banner 3",
    hint: "Ảnh tiệc Ẩm Thực Quê Nhà / giao lưu (≤ 25MB)",
  },
  {
    id: "hero-img-4",
    slotIndex: 4,
    label: "Slide 4 • Ảnh Banner 4",
    hint: "Ảnh kỷ niệm mở rộng tùy chọn (≤ 25MB)",
  },
];

interface YearbookVideo {
  id: string;
  title: string;
  url: string;
  description?: string;
  createdAt: string;
}

function AdminVideoThumbPreview({
  url,
  thumbnailUrl,
  title,
}: {
  url: string;
  thumbnailUrl?: string;
  title: string;
}) {
  const candidates = getVideoThumbnailCandidates(url, thumbnailUrl);
  const [idx, setIdx] = useState(0);
  const srcInfo = getVideoSourceInfo(url);

  useEffect(() => {
    setIdx(0);
  }, [url, thumbnailUrl]);

  const active = candidates[idx] || null;

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-slate-900 ring-1 ring-slate-200">
      {active ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={active}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setIdx((p) => p + 1)}
          className="h-full w-full object-cover object-[center_20%] brightness-[1.06] contrast-[1.04]"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-400">
          <Film size={18} className="text-ueh-gold" />
          <span className="text-[9px] font-bold uppercase">{srcInfo.label}</span>
        </div>
      )}
      <span className="pointer-events-none absolute right-1.5 bottom-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-white/95 text-ueh-orange shadow-sm">
        <Play size={10} className="translate-x-[0.5px] fill-current" />
      </span>
    </div>
  );
}

export default function YearbookPanel() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [driveUrl, setDriveUrl] = useState(DEFAULT_DRIVE_URL);
  const [heroSlides, setHeroSlides] = useState<Record<string, HeroSlide>>({});
  const [uploadingSlotId, setUploadingSlotId] = useState<string | null>(null);
  const [savingSlides, setSavingSlides] = useState(false);
  const [savingDrive, setSavingDrive] = useState(false);

  // Quản lý cột Video Hero bên phải (30% Desktop / Horizontal scroll Mobile)
  const [heroVideos, setHeroVideos] = useState<HeroReelVideo[]>([]);
  const [hvEditingId, setHvEditingId] = useState<string | null>(null);
  const [hvTitle, setHvTitle] = useState("");
  const [hvUrl, setHvUrl] = useState("");
  const [hvDuration, setHvDuration] = useState("");
  const [hvThumbUrl, setHvThumbUrl] = useState("");
  const [savingHeroVideos, setSavingHeroVideos] = useState(false);
  const [uploadingHvThumb, setUploadingHvThumb] = useState(false);
  const hvThumbInputRef = useRef<HTMLInputElement | null>(null);

  // Quản lý danh sách Video Sổ Kỷ Yếu 15 Năm (Section bên dưới)
  const [videos, setVideos] = useState<YearbookVideo[]>([]);
  const [videoTitle, setVideoTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [videoDesc, setVideoDesc] = useState("");
  const [savingVideo, setSavingVideo] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const slotInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const mapSlidesToRecord = useCallback(
    (slidesRaw: unknown, fallbackBanner?: string): Record<string, HeroSlide> => {
      const map: Record<string, HeroSlide> = {};
      const list: HeroSlide[] = Array.isArray(slidesRaw) ? slidesRaw : [];

      for (const s of list) {
        if (!s || !s.url || s.type === "video") continue;
        if (HERO_PHOTO_SLOTS.some((slot) => slot.id === s.id)) {
          map[s.id] = {
            id: s.id,
            type: "image",
            url: s.url,
            caption: s.caption || "",
          };
        } else {
          const target = HERO_PHOTO_SLOTS.find((slot) => !map[slot.id]);
          if (target) {
            map[target.id] = {
              id: target.id,
              type: "image",
              url: s.url,
              caption: s.caption || "",
            };
          }
        }
      }

      if (Object.keys(map).length === 0 && fallbackBanner) {
        map["hero-img-1"] = {
          id: "hero-img-1",
          type: "image",
          url: fallbackBanner,
          caption: DEFAULT_HERO_CAPTION,
        };
      }

      return map;
    },
    []
  );

  const buildOrderedSlidesArray = (record: Record<string, HeroSlide>): HeroSlide[] => {
    const ordered: HeroSlide[] = [];
    for (const slot of HERO_PHOTO_SLOTS) {
      const item = record[slot.id];
      if (item && item.url.trim()) {
        ordered.push({
          id: slot.id,
          type: "image",
          url: item.url.trim(),
          caption: (item.caption || "").trim() || undefined,
        });
      }
    }
    return ordered;
  };

  const persistHeroSlides = async (nextRecord: Record<string, HeroSlide>, successMsg: string) => {
    setSavingSlides(true);
    try {
      const ordered = buildOrderedSlidesArray(nextRecord);
      const res = await authFetch("/api/yearbook", {
        method: "PUT",
        body: JSON.stringify({ heroSlides: ordered }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không lưu được danh sách Ảnh Banner");
      }
      setHeroSlides(mapSlidesToRecord(data.yearbook?.heroSlides, data.yearbook?.heroBannerUrl));
      broadcastDataUpdate("settings");
      toast.success(successMsg);
    } catch (err: any) {
      toast.error(err?.message || "Lỗi lưu Ảnh Banner");
    } finally {
      setSavingSlides(false);
    }
  };

  const persistHeroVideos = async (nextList: HeroReelVideo[], successMsg: string) => {
    setSavingHeroVideos(true);
    try {
      const res = await authFetch("/api/yearbook", {
        method: "PUT",
        body: JSON.stringify({ heroVideos: nextList }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không lưu được danh sách Video Hero");
      }
      setHeroVideos(Array.isArray(data.yearbook?.heroVideos) ? data.yearbook.heroVideos : nextList);
      broadcastDataUpdate("settings");
      toast.success(successMsg);
    } catch (err: any) {
      toast.error(err?.message || "Lỗi lưu danh sách Video Hero");
    } finally {
      setSavingHeroVideos(false);
    }
  };

  const loadYearbook = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/yearbook?t=${Date.now()}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success && data.yearbook) {
        setDriveUrl(data.yearbook.driveUrl || DEFAULT_DRIVE_URL);
        setHeroSlides(mapSlidesToRecord(data.yearbook.heroSlides, data.yearbook.heroBannerUrl));
        setHeroVideos(Array.isArray(data.yearbook.heroVideos) ? data.yearbook.heroVideos : []);
        setVideos(Array.isArray(data.yearbook.videos) ? data.yearbook.videos : []);
      }
    } catch {
      toast.error("Không tải được cấu hình Sổ Kỷ Yếu 15 năm");
    } finally {
      setLoading(false);
    }
  }, [mapSlidesToRecord, toast]);

  useEffect(() => {
    void loadYearbook();
  }, [loadYearbook]);

  const uploadImageDirect = async (slotId: string, file: File): Promise<string> => {
    const signRes = await authFetch("/api/yearbook", {
      method: "POST",
      body: JSON.stringify({
        action: "sign-hero-upload",
        slotId,
        mediaType: "image",
        fileName: file.name,
      }),
    });
    const signData = await signRes.json().catch(() => ({}));

    if (signRes.ok && signData?.success && signData.path && signData.token && signData.publicUrl) {
      const supabase = getSupabase();
      const { error: directErr } = await supabase.storage
        .from(BUCKET_NAME)
        .uploadToSignedUrl(signData.path, signData.token, file, {
          contentType: file.type || "image/jpeg",
          cacheControl: "3600",
        });
      if (!directErr) {
        return signData.publicUrl;
      }
    }
    throw new Error("Không tải trực tiếp được ảnh lên Cloud Storage. Vui lòng thử lại!");
  };

  const handleUploadHeroSlot = async (slotId: string, file: File) => {
    const maxBytes = 25 * 1024 * 1024;
    if (file.size > maxBytes) {
      toast.error("Ảnh vượt quá 25MB.");
      return;
    }

    setUploadingSlotId(slotId);
    try {
      let uploadedUrl = "";
      try {
        uploadedUrl = await uploadImageDirect(slotId, file);
      } catch {
        if (file.size > 4 * 1024 * 1024) {
          throw new Error("Không tải trực tiếp được lên Cloud Storage. Vui lòng thử lại sau giây lát!");
        }
        const fd = new FormData();
        fd.append("kind", "hero-slide");
        fd.append("slotId", slotId);
        fd.append("mediaType", "image");
        fd.append("caption", heroSlides[slotId]?.caption || "");
        fd.append("file", file);
        const res = await authFetch("/api/yearbook", {
          method: "POST",
          body: fd,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || "Không tải file lên được");
        }
        setHeroSlides(mapSlidesToRecord(data.yearbook?.heroSlides, data.yearbook?.heroBannerUrl));
        broadcastDataUpdate("settings");
        toast.success("Đã cập nhật ảnh Banner gốc lên trang chủ!");
        return;
      }

      const nextRecord: Record<string, HeroSlide> = {
        ...heroSlides,
        [slotId]: {
          id: slotId,
          type: "image",
          url: uploadedUrl,
          caption: heroSlides[slotId]?.caption || DEFAULT_HERO_CAPTION,
        },
      };
      await persistHeroSlides(nextRecord, "Đã cập nhật ảnh Banner gốc lên trang chủ!");
    } catch (err: any) {
      toast.error(err?.message || "Lỗi upload ảnh Banner");
    } finally {
      setUploadingSlotId(null);
    }
  };

  const handleRemoveHeroSlot = async (slotId: string, label: string) => {
    if (!window.confirm(`Gỡ ảnh khỏi "${label}"?`)) return;
    const nextRecord = { ...heroSlides };
    delete nextRecord[slotId];
    await persistHeroSlides(nextRecord, `Đã gỡ ảnh khỏi ${label}.`);
  };

  const handleCaptionChange = (slotId: string, value: string) => {
    setHeroSlides((prev) => ({
      ...prev,
      [slotId]: {
        id: slotId,
        type: "image",
        url: prev[slotId]?.url || "",
        caption: value,
      },
    }));
  };

  // --- Handlers cho Cột Video Hero (Phải 30%) ---
  const resetHeroVideoForm = () => {
    setHvEditingId(null);
    setHvTitle("");
    setHvUrl("");
    setHvDuration("");
    setHvThumbUrl("");
  };

  const handleSubmitHeroVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawUrl = hvUrl.trim();
    const cleanTitle = hvTitle.trim();
    if (!rawUrl) {
      toast.error("Vui lòng dán link Google Drive (hoặc YouTube / MP4)!");
      return;
    }
    if (!cleanTitle) {
      toast.error("Vui lòng nhập tiêu đề ngắn cho video!");
      return;
    }
    const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const cleanThumb = hvThumbUrl.trim();
    const cleanDur = hvDuration.trim();

    if (hvEditingId) {
      const nextList = heroVideos.map((item) =>
        item.id === hvEditingId
          ? {
              ...item,
              title: cleanTitle,
              url: normalizedUrl,
              thumbnailUrl: cleanThumb || undefined,
              duration: cleanDur || undefined,
            }
          : item
      );
      await persistHeroVideos(nextList, "Đã cập nhật Video trên Banner trang chủ!");
      resetHeroVideoForm();
    } else {
      const newItem: HeroReelVideo = {
        id: `hv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: cleanTitle,
        url: normalizedUrl,
        ...(cleanThumb ? { thumbnailUrl: cleanThumb } : {}),
        ...(cleanDur ? { duration: cleanDur } : {}),
        createdAt: new Date().toISOString(),
      };
      const nextList = [...heroVideos, newItem];
      await persistHeroVideos(nextList, "Đã thêm Video vào cột phải Banner trang chủ!");
      resetHeroVideoForm();
    }
  };

  const handleEditHeroVideo = (vid: HeroReelVideo) => {
    setHvEditingId(vid.id);
    setHvTitle(vid.title);
    setHvUrl(vid.url);
    setHvDuration(vid.duration || "");
    setHvThumbUrl(vid.thumbnailUrl || "");
  };

  const handleMoveHeroVideo = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= heroVideos.length) return;
    const next = [...heroVideos];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    await persistHeroVideos(next, "Đã đổi thứ tự hiển thị Video!");
  };

  const handleDeleteHeroVideo = async (vid: HeroReelVideo) => {
    if (!window.confirm(`Xóa video "${vid.title}" khỏi cột Video Banner?`)) return;
    const next = heroVideos.filter((v) => v.id !== vid.id);
    if (hvEditingId === vid.id) resetHeroVideoForm();
    await persistHeroVideos(next, "Đã gỡ video khỏi cột Video Banner.");
  };

  const handleUploadHvThumb = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Ảnh thumbnail vượt quá 10MB.");
      return;
    }
    setUploadingHvThumb(true);
    try {
      const url = await uploadImageDirect("hero-vid-thumb", file);
      setHvThumbUrl(url);
      toast.success("Đã tải ảnh thumbnail tùy chỉnh!");
    } catch (err: any) {
      toast.error(err?.message || "Lỗi tải ảnh thumbnail");
    } finally {
      setUploadingHvThumb(false);
    }
  };

  const handleImportFromYearbookVideos = async () => {
    if (videos.length === 0) return;
    const imported: HeroReelVideo[] = videos.map((v, idx) => ({
      id: `hv-imp-${idx + 1}-${Date.now()}`,
      title: v.title,
      url: v.url,
      createdAt: v.createdAt || new Date().toISOString(),
    }));
    await persistHeroVideos(imported, `Đã đồng bộ ${imported.length} video từ Sổ Kỷ Yếu lên Banner!`);
  };

  // --- Handlers cho Link Drive & Video Sổ Kỷ Yếu bên dưới ---
  const handleSaveDriveUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driveUrl.trim()) {
      toast.error("Vui lòng nhập đường dẫn Google Drive bộ ảnh gốc");
      return;
    }
    setSavingDrive(true);
    try {
      const res = await authFetch("/api/yearbook", {
        method: "PUT",
        body: JSON.stringify({ driveUrl: driveUrl.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không lưu được link Google Drive");
      }
      broadcastDataUpdate("settings");
      toast.success("Đã cập nhật link Google Drive bộ ảnh gốc!");
    } catch (err: any) {
      toast.error(err?.message || "Lỗi lưu link Google Drive");
    } finally {
      setSavingDrive(false);
    }
  };

  const handleAddVideoLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawUrl = videoUrl.trim();
    if (!rawUrl) {
      toast.error("Vui lòng dán link YouTube, Google Drive hoặc link MP4!");
      return;
    }
    const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    setSavingVideo(true);
    try {
      const res = await authFetch("/api/yearbook", {
        method: "POST",
        body: JSON.stringify({
          title: videoTitle.trim() || "Thước Phim Kỷ Niệm Hội Ngộ 15 Năm TCDN4",
          url: normalizedUrl,
          description: videoDesc.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không lưu được video");
      }
      setVideos(data.yearbook?.videos || []);
      setVideoTitle("");
      setVideoUrl("");
      setVideoDesc("");
      broadcastDataUpdate("settings");
      toast.success("Đã lưu & hiển thị Video lên Sổ Kỷ Yếu 15 Năm trang chủ!");
    } catch (err: any) {
      toast.error(err?.message || "Lỗi lưu video kỷ yếu");
    } finally {
      setSavingVideo(false);
    }
  };

  const handleUploadVideoFile = async (file: File) => {
    if (file.size > 50 * 1024 * 1024) {
      toast.error("Video lớn hơn 50MB. Hãy đăng lên Google Drive hoặc YouTube rồi dán link!");
      return;
    }
    setSavingVideo(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("title", videoTitle.trim() || file.name.replace(/\.[^.]+$/, ""));
      fd.append("description", videoDesc.trim());
      const res = await authFetch("/api/yearbook", {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không tải lên được video");
      }
      setVideos(data.yearbook?.videos || []);
      setVideoTitle("");
      setVideoUrl("");
      setVideoDesc("");
      broadcastDataUpdate("settings");
      toast.success("Đã tải lên Video Kỷ Yếu!");
    } catch (err: any) {
      toast.error(err?.message || "Lỗi upload video");
    } finally {
      setSavingVideo(false);
    }
  };

  const handleDeleteVideo = async (video: YearbookVideo) => {
    if (!window.confirm(`Xóa video "${video.title}" khỏi Sổ Kỷ Yếu trang chủ?`)) return;
    setDeletingId(video.id);
    try {
      const res = await authFetch(`/api/yearbook?videoId=${encodeURIComponent(video.id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không xóa được video");
      }
      setVideos(data.yearbook?.videos || []);
      broadcastDataUpdate("settings");
      toast.success("Đã gỡ video khỏi Sổ Kỷ Yếu.");
    } catch (err: any) {
      toast.error(err?.message || "Lỗi xóa video");
    } finally {
      setDeletingId(null);
    }
  };

  const previewYtId = extractYouTubeId(videoUrl);
  const hvDetectedDriveId = extractDriveFileId(hvUrl);
  const hvDetectedYtId = extractYouTubeId(hvUrl);

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <Loader2 className="h-7 w-7 animate-spin text-ueh" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header giới thiệu trực quan bố cục 70/30 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-black text-ueh flex items-center gap-2">
              <BookOpen size={20} className="text-ueh-orange" />
              <span>Quản lý Banner Hero &amp; Sổ Kỷ Yếu 15 Năm</span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Quản lý trực quan Banner đầu trang chủ chia 2 phần: <strong>Trái 75% (Slide 4 ảnh)</strong> +{" "}
              <strong>Phải 25% (Danh sách Video Google Drive thumbnail vuông cuộn dọc / mobile cuộn ngang)</strong>, và Sổ Kỷ Yếu 15 Năm.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200/80 bg-blue-50/70 px-3 py-1.5 text-[11px] font-bold text-ueh">
            <LayoutPanelLeft size={14} className="text-ueh-orange" />
            <span>Bố cục Banner: 75% Slide 4 Ảnh | 25% Video Vuông</span>
          </div>
        </div>
      </div>

      {/* MODULE 1: CỘT PHẢI BANNER HERO (30%) — DANH SÁCH VIDEO GOOGLE DRIVE */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 border border-orange-200 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-ueh-orange mb-1">
              Banner Hero • Cột Phải (25% Thumbnail Vuông) / Mobile Trượt Ngang
            </div>
            <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
              <Film size={17} className="text-ueh-orange" />
              <span>Danh Sách Video Nổi Bật (Google Drive / YouTube)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Dán link video Google Drive (nhớ bật chia sẻ <strong>“Bất kỳ ai có đường liên kết đều có thể xem”</strong>).
              Hệ thống tự lấy thumbnail + tiêu đề ngắn; bấm vào sẽ mở hộp thoại phát video ngay.
            </p>
          </div>

          {heroVideos.length === 0 && videos.length > 0 && (
            <button
              type="button"
              disabled={savingHeroVideos}
              onClick={() => void handleImportFromYearbookVideos()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-ueh/30 bg-blue-50 px-3.5 py-2 text-xs font-bold text-ueh hover:bg-blue-100 cursor-pointer disabled:opacity-50"
            >
              <Plus size={14} />
              <span>Nhập nhanh {videos.length} video từ Sổ Kỷ Yếu</span>
            </button>
          )}
        </div>

        {/* Form thêm / sửa Video Hero */}
        <form
          onSubmit={handleSubmitHeroVideo}
          className={`rounded-2xl border p-4 space-y-3.5 ${
            hvEditingId
              ? "border-amber-300 bg-amber-50/40"
              : "border-slate-200 bg-slate-50/70"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-slate-800">
              {hvEditingId ? "Đang chỉnh sửa Video" : "Thêm Video mới vào cột phải Banner"}
            </span>
            {hvEditingId && (
              <button
                type="button"
                onClick={resetHeroVideoForm}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <X size={12} /> Hủy sửa
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Tiêu đề ngắn hiển thị trên thẻ *
              </label>
              <input
                type="text"
                required
                value={hvTitle}
                onChange={(e) => setHvTitle(e.target.value)}
                placeholder="VD: Mở màn hội ngộ tại Cơ sở B UEH"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-ueh focus:outline-none"
              />
            </div>

            <div className="md:col-span-5">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Link Google Drive (hoặc YouTube / MP4) *
              </label>
              <input
                type="text"
                required
                value={hvUrl}
                onChange={(e) => setHvUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/.../view"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-ueh focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Thời lượng (tùy chọn)
              </label>
              <input
                type="text"
                value={hvDuration}
                onChange={(e) => setHvDuration(e.target.value)}
                placeholder="VD: 02:45"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-ueh focus:outline-none"
              />
            </div>
          </div>

          {/* Ảnh bìa tùy chỉnh (tùy chọn) + xem trước tự động */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-8">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Ảnh Thumbnail tùy chỉnh (bỏ trống sẽ tự lấy ảnh từ Google Drive / YouTube)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={hvThumbUrl}
                  onChange={(e) => setHvThumbUrl(e.target.value)}
                  placeholder="Tự động từ Google Drive hoặc dán URL / tải ảnh bìa riêng..."
                  className="flex-1 min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 focus:border-ueh focus:outline-none"
                />
                <input
                  ref={hvThumbInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadHvThumb(f);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  disabled={uploadingHvThumb}
                  onClick={() => hvThumbInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-ueh hover:text-ueh cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {uploadingHvThumb ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Upload size={13} />
                  )}
                  <span>Tải ảnh bìa</span>
                </button>
              </div>
            </div>

            <div className="md:col-span-4 flex justify-end">
              <button
                type="submit"
                disabled={savingHeroVideos || uploadingHvThumb}
                className="w-full md:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-ueh-orange hover:bg-orange-600 px-5 py-2.5 text-xs font-black text-white shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {savingHeroVideos ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : hvEditingId ? (
                  <Save size={14} />
                ) : (
                  <Plus size={14} />
                )}
                <span>
                  {savingHeroVideos
                    ? "Đang lưu..."
                    : hvEditingId
                      ? "Cập nhật Video"
                      : "Thêm vào Banner Hero"}
                </span>
              </button>
            </div>
          </div>

          {/* Xem trước thumbnail tự nhận diện ngay khi dán link */}
          {(hvDetectedDriveId || hvDetectedYtId || hvThumbUrl.trim()) && (
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
              <div className="w-28 shrink-0">
                <AdminVideoThumbPreview
                  url={hvUrl}
                  thumbnailUrl={hvThumbUrl}
                  title={hvTitle || "Xem trước"}
                />
              </div>
              <div className="text-xs min-w-0">
                <p className="font-bold text-emerald-800">
                  {hvDetectedDriveId
                    ? `✓ Đã nhận diện Video Google Drive (ID: ${hvDetectedDriveId.slice(0, 14)}...)`
                    : hvDetectedYtId
                      ? `✓ Đã nhận diện Video YouTube (ID: ${hvDetectedYtId})`
                      : "✓ Đã gắn ảnh bìa tùy chỉnh"}
                </p>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  Thẻ sẽ hiển thị thumbnail này kèm tiêu đề <strong>{hvTitle || "(chưa nhập tiêu đề)"}</strong> ở cột bên phải Banner.
                </p>
              </div>
            </div>
          )}
        </form>

        {/* Danh sách Video Hero hiện tại (có nút sắp xếp ↑ ↓, Sửa, Xóa) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-600">
              Video đang hiển thị ở cột phải Banner ({heroVideos.length})
            </h3>
            {heroVideos.length === 0 && (
              <span className="text-[11px] text-amber-700 font-semibold">
                Đang hiển thị tự động từ Video Kỷ yếu bên dưới ({videos.length} clip)
              </span>
            )}
          </div>

          {heroVideos.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-6 px-4 text-center text-xs text-slate-500">
              Chưa có danh sách video riêng cho Banner Hero. Dán link Google Drive ở khung phía trên để thêm clip đầu tiên!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {heroVideos.map((vid, idx) => {
                const info = getVideoSourceInfo(vid.url);
                return (
                  <div
                    key={vid.id}
                    className={`flex items-center gap-3 rounded-2xl border p-2.5 transition-colors ${
                      hvEditingId === vid.id
                        ? "border-amber-400 bg-amber-50/50"
                        : "border-slate-200 bg-white hover:border-ueh/40"
                    }`}
                  >
                    <div className="w-20 sm:w-24 shrink-0">
                      <AdminVideoThumbPreview
                        url={vid.url}
                        thumbnailUrl={vid.thumbnailUrl}
                        title={vid.title}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="rounded bg-ueh text-white px-1.5 py-0.2 text-[9px] font-black">
                          #{idx + 1}
                        </span>
                        <span className="rounded bg-slate-100 text-slate-600 px-1.5 py-0.2 text-[9px] font-bold">
                          {info.label}
                        </span>
                        {vid.duration && (
                          <span className="text-[10px] font-semibold text-slate-400">
                            {vid.duration}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-extrabold text-slate-900 line-clamp-2 leading-snug">
                        {vid.title}
                      </p>
                      <a
                        href={vid.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-ueh hover:underline max-w-full truncate"
                      >
                        <ExternalLink size={10} className="shrink-0" />
                        <span className="truncate">{vid.url}</span>
                      </a>
                    </div>

                    <div className="flex flex-col gap-1 shrink-0">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0 || savingHeroVideos}
                          onClick={() => void handleMoveHeroVideo(idx, -1)}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title="Đưa lên trên"
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === heroVideos.length - 1 || savingHeroVideos}
                          onClick={() => void handleMoveHeroVideo(idx, 1)}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title="Đưa xuống dưới"
                        >
                          <ArrowDown size={12} />
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEditHeroVideo(vid)}
                          className="rounded-lg border border-blue-200 bg-blue-50 p-1 text-ueh hover:bg-blue-100 cursor-pointer"
                          title="Chỉnh sửa"
                        >
                          <Edit3 size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={savingHeroVideos}
                          onClick={() => void handleDeleteHeroVideo(vid)}
                          className="rounded-lg border border-rose-200 bg-rose-50 p-1 text-rose-600 hover:bg-rose-100 cursor-pointer disabled:opacity-40"
                          title="Xóa video"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* MODULE 2: CỘT TRÁI BANNER HERO (70%) — SLIDE ẢNH BANNER */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-ueh mb-1">
              Banner Hero • Cột Trái (75%)
            </div>
            <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
              <ImageIcon size={16} className="text-ueh" />
              <span>Slide Ảnh Banner Lớn (tối đa 4 ảnh gốc tự động chuyển slide)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload tối đa 4 ảnh gốc sắc nét (≤ 25MB/ảnh). Tỷ lệ 3:2 chuẩn — chiều cao cột Video bên phải tự động khớp 100% với ảnh này.
            </p>
          </div>
          <button
            type="button"
            disabled={savingSlides || Boolean(uploadingSlotId)}
            onClick={() => void persistHeroSlides(heroSlides, "Đã lưu chú thích & cấu hình Slide Ảnh Banner!")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-ueh px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-ueh-light disabled:opacity-50 cursor-pointer shrink-0"
          >
            {savingSlides ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} className="text-ueh-gold" />}
            <span>{savingSlides ? "Đang lưu..." : "Lưu chú thích Slide"}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {HERO_PHOTO_SLOTS.map((slot) => {
            const current = heroSlides[slot.id];
            const hasMedia = Boolean(current?.url?.trim());
            const isUploading = uploadingSlotId === slot.id;

            return (
              <div
                key={slot.id}
                className="flex flex-col rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-black text-white bg-ueh">
                      {slot.slotIndex}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-900 truncate">{slot.label}</p>
                      <p className="text-[11px] text-slate-500 truncate">{slot.hint}</p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      hasMedia
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-200/80 text-slate-500"
                    }`}
                  >
                    {hasMedia ? "Đang hiển thị" : "Trống"}
                  </span>
                </div>

                {/* Khung xem trước 3:2 */}
                <div className="relative aspect-[3/2] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900/5">
                  {hasMedia ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={current.url}
                      alt={slot.label}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => slotInputRefs.current[slot.id]?.click()}
                      className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-400 hover:bg-slate-100/80 hover:text-ueh transition-colors cursor-pointer"
                    >
                      <ImageIcon size={28} />
                      <span className="text-xs font-bold">Bấm để tải Ảnh gốc</span>
                    </button>
                  )}

                  {isUploading && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/65 text-white backdrop-blur-xs">
                      <Loader2 size={24} className="animate-spin text-ueh-gold" />
                      <span className="text-xs font-bold">Đang tải ảnh gốc lên Cloud...</span>
                    </div>
                  )}
                </div>

                {/* Chú thích góc dưới của slide */}
                <input
                  type="text"
                  value={current?.caption ?? ""}
                  onChange={(e) => handleCaptionChange(slot.id, e.target.value)}
                  placeholder={`Chú thích slide (mặc định: ${DEFAULT_HERO_CAPTION})`}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-ueh focus:outline-none"
                />

                {/* Nút upload / thay thế / xóa */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <input
                    ref={(el) => {
                      slotInputRefs.current[slot.id] = el;
                    }}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadHeroSlot(slot.id, f);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    disabled={isUploading || savingSlides}
                    onClick={() => slotInputRefs.current[slot.id]?.click()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-ueh hover:bg-ueh-light px-3 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    {isUploading ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Upload size={13} className="text-ueh-gold" />
                    )}
                    <span>
                      {isUploading
                        ? "Đang tải lên..."
                        : hasMedia
                          ? "Đổi Ảnh khác"
                          : "Tải Ảnh gốc lên"}
                    </span>
                  </button>

                  {hasMedia && (
                    <button
                      type="button"
                      disabled={isUploading || savingSlides}
                      onClick={() => void handleRemoveHeroSlot(slot.id, slot.label)}
                      className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-white p-2 text-rose-500 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                      title={`Xóa ${slot.label}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* MODULE 3: Link Google Drive Bộ Ảnh Gốc */}
      <form
        onSubmit={handleSaveDriveUrl}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <CloudDownload size={16} className="text-ueh-orange" />
            <span>Link Google Drive Bộ Ảnh Gốc</span>
          </h2>
          <a
            href={driveUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-bold text-ueh hover:underline"
          >
            <span>Mở thử link</span>
            <ExternalLink size={12} />
          </a>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="url"
            required
            value={driveUrl}
            onChange={(e) => setDriveUrl(e.target.value)}
            placeholder="https://drive.google.com/drive/folders/..."
            className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-800 focus:border-ueh focus:outline-none"
          />
          <button
            type="submit"
            disabled={savingDrive}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-ueh px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-ueh-light disabled:opacity-50 cursor-pointer shrink-0"
          >
            {savingDrive ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            <span>{savingDrive ? "Đang lưu..." : "Lưu link Drive"}</span>
          </button>
        </div>
      </form>

      {/* MODULE 4: Gắn Video Sổ Kỷ Yếu 15 Năm (Section bên dưới trang chủ) */}
      <form
        onSubmit={handleAddVideoLink}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4"
      >
        <div>
          <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Film size={16} className="text-ueh" />
            <span>Thêm Video vào Sổ Kỷ Yếu 15 Năm (Mục #event bên dưới trang chủ)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Video hiển thị toàn khung 16:9 tại mục Sổ Kỷ Yếu Họp Mặt 15 Năm bên dưới trang chủ.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tiêu đề Video</label>
            <input
              type="text"
              value={videoTitle}
              onChange={(e) => setVideoTitle(e.target.value)}
              placeholder="VD: Recap Hội Ngộ 15 Năm TCDN4 — 12/12/2026"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold focus:border-ueh focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Link YouTube / Google Drive / MP4 *
            </label>
            <input
              type="text"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=... hoặc https://drive.google.com/file/d/..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
            />
          </div>
        </div>

        {previewYtId && (
          <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`https://img.youtube.com/vi/${previewYtId}/mqdefault.jpg`}
              alt="YouTube thumbnail"
              className="h-14 w-24 shrink-0 rounded-lg object-cover ring-1 ring-emerald-200"
            />
            <div className="text-xs">
              <p className="font-bold text-emerald-800">✓ Đã nhận diện Video YouTube hợp lệ (ID: {previewYtId})</p>
              <p className="text-[11px] text-emerald-700 mt-0.5">
                Bấm nút <strong>Lưu &amp; Hiển Thị Video</strong> để hiển thị công khai ngay trên trang chủ.
              </p>
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Mô tả ngắn (tùy chọn)</label>
          <input
            type="text"
            value={videoDesc}
            onChange={(e) => setVideoDesc(e.target.value)}
            placeholder="VD: Tổng hợp khoảnh khắc từ Giảng đường Cơ sở B đến tiệc Ẩm Thực Quê Nhà"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-ueh focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadVideoFile(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={savingVideo}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
            >
              <Upload size={13} /> Hoặc tải file MP4 (≤ 50MB)
            </button>
          </div>

          <button
            type="submit"
            disabled={savingVideo}
            className="inline-flex items-center gap-1.5 rounded-xl bg-ueh px-5 py-2.5 text-xs font-black text-white shadow-sm hover:bg-ueh-light disabled:opacity-60 cursor-pointer"
          >
            {savingVideo ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} className="text-ueh-gold" />}
            <span>{savingVideo ? "Đang lưu..." : "Lưu & Hiển Thị Video"}</span>
          </button>
        </div>
      </form>

      {/* Danh sách Video Sổ Kỷ Yếu đang hiển thị */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <h2 className="text-sm font-black text-slate-900">
          Video đang hiển thị trên Sổ Kỷ Yếu ({videos.length})
        </h2>

        {videos.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center rounded-xl bg-slate-50 border border-dashed border-slate-200">
            Chưa có video nào được gắn trong mục Sổ Kỷ Yếu bên dưới.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {videos.map((vid) => {
              const ytId = extractYouTubeId(vid.url);
              const driveId = extractDriveFileId(vid.url);
              return (
                <div
                  key={vid.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 flex flex-col"
                >
                  <div className="aspect-video w-full bg-black">
                    {ytId ? (
                      <iframe
                        src={`https://www.youtube.com/embed/${ytId}?rel=0&modestbranding=1`}
                        title={vid.title}
                        allow="fullscreen; encrypted-media"
                        allowFullScreen
                        className="h-full w-full border-0"
                      />
                    ) : driveId ? (
                      <iframe
                        src={`https://drive.google.com/file/d/${driveId}/preview`}
                        title={vid.title}
                        allow="fullscreen"
                        allowFullScreen
                        className="h-full w-full border-0"
                      />
                    ) : (
                      <video src={vid.url} controls playsInline className="h-full w-full object-contain" />
                    )}
                  </div>
                  <div className="flex items-start justify-between gap-2 p-3.5 bg-white">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 text-xs sm:text-sm truncate">{vid.title}</p>
                      {vid.description && (
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{vid.description}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={deletingId === vid.id}
                      onClick={() => void handleDeleteVideo(vid)}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer disabled:opacity-50"
                      title="Xóa video"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
