"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Award,
  Baby,
  Cake,
  Camera,
  ChevronDown,
  ChevronUp,
  Dices,
  Film,
  Flame,
  Heart,
  MapPin,
  Maximize2,
  Mic,
  Minimize2,
  Music,
  Pause,
  Plane,
  Play,
  QrCode,
  Sparkles,
  Trophy,
  Video,
  Volume2,
  VolumeX,
  Wind,
  X,
} from "lucide-react";
import type { Profile } from "@/types/database";
import type { RegistrationItem } from "@/lib/alumni-server";
import {
  extractYouTubeId,
  formatSecToTime,
  splitBalancedRows,
  STAGE_SECTIONS,
  type StageConfig,
  type StageSectionId,
} from "@/lib/stage";
import { stageSfx } from "@/lib/stage-audio";
import PolaroidStageSlide from "./PolaroidStageSlide";
import LiveQaStageView from "./LiveQaStageView";
import RandomSpotlightStageView from "./RandomSpotlightStageView";
import StageConfetti from "./StageConfetti";

interface StagePresenterProps {
  open: boolean;
  initialSection: StageSectionId;
  config: StageConfig;
  profiles?: Profile[];
  registrations?: RegistrationItem[];
  localOverrides: Record<string, string>;
  onClose: () => void;
}

interface StageHeaderProps {
  icon: ReactNode;
  eyebrow: string;
  title: string;
  subtitle?: string;
  mcPrompt?: string;
  compact?: boolean;
  accent?: "gold" | "rose";
}

