"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  CloudDownload,
  ExternalLink,
  Film,
  ImageIcon,
  Loader2,
  Save,
  Trash2,
  Upload,
  Video,
  VolumeX,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { authFetch, broadcastDataUpdate } from "@/lib/api";
import { getSupabase } from "@/lib/supabase/client";
import { extractYouTubeId } from "@/lib/stage";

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

const HERO_SLOTS: {
  id: string;
  slotIndex: number;
  type: "image" | "video";
  label: string;
  hint: string;
}[] = [
  {
    id: "hero-img-1",
    slotIndex: 1,
    type: "image",
    label: "Slide 1 • Ảnh Banner Chính",
    hint: "Ảnh tập thể sắc nét (tối đa 25MB, giữ nguyên độ phân giải gốc)",
  },
  {
    id: "hero-img-2",
    slotIndex: 2,
    type: "image",
    label: "Slide 2 • Ảnh Banner 2",
    hint: "Ảnh khoảnh khắc hội ngộ / giảng đường (tối đa 25MB)",
  },
  {
    id: "hero-img-3",
    slotIndex: 3,
    type: "image",
    label: "Slide 3 • Ảnh Banner 3",
    hint: "Ảnh tiệc Ẩm Thực Quê Nhà / giao lưu (tối đa 25MB)",
  },
  {
    id: "hero-vid-1",
    slotIndex: 4,
    type: "video",
    label: "Slide 4 • Video Banner (Tắt tiếng mặc định)",
    hint: "Upload clip MP4/WebM/MOV (≤ 50MB) hoặc dán link MP4/YouTube — tự phát không tiếng khi xoay tới",
  },
];

interface YearbookVideo {
  id: string;
  title: string;
  url: string;
  description?: string;
  createdAt: string;
}

function extractDriveFileId(url: string): string | null {
  const m = (url || "").match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  return m?.[1] || null;
}

