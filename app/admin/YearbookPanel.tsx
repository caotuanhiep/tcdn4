"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  CloudDownload,
  ExternalLink,
  Film,
  ImageIcon,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { authFetch, broadcastDataUpdate } from "@/lib/api";
import { extractYouTubeId } from "@/lib/stage";

const DEFAULT_DRIVE_URL =
  "https://drive.google.com/drive/folders/1YTqU2QTtq-_DpoZcILfS7rzNLC9-Wo8l?usp=sharing";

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
  const [heroBannerUrl, setHeroBannerUrl] = useState("");
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [savingDrive, setSavingDrive] = useState(false);

  const [videos, setVideos] = useState<YearbookVideo[]>([]);
  const [videoTitle, setVideoTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [videoDesc, setVideoDesc] = useState("");
  const [savingVideo, setSavingVideo] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadYearbook = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/yearbook?t=${Date.now()}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success && data.yearbook) {
        setDriveUrl(data.yearbook.driveUrl || DEFAULT_DRIVE_URL);
        setHeroBannerUrl(data.yearbook.heroBannerUrl || "");
        setVideos(Array.isArray(data.yearbook.videos) ? data.yearbook.videos : []);
      }
    } catch {
      toast.error("Không tải được cấu hình Sổ Kỷ Yếu 15 năm");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const handleUploadBannerOriginal = async (file: File) => {
    if (file.size > 25 * 1024 * 1024) {
      toast.error("Ảnh vượt quá 25MB.");
      return;
    }
    setUploadingBanner(true);
    try {
      const fd = new FormData();
      fd.append("kind", "banner");
      fd.append("file", file);
      const res = await authFetch("/api/yearbook", {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không tải lên được ảnh banner gốc");
      }
      setHeroBannerUrl(data.yearbook?.heroBannerUrl || "");
      broadcastDataUpdate("settings");
      toast.success("Đã cập nhật Ảnh Banner gốc độ phân giải đầy đủ lên trang chủ!");
    } catch (err: any) {
      toast.error(err?.message || "Lỗi upload ảnh banner");
    } finally {
      setUploadingBanner(false);
    }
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

      {/* 0. Ảnh Banner Lớn Trang Chủ (Upload nguyên gốc không giảm size) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <ImageIcon size={16} className="text-ueh" />
              <span>Ảnh Banner Lớn Trang Chủ (Giữ nguyên độ phân giải gốc)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload trực tiếp file gốc từ máy ảnh / điện thoại (tối đa 25MB) — giữ nguyên 100% độ sắc nét, không nén giảm kích thước.
            </p>
          </div>
          <input
            ref={bannerInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUploadBannerOriginal(f);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={uploadingBanner}
            onClick={() => bannerInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-ueh px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-ueh-light disabled:opacity-50 cursor-pointer"
          >
            {uploadingBanner ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} className="text-ueh-gold" />}
            <span>{uploadingBanner ? "Đang tải ảnh gốc..." : "Tải ảnh Banner gốc"}</span>
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 max-w-xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={heroBannerUrl || "/images/reunion-15y-hero.jpg"}
            alt="Ảnh Banner Trang Chủ hiện tại"
            className="aspect-[3/2] w-full object-cover"
          />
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
