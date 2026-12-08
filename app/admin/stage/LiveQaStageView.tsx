"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Heart,
  HelpCircle,
  MessageSquare,
  QrCode,
  RefreshCw,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import type { StageConfig } from "@/lib/stage";
import type { StageQaItem } from "@/app/api/stage-qa/route";
import { stageSfx } from "@/lib/stage-audio";

interface LiveQaStageViewProps {
  liveQa: StageConfig["liveQa"];
  onCelebrate: () => void;
}

function formatShortTime(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

export default function LiveQaStageView({ liveQa, onCelebrate }: LiveQaStageViewProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [qaUrl, setQaUrl] = useState<string>("https://tcdn4.top/qa");
  const [items, setItems] = useState<StageQaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "question" | "wish" | "unanswered">("all");
  const [spotlightId, setSpotlightId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [lastCount, setLastCount] = useState<number>(0);

  // Build crisp local QR code (works 100% offline/instant without external QR APIs)
  useEffect(() => {
    const customBase = (liveQa.customBaseUrl || "").trim().replace(/\/+$/, "");
    let resolvedBase = customBase;
    if (!resolvedBase && typeof window !== "undefined") {
      const origin = window.location.origin;
      resolvedBase =
        origin.includes("localhost") || origin.includes("127.0.0.1")
          ? "https://tcdn4.top"
          : origin;
    }
    const targetUrl = `${resolvedBase || "https://tcdn4.top"}/qa`;
    setQaUrl(targetUrl);

    let cancelled = false;
    QRCode.toDataURL(targetUrl, {
      width: 420,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: "#003B5C",
        light: "#FFFFFF",
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [liveQa.customBaseUrl]);

  const fetchQa = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/stage-qa?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && Array.isArray(data.items)) {
        setItems((prev) => {
          if (prev.length > 0 && data.items.length > prev.length) {
            setLastCount(data.items.length);
          }
          return data.items;
        });
      }
    } catch {
      // ignore transient network glitches
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  // Poll every 3 seconds so new phone submissions pop onto the TV immediately
  useEffect(() => {
    void fetchQa(false);
    const timer = setInterval(() => {
      void fetchQa(true);
    }, 3000);
    return () => clearInterval(timer);
  }, [fetchQa]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filter === "question") return item.category === "question";
      if (filter === "wish") return item.category === "wish";
      if (filter === "unanswered") return !item.answered;
      return true;
    });
  }, [items, filter]);

  const spotlightIndex = useMemo(() => {
    if (!spotlightId) return -1;
    return filteredItems.findIndex((i) => i.id === spotlightId);
  }, [filteredItems, spotlightId]);

  const spotlightItem = spotlightIndex >= 0 ? filteredItems[spotlightIndex] : null;

  const toggleAnswered = async (item: StageQaItem) => {
    const nextVal = !item.answered;
    setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, answered: nextVal } : x)));
    try {
      await authFetch("/api/stage-qa", {
        method: "PATCH",
        body: JSON.stringify({ id: item.id, answered: nextVal }),
      });
    } catch {
      // ignore
    }
  };

  const deleteItem = async (item: StageQaItem) => {
    if (deletingId) return;
    const prevSnapshot = items;
    setDeletingId(item.id);
    setItems((prev) => prev.filter((x) => x.id !== item.id));
    if (spotlightId === item.id) {
      setSpotlightId(null);
    }
    try {
      const res = await authFetch(`/api/stage-qa?id=${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setItems(prevSnapshot);
      }
    } catch {
      setItems(prevSnapshot);
    } finally {
      setDeletingId(null);
    }
  };

  const unansweredCount = items.filter((i) => !i.answered).length;

  return (
    <div className="mx-auto grid min-h-0 w-full max-w-6xl flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
      {/* LEFT COLUMN: Crisp Scannable QR Card */}
      <div className="flex flex-col items-center justify-center rounded-3xl border border-white/15 bg-white/8 p-5 text-center shadow-2xl backdrop-blur-md lg:col-span-4">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-emerald-200 ring-1 ring-emerald-300/35">
          <QrCode size={13} /> Quét QR • Không cần đăng nhập
        </div>

        <div className="mt-3.5 overflow-hidden rounded-2xl bg-white p-3 shadow-xl ring-4 ring-amber-300/40">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Mã QR Gửi Câu Hỏi & Lời Chúc TCDN4"
              className="h-48 w-48 sm:h-56 sm:w-56"
            />
          ) : (
            <div className="flex h-48 w-48 items-center justify-center text-slate-400 sm:h-56 sm:w-56">
              <QrCode size={48} />
            </div>
          )}
        </div>

        <p className="mt-3 rounded-xl bg-slate-950/60 px-3.5 py-1.5 font-mono text-xs font-extrabold text-amber-300 ring-1 ring-white/15">
          {qaUrl.replace(/^https?:\/\//, "")}
        </p>

        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          Mở camera điện thoại hoặc Zalo quét mã để gửi <strong>câu hỏi ẩn danh</strong> hoặc{" "}
          <strong>lời chúc</strong> — hiện ngay lập tức!
        </p>

        <div className="mt-3.5 flex items-center gap-2 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-white">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            Live: {items.length} gửi về
          </span>
          {unansweredCount > 0 && (
            <span className="rounded-full bg-amber-400/20 px-2.5 py-1 text-amber-200">
              {unansweredCount} chờ đọc
            </span>
          )}
        </div>
      </div>

      {/* RIGHT COLUMN: Live Question Stream OR Giant Spotlight View */}
      <div className="flex min-h-0 flex-col rounded-3xl border border-white/15 bg-white/6 p-4 backdrop-blur-md lg:col-span-8">
        {/* Filter & Refresh Header */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: `Tất cả (${items.length})` },
                {
                  id: "question",
                  label: `❓ Câu hỏi (${items.filter((i) => i.category === "question").length})`,
                },
                {
                  id: "wish",
                  label: `💌 Lời chúc (${items.filter((i) => i.category === "wish").length})`,
                },
                { id: "unanswered", label: `Chưa đọc (${unansweredCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilter(tab.id);
                  setSpotlightId(null);
                }}
                className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                  filter === tab.id
                    ? "bg-white text-slate-950 shadow-xs"
                    : "bg-white/10 text-slate-300 hover:bg-white/20 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void fetchQa(false)}
            className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-slate-200 hover:bg-white/20 cursor-pointer"
          >
            <RefreshCw size={12} className={loading ? "animate-spin" : ""} /> Làm mới
          </button>
        </div>

        {/* Content Area */}
        {spotlightItem ? (
          /* GIANT SPOTLIGHT CARD FOR WHOLE ROOM TO READ */
          <div className="flex flex-1 flex-col justify-between rounded-2xl border border-amber-300/40 bg-gradient-to-br from-slate-900/90 via-[#0C253D]/90 to-slate-950/90 p-6 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-black ${
                    spotlightItem.category === "question"
                      ? "bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/40"
                      : "bg-rose-500/25 text-rose-200 ring-1 ring-rose-400/40"
                  }`}
                >
                  {spotlightItem.category === "question" ? (
                    <>
                      <HelpCircle size={13} /> CÂU HỎI GIAO LƯU
                    </>
                  ) : (
                    <>
                      <Heart size={13} /> LỜI CHÚC K33
                    </>
                  )}
                </span>

                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-xs font-bold text-amber-200">
                  {spotlightItem.isAnonymous ? <EyeOff size={12} /> : <User size={12} />}
                  {spotlightItem.senderName}
                  {spotlightItem.className ? ` • ${spotlightItem.className}` : ""}
                </span>

                {spotlightItem.targetName && (
                  <span className="rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold text-amber-200">
                    Gửi tới: {spotlightItem.targetName}
                  </span>
                )}
              </div>

              <span className="text-xs font-semibold text-slate-400">
                #{spotlightIndex + 1} / {filteredItems.length}
              </span>
            </div>

            <div className="my-auto py-6 text-center">
              <p className="text-xl font-black leading-relaxed text-white sm:text-2xl md:text-3xl">
                “{spotlightItem.content}”
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={spotlightIndex <= 0}
                  onClick={() => {
                    const prev = filteredItems[spotlightIndex - 1];
                    if (prev) setSpotlightId(prev.id);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-white/12 px-3.5 py-1.5 text-xs font-bold hover:bg-white/20 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft size={14} /> Câu trước
                </button>
                <button
                  type="button"
                  disabled={spotlightIndex >= filteredItems.length - 1}
                  onClick={() => {
                    const next = filteredItems[spotlightIndex + 1];
                    if (next) setSpotlightId(next.id);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-white/12 px-3.5 py-1.5 text-xs font-bold hover:bg-white/20 disabled:opacity-35 cursor-pointer"
                >
                  Câu tiếp <ChevronRight size={14} />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void toggleAnswered(spotlightItem)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-black transition cursor-pointer ${
                    spotlightItem.answered
                      ? "bg-emerald-500 text-slate-950"
                      : "bg-white/15 text-emerald-200 hover:bg-emerald-500/30"
                  }`}
                >
                  <CheckCircle2 size={14} />
                  {spotlightItem.answered ? "Đã trả lời ✓" : "Đánh dấu đã đọc"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stageSfx.play("applause");
                    onCelebrate();
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-ueh-orange px-3.5 py-1.5 text-xs font-black text-white hover:brightness-110 cursor-pointer"
                >
                  <Sparkles size={13} /> Pháo hoa
                </button>
                <button
                  type="button"
                  disabled={deletingId === spotlightItem.id}
                  onClick={() => void deleteItem(spotlightItem)}
                  title="Xóa câu hỏi không phù hợp"
                  className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-200 ring-1 ring-rose-400/35 hover:bg-rose-500 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 size={13} /> Xóa
                </button>
                <button
                  type="button"
                  onClick={() => setSpotlightId(null)}
                  className="rounded-full bg-white px-4 py-1.5 text-xs font-black text-slate-950 hover:bg-slate-100 cursor-pointer"
                >
                  Xem danh sách
                </button>
              </div>
            </div>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-8 text-center text-slate-300">
            <MessageSquare size={44} className="mb-3 text-amber-300/60" />
            <p className="text-lg font-black text-white">
              {items.length === 0
                ? "Đang chờ câu hỏi & lời chúc đầu tiên..."
                : "Không có mục nào ở bộ lọc này"}
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-300">
              Cả lớp quét mã QR bên trái là câu hỏi sẽ tự động hiện lên đây sau 2–3 giây!
            </p>
          </div>
        ) : (
          <div className="grid max-h-[50dvh] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => setSpotlightId(item.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSpotlightId(item.id);
                  }
                }}
                className={`group flex flex-col justify-between rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                  item.answered
                    ? "border-white/10 bg-white/4 opacity-65 hover:opacity-100"
                    : "border-white/15 bg-white/10 hover:-translate-y-0.5 hover:border-amber-300/70 hover:bg-white/14"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${
                        item.category === "question"
                          ? "bg-sky-500/25 text-sky-200"
                          : "bg-rose-500/25 text-rose-200"
                      }`}
                    >
                      {item.category === "question" ? "❓ Câu hỏi" : "💌 Lời chúc"}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-semibold text-slate-400">
                        {item.answered ? "✓ Đã đọc" : formatShortTime(item.createdAt)}
                      </span>
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        title="Xóa câu hỏi không phù hợp"
                        aria-label="Xóa câu hỏi không phù hợp"
                        onClick={(e) => {
                          e.stopPropagation();
                          void deleteItem(item);
                        }}
                        className="rounded-lg p-1 text-slate-400 opacity-75 transition hover:bg-rose-500 hover:text-white group-hover:opacity-100 disabled:opacity-35 cursor-pointer"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>

                  <p className="mt-2 line-clamp-3 text-sm font-bold leading-snug text-white">
                    “{item.content}”
                  </p>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-white/10 pt-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-200">
                    {item.isAnonymous ? <EyeOff size={11} /> : <User size={11} />}
                    {item.senderName}
                    {item.className ? ` (${item.className})` : ""}
                  </span>
                  {item.targetName && (
                    <span className="truncate text-[10px] text-slate-300">
                      → {item.targetName}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {lastCount > 0 && <span className="sr-only">Đã nhận {lastCount} câu hỏi</span>}
      </div>
    </div>
  );
}
