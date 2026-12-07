"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  Baby,
  Cake,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  Film,
  Flame,
  Gamepad2,
  Heart,
  MapPin,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Plane,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Video,
  Volume2,
  VolumeX,
  Wind,
  X,
  XCircle,
} from "lucide-react";
import {
  extractYouTubeId,
  formatSecToTime,
  STAGE_SECTIONS,
  type StageConfig,
  type StageSectionId,
} from "@/lib/stage";
import { stageSfx } from "@/lib/stage-audio";
import PolaroidStageSlide from "./PolaroidStageSlide";
import StageConfetti from "./StageConfetti";

interface StagePresenterProps {
  open: boolean;
  initialSection: StageSectionId;
  config: StageConfig;
  localOverrides: Record<string, string>;
  onClose: () => void;
}

export default function StagePresenter({
  open,
  initialSection,
  config,
  localOverrides,
  onClose,
}: StagePresenterProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const envelopeRafRef = useRef<number>(0);
  const targetGainRef = useRef<number>(0.75);
  const currentGainRef = useRef<number>(0.75);

  const [section, setSection] = useState<StageSectionId>(initialSection);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [confettiKey, setConfettiKey] = useState(0);

  // Audio states
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [masterVolume, setMasterVolume] = useState(0.75);
  const [videoPlayingDuck, setVideoPlayingDuck] = useState(false);

  // Interactive states per section
  const [coverModeOverride, setCoverModeOverride] = useState<Record<string, "cover" | "detail">>({});
  const [farAwayFocusIdx, setFarAwayFocusIdx] = useState<number | null>(null);
  const [revealedF1Ids, setRevealedF1Ids] = useState<Record<string, boolean>>({});
  const [transformFilter, setTransformFilter] = useState<"all" | "most_changed" | "unchanged">("all");
  const [transformIdx, setTransformIdx] = useState(0);
  const [transformRevealed, setTransformRevealed] = useState<Record<string, boolean>>({});
  const [singleIdx, setSingleIdx] = useState(0);
  const [singleAutoPlay, setSingleAutoPlay] = useState(true);
  const [candlesLit, setCandlesLit] = useState(true);
  const [remoteVideoIdx, setRemoteVideoIdx] = useState(0);

  // Mini-game states
  const [gameRoundIdx, setGameRoundIdx] = useState(0);
  const [gameTimeLeft, setGameTimeLeft] = useState(45);
  const [gameTimerRunning, setGameTimerRunning] = useState(false);
  const [gameShowAnswers, setGameShowAnswers] = useState(false);
  const [gameCheckedAnswers, setGameCheckedAnswers] = useState<Record<string, boolean>>({});
  const [gameScore, setGameScore] = useState(0);

  const triggerFireworks = useCallback(() => {
    setConfettiKey((k) => k + 1);
  }, []);

  const resolveMediaUrl = useCallback(
    (key: string, fallbackUrl: string) => {
      return localOverrides[key] || fallbackUrl || "";
    },
    [localOverrides]
  );

  // Sync initialSection whenever opened
  useEffect(() => {
    if (open) {
      setSection(initialSection);
      setFarAwayFocusIdx(null);
      setTransformIdx(0);
      setSingleIdx(0);
      setRemoteVideoIdx(0);
      setGameRoundIdx(0);
      setCandlesLit(true);
    }
  }, [open, initialSection]);

  // Open / close native <dialog> via showModal()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      if (dialog.open) {
        dialog.close();
      }
    }
  }, [open]);

  // Listen to fullscreenchange
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    try {
      if (!document.fullscreenElement) {
        await dialog.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if unsupported
    }
  }, []);

  // Section audio resolution + auto-play with start/end trim & fade-in / fade-out
  const currentAudioCfg = config.audio[section];
  const currentMusicUrl = resolveMediaUrl(`audio:${section}`, currentAudioCfg?.musicUrl || "");
  const audioStartSec = Math.max(0, currentAudioCfg?.startSec ?? 0);
  const audioEndSec =
    currentAudioCfg?.endSec && currentAudioCfg.endSec > audioStartSec
      ? currentAudioCfg.endSec
      : null;
  const audioFadeInSec = Math.max(0, currentAudioCfg?.fadeInSec ?? 1.5);
  const audioFadeOutSec = Math.max(0, currentAudioCfg?.fadeOutSec ?? 2);
  const audioLoop = currentAudioCfg?.loop ?? true;

  // Keep target gain updated smoothly (muted / slider / video ducking)
  useEffect(() => {
    targetGainRef.current = muted ? 0 : videoPlayingDuck ? masterVolume * 0.14 : masterVolume;
  }, [muted, masterVolume, videoPlayingDuck]);

  useEffect(() => {
    if (!open) {
      cancelAnimationFrame(envelopeRafRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      setMusicPlaying(false);
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;

    cancelAnimationFrame(envelopeRafRef.current);

    const baseVol = currentAudioCfg?.volume ?? 0.75;
    setMasterVolume(baseVol);
    targetGainRef.current = muted ? 0 : videoPlayingDuck ? baseVol * 0.14 : baseVol;
    currentGainRef.current = targetGainRef.current;

    if (!currentMusicUrl) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      setMusicPlaying(false);
      if (section === "birthday_dec") {
        stageSfx.play("birthday");
      }
      return;
    }

    let cancelled = false;
    // Handle looping manually so startSec / endSec + fadeOut / fadeIn execute seamlessly
    audio.loop = false;
    audio.src = currentMusicUrl;
    audio.volume = audioFadeInSec > 0 ? 0 : targetGainRef.current;

    const startPlaybackAtTrim = () => {
      if (cancelled) return;
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      const safeStart = dur > 0 ? Math.min(audioStartSec, Math.max(0, dur - 0.5)) : audioStartSec;
      try {
        audio.currentTime = safeStart;
      } catch {
        // ignore if not seekable yet
      }
      audio.volume = audioFadeInSec > 0 ? 0 : targetGainRef.current;
      const playPromise = audio.play();
      if (playPromise) {
        playPromise
          .then(() => {
            if (!cancelled) setMusicPlaying(true);
          })
          .catch(() => {
            if (!cancelled) setMusicPlaying(false);
          });
      }
    };

    if (audio.readyState >= 1) {
      startPlaybackAtTrim();
    } else {
      audio.addEventListener("loadedmetadata", startPlaybackAtTrim, { once: true });
      audio.load();
    }

    return () => {
      cancelled = true;
      audio.removeEventListener("loadedmetadata", startPlaybackAtTrim);
    };
  }, [
    open,
    section,
    currentMusicUrl,
    currentAudioCfg?.volume,
    audioStartSec,
    audioFadeInSec,
  ]);

  // Continuous RAF envelope for real-time fade-in, fade-out, smooth ducking, and trim looping
  useEffect(() => {
    if (!open || !currentMusicUrl || !musicPlaying) {
      cancelAnimationFrame(envelopeRafRef.current);
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;

    const tick = () => {
      if (!audio || audio.paused) {
        setMusicPlaying(false);
        return;
      }

      // Smoothly interpolate master/duck gain so ducking & mute never pop
      currentGainRef.current += (targetGainRef.current - currentGainRef.current) * 0.12;

      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      const effectiveEnd = audioEndSec
        ? dur > 0
          ? Math.min(audioEndSec, dur)
          : audioEndSec
        : dur;

      const t = audio.currentTime;
      let env = 1;

      const elapsed = t - audioStartSec;
      if (audioFadeInSec > 0 && elapsed < audioFadeInSec) {
        env = Math.min(env, Math.max(0, elapsed / audioFadeInSec));
      }

      if (effectiveEnd > audioStartSec && audioFadeOutSec > 0) {
        const remaining = effectiveEnd - t;
        if (remaining <= audioFadeOutSec) {
          env = Math.min(env, Math.max(0, remaining / audioFadeOutSec));
        }
      }

      audio.volume = Math.max(0, Math.min(1, currentGainRef.current * env));

      if (effectiveEnd > audioStartSec && t >= effectiveEnd - 0.08) {
        if (audioLoop) {
          audio.currentTime = audioStartSec;
          audio.volume = audioFadeInSec > 0 ? 0 : currentGainRef.current;
        } else {
          audio.pause();
          setMusicPlaying(false);
          return;
        }
      }

      envelopeRafRef.current = requestAnimationFrame(tick);
    };

    envelopeRafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(envelopeRafRef.current);
  }, [
    open,
    currentMusicUrl,
    musicPlaying,
    audioStartSec,
    audioEndSec,
    audioFadeInSec,
    audioFadeOutSec,
    audioLoop,
  ]);

  const toggleMusic = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentMusicUrl) return;
    if (audio.paused) {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      const effectiveEnd = audioEndSec
        ? dur > 0
          ? Math.min(audioEndSec, dur)
          : audioEndSec
        : dur;
      if (
        audio.currentTime < audioStartSec ||
        (effectiveEnd > audioStartSec && audio.currentTime >= effectiveEnd - 0.25)
      ) {
        audio.currentTime = audioStartSec;
      }
      void audio
        .play()
        .then(() => setMusicPlaying(true))
        .catch(() => {});
    } else {
      audio.pause();
      setMusicPlaying(false);
    }
  }, [currentMusicUrl, audioStartSec, audioEndSec]);

  // Reset video ducking on section change
  useEffect(() => {
    setVideoPlayingDuck(false);
  }, [section]);

  // Team singles auto-advance
  useEffect(() => {
    if (!open || section !== "team_singles" || !singleAutoPlay) return;
    const count = config.singles.members.length;
    if (count <= 1) return;
    const timer = setInterval(() => {
      setSingleIdx((i) => (i + 1) % count);
    }, 6000);
    return () => clearInterval(timer);
  }, [open, section, singleAutoPlay, config.singles.members.length]);

  // Mini-game timer
  const activeRound = config.guessGame.rounds[gameRoundIdx] || null;
  useEffect(() => {
    if (activeRound) {
      setGameTimeLeft(activeRound.timeLimitSec || 45);
      setGameTimerRunning(false);
      setGameShowAnswers(false);
      setGameCheckedAnswers({});
    }
  }, [gameRoundIdx, activeRound?.id, activeRound?.timeLimitSec]);

  useEffect(() => {
    if (!open || section !== "game_guess_name" || !gameTimerRunning) return;
    if (gameTimeLeft <= 0) {
      setGameTimerRunning(false);
      stageSfx.play("wrong");
      return;
    }
    const timer = setTimeout(() => setGameTimeLeft((t) => t - 1), 1000);
    return () => clearTimeout(timer);
  }, [open, section, gameTimerRunning, gameTimeLeft]);

  // Global keyboard shortcuts inside stage
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key.toLowerCase() === "m") {
        setMuted((m) => !m);
      } else if (e.key.toLowerCase() === "f") {
        void toggleFullscreen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, toggleFullscreen]);

  const handleClose = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    onClose();
  }, [onClose]);

  const currentMeta = useMemo(
    () => STAGE_SECTIONS.find((s) => s.id === section) || STAGE_SECTIONS[0],
    [section]
  );

  // Filtered transformation pairs
  const filteredPairs = useMemo(
    () =>
      transformFilter === "all"
        ? config.transformation.pairs
        : config.transformation.pairs.filter((p) => p.category === transformFilter),
    [config.transformation.pairs, transformFilter]
  );
  const currentPair = filteredPairs[Math.min(transformIdx, Math.max(0, filteredPairs.length - 1))] || null;

  // Resolved cover URLs for sections 2a, 2b, 2c, 2d
  const farAwayCoverUrl = resolveMediaUrl("cover:far_away", config.farAway.coverImageUrl || "");
  const topF1CoverUrl = resolveMediaUrl("cover:top_f1", config.topF1.coverImageUrl || "");
  const transformationCoverUrl = resolveMediaUrl(
    "cover:transformation",
    config.transformation.coverImageUrl || ""
  );
  const singlesCoverUrl = resolveMediaUrl("cover:singles", config.singles.coverImageUrl || "");

  const isShowingCover = (key: string, coverUrl: string) => {
    if (!coverUrl) return false;
    return (coverModeOverride[key] || "cover") === "cover";
  };

  // Sorted Top F1 winners (Rank 3, 2, 1 or highest first)
  const orderedF1 = useMemo(() => {
    const list = [...config.topF1.winners];
    list.sort((a, b) => (a.rank || 99) - (b.rank || 99));
    return list;
  }, [config.topF1.winners]);

  return (
    <dialog
      ref={dialogRef}
      aria-label="Màn hình trình chiếu sân khấu TCDN4"
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-slate-950 p-0 text-white"
    >
      {/* Hidden background music audio element */}
      <audio ref={audioRef} preload="auto" />

      {/* Confetti / Fireworks Canvas */}
      <StageConfetti burstKey={confettiKey} />

      <div className="relative flex h-dvh w-screen flex-col overflow-hidden bg-slate-950">
        {/* Top-right floating minimal utility buttons (Fullscreen & Close) */}
        <div className="absolute right-4 top-4 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? "Thoát toàn màn hình (F)" : "Toàn màn hình (F)"}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-slate-950/60 text-slate-200 backdrop-blur-md transition hover:bg-white/20 hover:text-white"
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
          <button
            type="button"
            onClick={handleClose}
            title="Đóng trình chiếu (Esc)"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-rose-600/80 text-white backdrop-blur-md transition hover:bg-rose-500"
          >
            <X size={18} />
          </button>
        </div>

        {/* MAIN STAGE CONTENT */}
        <main className="relative min-h-0 flex-1 overflow-hidden">
          {/* 1. GIẢNG ĐƯỜNG: BANNER + POLAROID AUTO-SLIDE */}
          {section === "lecture_polaroid" && (
            <PolaroidStageSlide
              lecture={config.lecture}
              eventTitle={config.eventTitle}
              resolveMediaUrl={resolveMediaUrl}
              onVideoPlayStateChange={setVideoPlayingDuck}
            />
          )}

          {/* 2. NHÀ HÀNG: VIDEO HÀNH TRÌNH 15 NĂM */}
          {section === "gala_journey_video" && (
            <section className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-[#040D18] via-[#071A2F] to-slate-950 px-5 py-4 md:px-10 md:py-6">
              <div className="mb-3 text-center">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-1 text-xs font-extrabold uppercase tracking-[0.2em] text-amber-300">
                  <Film size={13} /> Đêm Gala 15 Năm TCDN4
                </span>
                <h1 className="mt-1.5 text-2xl font-black tracking-tight text-white md:text-4xl">
                  {config.galaJourney.title}
                </h1>
                <p className="mt-0.5 text-xs text-slate-300 md:text-base">
                  {config.galaJourney.subtitle}
                </p>
              </div>

              <div className="relative flex aspect-video w-full max-w-[min(92vw,calc(64dvh*16/9))] max-h-[64dvh] items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-black shadow-[0_30px_90px_rgba(0,0,0,0.75)]">
                {(() => {
                  const vidUrl = resolveMediaUrl("gala:journey_video", config.galaJourney.videoUrl);
                  const ytId = extractYouTubeId(vidUrl);
                  if (ytId) {
                    return (
                      <iframe
                        src={`https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0&modestbranding=1`}
                        title={config.galaJourney.title}
                        allow="autoplay; fullscreen; encrypted-media"
                        allowFullScreen
                        className="h-full w-full border-0"
                      />
                    );
                  }
                  if (vidUrl) {
                    return (
                      <video
                        key={vidUrl}
                        src={vidUrl}
                        poster={config.galaJourney.posterUrl || undefined}
                        controls
                        autoPlay
                        playsInline
                        onPlay={() => setVideoPlayingDuck(true)}
                        onPause={() => setVideoPlayingDuck(false)}
                        onEnded={() => {
                          setVideoPlayingDuck(false);
                          triggerFireworks();
                          stageSfx.play("applause");
                        }}
                        className="h-full w-full object-contain bg-black"
                      />
                    );
                  }
                  return (
                    <div className="flex flex-col items-center justify-center gap-3 px-6 text-center text-slate-400">
                      <Film size={52} className="text-sky-400/70" />
                      <p className="text-lg font-bold text-white">Chưa gắn Video Hành Trình 15 Năm</p>
                      <p className="max-w-md text-sm text-slate-400">
                        Đóng trình chiếu và vào mục <strong>2. Video Hành Trình 15 Năm</strong> để upload video, dán link YouTube/MP4 hoặc nạp file trực tiếp từ ổ cứng máy tính.
                      </p>
                    </div>
                  );
                })()}
              </div>
            </section>
          )}

          {/* 2a. TRAO GIẢI CẢM ƠN TEAM TỪ XA TRỞ VỀ */}
          {section === "award_far_away" && (
            <section className="flex h-full w-full flex-col justify-between overflow-y-auto bg-gradient-to-b from-[#061826] via-[#092133] to-[#05101A] px-6 py-7 md:px-12">
              <div className="flex flex-col items-center text-center">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-1 text-xs font-extrabold uppercase tracking-[0.2em] text-amber-300">
                    <Plane size={13} /> Mục 2a • Team Từ Xa Trở Về
                  </span>
                  {farAwayCoverUrl && (
                    <div className="inline-flex rounded-full border border-white/15 bg-slate-950/60 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setCoverModeOverride((p) => ({ ...p, far_away: "cover" }))}
                        className={`rounded-full px-3 py-1 font-bold transition ${
                          isShowingCover("far_away", farAwayCoverUrl)
                            ? "bg-white text-slate-950"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        Ảnh bìa
                      </button>
                      <button
                        type="button"
                        onClick={() => setCoverModeOverride((p) => ({ ...p, far_away: "detail" }))}
                        className={`rounded-full px-3 py-1 font-bold transition ${
                          !isShowingCover("far_away", farAwayCoverUrl)
                            ? "bg-white text-slate-950"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        Danh sách ({config.farAway.members.length})
                      </button>
                    </div>
                  )}
                </div>
                {!isShowingCover("far_away", farAwayCoverUrl) && (
                  <>
                    <h1 className="mt-3 text-3xl font-black tracking-tight text-white md:text-5xl">
                      {config.farAway.title}
                    </h1>
                    <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-300 md:text-lg">
                      {config.farAway.subtitle}
                    </p>
                  </>
                )}
              </div>

              {isShowingCover("far_away", farAwayCoverUrl) ? (
                <div className="my-auto flex w-full flex-col items-center justify-center py-2">
                  <div className="w-full max-w-[min(92vw,1160px)] overflow-hidden rounded-2xl bg-white p-2 shadow-[0_30px_90px_rgba(0,0,0,0.65)] ring-1 ring-white/20">
                    <img
                      src={farAwayCoverUrl}
                      alt={config.farAway.title}
                      className="max-h-[62dvh] w-full rounded-xl object-contain"
                    />
                  </div>
                </div>
              ) : config.farAway.members.length === 0 ? (
                <div className="my-auto text-center text-slate-300">
                  <Plane size={48} className="mx-auto mb-3 text-slate-400" />
                  <p className="text-lg font-bold">Chưa có ảnh bìa hoặc danh sách Team từ xa</p>
                  <p className="text-sm text-slate-400">
                    Upload <strong>Ảnh bìa bảng giải</strong> hoặc thêm thành viên trong tab quản trị.
                  </p>
                </div>
              ) : farAwayFocusIdx !== null && config.farAway.members[farAwayFocusIdx] ? (
                <div className="my-auto flex flex-col items-center justify-center py-4">
                  {(() => {
                    const m = config.farAway.members[farAwayFocusIdx];
                    return (
                      <div className="relative flex w-full max-w-3xl flex-col items-center rounded-3xl border border-white/15 bg-white/8 p-8 text-center shadow-2xl backdrop-blur-md">
                        <div className="h-32 w-32 overflow-hidden rounded-full border-4 border-amber-300 bg-slate-800 shadow-xl">
                          <img
                            src={m.avatarUrl || "/images/avatar-boy.png"}
                            alt={m.fullName}
                            className="h-full w-full object-cover object-top"
                          />
                        </div>
                        <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-ueh-orange px-4 py-1 text-sm font-black text-white shadow">
                          <MapPin size={15} /> {m.highlight || "Từ phương xa trở về"}
                        </span>
                        <h2 className="mt-3 text-3xl font-black text-white md:text-5xl">
                          {m.fullName}
                        </h2>
                        {m.className && (
                          <p className="mt-1 text-base font-bold text-sky-200">Lớp {m.className}</p>
                        )}
                        {m.note && (
                          <p className="mt-4 max-w-xl text-base italic text-slate-200">
                            “{m.note}”
                          </p>
                        )}

                        <div className="mt-6 flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setFarAwayFocusIdx(
                                (farAwayFocusIdx - 1 + config.farAway.members.length) %
                                  config.farAway.members.length
                              )
                            }
                            className="rounded-full bg-white/15 px-4 py-2 text-xs font-bold hover:bg-white/25"
                          >
                            ← Người trước
                          </button>
                          <button
                            type="button"
                            onClick={() => setFarAwayFocusIdx(null)}
                            className="rounded-full bg-white px-5 py-2 text-xs font-black text-slate-950 hover:bg-slate-100"
                          >
                            Xem tất cả ({config.farAway.members.length})
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFarAwayFocusIdx((farAwayFocusIdx + 1) % config.farAway.members.length)
                            }
                            className="rounded-full bg-white/15 px-4 py-2 text-xs font-bold hover:bg-white/25"
                          >
                            Người tiếp →
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="mx-auto my-6 grid w-full max-w-6xl grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                  {config.farAway.members.map((m, idx) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setFarAwayFocusIdx(idx);
                        stageSfx.play("fanfare");
                        triggerFireworks();
                      }}
                      className="group flex flex-col items-center rounded-2xl border border-white/15 bg-white/8 p-4 text-center backdrop-blur-sm transition hover:-translate-y-1 hover:border-amber-300 hover:bg-white/12"
                    >
                      <div className="h-20 w-20 overflow-hidden rounded-full border-2 border-white/40 bg-slate-800 shadow-lg transition group-hover:scale-105 group-hover:border-amber-300">
                        <img
                          src={m.avatarUrl || "/images/avatar-boy.png"}
                          alt={m.fullName}
                          className="h-full w-full object-cover object-top"
                        />
                      </div>
                      <h3 className="mt-3 text-base font-black text-white">{m.fullName}</h3>
                      <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-white/12 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                        <MapPin size={11} /> {m.highlight || "Đường xa"}
                      </span>
                      {m.note && (
                        <p className="mt-1.5 line-clamp-2 text-xs text-slate-300">{m.note}</p>
                      )}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex justify-center gap-3 pb-2">
                <button
                  type="button"
                  onClick={() => {
                    stageSfx.play("fanfare");
                    triggerFireworks();
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-ueh-orange px-6 py-2.5 text-sm font-black text-white shadow-lg transition hover:brightness-110"
                >
                  <Sparkles size={16} /> Bắn pháo hoa vinh danh
                </button>
              </div>
            </section>
          )}

          {/* 2b. TRAO GIẢI NĂNG SUẤT TẠO F1 NHẤT */}
          {section === "award_top_f1" && (
            <section className="flex h-full w-full flex-col justify-between overflow-y-auto bg-gradient-to-b from-[#071524] via-[#0B1E33] to-[#050E18] px-6 py-7 md:px-12">
              <div className="flex flex-col items-center text-center">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-1 text-xs font-extrabold uppercase tracking-[0.2em] text-amber-300">
                    <Baby size={13} /> Mục 2b • Năng Suất Nhất TC4
                  </span>
                  {topF1CoverUrl && (
                    <div className="inline-flex rounded-full border border-white/15 bg-slate-950/60 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setCoverModeOverride((p) => ({ ...p, top_f1: "cover" }))}
                        className={`rounded-full px-3 py-1 font-bold transition ${
                          isShowingCover("top_f1", topF1CoverUrl)
                            ? "bg-white text-slate-950"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        Ảnh bìa
                      </button>
                      <button
                        type="button"
                        onClick={() => setCoverModeOverride((p) => ({ ...p, top_f1: "detail" }))}
                        className={`rounded-full px-3 py-1 font-bold transition ${
                          !isShowingCover("top_f1", topF1CoverUrl)
                            ? "bg-white text-slate-950"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        Bóc tem giải ({orderedF1.length})
                      </button>
                    </div>
                  )}
                </div>
                {!isShowingCover("top_f1", topF1CoverUrl) && (
                  <>
                    <h1 className="mt-3 text-3xl font-black tracking-tight text-white md:text-5xl">
                      {config.topF1.title}
                    </h1>
                    <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-300 md:text-lg">
                      {config.topF1.subtitle}
                    </p>
                  </>
                )}
              </div>

              {isShowingCover("top_f1", topF1CoverUrl) ? (
                <div className="my-auto flex w-full flex-col items-center justify-center py-2">
                  <div className="w-full max-w-[min(92vw,1160px)] overflow-hidden rounded-2xl bg-white p-2 shadow-[0_30px_90px_rgba(0,0,0,0.65)] ring-1 ring-white/20">
                    <img
                      src={topF1CoverUrl}
                      alt={config.topF1.title}
                      className="max-h-[62dvh] w-full rounded-xl object-contain"
                    />
                  </div>
                </div>
              ) : orderedF1.length === 0 ? (
                <div className="my-auto text-center text-slate-300">
                  <Trophy size={50} className="mx-auto mb-3 text-amber-400/70" />
                  <p className="text-lg font-bold">Chưa có ảnh bìa hoặc hạng giải Top F1</p>
                  <p className="text-sm text-slate-400">
                    Upload <strong>Ảnh bìa bảng giải</strong> hoặc nhập thủ công danh sách Top F1 trong quản trị.
                  </p>
                </div>
              ) : (
                <div
                  className={`mx-auto my-6 grid w-full max-w-5xl grid-cols-1 gap-5 ${
                    orderedF1.length === 2 ? "md:grid-cols-2 max-w-3xl" : "md:grid-cols-3"
                  }`}
                >
                  {orderedF1.map((w, idx) => {
                    const rank = w.rank || idx + 1;
                    const isRevealed = Boolean(revealedF1Ids[w.id]);
                    const isFirst = rank === 1;
                    return (
                      <div
                        key={w.id}
                        className={`relative flex flex-col items-center justify-between rounded-3xl border p-6 text-center transition-all duration-500 ${
                          isFirst
                            ? "border-amber-400/60 bg-white/10 shadow-[0_0_50px_rgba(245,168,0,0.18)]"
                            : "border-white/15 bg-white/6"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Trophy
                            size={isFirst ? 26 : 20}
                            className={
                              rank === 1
                                ? "text-amber-300"
                                : rank === 2
                                ? "text-slate-200"
                                : "text-orange-300"
                            }
                          />
                          <span className="text-base font-black uppercase tracking-wider text-amber-200">
                            HẠNG {rank}
                          </span>
                        </div>

                        {isRevealed ? (
                          <div className="my-5 flex flex-col items-center">
                            <div className="h-24 w-24 overflow-hidden rounded-full border-4 border-amber-300 bg-slate-800 shadow-xl">
                              <img
                                src={w.avatarUrl || "/images/avatar-boy.png"}
                                alt={w.fullName}
                                className="h-full w-full object-cover object-top"
                              />
                            </div>
                            <h2 className="mt-4 text-2xl font-black text-white">{w.fullName}</h2>
                            {w.className && (
                              <p className="text-xs font-bold text-slate-300">Lớp {w.className}</p>
                            )}
                            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-ueh-orange px-4 py-1 text-sm font-black text-white shadow">
                              <Baby size={15} /> {w.highlight || `${w.metricValue || 0} bé F1`}
                            </span>
                            {w.note && <p className="mt-2 text-xs italic text-slate-300">{w.note}</p>}
                          </div>
                        ) : (
                          <div className="my-8 flex flex-col items-center">
                            <div className="flex h-28 w-28 items-center justify-center rounded-full border-2 border-dashed border-white/30 bg-slate-950/60 text-4xl font-black text-amber-300">
                              ?
                            </div>
                            <p className="mt-4 text-sm font-bold text-slate-300">
                              Đang niêm phong bí mật...
                            </p>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            if (!isRevealed) {
                              stageSfx.play("drumroll");
                              setTimeout(() => {
                                setRevealedF1Ids((prev) => ({ ...prev, [w.id]: true }));
                                stageSfx.play("fanfare");
                                triggerFireworks();
                              }, 1500);
                            } else {
                              setRevealedF1Ids((prev) => ({ ...prev, [w.id]: false }));
                            }
                          }}
                          className={`w-full rounded-xl py-2.5 text-sm font-black transition ${
                            isRevealed
                              ? "bg-white/10 text-slate-200 hover:bg-white/20"
                              : "bg-ueh-orange text-white shadow-lg hover:brightness-110"
                          }`}
                        >
                          {isRevealed ? "Ẩn lại" : `🥁 Bóc tem Hạng ${rank}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex justify-center gap-3 pb-2">
                {isShowingCover("top_f1", topF1CoverUrl) ? (
                  <button
                    type="button"
                    onClick={() => {
                      stageSfx.play("fanfare");
                      triggerFireworks();
                    }}
                    className="inline-flex items-center gap-2 rounded-full bg-ueh-orange px-6 py-2.5 text-sm font-black text-white shadow-lg hover:brightness-110"
                  >
                    <Sparkles size={16} /> Bắn pháo hoa trao giải
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const all: Record<string, boolean> = {};
                        orderedF1.forEach((w) => {
                          all[w.id] = true;
                        });
                        setRevealedF1Ids(all);
                        stageSfx.play("fanfare");
                        triggerFireworks();
                      }}
                      className="rounded-full bg-white/15 px-5 py-2 text-xs font-bold hover:bg-white/25"
                    >
                      Lật tất cả
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevealedF1Ids({})}
                      className="rounded-full bg-white/10 px-5 py-2 text-xs font-bold hover:bg-white/20"
                    >
                      Đóng niêm phong lại
                    </button>
                  </>
                )}
              </div>
            </section>
          )}

          {/* 2c. NGƯỜI THAY ĐỔI NHIỀU NHẤT VS KHÔNG THAY ĐỔI GÌ */}
          {section === "award_transformation" && (
            <section className="flex h-full w-full flex-col justify-between overflow-y-auto bg-gradient-to-b from-[#071524] via-[#0B1E33] to-[#050E18] px-4 py-4 md:px-10 md:py-5">
              <div className="flex flex-col items-center text-center">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-300">
                    <Award size={13} /> Mục 2c • Thay Đổi Nhiều Nhất & Không Đổi
                  </span>
                  {transformationCoverUrl && (
                    <div className="inline-flex rounded-full border border-white/15 bg-slate-950/60 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setCoverModeOverride((p) => ({ ...p, transformation: "cover" }))
                        }
                        className={`rounded-full px-3 py-1 font-bold transition ${
                          isShowingCover("transformation", transformationCoverUrl)
                            ? "bg-white text-slate-950"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        Ảnh bìa
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCoverModeOverride((p) => ({ ...p, transformation: "detail" }))
                        }
                        className={`rounded-full px-3 py-1 font-bold transition ${
                          !isShowingCover("transformation", transformationCoverUrl)
                            ? "bg-white text-slate-950"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        Lật ảnh Before / After ({config.transformation.pairs.length})
                      </button>
                    </div>
                  )}
                </div>

                {!isShowingCover("transformation", transformationCoverUrl) && (
                  <>
                    <h1 className="mt-1.5 text-xl font-black tracking-tight text-white sm:text-2xl md:text-3xl">
                      {config.transformation.title}
                    </h1>
                    <div className="mt-2 inline-flex rounded-full border border-white/15 bg-slate-950/60 p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setTransformFilter("all");
                          setTransformIdx(0);
                        }}
                        className={`rounded-full px-3.5 py-1 text-xs font-bold transition ${
                          transformFilter === "all"
                            ? "bg-white text-slate-950"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        Tất cả ({config.transformation.pairs.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTransformFilter("most_changed");
                          setTransformIdx(0);
                        }}
                        className={`rounded-full px-3.5 py-1 text-xs font-bold transition ${
                          transformFilter === "most_changed"
                            ? "bg-ueh-orange text-white"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        Thay đổi rõ rệt
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTransformFilter("unchanged");
                          setTransformIdx(0);
                        }}
                        className={`rounded-full px-3.5 py-1 text-xs font-bold transition ${
                          transformFilter === "unchanged"
                            ? "bg-ueh text-white"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        Không thay đổi
                      </button>
                    </div>
                  </>
                )}
              </div>

              {isShowingCover("transformation", transformationCoverUrl) ? (
                <div className="my-auto flex w-full flex-col items-center justify-center py-2">
                  <div className="w-full max-w-[min(92vw,1160px)] overflow-hidden rounded-2xl bg-white p-2 shadow-[0_30px_90px_rgba(0,0,0,0.65)] ring-1 ring-white/20">
                    <img
                      src={transformationCoverUrl}
                      alt={config.transformation.title}
                      className="max-h-[62dvh] w-full rounded-xl object-contain"
                    />
                  </div>
                </div>
              ) : !currentPair ? (
                <div className="my-auto text-center text-slate-300">
                  <p className="text-lg font-bold">Chưa có ứng viên ở hạng mục này</p>
                </div>
              ) : (
                <div className="mx-auto my-auto flex w-full max-w-5xl flex-col items-center py-2">
                  <span className="mb-2.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                    {currentPair.category === "most_changed"
                      ? "Hạng mục: Thay đổi rõ rệt"
                      : "Hạng mục: Không thay đổi sau 15 năm"}
                  </span>

                  {/* Balanced 1:1 Square Frames tuned for 16:9 TV & standard screens */}
                  <div className="flex w-full flex-col items-center justify-center gap-4 sm:flex-row md:gap-8">
                    {/* BEFORE 2011 (1:1 Square, never crops head/portrait) */}
                    {(() => {
                      const beforeSrc = resolveMediaUrl(
                        `transform:before:${currentPair.id}`,
                        currentPair.beforeImageUrl || "/images/avatar-boy.png"
                      );
                      return (
                        <div className="flex flex-col overflow-hidden rounded-2xl border border-white/15 bg-white/8 p-3 backdrop-blur-sm">
                          <span className="mb-2 inline-flex self-start rounded-full bg-white/12 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-200">
                            {currentPair.beforeLabel || "2011 • Ngày ấy"}
                          </span>
                          <div className="relative aspect-square w-[min(43dvh,78vw,420px)] sm:w-[min(43dvh,40vw,420px)] overflow-hidden rounded-xl bg-slate-950">
                            <img
                              src={beforeSrc}
                              alt=""
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-xl"
                            />
                            <img
                              src={beforeSrc}
                              alt="Ảnh 2011"
                              className="relative z-10 h-full w-full object-contain"
                            />
                          </div>
                        </div>
                      );
                    })()}

                    {/* AFTER 2026 (1:1 Square matching Before identically) */}
                    {(() => {
                      const afterSrc = resolveMediaUrl(
                        `transform:after:${currentPair.id}`,
                        currentPair.afterImageUrl || "/images/avatar-boy.png"
                      );
                      return (
                        <div className="flex flex-col overflow-hidden rounded-2xl border border-white/20 bg-white/8 p-3 backdrop-blur-sm">
                          <span className="mb-2 inline-flex self-start rounded-full bg-ueh-orange/25 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-200">
                            {currentPair.afterLabel || "2026 • Bây giờ"}
                          </span>
                          <div className="relative aspect-square w-[min(43dvh,78vw,420px)] sm:w-[min(43dvh,40vw,420px)] overflow-hidden rounded-xl bg-slate-950">
                            {transformRevealed[currentPair.id] ? (
                              <>
                                <img
                                  src={afterSrc}
                                  alt=""
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-xl"
                                />
                                <img
                                  src={afterSrc}
                                  alt="Ảnh 2026"
                                  className="relative z-10 h-full w-full object-contain"
                                />
                              </>
                            ) : (
                              <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-950 p-6 text-center">
                                <Sparkles size={38} className="text-amber-300" />
                                <p className="text-sm font-bold text-slate-200 md:text-base">
                                  Đoán xem ai đây sau 15 năm?
                                </p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    stageSfx.play("drumroll");
                                    setTimeout(() => {
                                      setTransformRevealed((p) => ({
                                        ...p,
                                        [currentPair.id]: true,
                                      }));
                                      stageSfx.play("fanfare");
                                      triggerFireworks();
                                    }, 1200);
                                  }}
                                  className="rounded-full bg-ueh-orange px-5 py-2 text-xs font-black text-white shadow-xl transition hover:brightness-110 md:text-sm"
                                >
                                  🥁 Lật ảnh 2026
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  <div className="mt-3 text-center">
                    <h2 className="text-xl font-black text-white md:text-2xl">
                      {transformRevealed[currentPair.id] ? currentPair.fullName : "???"}
                      {transformRevealed[currentPair.id] && currentPair.className
                        ? ` (${currentPair.className})`
                        : ""}
                    </h2>
                    {currentPair.funCaption && (
                      <p className="mt-0.5 text-xs italic text-slate-300 md:text-sm">
                        “{currentPair.funCaption}”
                      </p>
                    )}
                  </div>

                  {filteredPairs.length > 1 && (
                    <div className="mt-2.5 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setTransformIdx(
                            (i) => (i - 1 + filteredPairs.length) % filteredPairs.length
                          )
                        }
                        className="rounded-full bg-white/15 px-4 py-1 text-xs font-bold hover:bg-white/25"
                      >
                        ← Cặp trước
                      </button>
                      <span className="text-xs font-bold text-slate-300">
                        {transformIdx + 1} / {filteredPairs.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setTransformIdx((i) => (i + 1) % filteredPairs.length)}
                        className="rounded-full bg-white/15 px-4 py-1 text-xs font-bold hover:bg-white/25"
                      >
                        Cặp tiếp →
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-center pb-1">
                {isShowingCover("transformation", transformationCoverUrl) && (
                  <button
                    type="button"
                    onClick={() => {
                      stageSfx.play("fanfare");
                      triggerFireworks();
                    }}
                    className="inline-flex items-center gap-2 rounded-full bg-ueh-orange px-6 py-2 text-sm font-black text-white shadow-lg hover:brightness-110"
                  >
                    <Sparkles size={16} /> Bắn pháo hoa vinh danh
                  </button>
                )}
              </div>
            </section>
          )}

          {/* 2d. GIỚI THIỆU TEAM ĐỘC THÂN VUI TÍNH TC4 */}
          {section === "team_singles" && (
            <section className="flex h-full w-full flex-col justify-between overflow-y-auto bg-gradient-to-b from-[#071524] via-[#0B1E33] to-[#050E18] px-6 py-7 md:px-12">
              <div className="flex flex-col items-center text-center">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-1 text-xs font-extrabold uppercase tracking-[0.2em] text-amber-300">
                    <Heart size={13} /> Mục 2d • Team Độc Thân TC4
                  </span>
                  {singlesCoverUrl && (
                    <div className="inline-flex rounded-full border border-white/15 bg-slate-950/60 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setCoverModeOverride((p) => ({ ...p, singles: "cover" }))}
                        className={`rounded-full px-3 py-1 font-bold transition ${
                          isShowingCover("singles", singlesCoverUrl)
                            ? "bg-white text-slate-950"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        Ảnh bìa
                      </button>
                      <button
                        type="button"
                        onClick={() => setCoverModeOverride((p) => ({ ...p, singles: "detail" }))}
                        className={`rounded-full px-3 py-1 font-bold transition ${
                          !isShowingCover("singles", singlesCoverUrl)
                            ? "bg-white text-slate-950"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        Hồ sơ từng bạn ({config.singles.members.length})
                      </button>
                    </div>
                  )}
                </div>
                {!isShowingCover("singles", singlesCoverUrl) && (
                  <>
                    <h1 className="mt-3 text-3xl font-black tracking-tight text-white md:text-5xl">
                      {config.singles.title}
                    </h1>
                    <p className="mx-auto mt-1.5 max-w-2xl text-sm text-slate-300 md:text-lg">
                      {config.singles.subtitle}
                    </p>
                  </>
                )}
              </div>

              {isShowingCover("singles", singlesCoverUrl) ? (
                <div className="my-auto flex w-full flex-col items-center justify-center py-2">
                  <div className="w-full max-w-[min(92vw,1160px)] overflow-hidden rounded-2xl bg-white p-2 shadow-[0_30px_90px_rgba(0,0,0,0.65)] ring-1 ring-white/20">
                    <img
                      src={singlesCoverUrl}
                      alt={config.singles.title}
                      className="max-h-[62dvh] w-full rounded-xl object-contain"
                    />
                  </div>
                </div>
              ) : config.singles.members.length === 0 ? (
                <div className="my-auto text-center text-slate-300">
                  <Heart size={48} className="mx-auto mb-3 text-slate-400" />
                  <p className="text-lg font-bold">Chưa có ảnh bìa hoặc danh sách Team Độc thân</p>
                  <p className="text-sm text-slate-400">
                    Upload <strong>Ảnh bìa Team độc thân</strong> hoặc đồng bộ danh sách trong tab quản trị.
                  </p>
                </div>
              ) : (
                <div className="my-auto flex flex-col items-center justify-center py-4">
                  {(() => {
                    const safeI = singleIdx % config.singles.members.length;
                    const member = config.singles.members[safeI];
                    return (
                      <div className="relative flex w-full max-w-4xl flex-col items-center gap-6 rounded-3xl border border-white/15 bg-white/8 p-7 shadow-2xl backdrop-blur-md md:flex-row md:p-10">
                        <div className="relative shrink-0">
                          <div className="aspect-square w-[min(34dvh,220px)] overflow-hidden rounded-2xl border-4 border-white/30 bg-slate-900 shadow-2xl">
                            <img
                              src={member.avatarUrl || "/images/avatar-girl.png"}
                              alt={member.fullName}
                              className="h-full w-full object-cover object-top"
                            />
                          </div>
                          <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-ueh-orange px-4 py-1 text-xs font-black text-white shadow-lg">
                            Độc thân sáng giá #{safeI + 1}
                          </span>
                        </div>

                        <div className="flex-1 text-center md:text-left">
                          <div className="flex flex-wrap items-center justify-center gap-2 md:justify-start">
                            {member.className && (
                              <span className="rounded-full bg-white/12 px-3 py-0.5 text-xs font-bold text-slate-200">
                                Lớp {member.className}
                              </span>
                            )}
                            {member.location && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-white/12 px-3 py-0.5 text-xs font-bold text-amber-200">
                                <MapPin size={12} /> {member.location}
                              </span>
                            )}
                          </div>
                          <h2 className="mt-3 text-3xl font-black text-white md:text-5xl">
                            {member.fullName}
                          </h2>
                          {member.jobInfo && (
                            <p className="mt-2 text-base font-semibold text-slate-200">
                              {member.jobInfo}
                            </p>
                          )}
                          <p className="mt-4 rounded-2xl border border-white/15 bg-slate-950/50 px-4 py-3 text-base italic text-amber-200 md:text-xl">
                            “{member.slogan || "Vui tính, nhiệt tình, ưu tiên người cùng tần số TCDN4!"}”
                          </p>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setSingleIdx(
                          (i) => (i - 1 + config.singles.members.length) % config.singles.members.length
                        )
                      }
                      className="rounded-full bg-white/15 px-4 py-2 text-xs font-bold hover:bg-white/25"
                    >
                      <ChevronLeft size={16} className="inline" /> Trước
                    </button>
                    <button
                      type="button"
                      onClick={() => setSingleAutoPlay((p) => !p)}
                      className={`rounded-full px-4 py-2 text-xs font-black ${
                        singleAutoPlay ? "bg-ueh-orange text-white" : "bg-white/15 text-slate-200"
                      }`}
                    >
                      {singleAutoPlay ? "Đang tự chuyển" : "Tạm dừng"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSingleIdx((i) => (i + 1) % config.singles.members.length)
                      }
                      className="rounded-full bg-white/15 px-4 py-2 text-xs font-bold hover:bg-white/25"
                    >
                      Tiếp <ChevronRight size={16} className="inline" />
                    </button>
                  </div>
                </div>
              )}

              <div className="flex justify-center pb-2">
                {isShowingCover("singles", singlesCoverUrl) && (
                  <button
                    type="button"
                    onClick={() => {
                      stageSfx.play("applause");
                      triggerFireworks();
                    }}
                    className="inline-flex items-center gap-2 rounded-full bg-ueh-orange px-6 py-2.5 text-sm font-black text-white shadow-lg hover:brightness-110"
                  >
                    <Sparkles size={16} /> Bắn pháo hoa cổ vũ
                  </button>
                )}
              </div>
            </section>
          )}

          {/* 2e. TỔ CHỨC SINH NHẬT MEM THÁNG 12 */}
          {section === "birthday_dec" && (
            <section className="flex h-full w-full flex-col justify-between overflow-y-auto bg-gradient-to-br from-[#2A0B1B] via-[#2B1206] to-[#0B142C] px-6 py-7 md:px-12">
              <div className="text-center">
                <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/45 bg-rose-500/20 px-4 py-1 text-xs font-extrabold uppercase tracking-[0.22em] text-amber-200">
                  <Cake size={14} /> Happy Birthday • Tháng 12 Yêu Thương
                </span>
                <h1 className="mt-2 text-3xl font-black tracking-tight text-amber-300 md:text-5xl">
                  {config.birthdayDec.title}
                </h1>
                <p className="mx-auto mt-1.5 max-w-2xl text-sm text-amber-100/90 md:text-lg">
                  {config.birthdayDec.wishMessage}
                </p>
              </div>

              {/* Center Interactive Cake + Members */}
              <div className="mx-auto my-4 flex w-full max-w-6xl flex-col items-center gap-6 lg:flex-row lg:items-center lg:justify-center">
                {/* Animated CSS Birthday Cake */}
                <div className="stage-float flex shrink-0 flex-col items-center rounded-[2rem] border border-amber-300/30 bg-white/8 px-8 py-6 backdrop-blur-sm">
                  <div className="relative mt-6 flex flex-col items-center">
                    {/* 3 Candles */}
                    <div className="mb-1 flex items-end gap-5">
                      {[0, 1, 2].map((c) => (
                        <div key={c} className="relative flex flex-col items-center">
                          {candlesLit ? (
                            <div className="stage-candle-flame absolute -top-7 left-1/2 h-6 w-3.5 rounded-full bg-gradient-to-t from-orange-500 via-amber-300 to-yellow-100 shadow-[0_0_20px_#F5A800]" />
                          ) : (
                            <div className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs text-slate-300/70">
                              💨
                            </div>
                          )}
                          <div className="h-9 w-2.5 rounded-t-sm bg-gradient-to-b from-pink-300 to-rose-500 ring-1 ring-white/40" />
                        </div>
                      ))}
                    </div>
                    {/* Top tier */}
                    <div className="h-11 w-32 rounded-t-2xl border-b-4 border-pink-300 bg-gradient-to-b from-amber-100 to-amber-200 shadow-inner" />
                    {/* Bottom tier */}
                    <div className="flex h-16 w-48 items-center justify-center rounded-t-xl rounded-b-2xl border-b-4 border-amber-400 bg-gradient-to-b from-rose-400 to-rose-600 shadow-2xl">
                      <span className="text-xs font-black uppercase tracking-widest text-amber-100">
                        TCDN4 • T12
                      </span>
                    </div>
                    <div className="h-2.5 w-56 rounded-full bg-amber-200/80 shadow" />
                  </div>

                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (candlesLit) {
                          setCandlesLit(false);
                          triggerFireworks();
                          stageSfx.play("applause");
                        } else {
                          setCandlesLit(true);
                          stageSfx.play("birthday");
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-black shadow-lg transition hover:scale-105 ${
                        candlesLit
                          ? "bg-gradient-to-r from-amber-400 to-rose-500 text-slate-950"
                          : "bg-white/15 text-white hover:bg-white/25"
                      }`}
                    >
                      {candlesLit ? (
                        <>
                          <Wind size={15} /> Thổi nến & Nổ pháo hoa!
                        </>
                      ) : (
                        <>
                          <Flame size={15} /> Thắp nến lại
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => stageSfx.play("birthday")}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-white/25"
                    >
                      <Music size={14} /> Giai điệu HPBD
                    </button>
                  </div>
                </div>

                {/* Birthday Members */}
                <div className="flex-1">
                  {config.birthdayDec.members.length === 0 ? (
                    <div className="rounded-3xl border border-white/15 bg-white/5 p-8 text-center text-slate-300">
                      <p className="font-bold">Chưa có danh sách thành viên sinh tháng 12</p>
                      <p className="mt-1 text-xs text-slate-400">
                        Bấm <strong>Đồng bộ Sinh nhật T12</strong> trong bảng quản trị để tự lọc từ Danh bạ!
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
                      {config.birthdayDec.members.map((m) => (
                        <div
                          key={m.id}
                          className="flex flex-col items-center rounded-2xl border border-amber-300/30 bg-white/10 p-4 text-center backdrop-blur-sm"
                        >
                          <div className="h-18 w-18 overflow-hidden rounded-full border-2 border-amber-300 bg-slate-800 shadow-lg">
                            <img
                              src={m.avatarUrl || "/images/avatar-girl.png"}
                              alt={m.fullName}
                              className="h-full w-full object-cover object-top"
                            />
                          </div>
                          <h3 className="mt-2.5 text-base font-black text-white">{m.fullName}</h3>
                          <span className="mt-1 rounded-full bg-rose-500/80 px-2.5 py-0.5 text-xs font-extrabold text-white">
                            🎂 {m.birthdayLabel || "Tháng 12"}
                          </span>
                          {m.className && (
                            <span className="mt-1 text-[11px] font-semibold text-amber-200/80">
                              {m.className}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="h-2" />
            </section>
          )}

          {/* 2f. VIDEO CHIA SẺ CỦA CÁC BẠN Ở XA KHÔNG VỀ ĐƯỢC */}
          {section === "remote_wishes_video" && (
            <section className="flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-b from-[#071524] via-[#0B1E33] to-[#050E18] px-5 py-4 md:px-10 md:py-5">
              <div className="text-center">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-300">
                  <Video size={13} /> Mục 2f • Kết nối không khoảng cách
                </span>
                <h1 className="mt-1.5 text-xl font-black text-white md:text-3xl">
                  {config.remoteWishes.title}
                </h1>
              </div>

              {config.remoteWishes.videos.length === 0 ? (
                <div className="my-auto text-center text-slate-300">
                  <Video size={48} className="mx-auto mb-3 text-slate-400" />
                  <p className="text-lg font-bold">Chưa có video chia sẻ từ các bạn ở xa</p>
                  <p className="text-sm text-slate-400">
                    Thêm các video chúc mừng trong mục <strong>2f. Video Bạn Ở Xa</strong>.
                  </p>
                </div>
              ) : (
                <div className="mx-auto my-2 flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-4 lg:flex-row lg:items-center">
                  {/* Active Video Player */}
                  {(() => {
                    const active =
                      config.remoteWishes.videos[
                        Math.min(remoteVideoIdx, config.remoteWishes.videos.length - 1)
                      ];
                    const vidUrl = resolveMediaUrl(`remote:video:${active.id}`, active.videoUrl);
                    const ytId = extractYouTubeId(vidUrl);
                    return (
                      <div className="flex min-h-0 flex-1 flex-col items-center">
                        <div className="relative flex aspect-video max-h-[56dvh] w-full items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-black shadow-2xl">
                          {ytId ? (
                            <iframe
                              src={`https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0`}
                              title={active.senderName}
                              allow="autoplay; fullscreen"
                              allowFullScreen
                              className="h-full w-full border-0"
                            />
                          ) : vidUrl ? (
                            <video
                              key={vidUrl}
                              src={vidUrl}
                              controls
                              autoPlay
                              playsInline
                              onPlay={() => setVideoPlayingDuck(true)}
                              onPause={() => setVideoPlayingDuck(false)}
                              onEnded={() => {
                                setVideoPlayingDuck(false);
                                stageSfx.play("applause");
                              }}
                              className="h-full w-full bg-black object-contain"
                            />
                          ) : (
                            <div className="text-center text-slate-400">
                              <Video size={40} className="mx-auto mb-2" />
                              <p className="text-sm font-bold">Chưa gắn file/link video cho bạn này</p>
                            </div>
                          )}
                        </div>
                        <div className="mt-2.5 flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/8 px-4 py-2.5">
                          <div>
                            <h2 className="text-base font-black text-white">
                              {active.senderName}
                              {active.className ? ` • ${active.className}` : ""}
                            </h2>
                            <p className="text-xs font-semibold text-amber-200">
                              📍 Gửi từ: {active.location || "Phương xa"}
                            </p>
                          </div>
                          {active.message && (
                            <p className="max-w-lg text-xs italic text-slate-200 md:text-sm">
                              “{active.message}”
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Playlist Sidebar */}
                  <div className="flex max-h-[62dvh] w-full gap-2 overflow-x-auto lg:w-68 lg:flex-col lg:overflow-y-auto">
                    {config.remoteWishes.videos.map((v, idx) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setRemoteVideoIdx(idx)}
                        className={`flex shrink-0 items-center gap-3 rounded-xl border p-2.5 text-left transition ${
                          idx === remoteVideoIdx
                            ? "border-amber-300/60 bg-white/15 text-white shadow"
                            : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                        }`}
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 font-black text-amber-200">
                          {idx + 1}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-black">{v.senderName}</p>
                          <p className="truncate text-[11px] text-slate-300">{v.location}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 2g. TRÒ CHƠI ĐOÁN TÊN NHẬN THƯỞNG QUA ẢNH */}
          {section === "game_guess_name" && (
            <section className="flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-b from-[#071524] via-[#0B1E33] to-[#050E18] px-5 py-4 md:px-10 md:py-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                    <Gamepad2 size={13} /> Mini-Game 2g
                  </span>
                  <h1 className="mt-1 text-lg font-black text-white md:text-2xl">
                    {config.guessGame.title}
                  </h1>
                </div>

                {/* Live Score & Timer */}
                <div className="flex items-center gap-2.5 pr-20">
                  <div className="rounded-xl border border-white/15 bg-white/8 px-3.5 py-1.5 text-center">
                    <p className="text-[10px] font-bold uppercase text-slate-300">Điểm số</p>
                    <p className="text-xl font-black text-amber-300">{gameScore}</p>
                  </div>
                  <div
                    className={`rounded-xl border px-3.5 py-1.5 text-center ${
                      gameTimeLeft <= 10
                        ? "border-rose-400 bg-rose-500/25 text-rose-200"
                        : "border-white/15 bg-white/8 text-white"
                    }`}
                  >
                    <p className="text-[10px] font-bold uppercase opacity-80">Thời gian</p>
                    <p className="text-xl font-black tabular-nums">{gameTimeLeft}s</p>
                  </div>
                </div>
              </div>

              {!activeRound ? (
                <div className="my-auto text-center text-slate-300">
                  <Gamepad2 size={48} className="mx-auto mb-3 text-slate-400" />
                  <p className="text-lg font-bold">Chưa có vòng chơi nào</p>
                </div>
              ) : (
                <div className="mx-auto my-2 grid min-h-0 w-full max-w-6xl flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
                  {/* Photo Canvas tuned for 16:9 TV */}
                  <div className="flex min-h-0 flex-col lg:col-span-8">
                    {(() => {
                      const roundImg = resolveMediaUrl(
                        `game:round:${activeRound.id}`,
                        activeRound.imageUrl || "/images/ueh-group.jpg"
                      );
                      return (
                        <div className="relative flex max-h-[60dvh] w-full flex-1 items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-slate-950 shadow-2xl">
                          <img
                            src={roundImg}
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-xl"
                          />
                          <img
                            src={roundImg}
                            alt={activeRound.title}
                            className="relative z-10 h-full w-full object-contain"
                          />
                          <div className="absolute left-3 top-3 z-20 rounded-full bg-slate-950/80 px-3.5 py-1 text-xs font-black text-amber-300 backdrop-blur-md">
                            {activeRound.title}
                          </div>
                        </div>
                      );
                    })()}
                    {activeRound.hint && (
                      <p className="mt-2 rounded-xl bg-white/8 px-3.5 py-1.5 text-xs text-slate-200 md:text-sm">
                        💡 <strong>Gợi ý:</strong> {activeRound.hint}
                      </p>
                    )}
                  </div>

                  {/* Game Controls & Answer Reveal Panel */}
                  <div className="flex max-h-[66dvh] flex-col justify-between gap-3 overflow-y-auto rounded-2xl border border-white/15 bg-white/8 p-4 backdrop-blur-md lg:col-span-4">
                    <div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setGameTimerRunning((r) => !r)}
                          className="flex-1 rounded-xl bg-amber-400 px-3 py-2 text-xs font-black text-slate-950 hover:bg-amber-300"
                        >
                          {gameTimerRunning ? "⏸ Tạm dừng giờ" : "▶ Bắt đầu đếm ngược"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setGameTimerRunning(false);
                            setGameTimeLeft(activeRound.timeLimitSec || 45);
                          }}
                          title="Đặt lại đồng hồ"
                          className="rounded-xl bg-white/15 px-3 py-2 text-xs font-bold hover:bg-white/25"
                        >
                          <RotateCcw size={15} />
                        </button>
                      </div>

                      {/* Quick SFX + Score buttons */}
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            stageSfx.play("correct");
                            setGameScore((s) => s + 10);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-black text-slate-950 hover:bg-emerald-400"
                        >
                          <CheckCircle2 size={15} /> Đúng (+10)
                        </button>
                        <button
                          type="button"
                          onClick={() => stageSfx.play("wrong")}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-500 px-3 py-2.5 text-xs font-black text-white hover:bg-rose-400"
                        >
                          <XCircle size={15} /> Sai (Buzz!)
                        </button>
                      </div>

                      {/* Answers Box */}
                      <div className="mt-4">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-extrabold uppercase tracking-wider text-fuchsia-200">
                            Đáp án ({activeRound.answers.length} gương mặt)
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setGameShowAnswers((v) => !v);
                              if (!gameShowAnswers) stageSfx.play("fanfare");
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-fuchsia-500/30 px-3 py-1 text-xs font-bold text-fuchsia-100 hover:bg-fuchsia-500/50"
                          >
                            {gameShowAnswers ? <EyeOff size={13} /> : <Eye size={13} />}
                            {gameShowAnswers ? "Ẩn đáp án" : "Lộ đáp án"}
                          </button>
                        </div>

                        {gameShowAnswers ? (
                          <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                            {activeRound.answers.map((ans, idx) => {
                              const k = `${activeRound.id}-${idx}`;
                              const checked = Boolean(gameCheckedAnswers[k]);
                              return (
                                <button
                                  key={k}
                                  type="button"
                                  onClick={() => {
                                    setGameCheckedAnswers((prev) => ({ ...prev, [k]: !checked }));
                                    if (!checked) stageSfx.play("correct");
                                  }}
                                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-bold transition ${
                                    checked
                                      ? "bg-emerald-500/30 text-emerald-100 ring-1 ring-emerald-400/50"
                                      : "bg-slate-950/50 text-white hover:bg-white/15"
                                  }`}
                                >
                                  <span>
                                    {idx + 1}. {ans}
                                  </span>
                                  {checked && <Check size={16} className="text-emerald-300" />}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="rounded-2xl border border-dashed border-white/20 bg-slate-950/40 p-4 text-center text-xs text-slate-300">
                            Bấm <strong>Lộ đáp án</strong> khi đội chơi trả lời xong để đối chiếu từng tên!
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2 border-t border-white/10 pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          stageSfx.play("fanfare");
                          triggerFireworks();
                        }}
                        className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:brightness-110"
                      >
                        🏆 Đoán trúng hết — Trao thưởng & Pháo hoa!
                      </button>

                      {/* Round Switcher */}
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={gameRoundIdx <= 0}
                          onClick={() => setGameRoundIdx((i) => Math.max(0, i - 1))}
                          className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold disabled:opacity-40"
                        >
                          ← Vòng trước
                        </button>
                        <span className="text-xs font-bold text-slate-300">
                          Vòng {gameRoundIdx + 1} / {config.guessGame.rounds.length}
                        </span>
                        <button
                          type="button"
                          disabled={gameRoundIdx >= config.guessGame.rounds.length - 1}
                          onClick={() =>
                            setGameRoundIdx((i) =>
                              Math.min(config.guessGame.rounds.length - 1, i + 1)
                            )
                          }
                          className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold disabled:opacity-40"
                        >
                          Vòng sau →
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}
        </main>

        {/* BOTTOM DIRECTOR'S DOCK (Quick Switch Sections + Music + SFX) */}
        <footer className="relative z-40 border-t border-white/10 bg-slate-950/90 px-3 py-2 backdrop-blur-xl">
          {dockCollapsed ? (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-amber-300">
                [{currentMeta.code}] {currentMeta.label}
              </span>
              <button
                type="button"
                onClick={() => setDockCollapsed(false)}
                className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-slate-200 hover:bg-white/20"
              >
                <ChevronUp size={14} /> Hiện thanh điều khiển
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {/* Row 1: Music & SFX controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleMusic}
                    disabled={!currentMusicUrl}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition ${
                      currentMusicUrl
                        ? musicPlaying
                          ? "bg-emerald-500 text-slate-950"
                          : "bg-white/15 text-white hover:bg-white/25"
                        : "bg-white/5 text-slate-500 cursor-not-allowed"
                    }`}
                  >
                    {musicPlaying ? <Pause size={13} /> : <Play size={13} />}
                    <Music size={13} />
                    <span className="max-w-[160px] truncate">
                      {currentMusicUrl
                        ? currentAudioCfg?.musicTitle || "Nhạc nền đang gắn"
                        : "Chưa gắn MP3 mục này"}
                    </span>
                    {currentMusicUrl && (audioStartSec > 0 || audioEndSec) && (
                      <span className="rounded-full bg-black/25 px-1.5 py-0.5 text-[10px] font-black tabular-nums">
                        {formatSecToTime(audioStartSec) || "0:00"}→
                        {audioEndSec ? formatSecToTime(audioEndSec) : "∞"}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    title="Tắt/Bật tiếng (M)"
                    className="rounded-full bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
                  >
                    {muted ? <VolumeX size={14} className="text-rose-400" /> : <Volume2 size={14} />}
                  </button>

                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={masterVolume}
                    onChange={(e) => setMasterVolume(Number(e.target.value))}
                    aria-label="Âm lượng nhạc nền"
                    className="h-1.5 w-20 accent-amber-400"
                  />
                </div>

                {/* Quick SFX Buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => stageSfx.play("drumroll")}
                    className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-white/20"
                  >
                    🥁 Trống dồn
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stageSfx.play("fanfare");
                      triggerFireworks();
                    }}
                    className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-white/20"
                  >
                    🏆 Trao giải
                  </button>
                  <button
                    type="button"
                    onClick={() => stageSfx.play("applause")}
                    className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-white/20"
                  >
                    👏 Vỗ tay
                  </button>
                  <button
                    type="button"
                    onClick={triggerFireworks}
                    className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-pink-200 hover:bg-white/20"
                  >
                    🎆 Pháo hoa
                  </button>
                  <button
                    type="button"
                    onClick={() => setDockCollapsed(true)}
                    title="Thu gọn thanh điều khiển cho sạch màn chiếu"
                    className="ml-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:bg-white/20"
                  >
                    <ChevronDown size={13} className="inline" /> Ẩn thanh
                  </button>
                </div>
              </div>

              {/* Row 2: One-Click Section Switcher Pills (clean monochrome executive style) */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                {STAGE_SECTIONS.map((s) => {
                  const active = s.id === section;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSection(s.id)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1 text-[11px] font-bold transition ${
                        active
                          ? "bg-white text-slate-950 shadow-xs"
                          : "bg-white/8 text-slate-300 hover:bg-white/15 hover:text-white"
                      }`}
                    >
                      <span className={active ? "text-ueh-orange font-black" : "text-slate-400"}>
                        {s.code}.
                      </span>
                      <span>{s.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </footer>
      </div>
    </dialog>
  );
}
