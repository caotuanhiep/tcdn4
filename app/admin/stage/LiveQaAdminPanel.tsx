"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  EyeOff,
  Heart,
  HelpCircle,
  QrCode,
  RefreshCw,
  Trash2,
  User,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import type { StageQaItem } from "@/app/api/stage-qa/route";

interface LiveQaAdminPanelProps {
  customBaseUrl?: string;
  onChangeCustomBaseUrl: (val: string) => void;
  onItemsCountChange?: (count: number) => void;
}

export default function LiveQaAdminPanel({
  customBaseUrl = "",
  onChangeCustomBaseUrl,
  onItemsCountChange,
}: LiveQaAdminPanelProps) {
  const toast = useToast();
  const [items, setItems] = useState<StageQaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [qaUrl, setQaUrl] = useState("https://tcdn4.top/qa");

  useEffect(() => {
    const clean = customBaseUrl.trim().replace(/\/+$/, "");
    let base = clean;
    if (!base && typeof window !== "undefined") {
      const origin = window.location.origin;
      base =
        origin.includes("localhost") || origin.includes("127.0.0.1")
          ? "https://tcdn4.top"
          : origin;
    }
    const targetUrl = `${base || "https://tcdn4.top"}/qa`;
    setQaUrl(targetUrl);

    let cancelled = false;
    QRCode.toDataURL(targetUrl, {
      width: 260,
      margin: 2,
      color: { dark: "#003B5C", light: "#FFFFFF" },
    })
      .then((u) => {
        if (!cancelled) setQrDataUrl(u);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [customBaseUrl]);

  const loadQa = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch(`/api/stage-qa?t=${Date.now()}`, { cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.success && Array.isArray(data.items)) {
          setItems(data.items);
          onItemsCountChange?.(data.items.length);
        }
      } catch {
        // ignore
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [onItemsCountChange]
  );

  useEffect(() => {
    void loadQa(false);
    const t = setInterval(() => void loadQa(true), 4000);
    return () => clearInterval(t);
  }, [loadQa]);

  const toggleAnswered = async (item: StageQaItem) => {
    const nextVal = !item.answered;
    setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, answered: nextVal } : x)));
    try {
      await authFetch("/api/stage-qa", {
        method: "PATCH",
        body: JSON.stringify({ id: item.id, answered: nextVal }),
      });
    } catch {
      toast.error("Không cập nhật được trạng thái câu hỏi");
    }
  };

  const deleteOne = async (id: string) => {
    const prevSnapshot = items;
    const nextList = items.filter((x) => x.id !== id);
    setItems(nextList);
    onItemsCountChange?.(nextList.length);
    try {
      const res = await authFetch(`/api/stage-qa?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setItems(prevSnapshot);
        onItemsCountChange?.(prevSnapshot.length);
        toast.error(data?.error || "Không xóa được câu hỏi");
        return;
      }
      toast.success("Đã xóa câu hỏi!");
    } catch {
      setItems(prevSnapshot);
      onItemsCountChange?.(prevSnapshot.length);
      toast.error("Không xóa được câu hỏi");
    }
  };

  const clearAll = async () => {
    if (!window.confirm(`Xóa sạch toàn bộ ${items.length} câu hỏi & lời chúc hiện có?`)) return;
    try {
      const res = await authFetch("/api/stage-qa?all=true", { method: "DELETE" });
      if (res.ok) {
        setItems([]);
        onItemsCountChange?.(0);
        toast.success("Đã dọn sạch hộp thư câu hỏi giao lưu!");
      }
    } catch {
      toast.error("Lỗi khi xóa danh sách câu hỏi");
    }
  };

  return (
    <div className="space-y-4">
      {/* QR Code Preview + Link Box */}
      <div className="flex flex-col items-start gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-2xs">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="QR Hỏi Đáp" className="h-32 w-32" />
          ) : (
            <div className="flex h-32 w-32 items-center justify-center text-slate-300">
              <QrCode size={40} />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2.5">
          <div>
            <p className="text-xs font-black text-slate-900">
              Mã QR Gửi Câu Hỏi &amp; Lời Chúc (Không cần đăng nhập)
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Khi bấm <strong>Trình chiếu</strong>, mã QR cỡ lớn sẽ hiện bên trái màn hình TV. Khách quét điện thoại là gửi thẳng câu hỏi/lời chúc (ẩn danh hoặc để tên) hiện ngay bên phải!
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-lg bg-slate-100 px-2.5 py-1.5 font-mono text-xs font-bold text-ueh">
              {qaUrl}
            </code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(qaUrl);
                toast.success("Đã sao chép đường link gửi câu hỏi!");
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Copy size={12} /> Copy link
            </button>
            <a
              href="/qa"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-ueh px-3 py-1.5 text-xs font-bold text-white hover:bg-ueh-light"
            >
              <ExternalLink size={12} /> Mở thử form /qa
            </a>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-500">
              Tên miền QR tùy chỉnh (để trống tự dùng https://tcdn4.top)
            </label>
            <input
              type="text"
              value={customBaseUrl}
              onChange={(e) => onChangeCustomBaseUrl(e.target.value)}
              placeholder="https://tcdn4.top"
              className="w-full max-w-sm rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 focus:border-ueh focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Live Inbox for Organizers */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">
              Hộp thư Câu hỏi &amp; Lời chúc đã nhận ({items.length})
            </h4>
            <p className="text-[11px] text-slate-500">
              Tự động cập nhật mỗi 4 giây — BTC có thể duyệt, đánh dấu đã trả lời hoặc xóa câu test.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadQa(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw size={12} className={loading ? "animate-spin" : ""} /> Làm mới
            </button>
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => void clearAll()}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-100 cursor-pointer"
              >
                <Trash2 size={12} /> Xóa hết
              </button>
            )}
          </div>
        </div>

        {items.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            Chưa có câu hỏi hoặc lời chúc nào. Bấm <strong>Mở thử form /qa</strong> phía trên để gửi thử 1 câu nhé!
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {items.map((item) => (
              <div
                key={item.id}
                className={`flex flex-col justify-between gap-2 rounded-xl border p-3 ${
                  item.answered ? "border-slate-100 bg-slate-50/70 opacity-70" : "border-slate-200 bg-white"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        item.category === "question"
                          ? "bg-blue-50 text-ueh"
                          : "bg-rose-50 text-rose-600"
                      }`}
                    >
                      {item.category === "question" ? (
                        <>
                          <HelpCircle size={10} /> Câu hỏi
                        </>
                      ) : (
                        <>
                          <Heart size={10} /> Lời chúc
                        </>
                      )}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void toggleAnswered(item)}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                          item.answered
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
                        }`}
                      >
                        <CheckCircle2 size={10} />
                        {item.answered ? "Đã đọc" : "Đánh dấu xong"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteOne(item.id)}
                        title="Xóa câu hỏi không phù hợp"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 size={10} /> Xóa
                      </button>
                    </div>
                  </div>

                  <p className="mt-1.5 text-xs font-bold leading-relaxed text-slate-800">
                    “{item.content}”
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                    {item.isAnonymous ? <EyeOff size={11} /> : <User size={11} />}
                    {item.senderName}
                    {item.className ? ` (${item.className})` : ""}
                  </span>
                  {item.targetName && (
                    <span className="text-[10px] font-semibold text-ueh">
                      → {item.targetName}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