function StageHeader({
  icon,
  eyebrow,
  title,
  subtitle,
  mcPrompt,
  compact = false,
  accent = "gold",
}: StageHeaderProps) {
  const pillClass =
    accent === "rose"
      ? "border-amber-300/40 bg-rose-500/20 text-amber-200"
      : "border-amber-300/30 bg-white/8 text-amber-300";

  const dividerClass =
    accent === "rose"
      ? "from-rose-400 via-amber-300 to-rose-400"
      : "from-amber-400 via-ueh-orange to-amber-300";

  return (
    <header className="mx-auto flex w-full max-w-4xl shrink-0 flex-col items-center text-center">
      <span
        className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.2em] backdrop-blur-xs ${pillClass}`}
      >
        {icon}
        <span>{eyebrow}</span>
      </span>

      <h1
        className={`mt-2 bg-gradient-to-b from-white via-white to-amber-100/90 bg-clip-text font-black tracking-tight text-transparent ${
          compact
            ? "text-xl leading-[1.15] sm:text-3xl md:text-4xl"
            : "text-2xl leading-[1.14] sm:text-3xl lg:text-[38px]"
        }`}
      >
        {title}
      </h1>

      <div className={`mt-2 h-1 w-20 rounded-full bg-gradient-to-r opacity-90 ${dividerClass}`} />

      {subtitle && (
        <p
          className={`mx-auto mt-2 max-w-2xl font-medium leading-snug text-slate-200/90 ${
            compact ? "text-xs sm:text-sm md:text-[15px]" : "text-sm sm:text-[15px] md:text-base"
          }`}
        >
          {subtitle}
        </p>
      )}

      {mcPrompt && (
        <div className="mt-2.5 inline-flex max-w-4xl items-center gap-2 rounded-2xl border border-amber-300/30 bg-amber-400/12 px-4 py-1.5 text-left text-xs font-semibold leading-snug text-amber-100 shadow-lg shadow-black/20 backdrop-blur-sm sm:text-center sm:text-[13px]">
          <Mic size={14} className="shrink-0 text-amber-300" />
          <span>{mcPrompt}</span>
        </div>
      )}
    </header>
  );
}

export default function StagePresenter({
  open,
  initialSection,
  config,
  profiles = [],
  registrations = [],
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
  const pausedForVideoRef = useRef(false);

  // Interactive states per section
  const [polaroidSlideIdx, setPolaroidSlideIdx] = useState(0);
  const [farAwayFocusIdx, setFarAwayFocusIdx] = useState<number | null>(null);
  const [revealedF1Ids, setRevealedF1Ids] = useState<Record<string, boolean>>({});
  const [focusedF1Id, setFocusedF1Id] = useState<string | null>(null);
  const [transformFilter, setTransformFilter] = useState<"all" | "most_changed" | "unchanged">("all");
  const [transformIdx, setTransformIdx] = useState(0);
  const [transformRevealed, setTransformRevealed] = useState<Record<string, boolean>>({});
  const [candlesLit, setCandlesLit] = useState(true);
  const [remoteVideoIdx, setRemoteVideoIdx] = useState(0);

  const triggerFireworks = useCallback(() => {
    setConfettiKey((k) => k + 1);
  }, []);

  const resolveMediaUrl = useCallback(
    (key: string, fallbackUrl: string) => {
      return localOverrides[key] || fallbackUrl || "";
    },
    [localOverrides]
  );

  // Map profiles by ID and normalized name so stage cards ALWAYS show the synced avatar from Danh bạ
  const profileLookup = useMemo(() => {
    const byId = new Map<string, Profile>();
    const byName = new Map<string, Profile>();
    for (const p of profiles) {
      if (p.id) byId.set(p.id.toLowerCase(), p);
      const cleanName = (p.full_name || "").trim().toLowerCase();
      if (cleanName && !byName.has(cleanName)) byName.set(cleanName, p);
    }
    return { byId, byName };
  }, [profiles]);

  const resolveAvatar = useCallback(
    (
      item: { profileId?: string; fullName?: string; avatarUrl?: string },
      fallback = "/images/avatar-boy.png"
    ) => {
      if (item.profileId) {
        const matched = profileLookup.byId.get(item.profileId.toLowerCase());
        if (matched?.avatar_url) return matched.avatar_url;
      }
      if (item.avatarUrl) return item.avatarUrl;
      const cleanName = (item.fullName || "").trim().toLowerCase();
      if (cleanName) {
        const matchedByName = profileLookup.byName.get(cleanName);
        if (matchedByName?.avatar_url) return matchedByName.avatar_url;
      }
      return fallback;
    },
    [profileLookup]
  );

  // Sync initialSection whenever opened
  useEffect(() => {
    if (open) {
      setSection(initialSection);
      setPolaroidSlideIdx(0);
      setFarAwayFocusIdx(null);
      setFocusedF1Id(null);
      setTransformIdx(0);
      setRemoteVideoIdx(0);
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

  // Tắt hoàn toàn nhạc nền khi chiếu video (và tự phát lại êm khi hết video / chuyển sang ảnh)
  useEffect(() => {
    targetGainRef.current = muted || videoPlayingDuck ? 0 : masterVolume;

    const audio = audioRef.current;
    if (!audio || !currentMusicUrl || !open) return;

    if (videoPlayingDuck) {
      if (!audio.paused) {
        pausedForVideoRef.current = true;
        audio.volume = 0;
        audio.pause();
        setMusicPlaying(false);
      }
    } else if (pausedForVideoRef.current) {
      pausedForVideoRef.current = false;
      currentGainRef.current = 0;
      audio.volume = 0;
      void audio
        .play()
        .then(() => setMusicPlaying(true))
        .catch(() => {});
    }
  }, [muted, masterVolume, videoPlayingDuck, currentMusicUrl, open]);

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
    pausedForVideoRef.current = false;
    targetGainRef.current = muted || videoPlayingDuck ? 0 : baseVol;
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

  // Reset video ducking & F1 family lightbox on section change
  useEffect(() => {
    setFocusedF1Id(null);
    if (section === "gala_journey_video") {
      const vidUrl = resolveMediaUrl("gala:journey_video", config.galaJourney.videoUrl);
      setVideoPlayingDuck(Boolean(extractYouTubeId(vidUrl)));
    } else {
      setVideoPlayingDuck(false);
    }
  }, [section, resolveMediaUrl, config.galaJourney.videoUrl]);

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

  // Sorted Top F1 winners (Rank 1, 2, 3...)
  const orderedF1 = useMemo(() => {
    const list = [...config.topF1.winners];
    list.sort((a, b) => (a.rank || 99) - (b.rank || 99));
    return list;
  }, [config.topF1.winners]);

  // Balanced rows for multi-card sections (e.g. 7 -> 4 top + 3 bottom; 9 -> 4 top + 5 bottom pyramid)
  const farAwayRows = useMemo(() => {
    const rows = splitBalancedRows(config.farAway.members);
    if (rows.length === 2 && rows[0].length > rows[1].length && config.farAway.members.length >= 9) {
      return [...rows].reverse();
    }
    return rows;
  }, [config.farAway.members]);
  const farAwayMaxRow = useMemo(
    () => farAwayRows.reduce((m, r) => Math.max(m, r.length), 0),
    [farAwayRows]
  );
  const topF1Rows = useMemo(
    () => splitBalancedRows(orderedF1, orderedF1.length <= 3 ? 3 : 4),
    [orderedF1]
  );
  const singlesRows = useMemo(() => {
    const rows = splitBalancedRows(config.singles.members);
    if (rows.length === 2 && rows[0].length > rows[1].length && config.singles.members.length >= 9) {
      return [...rows].reverse();
    }
    return rows;
  }, [config.singles.members]);
  const singlesMaxRow = useMemo(
    () => singlesRows.reduce((m, r) => Math.max(m, r.length), 0),
    [singlesRows]
  );
  const birthdayRows = useMemo(
    () => splitBalancedRows(config.birthdayDec.members, 3),
    [config.birthdayDec.members]
  );

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-label="Màn hình trình chiếu sân khấu TCDN4"
      onCancel={(e) => {
        e.preventDefault();
        if (focusedF1Id) {
          setFocusedF1Id(null);
          return;
        }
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
          {/* 1. GIẢNG ĐƯỜNG UEH: NGƯỢC VỀ THANH XUÂN TC4 (VIDEO YOUTUBE / MP4) */}
          {section === "gala_journey_video" && (
            <section className="flex h-full w-full flex-col items-center justify-center gap-4 bg-[radial-gradient(ellipse_at_top,_rgba(14,74,118,0.45),_transparent_62%)] bg-[#061322] px-5 py-5 md:px-10">
              <StageHeader
                compact
                icon={<Film size={13} />}
                eyebrow="Mục 1 • Giảng Đường UEH"
                title={config.galaJourney.title}
                subtitle={config.galaJourney.subtitle}
              />

              <div className="relative flex aspect-video w-full max-w-[min(92vw,calc(62dvh*16/9))] max-h-[62dvh] items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-black shadow-[0_30px_90px_rgba(0,0,0,0.75)]">
                {(() => {
                  const vidUrl = resolveMediaUrl("gala:journey_video", config.galaJourney.videoUrl);
                  const ytId = extractYouTubeId(vidUrl);
                  if (ytId) {
                    return (
                      <iframe
                        src={`https://www.youtube.com/embed/${ytId}?autoplay=0&rel=0&modestbranding=1`}
                        title={config.galaJourney.title}
                        allow="fullscreen; encrypted-media"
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
                        playsInline
                        onPlay={() => setVideoPlayingDuck(true)}
                        onPause={() => setVideoPlayingDuck(false)}
                        onEnded={() => {
                          setVideoPlayingDuck(false);
                          triggerFireworks();
                          stageSfx.play("applause");
                        }}
                        className="h-full w-full bg-black object-contain"
                      />
                    );
                  }
                  return (
                    <div className="flex flex-col items-center justify-center gap-3 px-6 text-center text-slate-400">
                      <Film size={52} className="text-sky-400/70" />
                      <p className="text-lg font-bold text-white">Chưa gắn link YouTube — Ngược Về Thanh Xuân TC4</p>
                      <p className="max-w-md text-sm text-slate-400">
                        Đóng trình chiếu và vào mục <strong>1. Ngược Về Thanh Xuân TC4</strong> để dán link YouTube, upload MP4 hoặc nạp file từ ổ cứng máy tính.
                      </p>
                    </div>
                  );
                })()}
              </div>
            </section>
          )}

          {/* 2. NHÀ HÀNG TV MẶC ĐỊNH: DÒNG KÝ ỨC 15 NĂM (THẺ ẢNH NỐI DÂY) */}
          {section === "lecture_polaroid" && (
            <PolaroidStageSlide
              lecture={config.lecture}
              eventTitle={config.eventTitle}
              initialSlideIndex={polaroidSlideIdx}
              onSlideIndexChange={setPolaroidSlideIdx}
              resolveMediaUrl={resolveMediaUrl}
              onVideoPlayStateChange={setVideoPlayingDuck}
            />
          )}

          {/* 3. TRAO GIẢI CẢM ƠN TEAM TỪ XA TRỞ VỀ */}
          {section === "award_far_away" && (
            <section className="flex h-full w-full flex-col overflow-y-auto bg-[radial-gradient(ellipse_at_top,_rgba(15,118,110,0.28),_transparent_60%)] bg-[#061524] px-6 py-4 md:px-12 md:py-5">
              <div className="my-auto flex w-full flex-col items-center gap-4 md:gap-5">
              <StageHeader
                icon={<Plane size={13} />}
                eyebrow="Mục 3 • Vinh Danh Team Từ Xa Trở Về"
                title={config.farAway.title}
                subtitle={config.farAway.subtitle}
                mcPrompt={config.farAway.mcPrompt}
              />

              {config.farAway.members.length === 0 ? (
                <div className="py-8 text-center text-slate-300">
                  <Plane size={48} className="mx-auto mb-3 text-slate-400" />
                  <p className="text-lg font-bold">Chưa có danh sách Team từ xa</p>
                  <p className="text-sm text-slate-400">
                    Bấm <strong>Đồng bộ từ Danh bạ</strong> hoặc thêm thành viên trong tab quản trị Mục 3.
                  </p>
                </div>
              ) : farAwayFocusIdx !== null && config.farAway.members[farAwayFocusIdx] ? (
                <div className="flex w-full flex-col items-center justify-center">
                  {(() => {
                    const m = config.farAway.members[farAwayFocusIdx];
                    return (
                      <div className="relative flex w-full max-w-3xl flex-col items-center rounded-3xl border border-white/15 bg-white/8 p-7 text-center shadow-2xl backdrop-blur-md">
                        <div className="h-32 w-32 overflow-hidden rounded-full border-4 border-amber-300 bg-slate-800 shadow-xl">
                          <img
                            src={resolveAvatar(m, "/images/avatar-boy.png")}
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
                          <p className="mt-3 max-w-xl text-base italic text-slate-200">
                            “{m.note}”
                          </p>
                        )}

                        <div className="mt-5 flex items-center gap-3">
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
                <div className="mx-auto flex w-full max-w-[1220px] flex-col items-center gap-3 md:gap-3.5">
                  {farAwayRows.map((row, rowIdx) => (
                    <div
                      key={`far-row-${rowIdx}`}
                      className={`flex w-full flex-wrap items-stretch justify-center gap-3 md:gap-3.5 ${
                        farAwayMaxRow >= 5 ? "md:flex-nowrap" : ""
                      }`}
                    >
                      {row.map((m) => {
                        const globalIdx = config.farAway.members.findIndex((x) => x.id === m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setFarAwayFocusIdx(globalIdx >= 0 ? globalIdx : 0);
                              stageSfx.play("fanfare");
                              triggerFireworks();
                            }}
                            className={`group flex flex-col items-center rounded-2xl border border-white/15 bg-white/8 p-2.5 sm:p-3 text-center shadow-lg backdrop-blur-sm transition hover:-translate-y-1 hover:border-amber-300 hover:bg-white/12 ${
                              farAwayMaxRow >= 5
                                ? "w-[144px] sm:w-[162px] md:w-[min(17.5vw,184px)] shrink-0"
                                : "w-[150px] sm:w-[178px] md:w-[196px]"
                            }`}
                          >
                            <div
                              className={`aspect-square overflow-hidden rounded-xl border-2 border-white/30 bg-slate-900 shadow-lg transition group-hover:scale-[1.03] group-hover:border-amber-300 ${
                                farAwayMaxRow >= 5
                                  ? "w-[min(14dvh,116px)]"
                                  : "w-[min(15.5dvh,126px)]"
                              }`}
                            >
                              <img
                                src={resolveAvatar(m, "/images/avatar-boy.png")}
                                alt={m.fullName}
                                className="h-full w-full object-cover object-top"
                              />
                            </div>
                            <h3 className="mt-2 text-sm font-black text-white md:text-[14.5px] leading-snug">
                              {m.fullName}
                            </h3>
                            <span className="mt-1 inline-flex max-w-full items-center gap-1 rounded-full bg-amber-400/18 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-200">
                              <MapPin size={10} className="shrink-0" />
                              <span className="truncate">{m.highlight || "Đường xa"}</span>
                            </span>
                            {m.className && (
                              <span className="mt-0.5 text-[11px] font-semibold text-slate-300">
                                {m.className}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    stageSfx.play("fanfare");
                    triggerFireworks();
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-ueh-orange px-6 py-2 text-xs font-black text-white shadow-lg transition hover:brightness-110 sm:text-sm"
                >
                  <Sparkles size={15} /> Bắn pháo hoa vinh danh
                </button>
              </div>
              </div>
            </section>
          )}

          {/* 4. TRAO GIẢI NĂNG SUẤT TẠO F1 NHẤT */}
          {section === "award_top_f1" && (
            <section className="flex h-full w-full flex-col overflow-y-auto bg-[radial-gradient(ellipse_at_top,_rgba(217,119,6,0.24),_transparent_60%)] bg-[#071524] px-6 py-4 md:px-12 md:py-5">
              <div className="my-auto flex w-full flex-col items-center gap-4 md:gap-5">
              <StageHeader
                icon={<Baby size={13} />}
                eyebrow="Mục 4 • Giải Năng Suất Tạo F1 Nhất"
                title={config.topF1.title}
                subtitle={config.topF1.subtitle}
                mcPrompt={config.topF1.mcPrompt}
              />

              {orderedF1.length === 0 ? (
                <div className="py-8 text-center text-slate-300">
                  <Trophy size={50} className="mx-auto mb-3 text-amber-400/70" />
                  <p className="text-lg font-bold">Chưa có hạng giải Top F1</p>
                  <p className="text-sm text-slate-400">
                    Chọn thành viên từ Danh bạ cựu sinh viên trong Mục 4 để tự động đồng bộ ảnh &amp; lớp.
                  </p>
                </div>
              ) : (
                <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-5">
                  {topF1Rows.map((row, rowIdx) => (
                    <div
                      key={`f1-row-${rowIdx}`}
                      className="flex w-full flex-wrap items-stretch justify-center gap-5"
                    >
                      {row.map((w) => {
                        const globalIdx = orderedF1.findIndex((x) => x.id === w.id);
                        const rank = w.rank || globalIdx + 1;
                        const isRevealed = Boolean(revealedF1Ids[w.id]);
                        const isFirst = rank === 1;
                        const familyPhoto = resolveMediaUrl(`f1:family:${w.id}`, w.familyPhotoUrl || "");
                        return (
                          <div
                            key={w.id}
                            onClick={() => {
                              if (isRevealed) {
                                setFocusedF1Id(w.id);
                              }
                            }}
                            className={`group relative flex w-full max-w-[300px] flex-col items-center justify-between rounded-3xl border p-6 text-center transition-all duration-500 ${
                              isFirst
                                ? "border-amber-400/60 bg-white/10 shadow-[0_0_50px_rgba(245,168,0,0.2)]"
                                : "border-white/15 bg-white/6"
                            } ${
                              isRevealed
                                ? "cursor-pointer hover:-translate-y-1 hover:border-amber-300 hover:bg-white/14"
                                : ""
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <Trophy
                                size={isFirst ? 24 : 20}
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
                                <div className="relative h-28 w-28 overflow-hidden rounded-full border-4 border-amber-300 bg-slate-800 shadow-xl transition group-hover:scale-105">
                                  <img
                                    src={resolveAvatar(w, "/images/avatar-boy.png")}
                                    alt={w.fullName}
                                    className="h-full w-full object-cover object-top"
                                  />
                                </div>
                                <h2 className="mt-4 text-2xl font-black text-white">{w.fullName}</h2>
                                {w.className && (
                                  <p className="mt-0.5 text-xs font-bold text-slate-300">
                                    Lớp {w.className}
                                  </p>
                                )}
                                <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-ueh-orange px-4 py-1 text-xs font-black text-white shadow sm:text-sm">
                                  <Baby size={14} /> {w.highlight || `${w.metricValue || 0} bé F1`}
                                </span>
                                {w.note && (
                                  <p className="mt-2 text-xs italic text-slate-300 line-clamp-2">{w.note}</p>
                                )}
                                <span
                                  className={`mt-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                                    familyPhoto
                                      ? "border-amber-300/60 bg-amber-400/20 text-amber-200 group-hover:bg-amber-400/30"
                                      : "border-white/15 bg-white/8 text-slate-300 group-hover:bg-white/15"
                                  }`}
                                >
                                  <Camera size={12} />
                                  <span>{familyPhoto ? "Bấm xem ảnh gia đình & F1" : "Bấm phóng to thẻ"}</span>
                                </span>
                              </div>
                            ) : (
                              <div className="my-7 flex flex-col items-center">
                                <div className="flex h-28 w-28 items-center justify-center rounded-full border-2 border-dashed border-white/30 bg-slate-950/60 text-4xl font-black text-amber-300">
                                  ?
                                </div>
                                <p className="mt-4 text-sm font-bold text-slate-300">
                                  Đang niêm phong bí mật...
                                </p>
                              </div>
                            )}

                            <div className="flex w-full items-center gap-2">
                              {isRevealed && familyPhoto && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setFocusedF1Id(w.id);
                                  }}
                                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2.5 text-xs font-black text-slate-950 shadow-lg transition hover:bg-amber-300"
                                >
                                  <Camera size={14} />
                                  <span>Xem ảnh F1</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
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
                                className={`${
                                  isRevealed && familyPhoto ? "px-3.5" : "w-full"
                                } rounded-xl py-2.5 text-xs sm:text-sm font-black transition ${
                                  isRevealed
                                    ? "bg-white/10 text-slate-200 hover:bg-white/20"
                                    : "bg-ueh-orange text-white shadow-lg hover:brightness-110"
                                }`}
                              >
                                {isRevealed ? "Ẩn lại" : `🥁 Bóc tem Hạng ${rank}`}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap justify-center gap-3">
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
              </div>

              {/* FULLSCREEN FAMILY PHOTO SPOTLIGHT FOR TOP F1 WINNER */}
              {(() => {
                if (!focusedF1Id) return null;
                const activeIdx = orderedF1.findIndex((x) => x.id === focusedF1Id);
                if (activeIdx < 0) return null;
                const w = orderedF1[activeIdx];
                const rank = w.rank || activeIdx + 1;
                const familyPhoto = resolveMediaUrl(`f1:family:${w.id}`, w.familyPhotoUrl || "");
                const displayPhoto = familyPhoto || resolveAvatar(w, "/images/avatar-boy.png");

                return (
                  <div
                    onClick={() => setFocusedF1Id(null)}
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 sm:p-8 backdrop-blur-md animate-in fade-in duration-200"
                  >
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="relative flex max-h-[92dvh] w-full max-w-5xl flex-col items-center gap-4 rounded-3xl border border-amber-300/40 bg-gradient-to-b from-[#0b1f38] to-[#061221] p-5 sm:p-7 shadow-[0_30px_100px_rgba(0,0,0,0.85)]"
                    >
                      <button
                        type="button"
                        onClick={() => setFocusedF1Id(null)}
                        title="Đóng ảnh (Esc)"
                        className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-rose-600"
                      >
                        <X size={18} />
                      </button>

                      {/* Header info */}
                      <div className="flex flex-col items-center text-center pr-8 pl-8">
                        <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/40 bg-amber-400/15 px-4 py-1 text-xs font-black uppercase tracking-wider text-amber-200">
                          <Trophy size={14} className="text-amber-300" />
                          <span>HẠNG {rank} • TOP NĂNG SUẤT F1</span>
                        </div>
                        <h2 className="mt-2 text-2xl font-black text-white sm:text-4xl">
                          {w.fullName}
                          {w.className ? (
                            <span className="ml-2 text-lg font-bold text-sky-300 sm:text-2xl">
                              ({w.className})
                            </span>
                          ) : null}
                        </h2>
                        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-ueh-orange px-4 py-1 text-xs font-black text-white shadow sm:text-sm">
                            <Baby size={14} /> {w.highlight || `${w.metricValue || 0} bé F1`}
                          </span>
                          {w.note && (
                            <span className="text-xs italic text-amber-100/90 sm:text-sm">
                              “{w.note}”
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Large Family & F1 Photo */}
                      <div className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden rounded-2xl border-2 border-amber-300/45 bg-black/70 p-2 shadow-2xl">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={displayPhoto}
                          alt={`Gia đình ${w.fullName}`}
                          className="max-h-[58dvh] max-w-full rounded-xl object-contain"
                        />
                        {!familyPhoto && (
                          <span className="absolute bottom-3 rounded-full bg-slate-950/80 px-3 py-1 text-[11px] font-semibold text-amber-200 border border-amber-300/30">
                            Mẹo: Gắn ảnh gia đình &amp; F1 tại mục Cấu hình Mục 4 để chiếu ảnh cả nhà ở đây!
                          </span>
                        )}
                      </div>

                      {/* Action controls */}
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        {orderedF1.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const prev = orderedF1[(activeIdx - 1 + orderedF1.length) % orderedF1.length];
                              setRevealedF1Ids((r) => ({ ...r, [prev.id]: true }));
                              setFocusedF1Id(prev.id);
                            }}
                            className="rounded-full bg-white/12 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/25"
                          >
                            ← Gia đình trước
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            stageSfx.play("fanfare");
                            triggerFireworks();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-ueh-orange px-5 py-2 text-xs font-black text-white shadow-lg transition hover:brightness-110"
                        >
                          <Sparkles size={14} /> Bắn pháo hoa chúc mừng
                        </button>
                        {orderedF1.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = orderedF1[(activeIdx + 1) % orderedF1.length];
                              setRevealedF1Ids((r) => ({ ...r, [next.id]: true }));
                              setFocusedF1Id(next.id);
                            }}
                            className="rounded-full bg-white/12 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/25"
                          >
                            Gia đình tiếp →
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setFocusedF1Id(null)}
                          className="rounded-full bg-white px-5 py-2 text-xs font-black text-slate-950 transition hover:bg-slate-200"
                        >
                          Quay lại bảng vinh danh
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
              </div>
            </section>
          )}

          {/* 5. NGƯỜI THAY ĐỔI NHIỀU NHẤT VS KHÔNG THAY ĐỔI GÌ */}
          {section === "award_transformation" && (
            <section className="flex h-full w-full flex-col overflow-y-auto bg-[radial-gradient(ellipse_at_top,_rgba(109,40,217,0.24),_transparent_60%)] bg-[#071524] px-4 py-4 md:px-10">
              <div className="my-auto flex w-full flex-col items-center gap-3">
              <StageHeader
                compact
                icon={<Award size={13} />}
                eyebrow="Mục 5 • Thay Đổi Nhiều Nhất & Không Đổi"
                title={config.transformation.title}
                subtitle={config.transformation.subtitle}
                mcPrompt={config.transformation.mcPrompt}
              />

              <div className="inline-flex rounded-full border border-white/15 bg-slate-950/60 p-0.5">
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

              {!currentPair ? (
                <div className="py-8 text-center text-slate-300">
                  <p className="text-lg font-bold">Chưa có ứng viên ở hạng mục này</p>
                </div>
              ) : (
                <div className="mx-auto flex w-full max-w-5xl flex-col items-center">
                  <span className="mb-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                    {currentPair.category === "most_changed"
                      ? "Hạng mục: Thay đổi rõ rệt"
                      : "Hạng mục: Không thay đổi sau 15 năm"}
                  </span>

                  {/* Balanced 1:1 Square Frames tuned for 16:9 TV & standard screens */}
                  <div className="flex w-full flex-col items-center justify-center gap-4 sm:flex-row md:gap-8">
                    {/* BEFORE 2011 */}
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
                          <div className="relative aspect-square w-[min(36dvh,74vw,380px)] overflow-hidden rounded-xl bg-slate-950 sm:w-[min(38dvh,38vw,390px)]">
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

                    {/* AFTER 2026 */}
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
                          <div className="relative aspect-square w-[min(36dvh,74vw,380px)] overflow-hidden rounded-xl bg-slate-950 sm:w-[min(38dvh,38vw,390px)]">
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

                  <div className="mt-2.5 text-center">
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
                    <div className="mt-2 flex items-center gap-3">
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
              </div>
            </section>
          )}

          {/* 6. GIỚI THIỆU TEAM ĐỘC THÂN VUI TÍNH TC4 */}
          {section === "team_singles" && (
            <section className="flex h-full w-full flex-col overflow-y-auto bg-[radial-gradient(ellipse_at_top,_rgba(225,29,72,0.22),_transparent_60%)] bg-[#071524] px-6 py-4 md:px-12 md:py-5">
              <div className="my-auto flex w-full flex-col items-center gap-3.5 md:gap-4">
              <StageHeader
                icon={<Heart size={13} />}
                eyebrow="Mục 6 • Team Độc Thân Vui Tính TC4"
                title={config.singles.title}
                subtitle={config.singles.subtitle}
                mcPrompt={config.singles.mcPrompt}
              />

              {config.singles.members.length === 0 ? (
                <div className="py-8 text-center text-slate-300">
                  <Heart size={48} className="mx-auto mb-3 text-slate-400" />
                  <p className="text-lg font-bold">Chưa có danh sách Team Độc thân</p>
                  <p className="text-sm text-slate-400">
                    Bấm <strong>Đồng bộ từ Danh bạ</strong> trong tab quản trị Mục 6.
                  </p>
                </div>
              ) : (
                /* Balanced pyramid rows: e.g. 7 members -> 4 + 3; 9 members -> 4 top + 5 bottom */
                <div className="mx-auto flex w-full max-w-[1220px] flex-col items-center gap-3 md:gap-3.5">
                  {singlesRows.map((row, rowIdx) => (
                    <div
                      key={`single-row-${rowIdx}`}
                      className={`flex w-full flex-wrap items-stretch justify-center gap-3 md:gap-3.5 ${
                        singlesMaxRow >= 5 ? "md:flex-nowrap" : ""
                      }`}
                    >
                      {row.map((member) => (
                        <div
                          key={member.id}
                          className={`flex flex-col items-center rounded-2xl border border-white/15 bg-white/8 p-2.5 sm:p-3 text-center shadow-lg backdrop-blur-sm transition hover:-translate-y-0.5 hover:border-amber-300/60 ${
                            singlesMaxRow >= 5
                              ? "w-[144px] sm:w-[162px] md:w-[min(17.5vw,184px)] shrink-0"
                              : "w-[148px] sm:w-[172px] md:w-[192px]"
                          }`}
                        >
                          <div className="aspect-square w-[min(15.5dvh,128px)] overflow-hidden rounded-xl border-2 border-white/25 bg-slate-900 shadow-lg">
                            <img
                              src={resolveAvatar(member, "/images/avatar-girl.png")}
                              alt={member.fullName}
                              className="h-full w-full object-cover object-top"
                            />
                          </div>
                          <h3 className="mt-2 text-sm font-black text-white md:text-[15px]">
                            {member.fullName}
                          </h3>
                          {member.className && (
                            <span className="mt-1 rounded-full bg-white/12 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                              {member.className}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    stageSfx.play("applause");
                    triggerFireworks();
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-ueh-orange px-6 py-2 text-xs font-black text-white shadow-lg transition hover:brightness-110 sm:text-sm"
                >
                  <Sparkles size={15} /> Bắn pháo hoa cổ vũ
                </button>
              </div>
              </div>
            </section>
          )}

          {/* 7. TỔ CHỨC SINH NHẬT MEM THÁNG 12 */}
          {section === "birthday_dec" && (
            <section className="flex h-full w-full flex-col overflow-y-auto bg-gradient-to-br from-[#2A0B1B] via-[#2B1206] to-[#0B142C] px-6 py-4 md:px-12 md:py-5">
              <div className="my-auto flex w-full flex-col items-center gap-4 md:gap-5">
              <StageHeader
                accent="rose"
                icon={<Cake size={14} />}
                eyebrow="Mục 7 • Happy Birthday Tháng 12"
                title={config.birthdayDec.title}
                subtitle={config.birthdayDec.wishMessage}
                mcPrompt={config.birthdayDec.mcPrompt}
              />

              {/* Center Interactive Cake + Balanced Birthday Members */}
              <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-center gap-6 lg:flex-row lg:items-center">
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
                    <div className="h-11 w-32 rounded-t-2xl border-b-4 border-pink-300 bg-gradient-to-b from-amber-100 to-amber-200 shadow-inner" />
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
                          <Wind size={15} /> Thổi nến &amp; Nổ pháo hoa!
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

                {/* Birthday Members (balanced rows) */}
                <div className="flex-1">
                  {config.birthdayDec.members.length === 0 ? (
                    <div className="rounded-3xl border border-white/15 bg-white/5 p-8 text-center text-slate-300">
                      <p className="font-bold">Chưa có danh sách thành viên sinh tháng 12</p>
                      <p className="mt-1 text-xs text-slate-400">
                        Bấm <strong>Đồng bộ Sinh nhật T12</strong> trong Mục 7 để tự lọc từ Danh bạ!
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-3.5">
                      {birthdayRows.map((row, rowIdx) => (
                        <div
                          key={`bday-row-${rowIdx}`}
                          className="flex w-full flex-wrap justify-center gap-3.5"
                        >
                          {row.map((m) => (
                            <div
                              key={m.id}
                              className="flex w-[150px] flex-col items-center rounded-2xl border border-amber-300/30 bg-white/10 p-4 text-center backdrop-blur-sm sm:w-[175px]"
                            >
                              <div className="h-18 w-18 overflow-hidden rounded-full border-2 border-amber-300 bg-slate-800 shadow-lg">
                                <img
                                  src={resolveAvatar(m, "/images/avatar-girl.png")}
                                  alt={m.fullName}
                                  className="h-full w-full object-cover object-top"
                                />
                              </div>
                              <h3 className="mt-2.5 text-sm font-black text-white sm:text-base">
                                {m.fullName}
                              </h3>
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
                      ))}
                    </div>
                  )}
                </div>
              </div>
              </div>
            </section>
          )}

          {/* 8. VIDEO CHIA SẺ CỦA CÁC BẠN Ở XA KHÔNG VỀ ĐƯỢC */}
          {section === "remote_wishes_video" && (
            <section className="flex h-full w-full flex-col items-center justify-center gap-3.5 overflow-hidden bg-[radial-gradient(ellipse_at_top,_rgba(14,116,144,0.28),_transparent_60%)] bg-[#071524] px-5 py-4 md:px-10 md:py-5">
              <StageHeader
                compact
                icon={<Video size={13} />}
                eyebrow="Mục 8 • Kết Nối Không Khoảng Cách"
                title={config.remoteWishes.title}
                subtitle={config.remoteWishes.subtitle}
                mcPrompt={config.remoteWishes.mcPrompt}
              />

              {config.remoteWishes.videos.length === 0 ? (
                <div className="py-8 text-center text-slate-300">
                  <Video size={48} className="mx-auto mb-3 text-slate-400" />
                  <p className="text-lg font-bold">Chưa có video chia sẻ từ các bạn ở xa</p>
                  <p className="text-sm text-slate-400">
                    Thêm các video chúc mừng trong mục <strong>8. Video Bạn Ở Xa</strong>.
                  </p>
                </div>
              ) : (
                <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-4 lg:flex-row lg:items-center">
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
                        <div className="relative flex aspect-video max-h-[52dvh] w-full items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-black shadow-2xl">
                          {ytId ? (
                            <iframe
                              src={`https://www.youtube.com/embed/${ytId}?autoplay=0&rel=0`}
                              title={active.senderName}
                              allow="fullscreen"
                              allowFullScreen
                              className="h-full w-full border-0"
                            />
                          ) : vidUrl ? (
                            <video
                              key={vidUrl}
                              src={vidUrl}
                              controls
                              playsInline
                              onPlay={() => setVideoPlayingDuck(true)}
                              onPause={() => setVideoPlayingDuck(false)}
                              onEnded={() => {
                                setVideoPlayingDuck(false);
                                stageSfx.play("applause");
                                if (remoteVideoIdx < config.remoteWishes.videos.length - 1) {
                                  setRemoteVideoIdx((idx) => idx + 1);
                                } else {
                                  triggerFireworks();
                                }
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
                  <div className="flex max-h-[58dvh] w-full gap-2 overflow-x-auto lg:w-68 lg:flex-col lg:overflow-y-auto">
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

          {/* 9. HỎI ĐÁP & LỜI CHÚC TRỰC TIẾP (QUÉT MÃ QR) */}
          {section === "live_qa" && (
            <section className="flex h-full w-full flex-col overflow-y-auto bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.22),_transparent_60%)] bg-[#061524] px-5 py-4 md:px-10 md:py-5">
              <div className="my-auto flex min-h-0 w-full flex-col items-center gap-4">
                <StageHeader
                  compact
                  icon={<QrCode size={13} />}
                  eyebrow="Mục 9 • Giao Lưu Hỏi Đáp Trực Tiếp (QR)"
                  title={config.liveQa.title}
                  subtitle={config.liveQa.subtitle}
                  mcPrompt={config.liveQa.mcPrompt}
                />
                <LiveQaStageView liveQa={config.liveQa} onCelebrate={triggerFireworks} />
              </div>
            </section>
          )}

          {/* 10. VÒNG QUAY GƯƠNG MẶT BẤT NGỜ (RANDOM CHỌN NGƯỜI TỰ GIỚI THIỆU) */}
          {section === "random_spotlight" && (
            <section className="flex h-full w-full flex-col overflow-y-auto bg-[radial-gradient(ellipse_at_top,_rgba(192,38,211,0.24),_transparent_60%)] bg-[#071524] px-5 py-4 md:px-10 md:py-5">
              <div className="my-auto flex w-full flex-col items-center gap-4">
                <StageHeader
                  compact
                  icon={<Dices size={13} />}
                  eyebrow="Mục 10 • Vòng Quay Gương Mặt Bất Ngờ"
                  title={config.randomSpotlight.title}
                  subtitle={config.randomSpotlight.subtitle}
                  mcPrompt={config.randomSpotlight.mcPrompt}
                />
                <RandomSpotlightStageView
                  spotlightConfig={config.randomSpotlight}
                  registrations={registrations}
                  profiles={profiles}
                  onCelebrate={triggerFireworks}
                />
              </div>
            </section>
          )}
        </main>

        {/* BOTTOM DIRECTOR'S DOCK (Quick Switch Sections 1–8 + Music + SFX) */}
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
                        : "cursor-not-allowed bg-white/5 text-slate-500"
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

                {/* Quick SFX Buttons + Quick Return to Dòng Ký Ức (Mục 2) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {section !== "lecture_polaroid" && section !== "gala_journey_video" && (
                    <button
                      type="button"
                      onClick={() => setSection("lecture_polaroid")}
                      title="Quay lại chạy nền Dòng Ký Ức 15 Năm trên TV nhà hàng"
                      className="rounded-full bg-ueh-orange px-3 py-1 text-[11px] font-black text-white shadow hover:brightness-110"
                    >
                      ↩ Về Dòng Ký Ức
                    </button>
                  )}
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

              {/* Row 2: One-Click Section Switcher Pills (1 – 8) */}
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
                      <span className={active ? "font-black text-ueh-orange" : "text-slate-400"}>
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
