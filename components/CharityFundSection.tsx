"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Feather,
  Heart,
  Lock,
  QrCode,
  Quote,
  Share2,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { DATA_UPDATED_EVENT } from "@/lib/api";
import {
  CHARITY_FUND_CACHE_KEY,
  CHARITY_FUND_UPDATED_EVENT,
  DEFAULT_CHARITY_PHOTOS,
  type CharityPhotoItem,
  type PublicCharityFundData,
  buildCharityVietQrUrl,
} from "@/lib/charity-fund";

const QUICK_AMOUNTS = [
  { label: "Tùy tâm", value: 0 },
  { label: "200K", value: 200000 },
  { label: "500K", value: 500000 },
  { label: "1 Triệu", value: 1000000 },
  { label: "2 Triệu", value: 2000000 },
  { label: "5 Triệu", value: 5000000 },
];

export default function CharityFundSection({
  standalone = false,
}: {
  standalone?: boolean;
}) {
  const [fund, setFund] = useState<PublicCharityFundData | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [selectedAmount, setSelectedAmount] = useState<number>(0);
  const [customAmountInput, setCustomAmountInput] = useState<string>("");
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<CharityPhotoItem | null>(null);
  const [letterExpanded, setLetterExpanded] = useState(false);

  useEffect(() => {
    if (!lightboxPhoto) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxPhoto(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [lightboxPhoto]);

  const loadFund = useCallback(async (bustCache = false) => {
    try {
      const res = await fetch(
        bustCache ? `/api/charity-fund?t=${Date.now()}` : "/api/charity-fund",
        bustCache ? { cache: "no-store" } : undefined
      );
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && data.fund) {
        setFund(data.fund);
        try {
          localStorage.setItem(CHARITY_FUND_CACHE_KEY, JSON.stringify(data.fund));
        } catch {}
      }
    } catch {
      // keep cached
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CHARITY_FUND_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw);
        if (cached?.config?.id) {
          setFund(cached);
          setLoaded(true);
        }
      }
    } catch {}

    void loadFund(false);

    const onRefresh = () => void loadFund(true);
    window.addEventListener(CHARITY_FUND_UPDATED_EVENT, onRefresh);
    window.addEventListener(DATA_UPDATED_EVENT, onRefresh);
    return () => {
      window.removeEventListener(CHARITY_FUND_UPDATED_EVENT, onRefresh);
      window.removeEventListener(DATA_UPDATED_EVENT, onRefresh);
    };
  }, [loadFund]);

  const copyText = (key: string, text: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedField(key);
    setTimeout(() => setCopiedField((prev) => (prev === key ? null : prev)), 2200);
  };

  if (!loaded && !fund) {
    if (!standalone) return null;
    return (
      <div className="mx-auto max-w-6xl px-4 py-16">
        <div className="h-96 rounded-3xl bg-rose-50/50 animate-pulse" />
      </div>
    );
  }

  if (!fund) return null;

  // Nếu ở trang chủ mà Admin tắt hiển thị trang chủ hoặc tạm dừng -> ẩn gọn
  if (!standalone && (!fund.config.showOnHome || fund.config.status === "paused")) {
    return null;
  }

  const { config, stats, bank } = fund;
  const photos: CharityPhotoItem[] =
    Array.isArray(config.galleryPhotos) && config.galleryPhotos.length > 0
      ? config.galleryPhotos
      : DEFAULT_CHARITY_PHOTOS;
  const isClosed = config.status === "closed" || stats.isExpired;
  const activeAmount =
    selectedAmount > 0
      ? selectedAmount
      : Math.max(0, Number(customAmountInput.replace(/[^0-9]/g, "")) || 0);

  const qrUrl = buildCharityVietQrUrl({
    bankCode: bank.bankCode,
    accountNumber: bank.accountNumber,
    accountName: bank.accountName,
    amount: activeAmount > 0 ? activeAmount : undefined,
    addInfo: config.syntaxHint || "UNG HO SON",
  });

  const progressPct =
    config.targetAmount > 0
      ? Math.min(100, Math.round((stats.totalAmount / config.targetAmount) * 100))
      : null;

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/dong-hanh-cung-son`
      : "https://tcdn4.top/dong-hanh-cung-son";

  return (
    <section
      id="dong-hanh-cung-son"
      className={`scroll-mt-16 relative overflow-hidden ${
        standalone
          ? "bg-gradient-to-b from-[#FFF7F5] via-white to-[#F8FAFC] py-8 sm:py-12"
          : "bg-gradient-to-b from-[#FFF7F5] via-[#FFFDFB] to-white py-12 sm:py-16 border-y border-rose-100/80"
      }`}
    >
      {/* Subtle warm radial accents */}
      <div
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-72 w-[780px] rounded-full bg-gradient-to-r from-rose-200/30 via-amber-200/25 to-orange-200/30 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        {standalone && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:border-ueh hover:text-ueh transition-colors shadow-2xs"
            >
              <ArrowLeft size={14} />
              <span>Về Trang chủ TCDN4 Alumni Hub</span>
            </Link>

            <button
              type="button"
              onClick={() => copyText("share", shareUrl)}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
            >
              {copiedField === "share" ? <Check size={13} /> : <Share2 size={13} />}
              <span>{copiedField === "share" ? "Đã sao chép link chia sẻ!" : "Sao chép link kêu gọi"}</span>
            </button>
          </div>
        )}

        {/* Header trang trọng */}
        <div className="text-center max-w-3xl mx-auto mb-8 sm:mb-10">
          <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-rose-200/90 bg-white px-4 py-1.5 text-xs font-extrabold text-rose-700 shadow-2xs mb-3">
            <Heart size={13} className="fill-rose-500 text-rose-500" />
            <span>{config.badgeText}</span>
            <span className="text-rose-300">•</span>
            <span className="text-amber-700">
              {isClosed ? `Đã đóng quỹ (${config.deadlineDisplay})` : `Đóng quỹ ngày ${config.deadlineDisplay}`}
            </span>
          </div>

          <h2 className="text-2xl sm:text-4xl md:text-5xl font-black tracking-tight text-slate-900 leading-tight">
            {config.title}
          </h2>
          <p className="mt-2.5 text-sm sm:text-base font-semibold text-rose-700">
            Chung tay hỗ trợ bạn {config.recipientName} ({config.recipientClass}) vượt qua bệnh Ung thư Trung Thất
          </p>
        </div>

        {/* Layout 2 cột cân đối chiều cao: Trái (2 Ảnh + Thư ngỏ viết tay) — Phải (Thống kê quỹ + VietQR) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-7 items-stretch">
          {/* CỘT TRÁI (7/12): 2 Ảnh kỷ niệm của Sơn + Thư Ngỏ viết tay (tự kéo đều đáy với cột phải) */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            {/* Bộ 2 ảnh của Sơn được cắt tỉa gọn gàng tỉ lệ 4:3 */}
            {photos.length > 0 && (
              <div className="rounded-3xl border border-rose-200/80 bg-white p-2.5 sm:p-3 shadow-sm shrink-0">
                <div
                  className={`grid gap-2.5 sm:gap-3 ${
                    photos.length === 1 ? "grid-cols-1" : "grid-cols-2"
                  }`}
                >
                  {photos.map((photo, idx) => (
                    <figure
                      key={photo.url || idx}
                      className="group overflow-hidden rounded-2xl border border-slate-100 bg-slate-50/70"
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxPhoto(photo)}
                        className="relative block aspect-[4/3] w-full overflow-hidden bg-slate-900 cursor-zoom-in focus-visible:outline-2 focus-visible:outline-rose-500"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo.url}
                          alt={photo.caption || `Hình ảnh bạn ${config.recipientName} (${config.recipientClass})`}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-103"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-slate-950/50 via-slate-950/10 to-transparent" />
                      </button>
                      {photo.caption && (
                        <figcaption className="px-2 sm:px-3 py-1.5 sm:py-2 text-[10.5px] sm:text-xs font-semibold text-slate-600 text-center leading-snug">
                          {photo.caption}
                        </figcaption>
                      )}
                    </figure>
                  ))}
                </div>
              </div>
            )}

            {/* Ảnh Banner tùy chỉnh thêm (nếu Admin tải thêm trong mục Quản trị) */}
            {config.bannerUrl && (
              <div className="overflow-hidden rounded-3xl border border-rose-200/80 bg-slate-900 shadow-md shrink-0">
                <div className="relative aspect-[3/2] w-full">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={config.bannerUrl}
                    alt={`${config.title} - ${config.recipientName} (${config.recipientClass})`}
                    className="h-full w-full object-cover object-center"
                  />
                </div>
              </div>
            )}

            {/* THƯ NGỎ VIẾT TAY (Trên Mobile tự thu gọn kèm nút Xem thêm; Desktop kéo đều chiều cao với cột phải) */}
            <article className="relative flex flex-1 flex-col justify-between overflow-hidden rounded-3xl border border-amber-200/90 bg-gradient-to-b from-[#FFFDF7] via-[#FFFCF5] to-white p-5 sm:p-7 shadow-sm">
              {/* Viền giấy thư nhẹ phía trên */}
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-rose-400 via-amber-400 to-orange-400"
                aria-hidden="true"
              />

              <div>
                {/* Tiêu đề Thư Ngỏ viết tay */}
                <div className="flex items-start gap-3 pb-3.5 mb-4 border-b border-amber-200/70">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-100/90 text-rose-600 shadow-2xs">
                    <Feather size={18} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-script text-2xl sm:text-3xl font-bold text-rose-800 leading-snug">
                      Thư ngỏ — Gửi đại gia đình TCDN4
                    </h3>
                    <p className="text-[11px] sm:text-xs font-semibold text-slate-500 mt-0.5">
                      Hoàn cảnh bạn {config.recipientName} ({config.recipientClass}) • Cựu Trưởng phòng Thẩm định ACB
                    </p>
                  </div>
                </div>

                {/* Trích dẫn mở đầu ấm áp */}
                {config.calloutQuote && (
                  <blockquote className="mb-4 rounded-2xl border border-amber-200/80 bg-amber-50/60 px-4 py-3">
                    <div className="flex items-start gap-2.5">
                      <Quote size={17} className="shrink-0 text-rose-500 rotate-180 mt-1 opacity-80" />
                      <p className="font-handwriting text-[17px] sm:text-[19px] text-rose-900 leading-relaxed">
                        “{config.calloutQuote}”
                      </p>
                    </div>
                  </blockquote>
                )}

                {/* Nội dung Thư Ngỏ dùng font viết tay Patrick Hand (Mobile thu gọn mượt có nút Xem thêm) */}
                <div className="relative">
                  <div className="font-handwriting text-[17px] sm:text-[18.5px] text-slate-800 leading-[1.68] tracking-[0.01em] space-y-3">
                    {config.storyParagraphs.map((para, idx) => {
                      const hiddenOnMobile = !letterExpanded && idx >= 1;
                      return (
                        <p
                          key={idx}
                          className={hiddenOnMobile ? "hidden sm:block" : "block"}
                        >
                          {para}
                        </p>
                      );
                    })}
                  </div>

                  {/* Hiệu ứng mờ nhẹ ở đáy đoạn 1 trên Mobile khi chưa mở rộng */}
                  {!letterExpanded && config.storyParagraphs.length > 1 && (
                    <div
                      className="pointer-events-none sm:hidden absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#FFFCF5] via-[#FFFCF5]/70 to-transparent"
                      aria-hidden="true"
                    />
                  )}
                </div>
              </div>

              <div>
                {/* Chữ ký cuối thư (hiện trên Desktop hoặc khi đã bấm Xem thêm trên Mobile) */}
                <div
                  className={`mt-5 pt-3.5 border-t border-dashed border-amber-200/80 text-right ${
                    !letterExpanded && config.storyParagraphs.length > 1 ? "hidden sm:block" : "block"
                  }`}
                >
                  <p className="font-script text-xl sm:text-2xl font-bold text-ueh">
                    Thân ái, Ban Liên Lạc TCDN4 – K33 UEH
                  </p>
                </div>

                {/* Nút Xem thêm / Thu gọn chỉ hiện trên Mobile */}
                {config.storyParagraphs.length > 1 && (
                  <div className="mt-3 flex justify-center sm:hidden">
                    <button
                      type="button"
                      onClick={() => setLetterExpanded((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50/90 px-4 py-1.5 text-xs font-extrabold text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                    >
                      <span>
                        {letterExpanded ? "Thu gọn thư ngỏ" : "Xem thêm thư ngỏ"}
                      </span>
                      {letterExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                  </div>
                )}
              </div>
            </article>
          </div>

          {/* CỘT PHẢI (5/12): TỔNG HỢP THỐNG KÊ QUỸ + CỔNG CHUYỂN KHOẢN VIETQR TPBANK (Cân bằng chiều cao với cột trái) */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            {/* 1. Thẻ Tổng Hợp Thống Kê Quỹ Realtime (Nằm ngay trên mã QR cho 2 cột cân đối) */}
            <div className="shrink-0 rounded-3xl border border-ueh/20 bg-gradient-to-br from-[#06273E] via-[#0B3958] to-[#1A2942] p-5 text-white shadow-xl shadow-slate-900/10">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 border border-white/15 px-2.5 py-1 text-[10.5px] font-bold text-amber-300">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Realtime TPBank • SePay</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-100/90">
                  <CalendarClock size={13} className="text-amber-300" />
                  <span>
                    {isClosed
                      ? `Đã đóng ${config.deadlineDisplay}`
                      : `Còn ${stats.daysRemaining} ngày (${config.deadlineDisplay})`}
                  </span>
                </span>
              </div>

              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-blue-200/80">
                    Tổng quỹ TCDN4 đã chung tay
                  </p>
                  <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
                    <span className="text-3xl sm:text-4xl font-black tracking-tight text-amber-300 tabular-nums">
                      {stats.totalAmount.toLocaleString("vi-VN")}
                    </span>
                    <span className="text-sm font-extrabold text-white/90">VNĐ</span>
                  </div>
                </div>

                <div className="shrink-0 rounded-2xl bg-white/10 border border-white/15 px-3.5 py-2 text-right">
                  <div className="flex items-center justify-end gap-1 text-[10.5px] font-bold text-blue-100/80">
                    <Users size={12} className="text-amber-300" />
                    <span>Lượt góp</span>
                  </div>
                  <div className="text-xl font-black text-white tabular-nums leading-tight mt-0.5">
                    {stats.donationCount} <span className="text-[11px] font-semibold text-blue-200">tấm lòng</span>
                  </div>
                </div>
              </div>

              {progressPct !== null && (
                <div className="mt-3.5">
                  <div className="flex justify-between text-[11px] font-bold text-blue-100/85 mb-1">
                    <span>Tiến độ dự kiến: {progressPct}%</span>
                    <span>Mục tiêu: {config.targetAmount.toLocaleString("vi-VN")} đ</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 transition-all duration-700"
                      style={{ width: `${Math.max(4, progressPct)}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="mt-3.5 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-blue-100/85">
                <span className="inline-flex items-center gap-1">
                  <Lock size={11} className="text-emerald-300 shrink-0" />
                  <span><strong>Ẩn danh người gửi</strong> 100%</span>
                </span>
                <span className="inline-flex items-center gap-1 text-amber-200 font-semibold">
                  <ShieldCheck size={12} /> 100% trao tận tay Sơn
                </span>
              </div>
            </div>

            {/* 2. Thẻ Cổng Chuyển Khoản VietQR TPBank */}
            <div className="flex flex-1 flex-col justify-between rounded-3xl border-2 border-rose-200/90 bg-white p-5 sm:p-6 shadow-xl shadow-rose-900/5">
              <div className="text-center mb-4">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-[11px] font-extrabold text-rose-700 mb-2">
                  <QrCode size={13} />
                  <span>Cổng Tiếp Nhận Ủng Hộ • Tự Động Cập Nhật</span>
                </div>
                <h3 className="text-lg font-black text-slate-900">
                  Quét Mã VietQR Chung Tay Cùng Sơn
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tài khoản {bank.bankName} của Ban Liên Lạc • Đóng quỹ ngày {config.deadlineDisplay}
                </p>
              </div>

              {isClosed ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center space-y-2.5 my-4">
                  <ShieldCheck size={34} className="mx-auto text-emerald-600" />
                  <h4 className="text-base font-black text-slate-900">
                    Quỹ Đã Đóng Cổng Tiếp Nhận
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Cảm ơn đại gia đình TCDN4 đã cùng nhau quyên góp được{" "}
                    <strong className="text-rose-600">
                      {stats.totalAmount.toLocaleString("vi-VN")} VNĐ
                    </strong>{" "}
                    ({stats.donationCount} lượt chung tay) để Ban Liên Lạc trao tận tay bạn Trần Trường Sơn (TC12).
                  </p>
                </div>
              ) : (
                <>
                  {/* Chọn nhanh mức đóng góp (Tùy tâm là mặc định) */}
                  <div className="mb-4">
                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5 text-center">
                      Chọn mức ủng hộ gợi ý (hoặc để Tùy tâm)
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {QUICK_AMOUNTS.map((opt) => {
                        const isSelected =
                          opt.value === 0
                            ? selectedAmount === 0 && !customAmountInput
                            : selectedAmount === opt.value;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => {
                              setSelectedAmount(opt.value);
                              setCustomAmountInput("");
                            }}
                            className={`rounded-xl border px-2 py-2 text-xs font-extrabold transition-all cursor-pointer ${
                              isSelected
                                ? "border-rose-600 bg-rose-600 text-white shadow-xs"
                                : "border-slate-200 bg-slate-50 text-slate-700 hover:border-rose-300 hover:bg-rose-50/40"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={customAmountInput}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^0-9]/g, "");
                          setSelectedAmount(0);
                          setCustomAmountInput(
                            raw ? Number(raw).toLocaleString("vi-VN") : ""
                          );
                        }}
                        placeholder="Hoặc nhập số tiền khác (VNĐ)..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-center text-xs font-bold text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Mã VietQR */}
                  <div className="mx-auto max-w-[250px] rounded-2xl border-2 border-rose-200 bg-white p-2.5 shadow-md">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrUrl}
                      alt={`Mã VietQR ${config.title}`}
                      className="w-full h-auto rounded-xl"
                    />
                  </div>

                  {/* Chi tiết tài khoản + nút sao chép 1 chạm */}
                  <div className="mt-4 space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Ngân hàng</span>
                      <span className="font-bold text-slate-900 text-right">{bank.bankName}</span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70">
                      <span className="text-slate-500">Số tài khoản</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-black text-ueh text-sm">
                          {bank.accountNumber}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText("stk", bank.accountNumber)}
                          className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2 py-1 text-[10px] font-bold text-slate-700 hover:border-ueh hover:text-ueh cursor-pointer"
                        >
                          {copiedField === "stk" ? (
                            <Check size={11} className="text-emerald-600" />
                          ) : (
                            <Copy size={11} />
                          )}
                          <span>{copiedField === "stk" ? "Đã chép" : "Chép"}</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70">
                      <span className="text-slate-500">Chủ tài khoản</span>
                      <span className="font-extrabold uppercase text-slate-900 text-right">
                        {bank.accountName}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70">
                      <span className="text-slate-500">Nội dung CK</span>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-md bg-rose-100/80 px-2 py-0.5 font-mono font-black text-rose-800">
                          {config.syntaxHint || "UNG HO SON"}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText("syntax", config.syntaxHint || "UNG HO SON")}
                          className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2 py-1 text-[10px] font-bold text-slate-700 hover:border-rose-400 hover:text-rose-700 cursor-pointer"
                        >
                          {copiedField === "syntax" ? (
                            <Check size={11} className="text-emerald-600" />
                          ) : (
                            <Copy size={11} />
                          )}
                          <span>{copiedField === "syntax" ? "Đã chép" : "Chép"}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Nút chia sẻ link cổng quỹ */}
                  <button
                    type="button"
                    onClick={() => copyText("share_bottom", shareUrl)}
                    className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-4 py-2.5 text-xs font-extrabold text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                  >
                    {copiedField === "share_bottom" ? <Check size={14} /> : <Share2 size={14} />}
                    <span>
                      {copiedField === "share_bottom"
                        ? "Đã sao chép đường link cổng quỹ!"
                        : "Chia sẻ cổng quỹ này tới bạn bè TC4"}
                    </span>
                  </button>

                  <p className="mt-3 text-center text-[11px] text-slate-500 leading-relaxed">
                    Ngay sau khi chuyển khoản, hệ thống tự động cập nhật tổng quỹ và gửi thông báo{" "}
                    <strong>ẩn danh hoàn toàn</strong> vào nhóm Zalo của khóa.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Lightbox xem phóng to ảnh của Sơn (Portal ra document.body) */}
      {typeof document !== "undefined" &&
        lightboxPhoto &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setLightboxPhoto(null)}
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/92 p-4 backdrop-blur-md"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl w-full overflow-hidden rounded-3xl border border-white/15 bg-slate-950 shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Đóng ảnh"
                className="absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/80 border border-white/20 text-white hover:bg-rose-600 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxPhoto.url}
                alt={lightboxPhoto.caption || config.title}
                className="max-h-[80dvh] w-full object-contain bg-black"
              />
              {lightboxPhoto.caption && (
                <div className="border-t border-white/10 px-5 py-3 text-center text-xs sm:text-sm font-semibold text-slate-200">
                  {lightboxPhoto.caption}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </section>
  );
}
