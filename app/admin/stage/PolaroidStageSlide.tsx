"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Sparkles,
  Film,
  Camera,
  Clock,
} from "lucide-react";
import type { PolaroidFrame, StageConfig } from "@/lib/stage";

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
    const list: SlideItem[] = [
      { kind: "banner", id: "welcome-banner", milestone: "Chào mừng" },
      ...lecture.frames.map((frame, idx) => ({
        kind: "polaroid" as const,
        id: frame.id,
        frame,
        orderIndex: idx,
      })),
    ];
    return list;
  }, [lecture.frames]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(lecture.autoSlideEnabled ?? true);
  const [intervalSec, setIntervalSec] = useState(Math.max(3, lecture.slideIntervalSec || 6));
  const [activeVideoPlaying, setActiveVideoPlaying] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

  const totalSlides = slides.length;
  const safeActiveIndex = Math.min(activeIndex, Math.max(0, totalSlides - 1));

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

  // Sync video playback when switching active slide
  useEffect(() => {
    let anyPlaying = false;
    slides.forEach((s, idx) => {
      if (s.kind !== "polaroid" || s.frame.mediaType !== "video") return;
      const vid = videoRefs.current[s.frame.id];
      if (!vid) return;
      if (idx === safeActiveIndex) {
        vid.currentTime = 0;
        const playPromise = vid.play();
        anyPlaying = true;
        if (playPromise) {
          playPromise.catch(() => {
            // Autoplay with audio might be blocked if not muted; retry muted
            vid.muted = true;
            void vid.play().catch(() => {});
          });
        }
      } else {
        vid.pause();
      }
    });
    setActiveVideoPlaying(anyPlaying);
    onVideoPlayStateChange(anyPlaying);
  }, [safeActiveIndex, slides, onVideoPlayStateChange]);

  // Clean up video playing state on unmount
  useEffect(() => {
    return () => {
      onVideoPlayStateChange(false);
    };
  }, [onVideoPlayStateChange]);

  // Auto-advance timer (skips when current slide is a video, because video's onEnded advances it)
  useEffect(() => {
    if (!autoPlay || totalSlides <= 1) return;
    const current = slides[safeActiveIndex];
    if (current?.kind === "polaroid" && current.frame.mediaType === "video" && activeVideoPlaying) {
      return;
    }
    const waitMs =
      current?.kind === "polaroid" && current.frame.durationSec
        ? Math.max(3, current.frame.durationSec) * 1000
        : intervalSec * 1000;

    const timer = setTimeout(() => {
      scrollToSlide(safeActiveIndex + 1);
    }, waitMs);

    return () => clearTimeout(timer);
  }, [autoPlay, totalSlides, slides, safeActiveIndex, intervalSec, activeVideoPlaying, scrollToSlide]);

  // Keyboard arrow navigation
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

  const bannerUrl = resolveMediaUrl("lecture:banner", lecture.bannerImageUrl || "/images/ueh-group.jpg");

  return (
    <section
      className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-br from-[#071B2C] via-[#0B2A44] to-[#1D172B] px-4 py-5 text-white md:px-8 md:py-6"
      aria-roledescription="carousel"
      aria-label="Trình chiếu Polaroid 15 năm tại giảng đường"
    >
      {/* Decorative warm fairy lights along top string */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-24 opacity-60"
        style={{
          background:
            "radial-gradient(circle at 12% 20%, rgba(245,168,0,0.45) 0%, transparent 18%), radial-gradient(circle at 34% 12%, rgba(251,191,36,0.4) 0%, transparent 16%), radial-gradient(circle at 58% 18%, rgba(232,119,34,0.38) 0%, transparent 18%), radial-gradient(circle at 82% 14%, rgba(253,224,71,0.4) 0%, transparent 16%)",
        }}
      />

      {/* Top Header Strip */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src="/images/logo-tcdn4-transparent.png"
            alt="Logo TCDN4"
            className="h-10 w-10 rounded-full bg-white/10 p-1 object-contain ring-1 ring-amber-300/40"
          />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-amber-300">
              {eventTitle} • GIẢNG ĐƯỜNG
            </p>
            <h2 className="text-base font-black tracking-tight text-white md:text-lg">
              {slides[safeActiveIndex]?.kind === "banner"
                ? lecture.bannerTitle
                : slides[safeActiveIndex]?.kind === "polaroid"
                ? slides[safeActiveIndex].frame.milestone || "Ký ức 15 năm TCDN4"
                : ""}
            </h2>
          </div>
        </div>

        {/* Auto-slide & speed controls */}
        <div className="flex items-center gap-2 rounded-full border border-white/15 bg-slate-950/45 px-3 py-1.5 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setAutoPlay((p) => !p)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition ${
              autoPlay
                ? "bg-amber-400 text-slate-950"
                : "bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            {autoPlay ? <Pause size={13} /> : <Play size={13} />}
            <span>{autoPlay ? "Đang tự trượt" : "Tạm dừng"}</span>
          </button>

          <div className="hidden items-center gap-1 text-[11px] text-slate-300 sm:flex">
            <Clock size={12} className="text-amber-300" />
            {[4, 6, 9].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => setIntervalSec(sec)}
                className={`rounded-full px-2 py-0.5 font-bold transition ${
                  intervalSec === sec
                    ? "bg-white/20 text-amber-300"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Carousel Stage */}
      <div className="relative z-10 my-2 flex min-h-0 flex-1 items-center">
        {/* Previous / Next Controls */}
        <button
          type="button"
          onClick={() => scrollToSlide(safeActiveIndex - 1)}
          aria-label="Khung trước"
          className="absolute left-1 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-slate-950/60 text-white backdrop-blur-md transition hover:scale-105 hover:bg-amber-400 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-amber-300"
        >
          <ChevronLeft size={22} />
        </button>

        <button
          type="button"
          onClick={() => scrollToSlide(safeActiveIndex + 1)}
          aria-label="Khung tiếp theo"
          className="absolute right-1 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-slate-950/60 text-white backdrop-blur-md transition hover:scale-105 hover:bg-amber-400 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-amber-300"
        >
          <ChevronRight size={22} />
        </button>

        {/* Subtle decorative rope line behind Polaroids */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[14%] h-[2px] bg-gradient-to-r from-transparent via-amber-200/35 to-transparent"
        />

        <div
          ref={trackRef}
          className="stage-polaroid-track no-scrollbar h-full w-full items-center gap-8 px-[8vw]"
          tabIndex={0}
          role="group"
          aria-label="Các mốc kỷ niệm Polaroid"
        >
          {slides.map((item, idx) => {
            const isActive = idx === safeActiveIndex;

            if (item.kind === "banner") {
              return (
                <div
                  key={item.id}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`1 / ${totalSlides}: Banner chào mừng`}
                  onClick={() => scrollToSlide(idx)}
                  className={`flex h-full w-[82vw] max-w-5xl shrink-0 snap-center flex-col items-center justify-center transition-all duration-700 ${
                    isActive ? "scale-100 opacity-100" : "scale-92 opacity-50"
                  }`}
                >
                  <div className="relative flex h-[62vh] max-h-[560px] w-full flex-col overflow-hidden rounded-[2rem] border-2 border-amber-300/40 bg-slate-900 shadow-2xl">
                    <img
                      src={bannerUrl}
                      alt={lecture.bannerTitle}
                      className="absolute inset-0 h-full w-full object-cover opacity-55"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#061828]/95 via-[#061828]/55 to-[#061828]/40" />
                    <div className="relative z-10 flex h-full flex-col items-center justify-center px-8 text-center">
                      <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-300/50 bg-amber-400/20 px-5 py-1.5 text-xs font-extrabold uppercase tracking-[0.22em] text-amber-200 backdrop-blur-sm">
                        <Sparkles size={14} /> Kỷ niệm 15 năm tốt nghiệp • 2011 – 2026
                      </span>
                      <h1 className="max-w-4xl text-3xl font-black leading-tight tracking-tight text-white drop-shadow-lg sm:text-5xl md:text-6xl">
                        {lecture.bannerTitle}
                      </h1>
                      <p className="mt-4 max-w-2xl text-base font-medium text-amber-100/95 sm:text-xl">
                        {lecture.bannerSubtitle}
                      </p>
                      <div className="mt-7 flex items-center gap-4">
                        <img
                          src="/images/logo-ueh.png"
                          alt="UEH"
                          className="h-11 rounded-lg bg-white/95 px-2.5 py-1 object-contain shadow"
                        />
                        <img
                          src="/images/logo-tcdn4.png"
                          alt="TCDN4"
                          className="h-11 rounded-lg bg-white/95 px-2.5 py-1 object-contain shadow"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            const { frame } = item;
            const mediaUrl = resolveMediaUrl(`lecture:frame:${frame.id}`, frame.mediaUrl);
            const tilt = frame.tiltDeg ?? (item.orderIndex % 2 === 0 ? -2 : 2);

            return (
              <div
                key={item.id}
                role="group"
                aria-roledescription="slide"
                aria-label={`${idx + 1} / ${totalSlides}: ${frame.milestone}`}
                onClick={() => scrollToSlide(idx)}
                className={`flex h-full w-[78vw] max-w-4xl shrink-0 snap-center flex-col items-center justify-center py-4 transition-all duration-700 ${
                  isActive ? "scale-100 opacity-100" : "scale-90 opacity-45 hover:opacity-75"
                }`}
              >
                {/* Polaroid Card */}
                <div
                  className="relative flex w-full max-w-3xl flex-col rounded-sm bg-[#FAF7F0] p-4 pb-6 text-slate-800 shadow-[0_28px_60px_-15px_rgba(0,0,0,0.65)] ring-1 ring-white/40 transition-transform duration-700 md:p-5 md:pb-7"
                  style={{
                    transform: `rotate(${isActive ? tilt * 0.45 : tilt}deg)`,
                  }}
                >
                  {/* Wooden clip / pin at top center */}
                  <div
                    aria-hidden="true"
                    className="absolute -top-4 left-1/2 flex h-7 w-14 -translate-x-1/2 items-center justify-center rounded-sm bg-gradient-to-b from-amber-300 to-amber-500 shadow-md ring-1 ring-amber-700/30"
                  >
                    <div className="h-1.5 w-8 rounded-full bg-amber-900/25" />
                  </div>

                  {/* Milestone Pill */}
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-ueh px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-300 shadow-xs">
                      {frame.mediaType === "video" ? <Film size={13} /> : <Camera size={13} />}
                      {frame.milestone || `Mốc #${item.orderIndex + 1}`}
                    </span>
                    <span className="text-xs font-bold text-slate-400">
                      #{item.orderIndex + 1} / {lecture.frames.length}
                    </span>
                  </div>

                  {/* Media Frame (16:9 cinema inside Polaroid) */}
                  <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[2px] bg-slate-900 shadow-inner">
                    {frame.mediaType === "video" ? (
                      mediaUrl ? (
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
                          onEnded={() => {
                            setActiveVideoPlaying(false);
                            onVideoPlayStateChange(false);
                            if (autoPlay) {
                              scrollToSlide(idx + 1);
                            }
                          }}
                          className="h-full w-full object-contain bg-black"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-400">
                          <Film size={36} />
                          <p className="text-sm font-semibold">Chưa gắn video cho khung này</p>
                        </div>
                      )
                    ) : mediaUrl ? (
                      <img
                        src={mediaUrl}
                        alt={frame.caption || frame.milestone}
                        className={`h-full w-full object-cover transition-transform duration-[6000ms] ease-out ${
                          isActive ? "scale-105" : "scale-100"
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-400">
                        <Camera size={36} />
                        <p className="text-sm font-semibold">Chưa gắn ảnh cho khung này</p>
                      </div>
                    )}
                  </div>

                  {/* Handwritten-style Polaroid Caption */}
                  <div className="mt-4 flex flex-col items-center justify-center px-2 text-center">
                    <p
                      className="text-lg font-bold italic leading-snug text-slate-800 md:text-2xl"
                      style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
                    >
                      “{frame.caption || "Khoảnh khắc đáng nhớ của TCDN4 K33 UEH"}”
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Milestone Timeline Dots */}
      <nav
        aria-label="Chọn mốc Polaroid"
        className="relative z-10 flex items-center justify-center gap-2 overflow-x-auto pb-1 no-scrollbar"
      >
        {slides.map((item, idx) => {
          const isCurrent = idx === safeActiveIndex;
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
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-amber-300 ${
                isCurrent
                  ? "bg-amber-400 text-slate-950 shadow-md ring-2 ring-amber-200/70"
                  : "bg-white/10 text-slate-200 hover:bg-white/20"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${isCurrent ? "bg-slate-950" : "bg-amber-300/70"}`}
              />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Polite status announcer for accessibility */}
      <p className="sr-only" role="status" aria-live="polite">
        Đang chiếu khung {safeActiveIndex + 1} trên {totalSlides}
      </p>
    </section>
  );
}