export default function YearbookPanel() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [driveUrl, setDriveUrl] = useState(DEFAULT_DRIVE_URL);
  const [heroSlides, setHeroSlides] = useState<Record<string, HeroSlide>>({});
  const [heroVideoLinkDraft, setHeroVideoLinkDraft] = useState("");
  const [uploadingSlotId, setUploadingSlotId] = useState<string | null>(null);
  const [savingSlides, setSavingSlides] = useState(false);
  const [savingDrive, setSavingDrive] = useState(false);

  const [videos, setVideos] = useState<YearbookVideo[]>([]);
  const [videoTitle, setVideoTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [videoDesc, setVideoDesc] = useState("");
  const [savingVideo, setSavingVideo] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const slotInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const mapSlidesToRecord = useCallback((slidesRaw: unknown, fallbackBanner?: string): Record<string, HeroSlide> => {
    const map: Record<string, HeroSlide> = {};
    const list: HeroSlide[] = Array.isArray(slidesRaw) ? slidesRaw : [];

    for (const s of list) {
      if (!s || !s.url) continue;
      if (HERO_SLOTS.some((slot) => slot.id === s.id)) {
        map[s.id] = {
          id: s.id,
          type: s.type === "video" ? "video" : "image",
          url: s.url,
          caption: s.caption || "",
        };
      } else {
        // Gán vào slot trống cùng loại nếu ID cũ không khớp
        const target = HERO_SLOTS.find((slot) => slot.type === (s.type === "video" ? "video" : "image") && !map[slot.id]);
        if (target) {
          map[target.id] = {
            id: target.id,
            type: target.type,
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
  }, []);

  const buildOrderedSlidesArray = (record: Record<string, HeroSlide>): HeroSlide[] => {
    const ordered: HeroSlide[] = [];
    for (const slot of HERO_SLOTS) {
      const item = record[slot.id];
      if (item && item.url.trim()) {
        ordered.push({
          id: slot.id,
          type: slot.type,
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
        throw new Error(data?.error || "Không lưu được danh sách Slide Banner");
      }
      setHeroSlides(mapSlidesToRecord(data.yearbook?.heroSlides, data.yearbook?.heroBannerUrl));
      broadcastDataUpdate("settings");
      toast.success(successMsg);
    } catch (err: any) {
      toast.error(err?.message || "Lỗi lưu Slide Banner");
    } finally {
      setSavingSlides(false);
    }
  };

  const loadYearbook = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/yearbook?t=${Date.now()}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success && data.yearbook) {
        setDriveUrl(data.yearbook.driveUrl || DEFAULT_DRIVE_URL);
        const mapped = mapSlidesToRecord(data.yearbook.heroSlides, data.yearbook.heroBannerUrl);
        setHeroSlides(mapped);
        setHeroVideoLinkDraft(mapped["hero-vid-1"]?.url || "");
        setVideos(Array.isArray(data.yearbook.videos) ? data.yearbook.videos : []);
      }
    } catch {
      toast.error("Không tải được cấu hình Sổ Kỷ Yếu 15 năm");
    } finally {
      setLoading(false);
    }
  }, [mapSlidesToRecord, toast]);

  const handleUploadHeroSlot = async (slotId: string, mediaType: "image" | "video", file: File) => {
    const maxBytes = mediaType === "video" ? 50 * 1024 * 1024 : 25 * 1024 * 1024;
    if (file.size > maxBytes) {
      toast.error(
        mediaType === "video"
          ? "Video vượt quá 50MB. Bạn hãy nén nhẹ xuống ≤ 50MB hoặc dán link MP4/YouTube nhé!"
          : "Ảnh vượt quá 25MB."
      );
      return;
    }

    setUploadingSlotId(slotId);
    try {
      let uploadedUrl = "";

      // 1. Ưu tiên upload trực tiếp lên Supabase Storage bằng Signed Upload URL (vượt giới hạn 4.5MB của Vercel, tải ảnh gốc 25MB & video 50MB siêu mượt)
      const signRes = await authFetch("/api/yearbook", {
        method: "POST",
        body: JSON.stringify({
          action: "sign-hero-upload",
          slotId,
          mediaType,
          fileName: file.name,
        }),
      });
      const signData = await signRes.json().catch(() => ({}));

      if (signRes.ok && signData?.success && signData.path && signData.token && signData.publicUrl) {
        const supabase = getSupabase();
        const { error: directErr } = await supabase.storage
          .from(BUCKET_NAME)
          .uploadToSignedUrl(signData.path, signData.token, file, {
            contentType: file.type || (mediaType === "video" ? "video/mp4" : "image/jpeg"),
            cacheControl: "3600",
          });
        if (!directErr) {
          uploadedUrl = signData.publicUrl;
        }
      }

      // 2. Fallback qua API server nếu signed upload không khả dụng và file nhỏ (<= 4MB)
      if (!uploadedUrl) {
        if (file.size > 4 * 1024 * 1024) {
          throw new Error("Không tải trực tiếp được lên Cloud Storage. Vui lòng thử lại sau giây lát!");
        }
        const fd = new FormData();
        fd.append("kind", "hero-slide");
        fd.append("slotId", slotId);
        fd.append("mediaType", mediaType);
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
        if (slotId === "hero-vid-1" && data.slide?.url) {
          setHeroVideoLinkDraft(data.slide.url);
        }
        broadcastDataUpdate("settings");
        toast.success(
          mediaType === "video"
            ? "Đã tải Video Banner (tắt tiếng mặc định) lên trang chủ!"
            : "Đã cập nhật ảnh Banner gốc lên trang chủ!"
        );
        return;
      }

      // 3. Lưu URL mới vào cấu hình heroSlides
      const nextRecord: Record<string, HeroSlide> = {
        ...heroSlides,
        [slotId]: {
          id: slotId,
          type: mediaType,
          url: uploadedUrl,
          caption: heroSlides[slotId]?.caption || DEFAULT_HERO_CAPTION,
        },
      };
      if (slotId === "hero-vid-1") {
        setHeroVideoLinkDraft(uploadedUrl);
      }
      await persistHeroSlides(
        nextRecord,
        mediaType === "video"
          ? "Đã tải Video Banner (tắt tiếng mặc định) lên trang chủ!"
          : "Đã cập nhật ảnh Banner gốc lên trang chủ!"
      );
    } catch (err: any) {
      toast.error(err?.message || "Lỗi upload file lên Banner");
    } finally {
      setUploadingSlotId(null);
    }
  };

  const handleSaveHeroVideoLink = async () => {
    const raw = heroVideoLinkDraft.trim();
    if (!raw) {
      toast.error("Vui lòng dán link Video MP4 hoặc YouTube!");
      return;
    }
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const nextRecord: Record<string, HeroSlide> = {
      ...heroSlides,
      "hero-vid-1": {
        id: "hero-vid-1",
        type: "video",
        url: normalized,
        caption: heroSlides["hero-vid-1"]?.caption || DEFAULT_HERO_CAPTION,
      },
    };
    setHeroVideoLinkDraft(normalized);
    await persistHeroSlides(nextRecord, "Đã lưu link Video Banner lên trang chủ!");
  };

  const handleRemoveHeroSlot = async (slotId: string, label: string) => {
    if (!window.confirm(`Gỡ nội dung khỏi "${label}"?`)) return;
    const nextRecord = { ...heroSlides };
    delete nextRecord[slotId];
    if (slotId === "hero-vid-1") {
      setHeroVideoLinkDraft("");
    }
    await persistHeroSlides(nextRecord, `Đã gỡ nội dung khỏi ${label}.`);
  };

  const handleCaptionChange = (slotId: string, mediaType: "image" | "video", value: string) => {
    setHeroSlides((prev) => ({
      ...prev,
      [slotId]: {
        id: slotId,
        type: mediaType,
        url: prev[slotId]?.url || "",
        caption: value,
      },
    }));
  };

  useEffect(() => {
    void loadYearbook();
  }, [loadYearbook]);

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
      toast.error("Video lớn hơn 50MB. Hãy đăng lên YouTube (Không công khai) rồi dán link để phát siêu mượt!");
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

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <Loader2 className="h-7 w-7 animate-spin text-ueh" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <h1 className="text-lg sm:text-xl font-black text-ueh flex items-center gap-2">
          <BookOpen size={20} className="text-ueh-orange" />
          <span>Quản lý Sổ Kỷ Yếu Họp Mặt 15 Năm</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Cấu hình link Google Drive bộ ảnh gốc và gắn Video YouTube / MP4 hiển thị ngoài mục{" "}
          <strong>Sổ Kỷ Yếu Họp Mặt 15 Năm</strong> trên trang chủ (chỉ Admin &amp; Ban Liên Lạc thao tác).
        </p>
      </div>

      {/* 0. Slide Banner Lớn Trang Chủ (3 Ảnh + 1 Video tự động xoay vòng) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <ImageIcon size={16} className="text-ueh" />
              <span>Slide Banner Lớn Trang Chủ (3 Ảnh + 1 Video tự động xoay vòng)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload tối đa 3 ảnh gốc (≤ 25MB/ảnh, giữ nguyên độ sắc nét) và 1 video (≤ 50MB, tắt tiếng mặc định).
              Các mục đã tải lên sẽ tự động chuyển slide luân phiên ngay đầu trang chủ.
            </p>
          </div>
          <button
            type="button"
            disabled={savingSlides || Boolean(uploadingSlotId)}
            onClick={() => void persistHeroSlides(heroSlides, "Đã lưu chú thích & cấu hình Slide Banner!")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-ueh px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-ueh-light disabled:opacity-50 cursor-pointer shrink-0"
          >
            {savingSlides ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} className="text-ueh-gold" />}
            <span>{savingSlides ? "Đang lưu..." : "Lưu chú thích Slide"}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {HERO_SLOTS.map((slot) => {
            const current = heroSlides[slot.id];
            const hasMedia = Boolean(current?.url?.trim());
            const isUploading = uploadingSlotId === slot.id;
            const ytId = slot.type === "video" && hasMedia ? extractYouTubeId(current.url) : null;

            return (
              <div
                key={slot.id}
                className="flex flex-col rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-black text-white ${
                        slot.type === "video" ? "bg-ueh-orange" : "bg-ueh"
                      }`}
                    >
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
                    slot.type === "image" ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={current.url}
                          alt={slot.label}
                          className="h-full w-full object-cover"
                        />
                      </>
                    ) : ytId ? (
                      <iframe
                        src={`https://www.youtube.com/embed/${ytId}?mute=1&rel=0&modestbranding=1`}
                        title={slot.label}
                        allow="fullscreen; encrypted-media"
                        className="h-full w-full border-0 bg-black"
                      />
                    ) : (
                      <video
                        src={current.url}
                        muted
                        controls
                        playsInline
                        className="h-full w-full object-cover bg-black"
                      />
                    )
                  ) : (
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => slotInputRefs.current[slot.id]?.click()}
                      className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-400 hover:bg-slate-100/80 hover:text-ueh transition-colors cursor-pointer"
                    >
                      {slot.type === "video" ? <Video size={28} /> : <ImageIcon size={28} />}
                      <span className="text-xs font-bold">
                        {slot.type === "video" ? "Bấm để tải Video MP4 / MOV" : "Bấm để tải Ảnh gốc"}
                      </span>
                    </button>
                  )}

                  {slot.type === "video" && hasMedia && (
                    <span className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-slate-950/75 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-sm">
                      <VolumeX size={11} className="text-ueh-gold" /> Tắt tiếng mặc định
                    </span>
                  )}

                  {isUploading && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/65 text-white backdrop-blur-xs">
                      <Loader2 size={24} className="animate-spin text-ueh-gold" />
                      <span className="text-xs font-bold">
                        {slot.type === "video" ? "Đang tải video lên Cloud..." : "Đang tải ảnh gốc lên Cloud..."}
                      </span>
                    </div>
                  )}
                </div>

                {/* Chú thích góc dưới của slide */}
                <input
                  type="text"
                  value={current?.caption ?? ""}
                  onChange={(e) => handleCaptionChange(slot.id, slot.type, e.target.value)}
                  placeholder={`Chú thích slide (mặc định: ${DEFAULT_HERO_CAPTION})`}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-ueh focus:outline-none"
                />

                {/* Tùy chọn dán link cho slot Video */}
                {slot.type === "video" && (
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={heroVideoLinkDraft}
                      onChange={(e) => setHeroVideoLinkDraft(e.target.value)}
                      placeholder="Hoặc dán link MP4 / YouTube..."
                      className="flex-1 min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-ueh focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={savingSlides || isUploading}
                      onClick={() => void handleSaveHeroVideoLink()}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:border-ueh hover:text-ueh cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <Save size={12} /> Lưu link
                    </button>
                  </div>
                )}

                {/* Nút upload / thay thế / xóa */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <input
                    ref={(el) => {
                      slotInputRefs.current[slot.id] = el;
                    }}
                    type="file"
                    accept={slot.type === "video" ? "video/mp4,video/webm,video/quicktime" : "image/*"}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadHeroSlot(slot.id, slot.type, f);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    disabled={isUploading || savingSlides}
                    onClick={() => slotInputRefs.current[slot.id]?.click()}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50 cursor-pointer ${
                      slot.type === "video"
                        ? "bg-ueh-orange hover:bg-orange-600"
                        : "bg-ueh hover:bg-ueh-light"
                    }`}
                  >
                    {isUploading ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Upload size={13} className={slot.type === "video" ? "text-white" : "text-ueh-gold"} />
                    )}
                    <span>
                      {isUploading
                        ? "Đang tải lên..."
                        : hasMedia
                          ? slot.type === "video"
                            ? "Đổi Video khác"
                            : "Đổi Ảnh khác"
                          : slot.type === "video"
                            ? "Tải Video lên (MP4/MOV)"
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

      {/* 1. Link Google Drive Bộ Ảnh Gốc */}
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

      {/* 2. Gắn Video Kỷ Niệm (YouTube / Drive / MP4) */}
      <form
        onSubmit={handleAddVideoLink}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4"
      >
        <div>
          <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Film size={16} className="text-ueh" />
            <span>Thêm Thước Phim Kỷ Niệm (YouTube / Google Drive / MP4)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Khi dựng xong video ảnh kỷ niệm 15 năm, dán link YouTube vào đây là hiển thị ngay 16:9 sắc nét trên trang chủ.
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
              placeholder="https://www.youtube.com/watch?v=... hoặc https://youtu.be/..."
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
                Bấm nút <strong>Thêm Video lên Kỷ yếu</strong> để hiển thị công khai ngay trên trang chủ.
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

      {/* 3. Danh sách Video đang hiển thị trên Trang chủ */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <h2 className="text-sm font-black text-slate-900">
          Video đang hiển thị trên Sổ Kỷ Yếu ({videos.length})
        </h2>

        {videos.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center rounded-xl bg-slate-50 border border-dashed border-slate-200">
            Chưa có video nào được gắn. Khi nào có link YouTube bạn chỉ cần dán ở khung trên là xong!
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
