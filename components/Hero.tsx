"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CloudDownload,
  ExternalLink,
  Film,
  Pause,
  Play,
  Quote,
  Sparkles,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useAlumniData } from "@/components/AlumniDataProvider";
import { DATA_UPDATED_EVENT } from "@/lib/api";
import {
  getVideoSourceInfo,
  getVideoThumbnailCandidates,
} from "@/lib/stage";

const ZALO_GROUP_URL = "https://zalo.me/g/yodibu606";
const REUNION_DRIVE_URL =
  "https://drive.google.com/drive/folders/1YTqU2QTtq-_DpoZcILfS7rzNLC9-Wo8l?usp=sharing";
const DEFAULT_HERO_CAPTION = "Hội ngộ 15 Năm TCDN4 • UEH Cơ sở B (12/12/2026)";
const IMAGE_SLIDE_INTERVAL_MS = 4500;
const HERO_YEARBOOK_CACHE_KEY = "tcdn4_hero_yearbook_v1";

interface HeroBannerSlide {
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
}

const DEFAULT_HERO_SLIDES: HeroBannerSlide[] = [
  {
    id: "hero-img-1",
    type: "image",
    url: "/images/reunion-15y-hero.jpg",
    caption: DEFAULT_HERO_CAPTION,
  },
];

function HeroVideoThumb({
  video,
  index,
}: {
  video: HeroReelVideo;
  index: number;
}) {
  const candidates = getVideoThumbnailCandidates(video.url, video.thumbnailUrl);
  const [candIdx, setCandIdx] = useState(0);
  const sourceInfo = getVideoSourceInfo(video.url);
  const activeThumb = candidates[candIdx] || null;
  const isDirectVideo = sourceInfo.kind === "mp4" && !activeThumb;

  // Reset candidate index if video changes
  useEffect(() => {
    setCandIdx(0);
  }, [video.url, video.thumbnailUrl]);

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-gradient-to-br from-[#0A3A59] via-[#0D4A70] to-[#062B43] ring-1 ring-white/15">
      {activeThumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={activeThumb}
          alt={video.title}
          width={400}
          height={400}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setCandIdx((prev) => prev + 1)}
          className="h-full w-full object-cover object-[center_20%] brightness-[1.06] contrast-[1.04] saturate-[1.05] transition-transform duration-300 group-hover/vcard:scale-105"
        />
      ) : isDirectVideo ? (
        <video
          src={video.url}
          muted
          playsInline
          preload="metadata"
          className="h-full w-full object-cover object-[center_20%] brightness-[1.05]"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-blue-100/80">
          <Film size={24} className="text-ueh-gold" />
          <span className="text-[10px] font-bold tracking-wide uppercase">
            {sourceInfo.label}
          </span>
        </div>
      )}

      {/* Chỉ phủ mờ rất nhẹ ở mép dưới để giữ toàn bộ khuôn mặt & ảnh sáng rõ */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-11 bg-gradient-to-t from-slate-950/60 via-slate-950/15 to-transparent" />

      {/* Sequence badge */}
      <span className="absolute left-1.5 top-1.5 rounded-md bg-slate-950/65 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-ueh-gold backdrop-blur-xs border border-white/15">
        {String(index + 1).padStart(2, "0")}
      </span>

      {/* Duration or source pill (góc dưới trái) */}
      <span className="absolute left-1.5 bottom-1.5 rounded-md bg-slate-950/65 px-1.5 py-0.5 text-[9px] font-bold text-white backdrop-blur-xs border border-white/15">
        {video.duration || (sourceInfo.kind === "gdrive" ? "Drive" : sourceInfo.label)}
      </span>

      {/* Nút Play trắng sáng góc dưới phải (không che mặt nhân vật ở giữa khung hình) */}
      <span className="absolute right-1.5 bottom-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-ueh-orange shadow-md ring-1 ring-black/5 transition-all duration-200 group-hover/vcard:scale-110 group-hover/vcard:bg-ueh-orange group-hover/vcard:text-white">
        <Play size={12} className="translate-x-[1px] fill-current" />
      </span>
    </div>
  );
}

