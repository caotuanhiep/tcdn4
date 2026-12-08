"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  FolderOpen,
  Pause,
  Play,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  extractYouTubeId,
  formatSecToTime,
  type PolaroidFrame,
  type StageConfig,
} from "@/lib/stage";

interface PolaroidStageSlideProps {
  lecture: StageConfig["lecture"];
  eventTitle: string;
  initialSlideIndex?: number;
  onSlideIndexChange?: (idx: number) => void;
  resolveMediaUrl: (key: string, fallbackUrl: string) => string;
  onVideoPlayStateChange: (playing: boolean) => void;
}

type SlideItem =
  | { kind: "banner"; id: string; milestone: string }
  | {
      kind: "polaroid";
      id: string;
      frame: PolaroidFrame;
      orderIndex: number;
      chapterId: string;
      chapterOrder: number;
      chapterTotal: number;
      chapterTitle: string;
      chapterTimeLabel: string;
      itemIndexInChapter: number;
      chapterItemsCount: number;
    };

interface ChapterNavEntry {
  id: string;
  order: number;
  title: string;
  timeLabel: string;
  firstSlideIndex: number;
  itemsCount: number;
  hasVideo: boolean;
}

export default function PolaroidStageSlide({
  lecture,
  eventTitle,
  initialSlideIndex = 0,
  onSlideIndexChange,
  resolveMediaUrl,
  onVideoPlayStateChange,
}: PolaroidStageSlideProps) {
  const { slides, chapterNav } = useMemo(() => {
    const builtSlides: SlideItem[] = [
      { kind: "banner", id: "welcome-banner", milestone: "Mở đầu" },
    ];
    const nav: ChapterNavEntry[] = [];

    const nonEmptyChapters = (lecture.chapters || []).filter((c) => (c.items || []).length > 0);
    let globalOrder = 0;

    if (nonEmptyChapters.length > 0) {
      nonEmptyChapters.forEach((ch, chIdx) => {
        const firstSlideIndex = builtSlides.length;
        const chItems = ch.items || [];
        nav.push({
          id: ch.id,
          order: chIdx + 1,
          title: ch.title,
          timeLabel: ch.timeLabel,
          firstSlideIndex,
          itemsCount: chItems.length,
          hasVideo: chItems.some((i) => i.mediaType === "video"),
        });

        chItems.forEach((frame, itemIdx) => {
          builtSlides.push({
            kind: "polaroid",
            id: frame.id,
            frame,
            orderIndex: globalOrder++,
            chapterId: ch.id,
            chapterOrder: chIdx + 1,
            chapterTotal: nonEmptyChapters.length,
            chapterTitle: ch.title,
            chapterTimeLabel: ch.timeLabel || frame.milestone || "",
            itemIndexInChapter: itemIdx + 1,
            chapterItemsCount: chItems.length,
          });
        });
      });
    } else if ((lecture.frames || []).length > 0) {
      // Fallback tương thích ngược cho cấu hình cũ chưa chuyển sang bộ ảnh
      lecture.frames.forEach((frame, idx) => {
        builtSlides.push({
          kind: "polaroid",
          id: frame.id,
          frame,
          orderIndex: idx,
          chapterId: "legacy",
          chapterOrder: 1,
          chapterTotal: 1,
          chapterTitle: "Dòng Ký Ức 15 Năm",
          chapterTimeLabel: frame.milestone || `Mốc #${idx + 1}`,
          itemIndexInChapter: idx + 1,
          chapterItemsCount: lecture.frames.length,
        });
      });
    }

    return { slides: builtSlides, chapterNav: nav };
  }, [lecture.chapters, lecture.frames]);

  const [activeIndex, setActiveIndex] = useState(initialSlideIndex);
  const [autoPlay, setAutoPlay] = useState(lecture.autoSlideEnabled ?? true);
  const [intervalSec, setIntervalSec] = useState(Math.max(3, lecture.slideIntervalSec || 5));
  const [activeVideoPlaying, setActiveVideoPlaying] = useState(false);
  const [videoMutedNotice, setVideoMutedNotice] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const videoTrimAdvancedRef = useRef<string>("");

  const totalSlides = slides.length;
  const safeActiveIndex = Math.min(activeIndex, Math.max(0, totalSlides - 1));
  const currentSlide = slides[safeActiveIndex];

  const scrollToSlide = useCallback(
    (nextIndex: number) => {
      const wrapped = ((nextIndex % totalSlides) + totalSlides) % totalSlides;
      setActiveIndex(wrapped);
      onSlideIndexChange?.(wrapped);
      const track = trackRef.current;
      if (!track) return;
      const targetEl = track.children[wrapped] as HTMLElement | undefined;
      if (targetEl) {
        const left = targetEl.offsetLeft - (track.clientWidth - targetEl.clientWidth) / 2;
        track.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
      }
    },
    [totalSlides, onSlideIndexChange]
  );

  // Khi quay lại Mục 2 sau khi xen kẽ mục giao lưu (3-8), cuộn ngay tới đúng ảnh đang chạy dở
  useEffect(() => {
    if (initialSlideIndex <= 0) return;
    const clamped = Math.min(initialSlideIndex, Math.max(0, totalSlides - 1));
    const timer = setTimeout(() => {
      const track = trackRef.current;
      if (!track) return;
      const targetEl = track.children[clamped] as HTMLElement | undefined;
      if (targetEl) {
        const left = targetEl.offsetLeft - (track.clientWidth - targetEl.clientWidth) / 2;
        track.scrollTo({ left: Math.max(0, left), behavior: "auto" });
      }
    }, 60);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync video playback when switching active slide (tự tắt hoàn toàn nhạc nền khi chiếu video!)
  useEffect(() => {
    let isCurrentVideo = false;
    let ytAutoAdvanceTimer: ReturnType<typeof setTimeout> | null = null;
    setVideoMutedNotice(false);
    videoTrimAdvancedRef.current = "";

    slides.forEach((s, idx) => {
      if (s.kind !== "polaroid" || s.frame.mediaType !== "video") return;
      const vid = videoRefs.current[s.frame.id];
      const mediaUrl = resolveMediaUrl(`lecture:frame:${s.frame.id}`, s.frame.mediaUrl);
      const isYt = Boolean(extractYouTubeId(mediaUrl));
      const vStart = Math.max(0, s.frame.videoStartSec ?? 0);
      const vEnd =
        s.frame.videoEndSec && s.frame.videoEndSec > vStart ? s.frame.videoEndSec : null;

      if (idx === safeActiveIndex && (vid || isYt)) {
        isCurrentVideo = true;
        if (vid) {
          const begin = () => {
            try {
              vid.currentTime = vStart;
            } catch {}
            vid.muted = false;
            const playPromise = vid.play();
            if (playPromise) {
              playPromise.catch(() => {
                vid.muted = true;
                setVideoMutedNotice(true);
                void vid.play().catch(() => {});
              });
            }
          };
          if (vid.readyState >= 1) {
            begin();
          } else {
            vid.addEventListener("loadedmetadata", begin, { once: true });
            vid.load();
          }
        } else if (isYt && autoPlay && vEnd && vEnd > vStart) {
          ytAutoAdvanceTimer = setTimeout(() => {
            scrollToSlide(idx + 1);
          }, (vEnd - vStart + 1.5) * 1000);
        }
      } else if (vid) {
        vid.pause();
      }
    });

    setActiveVideoPlaying(isCurrentVideo);
    onVideoPlayStateChange(isCurrentVideo);

    return () => {
      if (ytAutoAdvanceTimer) clearTimeout(ytAutoAdvanceTimer);
    };
  }, [safeActiveIndex, slides, resolveMediaUrl, onVideoPlayStateChange, autoPlay, scrollToSlide]);

  useEffect(() => {
    return () => {
      onVideoPlayStateChange(false);
    };
  }, [onVideoPlayStateChange]);

  // Auto-advance timer: Banner -> Bộ 1..6 ảnh -> Video (chờ chạy xong rồi mới chuyển tiếp)
  useEffect(() => {
    if (!autoPlay || totalSlides <= 1) return;
    if (
      currentSlide?.kind === "polaroid" &&
      currentSlide.frame.mediaType === "video" &&
      activeVideoPlaying
    ) {
      return;
    }

    const waitMs =
      currentSlide?.kind === "polaroid" && currentSlide.frame.durationSec
        ? Math.max(3, currentSlide.frame.durationSec) * 1000
        : intervalSec * 1000;

    const timer = setTimeout(() => {
      scrollToSlide(safeActiveIndex + 1);
    }, waitMs);

    return () => clearTimeout(timer);
  }, [autoPlay, totalSlides, currentSlide, safeActiveIndex, intervalSec, activeVideoPlaying, scrollToSlide]);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        scrollToSlide(safeActiveIndex + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        scrollToSlide(safeActiveIndex - 1);
      } else if (e.key === " ") {
        e.preventDefault();
        setAutoPlay((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [safeActiveIndex, scrollToSlide]);

  const bannerUrl = resolveMediaUrl(
    "lecture:banner",
    lecture.bannerImageUrl || "/images/ueh-group.jpg"
  );

  const activeHeadline =
    currentSlide?.kind === "banner"
      ? lecture.bannerTitle
      : currentSlide?.kind === "polaroid"
      ? currentSlide.chapterTitle
      : eventTitle;

  const activeSubline =
    currentSlide?.kind === "banner"
      ? lecture.bannerSubtitle
      : currentSlide?.kind === "polaroid"
      ? currentSlide.chapterTimeLabel || currentSlide.frame.milestone || "Ký ức 15 năm TCDN4 K33 UEH"
      : "";

  return (
    <section
      className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-b from-[#FAF9F5] via-[#F4F1EA] to-[#EAE6DC] px-5 py-4 text-slate-900 md:px-10 md:py-5"
      aria-roledescription="carousel"
      aria-label="Trình chiếu Dòng Ký Ức 15 Năm"
    >
      {/* Subtle curved dashed clothesline SVG */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 240"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 top-[20%] z-0 h-44 w-full opacity-60"
      >
        <path
          d="M -20 135 Q 420 215 860 110 T 1460 32"
          fill="none"
          stroke="#475569"
          strokeWidth="2.5"
          strokeDasharray="7 9"
          strokeLinecap="round"
        />
      </svg>

      {/* Top Editorial Header */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-4 pr-20">
        <div className="flex items-start gap-3.5">
          <img
            src="/images/logo-tcdn4.png"
            alt="Logo TCDN4"
            className="mt-0.5 h-11 w-11 rounded-xl bg-white p-1 object-contain shadow-xs ring-1 ring-slate-200/90"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-[0.2em] text-ueh">
                Mục 2 • Dòng Ký Ức 15 Năm (TV Nhà hàng)
              </span>
              {currentSlide?.kind === "polaroid" && (
                <>
                  <span className="text-slate-300">•</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200">
                    {currentSlide.frame.mediaType === "video" ? (
                      <>
                        <Film size={11} className="text-ueh" /> Video · Nhạc nền tạm tắt
                      </>
                    ) : (
                      <>
                        <Camera size={11} className="text-ueh-orange" /> Ảnh{" "}
                        {currentSlide.itemIndexInChapter}/{currentSlide.chapterItemsCount}
                      </>
                    )}
                  </span>
                </>
              )}
            </div>
            <h1 className="mt-0.5 text-2xl font-black tracking-tight text-ueh md:text-3xl">
              {activeHeadline}
            </h1>
            {activeSubline && (
              <p className="mt-0.5 max-w-2xl text-sm font-semibold text-slate-600 md:text-base">
                {activeSubline}
              </p>
            )}
          </div>
        </div>

        {/* Clean Minimalist Auto-Run Controls */}
        <div className="flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/90 px-3 py-1.5 shadow-xs backdrop-blur-md">
          <button
            type="button"
            onClick={() => setAutoPlay((p) => !p)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold transition ${
              autoPlay
                ? "bg-ueh text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            {autoPlay ? <Pause size={13} /> : <Play size={13} />}
            <span>{autoPlay ? "Đang chạy tự động" : "Tạm dừng"}</span>
          </button>

          <div className="hidden items-center gap-1 border-l border-slate-200 pl-2 text-[11px] text-slate-500 sm:flex">
            <Clock size={12} className="text-slate-400" />
            {[4, 5, 7].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => setIntervalSec(sec)}
                className={`rounded-full px-2 py-0.5 font-bold transition ${
                  intervalSec === sec
                    ? "bg-slate-900 text-white"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Clothesline Memory Track */}
      <div className="relative z-10 my-1 flex min-h-0 flex-1 items-center">
        <button
          type="button"
          onClick={() => scrollToSlide(safeActiveIndex - 1)}
          aria-label="Khung trước"
          className="absolute left-0 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white/90 text-slate-800 shadow-md backdrop-blur-md transition hover:scale-105 hover:bg-ueh hover:text-white focus-visible:outline-2 focus-visible:outline-ueh"
        >
          <ChevronLeft size={22} />
        </button>

        <button
          type="button"
          onClick={() => scrollToSlide(safeActiveIndex + 1)}
          aria-label="Khung tiếp theo"
          className="absolute right-0 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white/90 text-slate-800 shadow-md backdrop-blur-md transition hover:scale-105 hover:bg-ueh hover:text-white focus-visible:outline-2 focus-visible:outline-ueh"
        >
          <ChevronRight size={22} />
        </button>

        <div
          ref={trackRef}
          className="stage-polaroid-track no-scrollbar h-full w-full items-center gap-8 px-[12vw] py-4"
          tabIndex={0}
          role="group"
          aria-label="Chuỗi ảnh và video Dòng Ký Ức 15 Năm"
        >
          {slides.map((item, idx) => {
            const isActive = idx === safeActiveIndex;
            const offsetFromActive = idx - safeActiveIndex;

            if (item.kind === "banner") {
              return (
                <div
                  key={item.id}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`1 / ${totalSlides}: Mở đầu Dòng Ký Ức 15 Năm`}
                  onClick={() => scrollToSlide(idx)}
                  className={`flex h-full w-[76vw] max-w-4xl shrink-0 snap-center flex-col items-center justify-center transition-all duration-700 ${
                    isActive ? "scale-100 opacity-100" : "scale-90 opacity-50 hover:opacity-80"
                  }`}
                >
                  <div className="relative w-full rounded-[1.5rem] bg-white p-4 pb-6 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.2)] ring-1 ring-slate-200/90">
                    <div
                      aria-hidden="true"
                      className="absolute -top-6 left-1/2 flex h-11 w-6 -translate-x-1/2 flex-col items-center justify-start rounded-t-sm rounded-b-xs bg-ueh pt-1.5 shadow-md"
                    >
                      <span className="h-2.5 w-2.5 rounded-full bg-[#FAF9F5]" />
                    </div>

                    <div className="relative aspect-[16/9] max-h-[50dvh] w-full overflow-hidden rounded-xl bg-slate-900">
                      <img
                        src={bannerUrl}
                        alt={lecture.bannerTitle}
                        className="h-full w-full object-cover opacity-55"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#002840]/92 via-[#003B5C]/55 to-[#003B5C]/30" />
                      <div className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center text-white">
                        <div className="mb-4 flex items-center gap-3 rounded-full bg-white/95 px-4 py-1.5 shadow-md">
                          <img
                            src="/images/logo-tcdn4.png"
                            alt="TCDN4"
                            className="h-7 object-contain"
                          />
                          <span className="h-4 w-px bg-slate-200" />
                          <img
                            src="/images/logo-ueh.png"
                            alt="UEH"
                            className="h-6 object-contain"
                          />
                        </div>
                        <h2 className="max-w-3xl text-2xl font-black leading-tight tracking-tight sm:text-4xl md:text-5xl">
                          {lecture.bannerTitle}
                        </h2>
                        <p className="mt-3 max-w-xl text-sm font-medium text-sky-100 sm:text-lg">
                          {lecture.bannerSubtitle}
                        </p>
                        {chapterNav.length > 0 && (
                          <p className="mt-3 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold text-amber-200 backdrop-blur-xs">
                            {chapterNav.length} bộ ký ức • {totalSlides - 1} khoảnh khắc thanh xuân
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            const { frame } = item;
            const mediaUrl = resolveMediaUrl(`lecture:frame:${frame.id}`, frame.mediaUrl);
            const isVideo = frame.mediaType === "video";
            const ytId = isVideo ? extractYouTubeId(mediaUrl) : null;
            const baseTilt = frame.tiltDeg ?? (item.orderIndex % 2 === 0 ? -2.4 : 2.2);
            const visualTilt = isActive ? (isVideo ? 0 : baseTilt * 0.3) : baseTilt;
            const archY = Math.min(24, Math.abs(offsetFromActive) * 12);

            return (
              <div
                key={item.id}
                role="group"
                aria-roledescription="slide"
                aria-label={`${idx + 1} / ${totalSlides}: ${item.chapterTitle}`}
                onClick={() => !isActive && scrollToSlide(idx)}
                className={`flex h-full shrink-0 snap-center flex-col items-center justify-center transition-all duration-700 ${
                  isVideo
                    ? "w-[78vw] max-w-4xl"
                    : "w-[68vw] max-w-2xl sm:w-[58vw] lg:w-[50vw]"
                } ${isActive ? "scale-100 opacity-100" : "scale-88 opacity-55 hover:opacity-85 cursor-pointer"}`}
              >
                <div
                  className="relative flex w-full flex-col rounded-[1.35rem] bg-white p-3.5 pb-5 shadow-[0_24px_55px_-14px_rgba(15,23,42,0.22)] ring-1 ring-slate-200/90 transition-transform duration-700 md:p-4 md:pb-6"
                  style={{
                    transform: `translateY(${archY}px) rotate(${visualTilt}deg)`,
                  }}
                >
                  <div
                    aria-hidden="true"
                    className={`absolute -top-6 left-1/2 flex h-11 w-6 -translate-x-1/2 flex-col items-center justify-start rounded-t-sm rounded-b-xs pt-1.5 shadow-md ${
                      isVideo ? "bg-ueh" : "bg-ueh-orange"
                    }`}
                  >
                    <span className="h-2.5 w-2.5 rounded-full bg-[#FAF9F5]" />
                  </div>

                  {/* Polaroid Media Window */}
                  <div
                    className={`relative w-full overflow-hidden rounded-xl bg-slate-950 ${
                      isVideo ? "aspect-video max-h-[50dvh]" : "aspect-[16/10] max-h-[48dvh]"
                    }`}
                  >
                    {isVideo ? (
                      ytId ? (
                        <iframe
                          src={(() => {
                            const qs = new URLSearchParams({
                              rel: "0",
                              modestbranding: "1",
                            });
                            if (isActive) qs.set("autoplay", "1");
                            if (frame.videoStartSec && frame.videoStartSec > 0) {
                              qs.set("start", String(Math.floor(frame.videoStartSec)));
                            }
                            if (
                              frame.videoEndSec &&
                              frame.videoEndSec > (frame.videoStartSec || 0)
                            ) {
                              qs.set("end", String(Math.ceil(frame.videoEndSec)));
                            }
                            return `https://www.youtube.com/embed/${ytId}?${qs.toString()}`;
                          })()}
                          title={item.chapterTitle || "Video kỷ niệm"}
                          allow="autoplay; fullscreen; encrypted-media"
                          allowFullScreen
                          className="h-full w-full border-0"
                        />
                      ) : mediaUrl ? (
                        <>
                          <video
                            ref={(el) => {
                              videoRefs.current[frame.id] = el;
                            }}
                            src={mediaUrl}
                            playsInline
                            controls
                            onPlay={() => {
                              setActiveVideoPlaying(true);
                              onVideoPlayStateChange(true);
                            }}
                            onPause={() => {
                              setActiveVideoPlaying(false);
                              onVideoPlayStateChange(false);
                            }}
                            onTimeUpdate={(e) => {
                              const vEnd =
                                frame.videoEndSec &&
                                frame.videoEndSec > (frame.videoStartSec || 0)
                                  ? frame.videoEndSec
                                  : null;
                              if (
                                isActive &&
                                vEnd &&
                                e.currentTarget.currentTime >= vEnd - 0.12 &&
                                videoTrimAdvancedRef.current !== frame.id
                              ) {
                                videoTrimAdvancedRef.current = frame.id;
                                e.currentTarget.pause();
                                setActiveVideoPlaying(false);
                                onVideoPlayStateChange(false);
                                if (autoPlay) {
                                  scrollToSlide(idx + 1);
                                }
                              }
                            }}
                            onEnded={() => {
                              setActiveVideoPlaying(false);
                              onVideoPlayStateChange(false);
                              if (autoPlay && videoTrimAdvancedRef.current !== frame.id) {
                                videoTrimAdvancedRef.current = frame.id;
                                scrollToSlide(idx + 1);
                              }
                            }}
                            className="h-full w-full bg-black object-contain"
                          />
                          {isActive && videoMutedNotice && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const v = videoRefs.current[frame.id];
                                if (v) {
                                  v.muted = false;
                                  setVideoMutedNotice(false);
                                }
                              }}
                              className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-md hover:bg-ueh-orange"
                            >
                              <VolumeX size={13} /> Bật tiếng video
                            </button>
                          )}
                        </>
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-400">
                          <Film size={36} />
                          <p className="text-sm font-semibold">Chưa gắn video cho khung này</p>
                        </div>
                      )
                    ) : mediaUrl ? (
                      <>
                        <img
                          src={mediaUrl}
                          alt=""
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-xl"
                        />
                        <img
                          src={mediaUrl}
                          alt={frame.caption || item.chapterTitle}
                          className={`relative z-10 h-full w-full object-contain transition-transform duration-[6500ms] ease-out ${
                            isActive ? "scale-[1.03]" : "scale-100"
                          }`}
                        />
                      </>
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-400">
                        <Camera size={36} />
                        <p className="text-sm font-semibold">Chưa gắn ảnh cho khung này</p>
                      </div>
                    )}

                    {/* Top-left milestone & chapter pill */}
                    <div className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/92 px-3 py-1 text-[11px] font-extrabold text-ueh shadow-xs backdrop-blur-xs">
                      {isVideo ? (
                        <Film size={12} className="text-ueh" />
                      ) : (
                        <FolderOpen size={12} className="text-ueh-orange" />
                      )}
                      <span>
                        {item.chapterTimeLabel || item.chapterTitle}
                      </span>
                    </div>
                  </div>

                  {/* Clean Polaroid Bottom Caption Strip */}
                  <div className="mt-3.5 flex items-center justify-between gap-3 px-1">
                    <p className="flex-1 font-sans text-base font-bold leading-snug tracking-tight text-slate-800 md:text-lg">
                      {frame.caption || `${item.chapterTitle} • Ký ức TCDN4 K33`}
                    </p>
                    {isVideo && isActive && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="hidden items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600 sm:inline-flex">
                          <Volume2 size={12} className="text-ueh" />
                          {frame.videoStartSec || frame.videoEndSec
                            ? `${formatSecToTime(frame.videoStartSec || 0) || "0:00"} → ${
                                frame.videoEndSec ? formatSecToTime(frame.videoEndSec) : "Hết"
                              }`
                            : "Nhạc nền đã tắt"}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            scrollToSlide(idx + 1);
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-ueh px-3 py-1 text-[11px] font-bold text-white hover:bg-ueh-light"
                        >
                          <SkipForward size={12} /> Tiếp
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Chapter Timeline Bar (jump straight to Banner or any of the 6 memory folders!) */}
      <nav
        aria-label="Danh sách các bộ ảnh Dòng Ký Ức 15 Năm"
        className="relative z-10 flex items-center justify-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
      >
        <button
          type="button"
          onClick={() => scrollToSlide(0)}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
            safeActiveIndex === 0
              ? "bg-ueh text-white shadow-sm ring-2 ring-ueh/20"
              : "bg-white/85 text-slate-600 ring-1 ring-slate-200 hover:bg-white hover:text-slate-900"
          }`}
        >
          <span>Mở đầu</span>
        </button>

        {chapterNav.length > 0 ? (
          chapterNav.map((ch) => {
            const isCurrentChapter =
              currentSlide?.kind === "polaroid" && currentSlide.chapterId === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                aria-current={isCurrentChapter ? "true" : undefined}
                onClick={() => scrollToSlide(ch.firstSlideIndex)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                  isCurrentChapter
                    ? "bg-ueh text-white shadow-sm ring-2 ring-ueh/20"
                    : "bg-white/85 text-slate-700 ring-1 ring-slate-200 hover:bg-white hover:text-ueh"
                }`}
              >
                <span className={isCurrentChapter ? "text-amber-300" : "text-ueh-orange"}>
                  {ch.order}.
                </span>
                <span className="max-w-[170px] truncate">{ch.title}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                    isCurrentChapter
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {isCurrentChapter && currentSlide.kind === "polaroid"
                    ? `${currentSlide.itemIndexInChapter}/${ch.itemsCount}`
                    : ch.itemsCount}
                </span>
              </button>
            );
          })
        ) : (
          <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-slate-500 ring-1 ring-slate-200">
            Vào Quản trị Mục 2 để nạp ảnh vào 6 bộ Dòng Ký Ức 15 Năm
          </span>
        )}
      </nav>

      <p className="sr-only" role="status" aria-live="polite">
        Đang chiếu khung {safeActiveIndex + 1} trên {totalSlides}
      </p>
    </section>
  );
}
