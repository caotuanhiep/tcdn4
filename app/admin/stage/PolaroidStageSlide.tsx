"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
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
  resolveMediaUrl: (key: string, fallbackUrl: string) => string;
  onVideoPlayStateChange: (playing: boolean) => void;
}

type SlideItem =
  | { kind: "banner"; id: string; milestone: string }
  | { kind: "polaroid"; id: string; frame: PolaroidFrame; orderIndex: number };

export default function PolaroidStageSlide({
  lecture,
  eventTitle,
  resolveMediaUrl,
  onVideoPlayStateChange,
}: PolaroidStageSlideProps) {
  const slides: SlideItem[] = useMemo(() => {
    return [
      { kind: "banner", id: "welcome-banner", milestone: "Chào mừng" },
      ...lecture.frames.map((frame, idx) => ({
        kind: "polaroid" as const,
        id: frame.id,
        frame,
        orderIndex: idx,
      })),
    ];
  }, [lecture.frames]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(lecture.autoSlideEnabled ?? true);
  const [intervalSec, setIntervalSec] = useState(Math.max(3, lecture.slideIntervalSec || 6));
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
      const track = trackRef.current;
      if (!track) return;
      const targetEl = track.children[wrapped] as HTMLElement | undefined;
      if (targetEl) {
        const left = targetEl.offsetLeft - (track.clientWidth - targetEl.clientWidth) / 2;
        track.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
      }
    },
    [totalSlides]
  );

  // Sync video playback when switching active slide (supports videoStartSec -> videoEndSec trim!)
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
          // Auto-advance YouTube trimmed clip after (end - start) seconds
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

  // Auto-advance timer: slides automatically through Banner -> Images -> waits for Video to finish -> next Images!
  useEffect(() => {
    if (!autoPlay || totalSlides <= 1) return;
    if (
      currentSlide?.kind === "polaroid" &&
      currentSlide.frame.mediaType === "video" &&
      activeVideoPlaying
    ) {
      // Wait for the video's onEnded handler to advance cleanly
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
      ? currentSlide.frame.milestone || `Ký ức #${currentSlide.orderIndex + 1}`
      : eventTitle;

  const activeSubline =
    currentSlide?.kind === "banner"
      ? lecture.bannerSubtitle
      : currentSlide?.kind === "polaroid"
      ? currentSlide.frame.caption || "Khoảnh khắc đáng nhớ của TCDN4 K33 UEH"
      : "";

  return (
    <section
      className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-b from-[#FAF9F5] via-[#F4F1EA] to-[#EAE6DC] px-5 py-5 text-slate-900 md:px-10 md:py-7"
      aria-roledescription="carousel"
      aria-label="Trình chiếu Polaroid 15 năm tại giảng đường"
    >
      {/* Subtle curved dashed clothesline SVG sweeping behind hanging Polaroids (inspired by reference) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 240"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 top-[21%] z-0 h-44 w-full opacity-65"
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

      {/* Top Editorial Header (clean UEH typography — high legibility on lecture projector) */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-4 pr-20">
        <div className="flex items-start gap-3.5">
          <img
            src="/images/logo-tcdn4.png"
            alt="Logo TCDN4"
            className="mt-0.5 h-11 w-11 rounded-xl bg-white p-1 object-contain shadow-xs ring-1 ring-slate-200/90"
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-[0.2em] text-ueh">
                {eventTitle}
              </span>
              <span className="text-slate-300">•</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200">
                {currentSlide?.kind === "polaroid" && currentSlide.frame.mediaType === "video" ? (
                  <>
                    <Film size={11} className="text-ueh" /> Video kỷ niệm
                  </>
                ) : (
                  <>
                    <Camera size={11} className="text-ueh-orange" /> Ảnh Polaroid
                  </>
                )}
              </span>
            </div>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-ueh md:text-3xl">
              {activeHeadline}
            </h1>
            {activeSubline && (
              <p className="mt-0.5 max-w-2xl text-sm font-medium text-slate-600 md:text-base">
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
            {[4, 6, 9].map((sec) => (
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

      {/* Main Clothesline Polaroid Track */}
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
          aria-label="Chuỗi ảnh và video Polaroid 15 năm"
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
                  aria-label={`1 / ${totalSlides}: Banner chào mừng`}
                  onClick={() => scrollToSlide(idx)}
                  className={`flex h-full w-[76vw] max-w-4xl shrink-0 snap-center flex-col items-center justify-center transition-all duration-700 ${
                    isActive ? "scale-100 opacity-100" : "scale-90 opacity-50 hover:opacity-80"
                  }`}
                >
                  <div className="relative w-full rounded-[1.5rem] bg-white p-4 pb-6 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.2)] ring-1 ring-slate-200/90">
                    {/* Signature Clothesline Clip Pin (UEH Teal) */}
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
            const baseTilt = frame.tiltDeg ?? (item.orderIndex % 2 === 0 ? -2.8 : 2.4);
            const visualTilt = isActive ? (isVideo ? 0 : baseTilt * 0.35) : baseTilt;
            // Slight vertical arch matching the curved clothesline
            const archY = Math.min(26, Math.abs(offsetFromActive) * 14);

            return (
              <div
                key={item.id}
                role="group"
                aria-roledescription="slide"
                aria-label={`${idx + 1} / ${totalSlides}: ${frame.milestone}`}
                onClick={() => !isActive && scrollToSlide(idx)}
                className={`flex h-full shrink-0 snap-center flex-col items-center justify-center transition-all duration-700 ${
                  isVideo
                    ? "w-[78vw] max-w-4xl"
                    : "w-[68vw] max-w-2xl sm:w-[58vw] lg:w-[50vw]"
                } ${isActive ? "scale-100 opacity-100" : "scale-88 opacity-55 hover:opacity-85 cursor-pointer"}`}
              >
                {/* Clean Rounded Polaroid Card Hanging from Wire */}
                <div
                  className="relative flex w-full flex-col rounded-[1.35rem] bg-white p-3.5 pb-5 shadow-[0_24px_55px_-14px_rgba(15,23,42,0.22)] ring-1 ring-slate-200/90 transition-transform duration-700 md:p-4 md:pb-6"
                  style={{
                    transform: `translateY(${archY}px) rotate(${visualTilt}deg)`,
                  }}
                >
                  {/* Signature Colored Hanging Clip Tag with Punched Eyelet Hole */}
                  <div
                    aria-hidden="true"
                    className={`absolute -top-6 left-1/2 flex h-11 w-6 -translate-x-1/2 flex-col items-center justify-start rounded-t-sm rounded-b-xs pt-1.5 shadow-md ${
                      isVideo ? "bg-ueh" : "bg-ueh-orange"
                    }`}
                  >
                    <span className="h-2.5 w-2.5 rounded-full bg-[#FAF9F5]" />
                  </div>

                  {/* Polaroid Media Window (16:9 TV proportional + uncropped image fit) */}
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
                          title={frame.milestone || "Video kỷ niệm"}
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
                          alt={frame.caption || frame.milestone}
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

                    {/* Subtle top-left media badge */}
                    <div className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/92 px-3 py-1 text-[11px] font-extrabold text-ueh shadow-xs backdrop-blur-xs">
                      {isVideo ? <Film size={12} className="text-ueh" /> : <Camera size={12} className="text-ueh-orange" />}
                      <span>{frame.milestone || `Mốc #${item.orderIndex + 1}`}</span>
                    </div>
                  </div>

                  {/* Clean Polaroid Bottom Strip (Vietnamese-friendly Inter font, zero diacritic issues) */}
                  <div className="mt-3.5 flex items-center justify-between gap-3 px-1">
                    <p className="flex-1 font-sans text-base font-bold leading-snug tracking-tight text-slate-800 md:text-lg">
                      {frame.caption || "Ký ức 15 năm TCDN4 K33 UEH"}
                    </p>
                    {isVideo && isActive && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="hidden items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600 sm:inline-flex">
                          <Volume2 size={12} className="text-ueh" />
                          {frame.videoStartSec || frame.videoEndSec
                            ? `${formatSecToTime(frame.videoStartSec || 0) || "0:00"} → ${
                                frame.videoEndSec ? formatSecToTime(frame.videoEndSec) : "Hết"
                              }`
                            : "Tự chuyển sau video"}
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

      {/* Bottom Sequence Timeline Strip (shows photo vs video sequence clearly) */}
      <nav
        aria-label="Chuỗi mốc Polaroid"
        className="relative z-10 flex items-center justify-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
      >
        {slides.map((item, idx) => {
          const isCurrent = idx === safeActiveIndex;
          const isVid = item.kind === "polaroid" && item.frame.mediaType === "video";
          const label =
            item.kind === "banner"
              ? "Banner"
              : item.frame.milestone?.split("•")[0]?.trim() || `#${item.orderIndex + 1}`;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isCurrent ? "true" : undefined}
              onClick={() => scrollToSlide(idx)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-ueh ${
                isCurrent
                  ? "bg-ueh text-white shadow-sm ring-2 ring-ueh/20"
                  : isVid
                  ? "bg-white text-ueh ring-1 ring-ueh/30 hover:bg-slate-50"
                  : "bg-white/80 text-slate-600 ring-1 ring-slate-200 hover:bg-white hover:text-slate-900"
              }`}
            >
              {isVid ? (
                <Film size={11} className={isCurrent ? "text-amber-300" : "text-ueh-orange"} />
              ) : (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isCurrent ? "bg-ueh-orange" : "bg-slate-400"
                  }`}
                />
              )}
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <p className="sr-only" role="status" aria-live="polite">
        Đang chiếu khung {safeActiveIndex + 1} trên {totalSlides}
      </p>
    </section>
  );
}
