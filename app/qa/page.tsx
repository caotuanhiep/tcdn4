"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  EyeOff,
  Heart,
  HelpCircle,
  Loader2,
  Send,
  Sparkles,
  User,
} from "lucide-react";

const CLASS_OPTIONS = ["TC10", "TC11", "TC12", "Khách mời"] as const;

export default function LiveQaPage() {
  const [category, setCategory] = useState<"question" | "wish">("question");
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [senderName, setSenderName] = useState("");
  const [className, setClassName] = useState<string>("TC10");
  const [targetName, setTargetName] = useState("");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sentCount, setSentCount] = useState(0);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const trimmed = content.trim();
    if (trimmed.length < 2) {
      setError("Bạn nhập giúp ít nhất vài chữ cho câu hỏi hoặc lời chúc nhé!");
      return;
    }

    if (!isAnonymous && !senderName.trim()) {
      setError("Vui lòng nhập tên của bạn hoặc chuyển sang chế độ Gửi Ẩn danh.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/stage-qa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          isAnonymous,
          senderName: isAnonymous ? "" : senderName.trim(),
          className: isAnonymous ? "" : className,
          targetName: targetName.trim(),
          content: trimmed,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không gửi được lúc này, bạn thử lại nhé!");
      }

      setSentCount((c) => c + 1);
      setSubmitted(true);
      setContent("");
      setTargetName("");
    } catch (err: any) {
      setError(err?.message || "Lỗi kết nối mạng, vui lòng thử lại!");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-gradient-to-b from-[#061626] via-[#0A2239] to-[#05101B] px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-lg">
        {/* Header Badge */}
        <div className="mb-5 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/35 bg-amber-400/15 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
            <Sparkles size={13} className="text-amber-300" />
            <span>Giao lưu trực tiếp • 15 Năm TCDN4 K33</span>
          </div>
          <h1 className="mt-2.5 text-2xl font-black tracking-tight text-white sm:text-3xl">
            Gửi Câu Hỏi &amp; Lời Chúc Lên Sân Khấu
          </h1>
          <p className="mt-1.5 text-xs text-slate-300 sm:text-sm">
            Không cần đăng nhập — chọn gửi ẩn danh hoặc để tên, Ban tổ chức sẽ nhận được ngay lập tức!
          </p>
        </div>

        {/* Main Card */}
        <div className="overflow-hidden rounded-3xl border border-white/15 bg-white shadow-2xl">
          {submitted ? (
            <div className="space-y-4 px-6 py-10 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 shadow-inner">
                <CheckCircle2 size={36} />
              </div>
              <div>
                <h2 className="text-xl font-black text-slate-900">
                  Đã gửi lên màn hình sân khấu!
                </h2>
                <p className="mt-1.5 text-sm text-slate-600">
                  Ban tổ chức &amp; MC đã nhận được{" "}
                  {category === "question" ? "câu hỏi" : "lời chúc"} của bạn ngay tức thì. Cùng chờ lên sóng giao lưu nhé!
                </p>
              </div>

              <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-ueh px-5 py-3 text-sm font-black text-white shadow-md hover:bg-ueh-light transition cursor-pointer"
                >
                  <Send size={15} /> Gửi thêm câu hỏi / lời chúc khác
                </button>
                <Link
                  href="/"
                  className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-5 py-3 text-sm font-bold text-slate-700 hover:bg-slate-100 transition"
                >
                  Về trang chủ TCDN4
                </Link>
              </div>
              {sentCount > 1 && (
                <p className="text-xs font-semibold text-slate-400">
                  Bạn đã gửi {sentCount} nội dung giao lưu trong buổi tiệc hôm nay ✨
                </p>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
              {/* Loại nội dung: Câu hỏi vs Lời chúc */}
              <div>
                <label className="mb-1.5 block text-[11px] font-black uppercase tracking-wider text-slate-500">
                  1. Bạn muốn gửi gì?
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCategory("question")}
                    className={`flex items-center justify-center gap-2 rounded-2xl border py-2.5 px-3 text-xs font-extrabold transition cursor-pointer sm:text-sm ${
                      category === "question"
                        ? "border-ueh bg-ueh text-white shadow-sm"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <HelpCircle size={16} />
                    <span>Đặt câu hỏi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategory("wish")}
                    className={`flex items-center justify-center gap-2 rounded-2xl border py-2.5 px-3 text-xs font-extrabold transition cursor-pointer sm:text-sm ${
                      category === "wish"
                        ? "border-rose-500 bg-rose-500 text-white shadow-sm"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <Heart size={16} />
                    <span>Gửi lời chúc</span>
                  </button>
                </div>
              </div>

              {/* Chế độ hiển thị tên: Ẩn danh vs Để tên */}
              <div>
                <label className="mb-1.5 block text-[11px] font-black uppercase tracking-wider text-slate-500">
                  2. Danh tính người gửi
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAnonymous(true)}
                    className={`flex items-center justify-center gap-1.5 rounded-2xl border py-2.5 px-3 text-xs font-bold transition cursor-pointer ${
                      isAnonymous
                        ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <EyeOff size={15} />
                    <span>Gửi Ẩn danh</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAnonymous(false)}
                    className={`flex items-center justify-center gap-1.5 rounded-2xl border py-2.5 px-3 text-xs font-bold transition cursor-pointer ${
                      !isAnonymous
                        ? "border-ueh-orange bg-ueh-orange text-white shadow-xs"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <User size={15} />
                    <span>Để tên của tôi</span>
                  </button>
                </div>

                {!isAnonymous && (
                  <div className="mt-2.5 space-y-2 rounded-2xl border border-orange-200/80 bg-orange-50/40 p-3">
                    <input
                      type="text"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      maxLength={80}
                      placeholder="Nhập tên của bạn (VD: Minh Tuấn)..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-ueh focus:outline-none"
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-slate-500 mr-1">Lớp:</span>
                      {CLASS_OPTIONS.map((cls) => (
                        <button
                          key={cls}
                          type="button"
                          onClick={() => setClassName(cls)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                            className === cls
                              ? "bg-ueh text-white"
                              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          {cls}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Muốn hỏi / gửi tới ai (tùy chọn) */}
              <div>
                <label className="mb-1 block text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Gửi tới ai? <span className="font-medium normal-case text-slate-400">(không bắt buộc)</span>
                </label>
                <input
                  type="text"
                  value={targetName}
                  onChange={(e) => setTargetName(e.target.value)}
                  maxLength={80}
                  placeholder="VD: Cả lớp, Ban Liên Lạc, Team Độc Thân, hoặc tên 1 bạn..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-ueh focus:bg-white focus:outline-none"
                />
              </div>

              {/* Nội dung */}
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    3. {category === "question" ? "Nội dung câu hỏi" : "Lời chúc / tâm sự"} *
                  </label>
                  <span className="text-[11px] font-medium text-slate-400">
                    {content.length}/500
                  </span>
                </div>
                <textarea
                  rows={4}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  maxLength={500}
                  required
                  placeholder={
                    category === "question"
                      ? "VD: Hỏi thật bạn X hồi năm 2 có phải từng thích thầm ai trong TC11 không? 😂"
                      : "VD: Chúc đại gia đình TCDN4 mãi khỏe mạnh, thành công và giữ mãi tình bạn thanh xuân!"
                  }
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-ueh focus:bg-white focus:outline-none"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-ueh to-ueh-orange py-3.5 px-5 text-sm font-black text-white shadow-lg transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 size={17} className="animate-spin" />
                    <span>Đang gửi lên sân khấu...</span>
                  </>
                ) : (
                  <>
                    <Send size={16} />
                    <span>
                      Gửi {category === "question" ? "Câu Hỏi" : "Lời Chúc"} Lên Sân Khấu
                    </span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
