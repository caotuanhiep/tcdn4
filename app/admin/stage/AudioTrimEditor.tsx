"use client";

import { useEffect, useRef, useState } from "react";
import { Play, Pause, Scissors, MapPin, RotateCcw, Sparkles } from "lucide-react";
import {
  formatSecToTime,
  parseTimeToSec,
  type SectionAudioConfig,
} from "@/lib/stage";

interface AudioTrimEditorProps {
  audioConfig: SectionAudioConfig;
  resolvedAudioUrl: string;
  onChange: (patch: Partial<SectionAudioConfig>) => void;
}

export default function AudioTrimEditor({
  audioConfig,
  resolvedAudioUrl,
  onChange,
}: AudioTrimEditorProps) {
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number>(0);

  const [startDraft, setStartDraft] = useState(() => formatSecToTime(audioConfig.startSec));
  const [endDraft, setEndDraft] = useState(() => formatSecToTime(audioConfig.endSec));
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [previewingTrim, setPreviewingTrim] = useState(false);

  // Sync draft text inputs when switching sections
  useEffect(() => {
    setStartDraft(formatSecToTime(audioConfig.startSec));
    setEndDraft(formatSecToTime(audioConfig.endSec));
    setPreviewingTrim(false);
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
  }, [audioConfig.startSec, audioConfig.endSec, resolvedAudioUrl]);

  // Real-time fade-in / fade-out envelope loop while previewing trimmed segment
  useEffect(() => {
    if (!previewingTrim) {
      cancelAnimationFrame(rafRef.current);
      return;
    }

    const audio = previewAudioRef.current;
    if (!audio) return;

    const baseVol = Math.max(0.05, Math.min(1, audioConfig.volume ?? 0.75));
    const startSec = Math.max(0, audioConfig.startSec ?? 0);
    const fadeInSec = Math.max(0, audioConfig.fadeInSec ?? 1.5);
    const fadeOutSec = Math.max(0, audioConfig.fadeOutSec ?? 2);

    const monitor = () => {
      if (!audio || audio.paused) {
        setPreviewingTrim(false);
        return;
      }

      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      const effectiveEnd =
        audioConfig.endSec && audioConfig.endSec > startSec
          ? dur > 0
            ? Math.min(audioConfig.endSec, dur)
            : audioConfig.endSec
          : dur;

      const t = audio.currentTime;
      setCurrentTime(t);

      // Compute envelope multiplier (0..1) from fadeIn & fadeOut
      let env = 1;
      const elapsed = t - startSec;
      if (fadeInSec > 0 && elapsed < fadeInSec) {
        env = Math.min(env, Math.max(0, elapsed / fadeInSec));
      }
      if (effectiveEnd > startSec && fadeOutSec > 0) {
        const remaining = effectiveEnd - t;
        if (remaining <= fadeOutSec) {
          env = Math.min(env, Math.max(0, remaining / fadeOutSec));
        }
      }

      audio.volume = Math.max(0, Math.min(1, baseVol * env));

      if (effectiveEnd > startSec && t >= effectiveEnd - 0.06) {
        if (audioConfig.loop) {
          audio.currentTime = startSec;
          audio.volume = fadeInSec > 0 ? 0 : baseVol;
        } else {
          audio.pause();
          setPreviewingTrim(false);
          return;
        }
      }

      rafRef.current = requestAnimationFrame(monitor);
    };

    rafRef.current = requestAnimationFrame(monitor);
    return () => cancelAnimationFrame(rafRef.current);
  }, [
    previewingTrim,
    audioConfig.startSec,
    audioConfig.endSec,
    audioConfig.fadeInSec,
    audioConfig.fadeOutSec,
    audioConfig.volume,
    audioConfig.loop,
  ]);

  const commitStart = () => {
    const parsed = parseTimeToSec(startDraft);
    onChange({ startSec: parsed });
    setStartDraft(formatSecToTime(parsed));
  };

  const commitEnd = () => {
    const parsed = parseTimeToSec(endDraft);
    onChange({ endSec: parsed });
    setEndDraft(formatSecToTime(parsed));
  };

  const handleToggleTrimPreview = () => {
    const audio = previewAudioRef.current;
    if (!audio || !resolvedAudioUrl) return;

    if (previewingTrim) {
      audio.pause();
      setPreviewingTrim(false);
      return;
    }

    const startSec = Math.max(0, audioConfig.startSec ?? 0);
    const fadeInSec = Math.max(0, audioConfig.fadeInSec ?? 1.5);
    const baseVol = Math.max(0.05, Math.min(1, audioConfig.volume ?? 0.75));

    audio.currentTime = startSec;
    audio.volume = fadeInSec > 0 ? 0 : baseVol;
    void audio
      .play()
      .then(() => {
        setPreviewingTrim(true);
      })
      .catch(() => {
        setPreviewingTrim(false);
      });
  };

  const captureStartFromPlayer = () => {
    const t = previewAudioRef.current?.currentTime ?? currentTime;
    const rounded = Math.floor(t);
    onChange({ startSec: rounded });
    setStartDraft(formatSecToTime(rounded));
  };

  const captureEndFromPlayer = () => {
    const t = previewAudioRef.current?.currentTime ?? currentTime;
    const rounded = Math.ceil(t);
    onChange({ endSec: rounded });
    setEndDraft(formatSecToTime(rounded));
  };

  const fadeInSec = audioConfig.fadeInSec ?? 1.5;
  const fadeOutSec = audioConfig.fadeOutSec ?? 2;
  const startSecVal = audioConfig.startSec ?? 0;
  const endSecVal = audioConfig.endSec ?? null;
  const hasInvalidRange =
    endSecVal !== null && endSecVal > 0 && startSecVal >= endSecVal;

  const startPct = duration > 0 ? Math.min(100, (startSecVal / duration) * 100) : 0;
  const endPct =
    duration > 0
      ? endSecVal && endSecVal > startSecVal
        ? Math.min(100, (endSecVal / duration) * 100)
        : 100
      : 100;

  return (
    <div className="mt-3.5 space-y-3 rounded-xl border border-sky-200/80 bg-white/90 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-black text-ueh">
          <Scissors size={13} className="text-ueh-orange" />
          Cắt khúc nhạc & Hiệu ứng Fade-in / Fade-out
        </span>
        {(audioConfig.startSec != null || audioConfig.endSec != null) && (
          <button
            type="button"
            onClick={() => {
              onChange({ startSec: null, endSec: null });
              setStartDraft("");
              setEndDraft("");
            }}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-rose-600"
          >
            <RotateCcw size={11} /> Phát nguyên bài
          </button>
        )}
      </div>

      {/* 4 Controls: Start, End, Fade-in, Fade-out */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-[11px] font-bold text-slate-600">
            Bắt đầu (mm:ss)
          </label>
          <input
            type="text"
            value={startDraft}
            onChange={(e) => setStartDraft(e.target.value)}
            onBlur={commitStart}
            onKeyDown={(e) => e.key === "Enter" && commitStart()}
            placeholder="0:00 (từ đầu)"
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 placeholder:font-normal placeholder:text-slate-400 focus:border-ueh focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-bold text-slate-600">
            Kết thúc (mm:ss)
          </label>
          <input
            type="text"
            value={endDraft}
            onChange={(e) => setEndDraft(e.target.value)}
            onBlur={commitEnd}
            onKeyDown={(e) => e.key === "Enter" && commitEnd()}
            placeholder="Trống = hết bài"
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 placeholder:font-normal placeholder:text-slate-400 focus:border-ueh focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>Fade-in</span>
            <span className="text-ueh">{fadeInSec}s</span>
          </label>
          <input
            type="range"
            min={0}
            max={8}
            step={0.5}
            value={fadeInSec}
            onChange={(e) => onChange({ fadeInSec: Number(e.target.value) })}
            aria-label="Thời gian Fade-in (giây)"
            className="mt-1.5 h-1.5 w-full accent-ueh"
          />
        </div>

        <div>
          <label className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>Fade-out</span>
            <span className="text-ueh-orange">{fadeOutSec}s</span>
          </label>
          <input
            type="range"
            min={0}
            max={8}
            step={0.5}
            value={fadeOutSec}
            onChange={(e) => onChange({ fadeOutSec: Number(e.target.value) })}
            aria-label="Thời gian Fade-out (giây)"
            className="mt-1.5 h-1.5 w-full accent-ueh-orange"
          />
        </div>
      </div>

      {hasInvalidRange && (
        <p className="text-[11px] font-bold text-rose-600">
          ⚠️ Mốc kết thúc phải lớn hơn mốc bắt đầu!
        </p>
      )}

      {/* Live Inline Audio Preview & One-Click Timestamp Capture */}
      {resolvedAudioUrl ? (
        <div className="space-y-2 rounded-xl bg-slate-50 p-2.5 ring-1 ring-slate-200/70">
          <audio
            ref={previewAudioRef}
            src={resolvedAudioUrl}
            controls
            preload="metadata"
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setDuration(d);
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onPause={() => setPreviewingTrim(false)}
            className="h-9 w-full"
          />

          {/* Visual Highlight Bar of Selected Range */}
          {duration > 0 && (
            <div className="space-y-1">
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="absolute inset-y-0 rounded-full bg-gradient-to-r from-emerald-400 via-ueh to-amber-500"
                  style={{
                    left: `${startPct}%`,
                    width: `${Math.max(2, endPct - startPct)}%`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                <span>0:00</span>
                <span className="text-ueh">
                  Khúc sẽ phát: {formatSecToTime(startSecVal) || "0:00"} →{" "}
                  {endSecVal ? formatSecToTime(endSecVal) : formatSecToTime(duration)} (Fade-in{" "}
                  {fadeInSec}s / Fade-out {fadeOutSec}s)
                </span>
                <span>{formatSecToTime(duration)}</span>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={captureStartFromPlayer}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-ueh hover:text-ueh"
            >
              <MapPin size={11} className="text-emerald-600" />
              Đặt mốc đang nghe ({formatSecToTime(currentTime) || "0:00"}) làm Bắt đầu
            </button>
            <button
              type="button"
              onClick={captureEndFromPlayer}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-ueh hover:text-ueh"
            >
              <MapPin size={11} className="text-rose-500" />
              Đặt mốc đang nghe làm Kết thúc
            </button>
            <button
              type="button"
              onClick={handleToggleTrimPreview}
              className={`ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-[11px] font-black transition ${
                previewingTrim
                  ? "bg-rose-500 text-white hover:bg-rose-600"
                  : "bg-emerald-600 text-white hover:bg-emerald-500"
              }`}
            >
              {previewingTrim ? (
                <>
                  <Pause size={12} /> Dừng nghe thử
                </>
              ) : (
                <>
                  <Play size={12} className="fill-white" /> Nghe thử đoạn cắt + Fade
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <Sparkles size={12} className="text-amber-500" />
          Upload hoặc nạp file MP3 ở trên để bật trình nghe thử & chấm mốc Bắt đầu / Kết thúc trực tiếp!
        </p>
      )}
    </div>
  );
}
