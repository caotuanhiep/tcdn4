"use client";

import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  ChevronDown,
  ChevronUp,
  Clock,
  Film,
  FolderOpen,
  FolderUp,
  Image as ImageIcon,
  Loader2,
  Plus,
  Settings2,
  Trash2,
  Upload,
  VolumeX,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import {
  formatSecToTime,
  MEMORY_TIME_PRESETS,
  parseTimeToSec,
  type MemoryChapter,
  type PolaroidFrame,
  type StageConfig,
} from "@/lib/stage";
import MediaPickerField from "./MediaPickerField";

interface MemoryChaptersEditorProps {
  lecture: StageConfig["lecture"];
  localOverrides: Record<string, string>;
  localFileNames: Record<string, string>;
  onUpdateLecture: (updater: (prev: StageConfig["lecture"]) => StageConfig["lecture"]) => void;
  onSetLocalOverride: (key: string, blobUrl: string, fileName: string) => void;
  onClearLocalOverride: (key: string) => void;
  onOpenGalleryPicker: (onPick: (url: string, title?: string) => void) => void;
}

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Nén ảnh nhẹ phía client (tối đa 1920px, JPEG 0.85) trước khi upload để:
 * - Upload hàng loạt 20-40 ảnh siêu nhanh
 * - Không bao giờ vượt giới hạn payload 4.5MB của Vercel Serverless
 * - Vẫn siêu sắc nét Full HD 1080p khi chiếu trên TV / máy chiếu
 */
async function compressImageForStage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif" || file.size < 900 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      try {
        const maxSide = 1920;
        let { naturalWidth: w, naturalHeight: h } = img;
        if (w <= maxSide && h <= maxSide && file.size < 2.8 * 1024 * 1024) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        const scale = Math.min(1, maxSide / Math.max(w, h));
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob || blob.size >= file.size) {
              resolve(file);
              return;
            }
            const cleanBase = file.name.replace(/\.[^.]+$/, "");
            resolve(new File([blob], `${cleanBase}.jpg`, { type: "image/jpeg" }));
          },
          "image/jpeg",
          0.86
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

function isImageFile(file: File): boolean {
  return (
    file.type.startsWith("image/") ||
    /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name)
  );
}

function isVideoFile(file: File): boolean {
  return (
    file.type.startsWith("video/") ||
    /\.(mp4|webm|mov|m4v|ogg)$/i.test(file.name)
  );
}