export default function Hero() {
  const { user, openLogin, openProfile } = useAuth();
  const [isMarqueePaused, setIsMarqueePaused] = useState(false);
  // Khởi tạo rỗng để không bị nháy (flash) ảnh cũ trước khi tải xong ảnh banner mới nhất từ Cloud
  const [heroSlides, setHeroSlides] = useState<HeroBannerSlide[]>([]);
  const [heroLoaded, setHeroLoaded] = useState(false);
  const [heroVideos, setHeroVideos] = useState<HeroReelVideo[]>([]);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [activeVideoIdx, setActiveVideoIdx] = useState<number | null>(null);
  const [driveUrl, setDriveUrl] = useState(REUNION_DRIVE_URL);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    // Đọc cache gần nhất ngay lập tức (0ms) để lần mở lại hiển thị đúng ảnh banner sáng màu tức thì
    try {
      const raw = localStorage.getItem(HERO_YEARBOOK_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw);
        if (Array.isArray(cached?.slides) && cached.slides.length > 0) {
          setHeroSlides(cached.slides);
          setHeroLoaded(true);
        }
        if (Array.isArray(cached?.videos) && cached.videos.length > 0) {
          setHeroVideos(cached.videos);
        }
        if (typeof cached?.driveUrl === "string" && cached.driveUrl) {
          setDriveUrl(cached.driveUrl);
        }
      }
    } catch {}

    const loadHeroYearbook = async (bustCache = false) => {
      try {
        const res = await fetch(
          bustCache ? `/api/yearbook?t=${Date.now()}` : "/api/yearbook",
          bustCache ? { cache: "no-store" } : undefined
        );
        if (!res.ok) {
          setHeroSlides((prev) => (prev.length > 0 ? prev : DEFAULT_HERO_SLIDES));
          setHeroLoaded(true);
          return;
        }
        const data = await res.json();
        if (data?.success && data.yearbook) {
          const allSlides: HeroBannerSlide[] = Array.isArray(data.yearbook.heroSlides)
            ? data.yearbook.heroSlides.filter(
                (s: any) => s && typeof s.url === "string" && s.url.trim()
              )
            : [];

          // Banner bên trái (75%): chỉ hiển thị các slide ẢNH
          const photoSlides = allSlides.filter((s) => s.type !== "video");
          let resolvedSlides: HeroBannerSlide[] = DEFAULT_HERO_SLIDES;
          if (photoSlides.length > 0) {
            resolvedSlides = photoSlides;
            setHeroSlides(photoSlides);
            setActiveSlideIdx((prev) => (prev >= photoSlides.length ? 0 : prev));
          } else if (data.yearbook.heroBannerUrl) {
            resolvedSlides = [
              {
                id: "hero-img-1",
                type: "image",
                url: data.yearbook.heroBannerUrl,
                caption: DEFAULT_HERO_CAPTION,
              },
            ];
            setHeroSlides(resolvedSlides);
            setActiveSlideIdx(0);
          } else {
            setHeroSlides(DEFAULT_HERO_SLIDES);
            setActiveSlideIdx(0);
          }

          // Cột Video bên phải (25%): ưu tiên danh sách heroVideos quản lý riêng trong Admin;
          // nếu chưa thêm thì tự hiển thị tạm video kỷ yếu sẵn có + slot video cũ để không bị trống
          const configuredHeroVideos: HeroReelVideo[] = Array.isArray(data.yearbook.heroVideos)
            ? data.yearbook.heroVideos.filter(
                (v: any) => v && typeof v.url === "string" && v.url.trim()
              )
            : [];

          let resolvedVideos: HeroReelVideo[] = [];
          if (configuredHeroVideos.length > 0) {
            resolvedVideos = configuredHeroVideos;
            setHeroVideos(configuredHeroVideos);
          } else {
            const fallbackVideos: HeroReelVideo[] = [];
            const seenUrls = new Set<string>();

            const legacyVideoSlides = allSlides.filter((s) => s.type === "video");
            for (const vs of legacyVideoSlides) {
              if (seenUrls.has(vs.url)) continue;
              seenUrls.add(vs.url);
              fallbackVideos.push({
                id: vs.id,
                title: vs.caption || "Video Kỷ Niệm Hội Ngộ 15 Năm TCDN4",
                url: vs.url,
              });
            }

            if (Array.isArray(data.yearbook.videos)) {
              for (const yv of data.yearbook.videos) {
                if (!yv?.url || seenUrls.has(yv.url)) continue;
                seenUrls.add(yv.url);
                fallbackVideos.push({
                  id: yv.id,
                  title: yv.title || "Thước phim kỷ niệm TCDN4",
                  url: yv.url,
                });
              }
            }
            resolvedVideos = fallbackVideos;
            setHeroVideos(fallbackVideos);
          }

          const nextDriveUrl = data.yearbook.driveUrl || REUNION_DRIVE_URL;
          if (data.yearbook.driveUrl) setDriveUrl(data.yearbook.driveUrl);
          setHeroLoaded(true);

          try {
            localStorage.setItem(
              HERO_YEARBOOK_CACHE_KEY,
              JSON.stringify({
                slides: resolvedSlides,
                videos: resolvedVideos,
                driveUrl: nextDriveUrl,
                cachedAt: Date.now(),
              })
            );
          } catch {}
        }
      } catch {
        setHeroSlides((prev) => (prev.length > 0 ? prev : DEFAULT_HERO_SLIDES));
        setHeroLoaded(true);
      }
    };
    void loadHeroYearbook(false);
    const onRefresh = () => void loadHeroYearbook(true);
    window.addEventListener(DATA_UPDATED_EVENT, onRefresh);
    return () => window.removeEventListener(DATA_UPDATED_EVENT, onRefresh);
  }, []);

  const totalSlides = heroSlides.length;
  const safeSlideIdx = totalSlides > 0 ? activeSlideIdx % totalSlides : 0;
  const currentSlide = heroSlides[safeSlideIdx] || DEFAULT_HERO_SLIDES[0];

  const goToNextSlide = useCallback(() => {
    if (totalSlides <= 1) return;
    setActiveSlideIdx((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  const goToPrevSlide = useCallback(() => {
    if (totalSlides <= 1) return;
    setActiveSlideIdx((prev) => (prev - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  // Tự động xoay slide ảnh (tạm dừng khi đang mở hộp thoại xem video)
  useEffect(() => {
    if (totalSlides <= 1 || activeVideoIdx !== null) return;
    const timer = window.setTimeout(goToNextSlide, IMAGE_SLIDE_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [currentSlide.id, activeVideoIdx, goToNextSlide, totalSlides]);

  // Khóa cuộn nền và hỗ trợ phím ESC / mũi tên trái-phải khi mở Video Lightbox
  useEffect(() => {
    if (activeVideoIdx === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveVideoIdx(null);
      else if (e.key === "ArrowRight" && heroVideos.length > 1) {
        setActiveVideoIdx((prev) => (prev === null ? null : (prev + 1) % heroVideos.length));
      } else if (e.key === "ArrowLeft" && heroVideos.length > 1) {
        setActiveVideoIdx((prev) =>
          prev === null ? null : (prev - 1 + heroVideos.length) % heroVideos.length
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeVideoIdx, heroVideos.length]);

  const activeModalVideo =
    activeVideoIdx !== null && heroVideos[activeVideoIdx] ? heroVideos[activeVideoIdx] : null;
  const activeModalSource = activeModalVideo ? getVideoSourceInfo(activeModalVideo.url) : null;

  // Thống kê realtime lấy trực tiếp từ nguồn dữ liệu gốc (AlumniDataProvider -> Supabase DB)
  const { stats } = useAlumniData();

  const scrollTo = (id: string) => {
    const elem = document.getElementById(id);
    if (elem) {
      elem.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleCheckinClick = () => {
    if (!user) {
      openLogin();
    } else {
      openProfile("info");
    }
  };

  return (
    <section
      id="home"
      className="relative overflow-hidden bg-gradient-to-b from-[#EBF5FB] via-[#F4F9FD] to-white px-4 pb-14 pt-8 sm:pt-12 sm:pb-20"
    >
      {/* Background Subtle Dot Pattern fading gently to bottom */}
      <div
        className="pointer-events-none absolute inset-0 opacity-15 [mask-image:linear-gradient(to_bottom,black_20%,transparent_85%)]"
        style={{
          backgroundImage: "radial-gradient(#003B5C 1.2px, transparent 1.2px)",
          backgroundSize: "24px 24px",
        }}
      />

      <div className="relative mx-auto max-w-6xl text-center">
        {/* Logo TCDN4 */}
        <div className="mb-4 flex justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logo-tcdn4-transparent.png"
            alt="Logo TCDN4 K33 UEH"
            width={128}
            height={128}
            decoding="async"
            className="h-24 sm:h-28 md:h-32 w-auto object-contain drop-shadow-md transition-transform hover:scale-105"
          />
        </div>

        {/* Badge Chào mừng */}
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-white px-4 py-1.5 text-xs sm:text-sm font-bold text-ueh shadow-2xs">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ueh-orange opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-ueh-orange" />
          </span>
          <span>Cựu Sinh Viên Tài Chính Doanh Nghiệp 4 • K33 UEH</span>
        </div>

        {/* 1. Tiêu Đề Lớn: TCDN4 Alumni Hub */}
        <h1 className="mb-4 text-[32px] sm:text-5xl md:text-6xl lg:text-7xl font-black tracking-tight leading-[1.12]">
          <span className="inline-block bg-gradient-to-r from-ueh via-ueh-light to-ueh-orange bg-clip-text text-transparent">
            TCDN4 Alumni Hub
          </span>
        </h1>

        {/* Trích dẫn cảm xúc từ Lớp trưởng TC11 */}
        <figure className="mx-auto mb-4 max-w-2xl">
          <blockquote className="inline-flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-amber-200/80 bg-gradient-to-r from-amber-50/90 via-white to-orange-50/80 px-4 py-2.5 sm:px-6 sm:py-3 shadow-2xs">
            <Quote size={16} className="shrink-0 text-ueh-orange rotate-180 opacity-80" />
            <span className="text-sm sm:text-base md:text-lg font-bold italic text-ueh">
              “Rồi chúng ta sẽ bay xa... sẽ hạnh phúc...”
            </span>
            <figcaption className="text-xs sm:text-sm font-extrabold text-ueh-orange not-italic">
              — Ly Ly, Lớp trưởng TC11
            </figcaption>
          </blockquote>
        </figure>

        {/* 2. Tiêu đề nhỏ bên dưới: Cổng kết nối */}
        <p className="mx-auto mb-5 max-w-2xl text-sm sm:text-base md:text-lg font-normal leading-relaxed text-slate-600">
          <strong className="font-bold text-ueh">Cổng kết nối cựu sinh viên TCDN4 – K33 UEH</strong>{" "}
          (<strong className="font-semibold text-ueh">TC10 • TC11 • TC12</strong>). Nơi lưu giữ kỷ yếu thanh xuân,
          cập nhật hành trình hiện tại và mở ra những cơ hội đồng hành bền vững cho cả khóa.
        </p>

        {/* 3. Dải thông điệp chạy: Khuyến khích điểm danh & mời bạn cũ vào nhóm Zalo */}
        <div
          className="hero-marquee-container relative mx-auto max-w-6xl mb-4 sm:mb-5 rounded-2xl border border-amber-300/50 bg-gradient-to-r from-[#003350] via-[#004A73] to-[#003350] p-1.5 sm:p-2 text-white shadow-lg shadow-ueh/15 ring-1 ring-white/10"
          role="region"
          aria-label="Thông báo kết nối cựu sinh viên TCDN4"
        >
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={handleCheckinClick}
              className="group/ticker flex flex-1 min-w-0 items-center gap-2 sm:gap-3 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ueh-gold cursor-pointer"
            >
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-ueh-orange to-amber-500 px-2.5 py-1.5 sm:px-3 text-[11px] font-black uppercase tracking-wide text-white shadow-xs">
                <Sparkles size={13} className="shrink-0" />
                <span className="hidden sm:inline">Kết nối TC4</span>
              </span>

              <div className="hero-marquee-viewport flex-1 min-w-0 py-0.5">
                <div
                  className="hero-marquee-track text-[13px] sm:text-sm font-medium tracking-[0.01em] text-blue-50/95"
                  data-paused={isMarqueePaused ? "true" : "false"}
                >
                  <span className="inline-flex shrink-0 items-center gap-4 sm:gap-6 pr-6 sm:pr-10 whitespace-nowrap">
                    <span>
                      Tiệc hội ngộ 15 năm (12/12/2026) đã khép lại trọn vẹn yêu thương! Các bạn chưa cập nhật hồ sơ hãy{" "}
                      <strong className="font-extrabold text-ueh-gold">
                        Điểm danh ngay để kết nối cùng cả khóa
                      </strong>
                    </span>
                    <span className="text-ueh-gold/80 text-xs" aria-hidden="true">✦</span>
                    <span>
                      Cùng mời thêm bạn học cũ{" "}
                      <strong className="font-bold text-white">TC10 • TC11 • TC12</strong> tham gia{" "}
                      <strong className="font-extrabold text-ueh-gold underline decoration-ueh-gold/70 underline-offset-4">
                        Nhóm Zalo TCDN4
                      </strong>{" "}
                      để giữ liên lạc lâu dài nhé!
                    </span>
                    <span className="text-ueh-gold/80 text-xs" aria-hidden="true">✦</span>
                  </span>

                  <span
                    className="hero-marquee-clone shrink-0 items-center gap-4 sm:gap-6 pr-6 sm:pr-10 whitespace-nowrap"
                    aria-hidden="true"
                  >
                    <span>
                      Tiệc hội ngộ 15 năm (12/12/2026) đã khép lại trọn vẹn yêu thương! Các bạn chưa cập nhật hồ sơ hãy{" "}
                      <strong className="font-extrabold text-ueh-gold">
                        Điểm danh ngay để kết nối cùng cả khóa
                      </strong>
                    </span>
                    <span className="text-ueh-gold/80 text-xs">✦</span>
                    <span>
                      Cùng mời thêm bạn học cũ{" "}
                      <strong className="font-bold text-white">TC10 • TC11 • TC12</strong> tham gia{" "}
                      <strong className="font-extrabold text-ueh-gold underline decoration-ueh-gold/70 underline-offset-4">
                        Nhóm Zalo TCDN4
                      </strong>{" "}
                      để giữ liên lạc lâu dài nhé!
                    </span>
                    <span className="text-ueh-gold/80 text-xs">✦</span>
                  </span>
                </div>
              </div>
            </button>

            <a
              href={ZALO_GROUP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex shrink-0 items-center gap-1 rounded-xl bg-white/12 border border-white/15 px-3 py-1.5 text-xs font-bold text-ueh-gold transition-colors hover:bg-white/20"
            >
              <span>Vào nhóm Zalo</span>
              <ChevronRight size={14} />
            </a>

            <button
              type="button"
              onClick={() => setIsMarqueePaused((prev) => !prev)}
              aria-label={isMarqueePaused ? "Tiếp tục chữ chạy" : "Tạm dừng chữ chạy"}
              title={isMarqueePaused ? "Tiếp tục chữ chạy" : "Tạm dừng chữ chạy"}
              className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 text-blue-100 hover:bg-white/20 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ueh-gold cursor-pointer"
            >
              {isMarqueePaused ? <Play size={13} /> : <Pause size={13} />}
            </button>
          </div>
        </div>

        {/* 4. BANNER SHOWCASE 2 CỘT: TRÁI 75% SLIDE ẢNH (CHẠY ĐỦ TẤT CẢ 4 ẢNH) — PHẢI 25% VIDEO THUMBNAIL VUÔNG CUỘN DỌC (MOBILE TRƯỢT NGANG) */}
        <div className="relative mx-auto max-w-6xl mb-8">
          <div className="rounded-3xl border border-slate-200/90 bg-white p-2 sm:p-3 shadow-xl shadow-slate-900/5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-3 items-stretch">
              {/* CỘT TRÁI (75% Desktop): Slide Ảnh Banner Lớn */}
              <div className="lg:col-span-9 min-w-0">
                <div
                  className="group/banner relative aspect-[3/2] w-full overflow-hidden rounded-2xl bg-slate-900 select-none"
                  onTouchStart={(e) => {
                    touchStartXRef.current = e.touches[0]?.clientX ?? null;
                  }}
                  onTouchEnd={(e) => {
                    if (touchStartXRef.current === null || totalSlides <= 1) return;
                    const delta =
                      (e.changedTouches[0]?.clientX ?? touchStartXRef.current) -
                      touchStartXRef.current;
                    touchStartXRef.current = null;
                    if (Math.abs(delta) > 40) {
                      if (delta < 0) goToNextSlide();
                      else goToPrevSlide();
                    }
                  }}
                >
                  {!heroLoaded && heroSlides.length === 0 ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#062840] via-[#0B3D60] to-[#082F4B] animate-pulse">
                      <div className="flex flex-col items-center gap-2 text-blue-100/70">
                        <Sparkles size={26} className="text-ueh-gold/80" />
                        <span className="text-xs font-bold tracking-wide">Đang tải ảnh hội ngộ TCDN4...</span>
                      </div>
                    </div>
                  ) : (
                    heroSlides.map((slide, idx) => {
                      const isActive = idx === safeSlideIdx;
                      const isAdjacent =
                        idx === safeSlideIdx ||
                        idx === (safeSlideIdx + 1) % totalSlides ||
                        idx === (safeSlideIdx - 1 + totalSlides) % totalSlides;
                      return (
                        <div
                          key={slide.url}
                          aria-hidden={!isActive}
                          className={`absolute inset-0 transition-opacity duration-700 ease-out ${
                            isActive
                              ? "opacity-100 z-10"
                              : "opacity-0 z-0 pointer-events-none"
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={slide.url}
                            alt={
                              slide.caption ||
                              "Tập thể TCDN4 - Khóa 33 UEH trong ngày hội ngộ 15 năm"
                            }
                            width={1200}
                            height={800}
                            loading={isAdjacent ? "eager" : "lazy"}
                            fetchPriority={idx === 0 ? "high" : "low"}
                            decoding="async"
                            className="h-full w-full object-cover object-center"
                          />
                        </div>
                      );
                    })
                  )}

                  {/* Chỉ báo slide ảnh (góc trên trái) kèm số thứ tự 1/4 */}
                  {totalSlides > 1 && (
                    <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-20 flex items-center gap-1.5 rounded-full bg-slate-950/55 border border-white/15 backdrop-blur-md px-2.5 py-1.5 shadow-sm">
                      {heroSlides.map((slide, idx) => {
                        const isActive = idx === safeSlideIdx;
                        return (
                          <button
                            key={slide.id}
                            type="button"
                            onClick={() => setActiveSlideIdx(idx)}
                            aria-label={`Chuyển sang ảnh banner ${idx + 1}/${totalSlides}`}
                            className={`rounded-full transition-all cursor-pointer ${
                              isActive
                                ? "h-2 w-6 bg-ueh-gold"
                                : "h-2 w-2 bg-white/55 hover:bg-white/90"
                            }`}
                          />
                        );
                      })}
                      <span className="ml-1 text-[10px] font-extrabold text-white/90 tabular-nums">
                        {safeSlideIdx + 1}/{totalSlides}
                      </span>
                    </div>
                  )}

                  {/* Nút chuyển trái / phải */}
                  {totalSlides > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={goToPrevSlide}
                        aria-label="Ảnh trước"
                        className="absolute left-2.5 sm:left-4 top-1/2 -translate-y-1/2 z-20 flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-slate-950/45 hover:bg-slate-950/75 border border-white/20 text-white backdrop-blur-md shadow-md transition-all opacity-85 sm:opacity-0 sm:group-hover/banner:opacity-100 focus:opacity-100 cursor-pointer"
                      >
                        <ChevronLeft size={18} />
                      </button>
                      <button
                        type="button"
                        onClick={goToNextSlide}
                        aria-label="Ảnh tiếp theo"
                        className="absolute right-2.5 sm:right-4 top-1/2 -translate-y-1/2 z-20 flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-slate-950/45 hover:bg-slate-950/75 border border-white/20 text-white backdrop-blur-md shadow-md transition-all opacity-85 sm:opacity-0 sm:group-hover/banner:opacity-100 focus:opacity-100 cursor-pointer"
                      >
                        <ChevronRight size={18} />
                      </button>
                    </>
                  )}

                  {/* Subtle bottom gradient + caption pill + Tải bộ ảnh gốc */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 z-15 h-24 bg-gradient-to-t from-slate-950/70 via-slate-950/20 to-transparent" />
                  <div className="absolute inset-x-3 bottom-3 sm:inset-x-4 sm:bottom-4 z-20 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/65 border border-white/20 backdrop-blur-md px-3 py-1 text-[11px] sm:text-xs font-bold text-white shadow-sm max-w-[75%] truncate">
                      <Sparkles size={12} className="text-ueh-gold shrink-0" />
                      <span className="truncate">
                        {currentSlide.caption || DEFAULT_HERO_CAPTION}
                      </span>
                    </span>
                    <a
                      href={driveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-ueh-orange/95 hover:bg-ueh-orange px-3.5 py-1.5 text-[11px] sm:text-xs font-extrabold text-white shadow-md transition-transform hover:scale-103 shrink-0"
                    >
                      <CloudDownload size={13} />
                      <span>Tải bộ ảnh gốc</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              </div>

              {/* CỘT PHẢI (25% Desktop, khóa đúng 100% chiều cao ảnh banner nhờ lg:absolute lg:inset-0; Mobile nằm dưới và trượt ngang) */}
              <div className="lg:col-span-3 lg:relative min-w-0">
                <div className="lg:absolute lg:inset-0 flex flex-col overflow-hidden rounded-2xl border border-slate-800/80 bg-gradient-to-b from-[#041C2C] via-[#07273D] to-[#041826] text-white shadow-inner">
                  {/* Header thanh Video */}
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 px-2.5 py-2.5 shrink-0 bg-white/[0.03]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-ueh-orange to-amber-500 text-white shadow-xs">
                        <Film size={13} />
                      </span>
                      <span className="text-xs font-black tracking-wide text-white truncate">
                        Video Kỷ Niệm
                      </span>
                      {heroVideos.length > 0 && (
                        <span className="rounded-full bg-white/12 px-1.5 py-0.5 text-[10px] font-extrabold text-ueh-gold shrink-0">
                          {heroVideos.length}
                        </span>
                      )}
                    </div>

                    {heroVideos.length > 1 && (
                      <>
                        <span className="hidden lg:inline-flex items-center gap-0.5 text-[10px] font-semibold text-blue-200/75 shrink-0">
                          <span>Lướt</span>
                          <ChevronDown size={12} className="text-ueh-gold" />
                        </span>
                        <span className="inline-flex lg:hidden items-center gap-0.5 text-[10px] font-semibold text-blue-200/75 shrink-0">
                          <span>Vuốt ngang</span>
                          <ChevronRight size={12} className="text-ueh-gold" />
                        </span>
                      </>
                    )}
                  </div>

                  {/* Danh sách Video: Desktop cuộn dọc có trục kéo; Mobile cuộn ngang snap-x chuyên nghiệp */}
                  {heroVideos.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-7 text-center">
                      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/8 text-ueh-gold border border-white/10">
                        <Film size={20} />
                      </span>
                      <p className="text-xs font-bold text-slate-200">
                        Chưa có video kỷ niệm
                      </p>
                      <p className="text-[11px] text-blue-200/70 leading-relaxed max-w-[220px]">
                        Admin có thể dán link Google Drive trong mục Sổ Kỷ Yếu 15 Năm để hiển thị ngay tại đây.
                      </p>
                    </div>
                  ) : (
                    <div className="relative flex-1 min-h-0">
                      <div
                        role="list"
                        aria-label="Danh sách video kỷ niệm TCDN4"
                        className="flex flex-row gap-2.5 overflow-x-auto snap-x snap-mandatory p-2.5 no-scrollbar lg:h-full lg:flex-col lg:gap-2.5 lg:overflow-y-auto lg:overflow-x-hidden lg:snap-none lg:p-2 lg:pr-1.5 hero-video-scroll"
                      >
                        {heroVideos.map((vid, idx) => (
                          <button
                            key={vid.id}
                            type="button"
                            role="listitem"
                            onClick={() => setActiveVideoIdx(idx)}
                            className="group/vcard w-[156px] sm:w-[172px] shrink-0 snap-start lg:w-full flex flex-col gap-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.09] hover:border-ueh-gold/60 p-1.5 text-left transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-ueh-gold"
                          >
                            <HeroVideoThumb video={vid} index={idx} />
                            <div className="px-0.5 pb-0.5">
                              <p className="text-[11px] sm:text-[11.5px] font-bold text-slate-100 group-hover/vcard:text-ueh-gold transition-colors line-clamp-2 leading-snug">
                                {vid.title}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>

                      {/* Subtle bottom fade hint trên Desktop khi có nhiều video */}
                      {heroVideos.length > 2 && (
                        <div className="pointer-events-none hidden lg:block absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#041826] to-transparent" />
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 5. Hai nút bấm chính: Điểm danh để kết nối & Danh bạ TC4-ers */}
        <div className="flex flex-col items-center justify-center gap-3.5 sm:flex-row sm:gap-5 mb-10">
          <button
            type="button"
            onClick={handleCheckinClick}
            className="group flex w-full sm:w-auto items-center justify-center gap-2.5 rounded-full bg-ueh px-8 py-3.5 sm:px-10 sm:py-4.5 text-base sm:text-lg font-black text-white shadow-xl shadow-blue-900/30 transition-all hover:bg-ueh-light hover:-translate-y-1 hover:shadow-2xl active:translate-y-0 cursor-pointer"
          >
            <UserCheck size={22} className="text-ueh-gold" />
            <span>Điểm danh để kết nối</span>
            <ChevronRight
              size={20}
              className="transition-transform group-hover:translate-x-1.5 text-ueh-gold"
            />
          </button>

          <button
            type="button"
            onClick={() => scrollTo("directory")}
            className="group flex w-full sm:w-auto items-center justify-center gap-2.5 rounded-full border-2 border-ueh/30 bg-white px-8 py-3.5 sm:px-10 sm:py-4.5 text-base sm:text-lg font-bold text-ueh shadow-md transition-all hover:border-ueh hover:bg-blue-50/50 hover:-translate-y-1 hover:shadow-xl active:translate-y-0 cursor-pointer"
          >
            <Users size={20} className="text-ueh-orange" />
            <span>Danh bạ TC4-ers</span>
          </button>
        </div>

        {/* 6. Thẻ thống kê kết nối toàn khóa */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4 mb-4">
          <div className="relative overflow-hidden rounded-2xl border border-blue-100 bg-white p-3.5 sm:p-4 text-center shadow-xs transition-transform hover:-translate-y-0.5">
            <div className="text-2xl sm:text-4xl font-black text-ueh">
              {`${stats.totalCohortCount || 132} Bạn`}
            </div>
            <div className="text-[11px] sm:text-xs font-bold text-slate-700 mt-1">
              Tổng thành viên 3 lớp
            </div>
            <div className="text-[10px] text-slate-400">Sĩ số TC10 • TC11 • TC12</div>
            <div className="absolute top-0 right-0 h-1 w-full bg-ueh" />
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-emerald-100 bg-white p-3.5 sm:p-4 text-center shadow-xs transition-transform hover:-translate-y-0.5">
            <div className="text-2xl sm:text-4xl font-black text-emerald-600">
              {`${stats.checkedInCount} Bạn`}
            </div>
            <div className="text-[11px] sm:text-xs font-bold text-slate-700 mt-1">
              Bạn đã điểm danh
            </div>
            <div className="text-[10px] text-slate-400">Đã kết nối trên Alumni Hub</div>
            <div className="absolute top-0 right-0 h-1 w-full bg-emerald-500" />
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-rose-100 bg-white p-3.5 sm:p-4 text-center shadow-xs transition-transform hover:-translate-y-0.5">
            <div className="text-2xl sm:text-4xl font-black text-rose-600">
              {stats.singleCount > 0 ? `${stats.singleCount} Bạn` : "0 Bạn"}
            </div>
            <div className="text-[11px] sm:text-xs font-bold text-slate-700 mt-1">
              Bạn độc thân vui tính
            </div>
            <div className="text-[10px] text-slate-400">Hội độc thân sáng giá TC4</div>
            <div className="absolute top-0 right-0 h-1 w-full bg-rose-500" />
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-orange-100 bg-white p-3.5 sm:p-4 text-center shadow-xs transition-transform hover:-translate-y-0.5">
            <div className="text-2xl sm:text-4xl font-black text-ueh-orange">
              {`${stats.searchingCount} Bạn`}
            </div>
            <div className="text-[11px] sm:text-xs font-bold text-slate-700 mt-1">
              Đang tìm về TC4
            </div>
            <div className="text-[10px] text-slate-400">Chờ bạn cũ check-in kết nối</div>
            <div className="absolute top-0 right-0 h-1 w-full bg-ueh-orange" />
          </div>
        </div>
      </div>

      {/* LIGHTBOX XEM VIDEO (Google Drive / YouTube / MP4) — Portal ra document.body để luôn full-screen */}
      {typeof document !== "undefined" &&
        activeModalVideo &&
        activeModalSource &&
        activeVideoIdx !== null &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activeModalVideo.title}
            onClick={() => setActiveVideoIdx(null)}
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/92 p-3 sm:p-6 backdrop-blur-md"
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#051C2C] text-white shadow-2xl"
          >
            {/* Header Modal */}
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ueh-orange text-white shadow-xs">
                  <Film size={15} />
                </span>
                <div className="min-w-0 text-left">
                  <h3 className="text-xs sm:text-sm font-extrabold text-white truncate">
                    {activeModalVideo.title}
                  </h3>
                  <p className="text-[10px] sm:text-[11px] text-blue-200/75">
                    {activeModalSource.label}
                    {activeModalVideo.duration ? ` • ${activeModalVideo.duration}` : ""}
                    {heroVideos.length > 1
                      ? ` • Video ${activeVideoIdx + 1}/${heroVideos.length}`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={activeModalVideo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/8 px-2.5 py-1.5 text-[11px] font-bold text-blue-100 hover:bg-white/15 transition-colors"
                  title="Mở gốc ở tab mới"
                >
                  <ExternalLink size={12} />
                  <span className="hidden sm:inline">Mở gốc</span>
                </a>
                <button
                  type="button"
                  onClick={() => setActiveVideoIdx(null)}
                  aria-label="Đóng video"
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-rose-500 transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Khung phát Video 16:9 */}
            <div className="relative aspect-video w-full bg-black">
              {activeModalSource.kind === "mp4" ? (
                <video
                  key={activeModalVideo.id}
                  src={activeModalSource.embedUrl}
                  controls
                  autoPlay
                  playsInline
                  className="h-full w-full object-contain bg-black"
                />
              ) : (
                <iframe
                  key={activeModalVideo.id}
                  src={activeModalSource.embedUrl}
                  title={activeModalVideo.title}
                  allow="autoplay; encrypted-media; fullscreen"
                  allowFullScreen
                  className="h-full w-full border-0 bg-black"
                />
              )}
            </div>

            {/* Footer điều hướng nhanh giữa các video */}
            {heroVideos.length > 1 && (
              <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-slate-950/40 px-4 py-2.5 sm:px-5">
                <button
                  type="button"
                  onClick={() =>
                    setActiveVideoIdx((prev) =>
                      prev === null ? null : (prev - 1 + heroVideos.length) % heroVideos.length
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/15 transition-colors cursor-pointer"
                >
                  <ChevronLeft size={14} />
                  <span>Video trước</span>
                </button>
                <span className="text-[11px] font-bold text-blue-200/80">
                  {activeVideoIdx + 1} / {heroVideos.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setActiveVideoIdx((prev) =>
                      prev === null ? null : (prev + 1) % heroVideos.length
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/15 transition-colors cursor-pointer"
                >
                  <span>Video tiếp</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        </div>,
          document.body
        )}
    </section>
  );
}
