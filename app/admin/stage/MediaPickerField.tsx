"use client";

import { useRef, useState } from "react";
import { HardDrive, Loader2, Upload, X, CheckCircle2, Link2 } from "lucide-react";
import { authFetch } from "@/lib/api";
import { useToast } from "@/components/ToastProvider";

interface MediaPickerFieldProps {
  label: string;
  accept: string; // e.g., "image/*,video/*" or "audio/*" or "video/*"
  kind: "image" | "video" | "audio" | "media";
  value: string;
  overrideKey: string;
  localOverrideUrl?: string;
  localFileName?: string;
  placeholder?: string;
  onChangeUrl: (url: string, detectedMediaType?: "image" | "video") => void;
  onSetLocalOverride: (key: string, blobUrl: string, fileName: string, detectedMediaType?: "image" | "video") => void;
  onClearLocalOverride: (key: string) => void;
}

export default function MediaPickerField({
  label,
  accept,
  kind,
  value,
  overrideKey,
  localOverrideUrl,
  localFileName,
  placeholder = "Dán link URL (ảnh / MP4 / MP3 / YouTube) hoặc tải lên...",
  onChangeUrl,
  onSetLocalOverride,
  onClearLocalOverride,
}: MediaPickerFieldProps) {
  const toast = useToast();
  const cloudInputRef = useRef<HTMLInputElement | null>(null);
  const localInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleCloudUpload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("kind", kind);
      const res = await authFetch("/api/admin/stage/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        toast.error(data?.error || "Không tải tệp lên Cloud được");
        return;
      }
      const detected = file.type.startsWith("video/")
        ? "video"
        : file.type.startsWith("image/")
        ? "image"
        : undefined;
      onChangeUrl(data.url, detected);
      toast.success(`Đã tải lên Cloud kín: ${file.name}`);
    } catch {
      toast.error("Lỗi kết nối khi tải tệp lên Cloud");
    } finally {
      setUploading(false);
    }
  };

  const handleLocalPick = (file: File) => {
    const blobUrl = URL.createObjectURL(file);
    const detected = file.type.startsWith("video/")
      ? "video"
      : file.type.startsWith("image/")
      ? "image"
      : undefined;
    onSetLocalOverride(overrideKey, blobUrl, file.name, detected);
    toast.success(`Đã nạp file từ máy tính (phát 0 lag): ${file.name}`);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-bold text-slate-700">{label}</label>
        <div className="flex items-center gap-1.5">
          <input
            ref={cloudInputRef}
            type="file"
            accept={accept}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleCloudUpload(f);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => cloudInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-ueh hover:bg-slate-50 disabled:opacity-50"
          >
            {uploading ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
            <span>Upload Cloud kín</span>
          </button>

          <input
            ref={localInputRef}
            type="file"
            accept={accept}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleLocalPick(f);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => localInputRef.current?.click()}
            title="Chọn thẳng file từ ổ cứng máy tính — không giới hạn dung lượng, không cần mạng khi chiếu thật"
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100"
          >
            <HardDrive size={12} />
            <span>Nạp từ máy (0 lag)</span>
          </button>
        </div>
      </div>

      <div className="relative flex items-center">
        <Link2 size={14} className="pointer-events-none absolute left-3 text-slate-400" />
        <input
          type="text"
          value={value}
          onChange={(e) => onChangeUrl(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-ueh focus:outline-none"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChangeUrl("")}
            aria-label="Xóa đường dẫn"
            className="absolute right-2.5 text-slate-400 hover:text-rose-500"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {localOverrideUrl && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
          <span className="flex items-center gap-1.5 truncate">
            <CheckCircle2 size={13} className="shrink-0 text-emerald-600" />
            <span className="truncate">
              Đang ưu tiên file máy tính: <strong>{localFileName || "Local File"}</strong>
            </span>
          </span>
          <button
            type="button"
            onClick={() => onClearLocalOverride(overrideKey)}
            className="shrink-0 rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-bold text-rose-600 hover:bg-white"
          >
            Gỡ file máy
          </button>
        </div>
      )}
    </div>
  );
}
