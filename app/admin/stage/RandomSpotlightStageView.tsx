"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Briefcase,
  Dices,
  MapPin,
  Mic,
  RotateCcw,
  Sparkles,
  Users,
} from "lucide-react";
import type { Profile } from "@/types/database";
import type { RegistrationItem } from "@/lib/alumni-server";
import type { StageConfig } from "@/lib/stage";
import { stageSfx } from "@/lib/stage-audio";

interface SpotlightCandidate {
  id: string;
  fullName: string;
  className: string;
  avatarUrl: string;
  jobInfo: string;
  location: string;
}

interface RandomSpotlightStageViewProps {
  spotlightConfig: StageConfig["randomSpotlight"];
  registrations: RegistrationItem[];
  profiles: Profile[];
  onCelebrate: () => void;
}

export default function RandomSpotlightStageView({
  spotlightConfig,
  registrations,
  profiles,
  onCelebrate,
}: RandomSpotlightStageViewProps) {
  const [classFilter, setClassFilter] = useState<"all" | "TC10" | "TC11" | "TC12">("all");
  const [noRepeat, setNoRepeat] = useState(true);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [isSpinning, setIsSpinning] = useState(false);
  const [displayCandidate, setDisplayCandidate] = useState<SpotlightCandidate | null>(null);
  const [winner, setWinner] = useState<SpotlightCandidate | null>(null);
  const [promptIdx, setPromptIdx] = useState(0);

  const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Build candidate pool strictly from attending registrations (excluding shirt_only), enriched with profile avatars & job
  const allCandidates = useMemo<SpotlightCandidate[]>(() => {
    const profileById = new Map<string, Profile>();
    const profileByPhone = new Map<string, Profile>();
    const profileByName = new Map<string, Profile>();

    for (const p of profiles) {
      if (p.id) profileById.set(p.id.toLowerCase(), p);
      const digits = (p.phone || "").replace(/\D/g, "");
      if (digits.length >= 9) profileByPhone.set(digits, p);
      const clean = (p.full_name || "").trim().toLowerCase();
      if (clean && !profileByName.has(clean)) profileByName.set(clean, p);
    }

    const attending = registrations.filter((r) => r.registrationType !== "shirt_only");
    const seen = new Set<string>();
    const result: SpotlightCandidate[] = [];

    for (const r of attending) {
      const key = (r.id || r.fullName).toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const rDigits = (r.phone || "").replace(/\D/g, "");
      const prof =
        profileById.get((r.id || "").toLowerCase()) ||
        (rDigits.length >= 9 ? profileByPhone.get(rDigits) : undefined) ||
        profileByName.get((r.fullName || "").trim().toLowerCase());

      const jobInfo = [prof?.job_title, prof?.company].filter(Boolean).join(" • ");
      const location = prof?.specific_location || "";

      result.push({
        id: r.id || `cand-${result.length}`,
        fullName: prof?.full_name || r.fullName,
        className: (prof?.class_name || r.className || "K33").toUpperCase(),
        avatarUrl: prof?.avatar_url || r.avatarUrl || "/images/avatar-boy.png",
        jobInfo,
        location,
      });
    }

    return result;
  }, [registrations, profiles]);

  const filteredPool = useMemo(() => {
    const byClass =
      classFilter === "all"
        ? allCandidates
        : allCandidates.filter((c) => c.className === classFilter);
    if (!noRepeat) return byClass;
    const unpicked = byClass.filter((c) => !pickedIds.includes(c.id));
    return unpicked;
  }, [allCandidates, classFilter, noRepeat, pickedIds]);

  const prompts =
    spotlightConfig.introPrompts && spotlightConfig.introPrompts.length > 0
      ? spotlightConfig.introPrompts
      : ["Mời bạn giới thiệu nhanh tên, công việc hiện tại và 1 kỷ niệm khó quên thời K33!"];

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    };
  }, []);

  const startSpin = useCallback(() => {
    if (isSpinning) return;
    if (filteredPool.length === 0) return;

    setIsSpinning(true);
    setWinner(null);
    stageSfx.play("drumroll");

    // Pre-pick final winner uniformly at random
    const chosen = filteredPool[Math.floor(Math.random() * filteredPool.length)];
    const nextPromptIndex = Math.floor(Math.random() * prompts.length);

    // Smooth slot-machine deceleration schedule (~2.9 seconds total)
    const delays = [
      55, 55, 60, 65, 70, 75, 85, 95, 110, 125, 145, 170, 200, 240, 290, 360,
    ];

    let step = 0;
    const visualPool = filteredPool.length >= 2 ? filteredPool : allCandidates;

    const runStep = () => {
      if (step < delays.length) {
        const rand = visualPool[Math.floor(Math.random() * visualPool.length)];
        setDisplayCandidate(rand);
        const delay = delays[step];
        step++;
        spinTimerRef.current = setTimeout(runStep, delay);
      } else {
        setDisplayCandidate(chosen);
        setWinner(chosen);
        setPromptIdx(nextPromptIndex);
        setIsSpinning(false);
        setPickedIds((prev) => (prev.includes(chosen.id) ? prev : [chosen.id, ...prev]));
        stageSfx.play("fanfare");
        onCelebrate();
      }
    };

    runStep();
  }, [isSpinning, filteredPool, allCandidates, prompts.length, onCelebrate]);

  // Press Spacebar on stage to spin quickly
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === " ") {
        e.preventDefault();
        startSpin();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [startSpin]);

  const pickedMembers = useMemo(
    () =>
      pickedIds
        .map((id) => allCandidates.find((c) => c.id === id))
        .filter((x): x is SpotlightCandidate => Boolean(x)),
    [pickedIds, allCandidates]
  );

  const activeCard = displayCandidate;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-4">
      {/* Filter & Pool Control Pill Row */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <div className="inline-flex rounded-full border border-white/15 bg-slate-950/60 p-0.5 text-xs">
          {(["all", "TC10", "TC11", "TC12"] as const).map((cls) => (
            <button
              key={cls}
              type="button"
              disabled={isSpinning}
              onClick={() => setClassFilter(cls)}
              className={`rounded-full px-3 py-1 font-bold transition cursor-pointer ${
                classFilter === cls
                  ? "bg-white text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              {cls === "all" ? `Tất cả (${allCandidates.length})` : cls}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-3 py-1 text-xs font-bold text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={noRepeat}
            onChange={(e) => setNoRepeat(e.target.checked)}
            className="rounded accent-amber-400"
          />
          <span>Không quay trùng ({filteredPool.length} còn lại)</span>
        </label>

        {pickedIds.length > 0 && (
          <button
            type="button"
            disabled={isSpinning}
            onClick={() => {
              setPickedIds([]);
              setWinner(null);
              setDisplayCandidate(null);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-slate-200 hover:bg-white/20 cursor-pointer"
          >
            <RotateCcw size={12} /> Đặt lại ({pickedIds.length})
          </button>
        )}
      </div>

      {/* MAIN SPOTLIGHT STAGE CARD */}
      <div
        className={`relative flex w-full max-w-3xl flex-col items-center rounded-[2rem] border p-6 text-center shadow-2xl backdrop-blur-md transition-all duration-300 sm:p-7 ${
          winner
            ? "border-amber-300/70 bg-gradient-to-b from-white/14 via-white/8 to-amber-500/10 shadow-[0_0_70px_rgba(245,168,0,0.22)]"
            : isSpinning
            ? "border-fuchsia-400/60 bg-white/10 shadow-[0_0_50px_rgba(217,70,239,0.2)]"
            : "border-white/15 bg-white/8"
        }`}
      >
        {allCandidates.length === 0 ? (
          <div className="py-8 text-slate-300">
            <Users size={44} className="mx-auto mb-3 text-slate-400" />
            <p className="text-lg font-bold text-white">Chưa có thành viên nào trong danh sách tham dự</p>
            <p className="mt-1 text-xs text-slate-400">
              Danh sách quay số tự động lấy tất cả thành viên đã đăng ký tham gia trực tiếp.
            </p>
          </div>
        ) : activeCard ? (
          <>
            {/* Avatar Ring */}
            <div
              className={`relative h-32 w-32 overflow-hidden rounded-full border-4 bg-slate-900 shadow-2xl transition-transform duration-150 sm:h-36 sm:w-36 ${
                winner
                  ? "scale-105 border-amber-300 ring-4 ring-amber-400/30"
                  : isSpinning
                  ? "scale-95 border-fuchsia-300/80"
                  : "border-white/30"
              }`}
            >
              <img
                src={activeCard.avatarUrl}
                alt={activeCard.fullName}
                className="h-full w-full object-cover object-top"
              />
            </div>

            {/* Name + Class */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <h2 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
                {activeCard.fullName}
              </h2>
              <span className="rounded-full bg-ueh-orange px-3 py-0.5 text-sm font-black text-white shadow">
                {activeCard.className}
              </span>
            </div>

            {/* Job / Location (shown clearly when landed on winner) */}
            {winner && (winner.jobInfo || winner.location) && (
              <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-200 sm:text-sm">
                {winner.jobInfo && (
                  <span className="inline-flex items-center gap-1.5">
                    <Briefcase size={13} className="text-amber-300" /> {winner.jobInfo}
                  </span>
                )}
                {winner.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin size={13} className="text-sky-300" /> {winner.location}
                  </span>
                )}
              </div>
            )}

            {/* Fun 30s Intro Prompt Card when winner is revealed */}
            {winner ? (
              <div className="mt-4 w-full max-w-2xl rounded-2xl border border-amber-300/35 bg-amber-400/15 px-4 py-3 text-center">
                <div className="flex items-center justify-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-300">
                  <Mic size={13} /> Gợi ý tự giới thiệu 30 giây
                </div>
                <p className="mt-1 text-sm font-bold text-white sm:text-base">
                  “{prompts[promptIdx % prompts.length]}”
                </p>
                {prompts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setPromptIdx((i) => (i + 1) % prompts.length)}
                    className="mt-1.5 text-[11px] font-bold text-amber-200/90 underline-offset-2 hover:underline cursor-pointer"
                  >
                    Đổi câu gợi ý khác ↻
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm font-bold text-fuchsia-200 animate-pulse">
                🥁 Đang quay chọn gương mặt may mắn...
              </p>
            )}
          </>
        ) : (
          <div className="py-6">
            <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-full border-2 border-dashed border-amber-300/50 bg-slate-950/60 text-amber-300">
              <Dices size={46} />
            </div>
            <h2 className="mt-4 text-xl font-black text-white sm:text-2xl">
              Sẵn sàng chọn ngẫu nhiên từ {filteredPool.length} thành viên tham dự!
            </h2>
            <p className="mt-1 text-xs text-slate-300 sm:text-sm">
              Bấm nút bên dưới hoặc nhấn phím <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[11px]">Space</kbd> để quay chọn 1 bạn lên giao lưu tự giới thiệu.
            </p>
          </div>
        )}

        {/* Primary Spin Action */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={isSpinning || filteredPool.length === 0}
            onClick={startSpin}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-400 via-ueh-orange to-rose-500 px-7 py-3 text-sm font-black text-white shadow-xl shadow-orange-600/30 transition hover:scale-[1.03] hover:brightness-110 active:scale-95 disabled:opacity-50 cursor-pointer sm:text-base"
          >
            <Dices size={18} className={isSpinning ? "animate-spin" : ""} />
            <span>
              {isSpinning
                ? "Đang quay số..."
                : filteredPool.length === 0
                ? "Đã quay hết danh sách (bấm Đặt lại)"
                : winner
                ? "Quay chọn bạn tiếp theo!"
                : "Quay Chọn Ngẫu Nhiên"}
            </span>
          </button>

          {winner && !isSpinning && (
            <button
              type="button"
              onClick={() => {
                stageSfx.play("applause");
                onCelebrate();
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-3 text-xs font-bold text-white hover:bg-white/25 cursor-pointer"
            >
              <Sparkles size={14} className="text-amber-300" /> Vỗ tay &amp; Pháo hoa
            </button>
          )}
        </div>
      </div>

      {/* History Strip of Already Picked Members */}
      {pickedMembers.length > 0 && (
        <div className="flex max-w-4xl flex-wrap items-center justify-center gap-1.5 text-[11px]">
          <span className="font-bold text-slate-400">Đã lên sóng ({pickedMembers.length}):</span>
          {pickedMembers.slice(0, 10).map((m) => (
            <span
              key={m.id}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/8 px-2.5 py-0.5 font-semibold text-slate-200"
            >
              <img
                src={m.avatarUrl}
                alt={m.fullName}
                className="h-4 w-4 rounded-full object-cover"
              />
              <span>{m.fullName}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