export default function MemoryChaptersEditor({
  lecture,
  localOverrides,
  localFileNames,
  onUpdateLecture,
  onSetLocalOverride,
  onClearLocalOverride,
  onOpenGalleryPicker,
}: MemoryChaptersEditorProps) {
  const toast = useToast();
  const chapters = lecture.chapters || [];

  const [selectedChapterId, setSelectedChapterId] = useState<string>(chapters[0]?.id || "");
  const [showBannerSettings, setShowBannerSettings] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [uploadingState, setUploadingState] = useState<{
    active: boolean;
    done: number;
    total: number;
    currentName: string;
  }>({ active: false, done: 0, total: 0, currentName: "" });

  const multiFilesInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const activeChapter =
    chapters.find((c) => c.id === selectedChapterId) || chapters[0] || null;
  const activeChapterIdx = activeChapter
    ? chapters.findIndex((c) => c.id === activeChapter.id)
    : -1;

  const totalImages = chapters.reduce(
    (sum, ch) => sum + ch.items.filter((i) => i.mediaType === "image").length,
    0
  );
  const totalVideos = chapters.reduce(
    (sum, ch) => sum + ch.items.filter((i) => i.mediaType === "video").length,
    0
  );

  const updateChapter = (chapterId: string, updater: (ch: MemoryChapter) => MemoryChapter) => {
    onUpdateLecture((prev) => ({
      ...prev,
      chapters: prev.chapters.map((ch) => (ch.id === chapterId ? updater(ch) : ch)),
    }));
  };

  const handleBatchFiles = async (rawFiles: FileList | File[], chapter: MemoryChapter) => {
    const fileArr = Array.from(rawFiles).filter((f) => isImageFile(f) || isVideoFile(f));
    if (fileArr.length === 0) {
      toast.info("Không tìm thấy tệp ảnh hoặc video hợp lệ trong thư mục vừa chọn.");
      return;
    }

    // Sắp xếp tự nhiên theo tên file, luôn đẩy ảnh lên trước và video xuống cuối bộ ảnh
    fileArr.sort((a, b) => {
      const aVid = isVideoFile(a) ? 1 : 0;
      const bVid = isVideoFile(b) ? 1 : 0;
      if (aVid !== bVid) return aVid - bVid;
      return a.name.localeCompare(b.name, "vi", { numeric: true, sensitivity: "base" });
    });

    setUploadingState({ active: true, done: 0, total: fileArr.length, currentName: fileArr[0].name });

    const createdItems: PolaroidFrame[] = [];
    let cloudCount = 0;
    let localVideoCount = 0;
    let failedCount = 0;

    // Upload tuần tự theo nhóm 3 tệp để mượt mạng và cập nhật tiến trình rõ ràng
    const CONCURRENCY = 3;
    let processed = 0;

    const processOne = async (file: File, orderOffset: number): Promise<PolaroidFrame | null> => {
      const isVid = isVideoFile(file);
      const frameId = uid(isVid ? "memvid" : "memimg");
      const baseTilt = orderOffset % 2 === 0 ? -2.2 : 2.2;

      // Video nặng (> 4MB dễ vượt giới hạn Vercel payload) -> nạp tức thì từ máy 0 lag!
      if (isVid && file.size > 4 * 1024 * 1024) {
        const blobUrl = URL.createObjectURL(file);
        onSetLocalOverride(`lecture:frame:${frameId}`, blobUrl, file.name);
        localVideoCount++;
        return {
          id: frameId,
          mediaType: "video",
          mediaUrl: "",
          milestone: chapter.timeLabel || chapter.title,
          caption: "",
          tiltDeg: 0,
        };
      }

      try {
        const readyFile = isVid ? file : await compressImageForStage(file);
        const fd = new FormData();
        fd.append("file", readyFile);
        fd.append("kind", isVid ? "video" : "image");

        const res = await authFetch("/api/admin/stage/upload", {
          method: "POST",
          body: fd,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success || !data?.url) {
          throw new Error(data?.error || "Upload thất bại");
        }
        cloudCount++;
        return {
          id: frameId,
          mediaType: isVid ? "video" : "image",
          mediaUrl: data.url,
          milestone: chapter.timeLabel || chapter.title,
          caption: "",
          tiltDeg: isVid ? 0 : baseTilt,
        };
      } catch {
        // Fallback nếu file quá lớn hoặc lỗi mạng: vẫn nạp tạm từ máy để không mất file
        if (isVid) {
          const blobUrl = URL.createObjectURL(file);
          onSetLocalOverride(`lecture:frame:${frameId}`, blobUrl, file.name);
          localVideoCount++;
          return {
            id: frameId,
            mediaType: "video",
            mediaUrl: "",
            milestone: chapter.timeLabel || chapter.title,
            caption: "",
            tiltDeg: 0,
          };
        }
        failedCount++;
        return null;
      } finally {
        processed++;
        setUploadingState({
          active: true,
          done: processed,
          total: fileArr.length,
          currentName: file.name,
        });
      }
    };

    const orderedResults: Array<PolaroidFrame | null> = new Array(fileArr.length).fill(null);
    for (let i = 0; i < fileArr.length; i += CONCURRENCY) {
      const slice = fileArr.slice(i, i + CONCURRENCY);
      const batch = await Promise.all(
        slice.map((f, idx) => processOne(f, chapter.items.length + i + idx))
      );
      batch.forEach((item, idx) => {
        orderedResults[i + idx] = item;
      });
    }

    orderedResults.forEach((item) => {
      if (item) createdItems.push(item);
    });

    if (createdItems.length > 0) {
      // Giữ video ở cuối bộ ảnh (ảnh mới chèn trước các video cũ, video mới đặt ở cuối cùng)
      updateChapter(chapter.id, (ch) => {
        const existingImages = ch.items.filter((x) => x.mediaType !== "video");
        const existingVideos = ch.items.filter((x) => x.mediaType === "video");
        const newImages = createdItems.filter((x) => x.mediaType !== "video");
        const newVideos = createdItems.filter((x) => x.mediaType === "video");
        return {
          ...ch,
          items: [...existingImages, ...newImages, ...existingVideos, ...newVideos],
        };
      });

      const parts: string[] = [];
      if (cloudCount > 0) parts.push(`${cloudCount} tệp lên Cloud kín`);
      if (localVideoCount > 0) parts.push(`${localVideoCount} video nạp tức thì từ máy`);
      if (failedCount > 0) parts.push(`${failedCount} lỗi`);
      toast.success(`Đã thêm vào "${chapter.title}": ${parts.join(" · ")}. Nhớ bấm Lưu cấu hình!`);
    } else if (failedCount > 0) {
      toast.error("Không thể tải ảnh lên Cloud kín. Kiểm tra lại dung lượng hoặc mạng nhé.");
    }

    setUploadingState({ active: false, done: 0, total: 0, currentName: "" });
  };

  const addVideoAtEnd = (chapter: MemoryChapter) => {
    const newVid: PolaroidFrame = {
      id: uid("memvid"),
      mediaType: "video",
      mediaUrl: "",
      milestone: chapter.timeLabel || chapter.title,
      caption: "",
      tiltDeg: 0,
    };
    updateChapter(chapter.id, (ch) => ({
      ...ch,
      items: [...ch.items, newVid],
    }));
  };

  const moveItem = (chapterId: string, idx: number, delta: number) => {
    updateChapter(chapterId, (ch) => {
      const target = idx + delta;
      if (target < 0 || target >= ch.items.length) return ch;
      const next = [...ch.items];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...ch, items: next };
    });
  };

  const moveVideosToEnd = (chapterId: string) => {
    updateChapter(chapterId, (ch) => {
      const imgs = ch.items.filter((i) => i.mediaType !== "video");
      const vids = ch.items.filter((i) => i.mediaType === "video");
      return { ...ch, items: [...imgs, ...vids] };
    });
    toast.success("Đã đẩy toàn bộ video xuống cuối bộ ảnh!");
  };

  const addNewChapter = () => {
    const newCh: MemoryChapter = {
      id: uid("ch"),
      title: `Bộ ảnh ký ức #${chapters.length + 1}`,
      timeLabel: "2011 • Kỷ niệm K33",
      description: "",
      items: [],
    };
    onUpdateLecture((prev) => ({
      ...prev,
      chapters: [...prev.chapters, newCh],
    }));
    setSelectedChapterId(newCh.id);
  };

  const moveChapter = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= chapters.length) return;
    onUpdateLecture((prev) => {
      const next = [...prev.chapters];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, chapters: next };
    });
  };

  const deleteChapter = (chapterId: string) => {
    if (chapters.length <= 1) {
      toast.info("Cần giữ lại ít nhất 1 bộ ảnh ký ức.");
      return;
    }
    const ch = chapters.find((c) => c.id === chapterId);
    if (!window.confirm(`Xóa bộ ảnh "${ch?.title || ""}" và toàn bộ ảnh bên trong?`)) return;
    const remaining = chapters.filter((c) => c.id !== chapterId);
    onUpdateLecture((prev) => ({ ...prev, chapters: remaining }));
    if (selectedChapterId === chapterId && remaining[0]) {
      setSelectedChapterId(remaining[0].id);
    }
  };

  return (
    <div className="space-y-5">
      {/* TOP BAR: Tổng quan Dòng Ký Ức + Nút Cài đặt Banner gọn gàng */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-black text-slate-900">
            {chapters.length} bộ ảnh ký ức
          </span>
          <span className="text-slate-300">·</span>
          <span className="font-semibold text-ueh">{totalImages} ảnh</span>
          <span className="text-slate-300">·</span>
          <span className="font-semibold text-ueh-orange">{totalVideos} video</span>
          <span className="hidden items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200 sm:inline-flex">
            <VolumeX size={11} /> Tự tắt nhạc nền khi chiếu video
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600">
            <Clock size={12} className="text-ueh" />
            <span>Mỗi ảnh:</span>
            <input
              type="number"
              min={3}
              max={30}
              value={lecture.slideIntervalSec}
              onChange={(e) =>
                onUpdateLecture((prev) => ({
                  ...prev,
                  slideIntervalSec: Math.max(3, Number(e.target.value) || 5),
                }))
              }
              className="w-11 rounded border border-slate-200 px-1.5 py-0.5 text-center text-xs font-black text-slate-900"
            />
            <span>giây</span>
          </div>

          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={lecture.autoSlideEnabled}
              onChange={(e) =>
                onUpdateLecture((prev) => ({ ...prev, autoSlideEnabled: e.target.checked }))
              }
              className="h-3.5 w-3.5 rounded accent-ueh"
            />
            <span>Tự chạy</span>
          </label>

          <button
            type="button"
            onClick={() => setShowBannerSettings((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Settings2 size={13} className="text-ueh" />
            <span>Banner mở đầu</span>
            {showBannerSettings ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>
      </div>

      {/* COLLAPSIBLE BANNER SETTINGS */}
      {showBannerSettings && (
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/50 p-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Tiêu đề Banner mở đầu
            </label>
            <input
              type="text"
              value={lecture.bannerTitle}
              onChange={(e) =>
                onUpdateLecture((prev) => ({ ...prev, bannerTitle: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Dòng phụ Banner
            </label>
            <input
              type="text"
              value={lecture.bannerSubtitle}
              onChange={(e) =>
                onUpdateLecture((prev) => ({ ...prev, bannerSubtitle: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
            />
          </div>
          <div className="md:col-span-2">
            <MediaPickerField
              label="Ảnh nền Banner mở đầu Dòng Ký Ức 15 Năm"
              accept="image/*"
              kind="image"
              value={lecture.bannerImageUrl}
              overrideKey="lecture:banner"
              localOverrideUrl={localOverrides["lecture:banner"]}
              localFileName={localFileNames["lecture:banner"]}
              onChangeUrl={(url) =>
                onUpdateLecture((prev) => ({ ...prev, bannerImageUrl: url }))
              }
              onSetLocalOverride={(k, blob, name) => onSetLocalOverride(k, blob, name)}
              onClearLocalOverride={onClearLocalOverride}
            />
          </div>
        </div>
      )}

      {/* 6 FOLDER SWITCHER CARDS */}
      <div>
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-600">
            Chọn bộ ảnh / thư mục để nạp ảnh &amp; chỉnh ghi chú
          </h4>
          <button
            type="button"
            onClick={addNewChapter}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:border-ueh hover:text-ueh cursor-pointer"
          >
            <Plus size={12} /> Thêm bộ ảnh mới
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {chapters.map((ch, idx) => {
            const isSelected = activeChapter?.id === ch.id;
            const imgCount = ch.items.filter((i) => i.mediaType !== "video").length;
            const vidCount = ch.items.filter((i) => i.mediaType === "video").length;
            const firstImg = ch.items.find((i) => i.mediaType !== "video");
            const thumbUrl = firstImg
              ? localOverrides[`lecture:frame:${firstImg.id}`] || firstImg.mediaUrl
              : "";

            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelectedChapterId(ch.id)}
                className={`group flex items-center gap-3 rounded-xl border p-3 text-left transition cursor-pointer ${
                  isSelected
                    ? "border-ueh bg-blue-50/60 ring-2 ring-ueh/20 shadow-xs"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70"
                }`}
              >
                <div className="relative h-12 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                  {thumbUrl ? (
                    <img
                      src={thumbUrl}
                      alt={ch.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div
                      className={`flex h-full w-full items-center justify-center ${
                        isSelected ? "bg-ueh text-white" : "bg-slate-100 text-slate-400"
                      }`}
                    >
                      <FolderOpen size={18} />
                    </div>
                  )}
                  <span className="absolute left-1 top-1 rounded bg-slate-900/80 px-1 py-0.2 text-[9px] font-black text-white">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-black text-slate-900">
                    {idx + 1}. {ch.title}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-semibold text-ueh">
                    {ch.timeLabel || "Chưa chọn mốc thời gian"}
                  </p>
                  <div className="mt-1 flex items-center gap-1.5 text-[10px] font-bold">
                    {imgCount + vidCount > 0 ? (
                      <>
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700 ring-1 ring-emerald-200">
                          {imgCount} ảnh
                        </span>
                        {vidCount > 0 && (
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800 ring-1 ring-amber-200">
                            {vidCount} video
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-400">Trống — bấm để nạp ảnh</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ACTIVE FOLDER WORKSPACE */}
      {activeChapter && (
        <div className="space-y-4 rounded-2xl border border-ueh/25 bg-white p-4 shadow-xs sm:p-5">
          {/* Folder Header + Time Milestone */}
          <div className="space-y-3 border-b border-slate-100 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-ueh text-xs font-black text-white">
                  {activeChapterIdx + 1}
                </span>
                <h3 className="text-sm font-black text-slate-900">
                  Bộ ảnh: {activeChapter.title}
                </h3>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={activeChapterIdx <= 0}
                  onClick={() => moveChapter(activeChapterIdx, -1)}
                  title="Đưa bộ ảnh này lên trước"
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  disabled={activeChapterIdx >= chapters.length - 1}
                  onClick={() => moveChapter(activeChapterIdx, 1)}
                  title="Đưa bộ ảnh này xuống sau"
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => deleteChapter(activeChapter.id)}
                  title="Xóa bộ ảnh này"
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Tên bộ ảnh / Folder ký ức
                </label>
                <input
                  type="text"
                  value={activeChapter.title}
                  onChange={(e) =>
                    updateChapter(activeChapter.id, (ch) => ({ ...ch, title: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-bold text-slate-900 focus:border-ueh focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Mốc thời gian của bộ ảnh
                </label>
                <input
                  type="text"
                  value={activeChapter.timeLabel}
                  onChange={(e) =>
                    updateChapter(activeChapter.id, (ch) => ({
                      ...ch,
                      timeLabel: e.target.value,
                    }))
                  }
                  placeholder="VD: 2008 • Năm nhất K33"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs font-bold text-ueh focus:border-ueh focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Quick Time Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-400">Chọn nhanh mốc:</span>
              {MEMORY_TIME_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    updateChapter(activeChapter.id, (ch) => ({ ...ch, timeLabel: preset }))
                  }
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition cursor-pointer ${
                    activeChapter.timeLabel === preset
                      ? "border-ueh bg-ueh text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:border-ueh/40 hover:text-ueh"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* HIDDEN INPUTS FOR BATCH & FOLDER UPLOAD */}
          <input
            ref={multiFilesInputRef}
            type="file"
            multiple
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void handleBatchFiles(e.target.files, activeChapter);
                e.target.value = "";
              }
            }}
          />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            // @ts-expect-error webkitdirectory is supported by Chromium/Edge/Safari/Firefox for 1-click folder upload
            webkitdirectory=""
            directory=""
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void handleBatchFiles(e.target.files, activeChapter);
                e.target.value = "";
              }
            }}
          />

          {/* DRAG & DROP + BATCH ACTION ZONE */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                void handleBatchFiles(e.dataTransfer.files, activeChapter);
              }
            }}
            className={`rounded-2xl border-2 border-dashed p-4 text-center transition ${
              dragOver
                ? "border-ueh bg-blue-50/70"
                : "border-slate-200 bg-slate-50/60 hover:border-slate-300"
            }`}
          >
            {uploadingState.active ? (
              <div className="space-y-2 py-2">
                <div className="flex items-center justify-center gap-2 text-xs font-black text-ueh">
                  <Loader2 size={16} className="animate-spin" />
                  <span>
                    Đang tải {uploadingState.done} / {uploadingState.total} tệp...
                  </span>
                </div>
                <div className="mx-auto h-2 w-full max-w-md overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-ueh transition-all duration-300"
                    style={{
                      width: `${Math.round((uploadingState.done / Math.max(1, uploadingState.total)) * 100)}%`,
                    }}
                  />
                </div>
                <p className="truncate text-[11px] text-slate-500">
                  {uploadingState.currentName}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-black text-slate-800">
                    Kéo thả hàng loạt ảnh/video vào đây hoặc bấm chọn cả thư mục “{activeChapter.title}”
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Ảnh được tự động tối ưu Full HD tải siêu nhanh · Video tự xếp xuống cuối bộ ảnh &amp; tự tắt nhạc nền khi phát.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => folderInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-ueh px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-ueh-light cursor-pointer"
                  >
                    <FolderUp size={14} /> Chọn cả Folder từ máy
                  </button>

                  <button
                    type="button"
                    onClick={() => multiFilesInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-ueh/40 bg-white px-3.5 py-2 text-xs font-bold text-ueh hover:bg-blue-50 cursor-pointer"
                  >
                    <Upload size={14} /> Chọn nhiều ảnh cùng lúc
                  </button>

                  <button
                    type="button"
                    onClick={() => addVideoAtEnd(activeChapter)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    <Film size={14} /> + Thêm Video cuối bộ
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenGalleryPicker((url, title) => {
                        const newImg: PolaroidFrame = {
                          id: uid("memimg"),
                          mediaType: "image",
                          mediaUrl: url,
                          milestone: activeChapter.timeLabel || activeChapter.title,
                          caption: title || "",
                          tiltDeg: activeChapter.items.length % 2 === 0 ? -2.2 : 2.2,
                        };
                        updateChapter(activeChapter.id, (ch) => {
                          const imgs = ch.items.filter((x) => x.mediaType !== "video");
                          const vids = ch.items.filter((x) => x.mediaType === "video");
                          return { ...ch, items: [...imgs, newImg, ...vids] };
                        });
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <ImageIcon size={14} /> Từ Thư viện web
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* MEDIA GRID TOOLBAR */}
          {activeChapter.items.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-xs font-bold text-slate-600">
                Danh sách trong bộ ({activeChapter.items.length} mục — chạy từ #1 đến #{activeChapter.items.length})
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {activeChapter.items.some((i) => i.mediaType === "video") && (
                  <button
                    type="button"
                    onClick={() => moveVideosToEnd(activeChapter.id)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Đẩy video xuống cuối
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!window.confirm(`Xóa tất cả ${activeChapter.items.length} ảnh/video trong "${activeChapter.title}"?`)) {
                      return;
                    }
                    updateChapter(activeChapter.id, (ch) => ({ ...ch, items: [] }));
                  }}
                  className="rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-100 cursor-pointer"
                >
                  Xóa hết bộ này
                </button>
              </div>
            </div>
          )}

          {/* VISUAL PHOTO/VIDEO GRID WITH QUICK CAPTIONS */}
          {activeChapter.items.length === 0 ? (
            <div className="rounded-xl border border-slate-100 bg-slate-50/40 py-8 text-center text-slate-400">
              <Camera size={28} className="mx-auto mb-1.5 opacity-60" />
              <p className="text-xs font-bold text-slate-600">
                Bộ ảnh “{activeChapter.title}” chưa có ảnh hoặc video nào
              </p>
              <p className="mt-0.5 text-[11px]">
                Bấm <strong>Chọn cả Folder từ máy</strong> hoặc kéo thả toàn bộ ảnh vào khung phía trên.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {activeChapter.items.map((item, idx) => {
                const isVideo = item.mediaType === "video";
                const previewUrl = localOverrides[`lecture:frame:${item.id}`] || item.mediaUrl;
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col overflow-hidden rounded-xl border transition ${
                      isVideo
                        ? "border-ueh/35 bg-blue-50/30 sm:col-span-2 lg:col-span-3"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    {/* Card top bar */}
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-2.5 py-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-black text-white">
                          #{idx + 1}
                        </span>
                        {isVideo ? (
                          <span className="inline-flex items-center gap-1 rounded bg-ueh px-1.5 py-0.5 text-[10px] font-bold text-white">
                            <Film size={10} /> Video · Tự tắt nhạc nền
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-ueh-orange">
                            <Camera size={10} /> Ảnh
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveItem(activeChapter.id, idx, -1)}
                          title="Chuyển lên trước"
                          className="rounded p-1 text-slate-500 hover:bg-white hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowLeft size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === activeChapter.items.length - 1}
                          onClick={() => moveItem(activeChapter.id, idx, 1)}
                          title="Chuyển ra sau"
                          className="rounded p-1 text-slate-500 hover:bg-white hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowRight size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateChapter(activeChapter.id, (ch) => ({
                              ...ch,
                              items: ch.items.filter((x) => x.id !== item.id),
                            }))
                          }
                          title="Xóa mục này"
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    {isVideo ? (
                      /* Video Card: Full-width compact layout with trim + media picker */
                      <div className="grid grid-cols-1 gap-3 p-3 md:grid-cols-12">
                        <div className="md:col-span-4">
                          <div className="aspect-video w-full overflow-hidden rounded-lg bg-slate-950">
                            {previewUrl ? (
                              <video src={previewUrl} muted controls className="h-full w-full object-contain" />
                            ) : (
                              <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-xs text-slate-400">
                                <Film size={22} />
                                <span>Chưa gắn video</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="space-y-2.5 md:col-span-8">
                          <MediaPickerField
                            label="Video kỷ niệm (MP4 / YouTube / Nạp trực tiếp từ máy tính — 0 giới hạn dung lượng)"
                            accept="video/*"
                            kind="video"
                            value={item.mediaUrl}
                            overrideKey={`lecture:frame:${item.id}`}
                            localOverrideUrl={localOverrides[`lecture:frame:${item.id}`]}
                            localFileName={localFileNames[`lecture:frame:${item.id}`]}
                            onChangeUrl={(url) =>
                              updateChapter(activeChapter.id, (ch) => ({
                                ...ch,
                                items: ch.items.map((x) =>
                                  x.id === item.id ? { ...x, mediaUrl: url, mediaType: "video" } : x
                                ),
                              }))
                            }
                            onSetLocalOverride={(k, blob, name) => onSetLocalOverride(k, blob, name)}
                            onClearLocalOverride={onClearLocalOverride}
                          />

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <input
                              type="text"
                              value={item.caption}
                              onChange={(e) =>
                                updateChapter(activeChapter.id, (ch) => ({
                                  ...ch,
                                  items: ch.items.map((x) =>
                                    x.id === item.id ? { ...x, caption: e.target.value } : x
                                  ),
                                }))
                              }
                              placeholder="Ghi chú hiển thị dưới video..."
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 sm:col-span-1"
                            />
                            <input
                              type="text"
                              defaultValue={formatSecToTime(item.videoStartSec)}
                              key={`vs-${item.id}-${item.videoStartSec ?? ""}`}
                              onBlur={(e) => {
                                const parsed = parseTimeToSec(e.target.value);
                                updateChapter(activeChapter.id, (ch) => ({
                                  ...ch,
                                  items: ch.items.map((x) =>
                                    x.id === item.id ? { ...x, videoStartSec: parsed } : x
                                  ),
                                }));
                              }}
                              placeholder="Từ giây (0:00)"
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800"
                            />
                            <input
                              type="text"
                              defaultValue={formatSecToTime(item.videoEndSec)}
                              key={`ve-${item.id}-${item.videoEndSec ?? ""}`}
                              onBlur={(e) => {
                                const parsed = parseTimeToSec(e.target.value);
                                updateChapter(activeChapter.id, (ch) => ({
                                  ...ch,
                                  items: ch.items.map((x) =>
                                    x.id === item.id ? { ...x, videoEndSec: parsed } : x
                                  ),
                                }));
                              }}
                              placeholder="Tới giây (trống = hết)"
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800"
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* Photo Card: Super clean thumbnail + instant caption input */
                      <div className="flex flex-1 flex-col">
                        <div className="aspect-[16/10] w-full overflow-hidden bg-slate-900">
                          {previewUrl ? (
                            <img
                              src={previewUrl}
                              alt={item.caption || activeChapter.title}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-slate-400">
                              <Camera size={22} />
                            </div>
                          )}
                        </div>
                        <div className="p-2">
                          <input
                            type="text"
                            value={item.caption}
                            onChange={(e) =>
                              updateChapter(activeChapter.id, (ch) => ({
                                ...ch,
                                items: ch.items.map((x) =>
                                  x.id === item.id ? { ...x, caption: e.target.value } : x
                                ),
                              }))
                            }
                            placeholder="Gắn ghi chú cho ảnh này (tùy chọn)..."
                            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-ueh focus:bg-white focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
