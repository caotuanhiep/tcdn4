"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Snowflake } from "lucide-react";

const STORAGE_KEY = "tcdn4_christmas_snow";

interface Flake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  alpha: number;
  crystal: boolean;
}

/**
 * Tạo 2 sprite tuyết nhỏ trên offscreen canvas 1 lần duy nhất
 * để vòng lặp animation chỉ gọi drawImage() — siêu nhẹ CPU/GPU.
 */
function createSnowSprites(): { dot: HTMLCanvasElement; crystal: HTMLCanvasElement } {
  const dot = document.createElement("canvas");
  dot.width = 24;
  dot.height = 24;
  const dCtx = dot.getContext("2d");
  if (dCtx) {
    const g = dCtx.createRadialGradient(12, 12, 1, 12, 12, 11);
    g.addColorStop(0, "rgba(255, 255, 255, 0.98)");
    g.addColorStop(0.55, "rgba(232, 244, 255, 0.85)");
    g.addColorStop(0.82, "rgba(147, 197, 253, 0.42)");
    g.addColorStop(1, "rgba(147, 197, 253, 0)");
    dCtx.fillStyle = g;
    dCtx.beginPath();
    dCtx.arc(12, 12, 11, 0, Math.PI * 2);
    dCtx.fill();
  }

  const crystal = document.createElement("canvas");
  crystal.width = 32;
  crystal.height = 32;
  const cCtx = crystal.getContext("2d");
  if (cCtx) {
    // Vòng sáng băng nhè nhẹ giúp hoa tuyết rõ cả trên nền sáng lẫn nền tối
    const glow = cCtx.createRadialGradient(16, 16, 1, 16, 16, 14);
    glow.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    glow.addColorStop(0.6, "rgba(186, 224, 255, 0.45)");
    glow.addColorStop(1, "rgba(147, 197, 253, 0)");
    cCtx.fillStyle = glow;
    cCtx.beginPath();
    cCtx.arc(16, 16, 14, 0, Math.PI * 2);
    cCtx.fill();

    // 6 cánh bông tuyết mảnh
    cCtx.save();
    cCtx.translate(16, 16);
    cCtx.strokeStyle = "rgba(255, 255, 255, 0.95)";
    cCtx.lineWidth = 1.35;
    cCtx.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      cCtx.rotate(Math.PI / 3);
      cCtx.beginPath();
      cCtx.moveTo(0, 0);
      cCtx.lineTo(0, -10.5);
      cCtx.moveTo(0, -6.5);
      cCtx.lineTo(-2.8, -9);
      cCtx.moveTo(0, -6.5);
      cCtx.lineTo(2.8, -9);
      cCtx.stroke();
    }
    cCtx.restore();
  }

  return { dot, crystal };
}

export default function ChristmasSnow() {
  const pathname = usePathname();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mounted, setMounted] = useState(false);
  const [snowEnabled, setSnowEnabled] = useState(true);

  const isAdminRoute = Boolean(pathname?.startsWith("/admin"));

  // Đọc lựa chọn lưu trước đó (và tôn trọng prefers-reduced-motion nếu chưa chọn)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "hidden") {
        setSnowEnabled(false);
      } else if (saved === "visible") {
        setSnowEnabled(true);
      } else if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
        setSnowEnabled(false);
      }
    } catch {
      // ignore storage errors
    }
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || !snowEnabled || isAdminRoute) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const sprites = createSnowSprites();
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let flakes: Flake[] = [];
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let paused = document.hidden;

    const createFlake = (randomY: boolean): Flake => {
      const isCrystal = Math.random() < 0.24;
      const radius = isCrystal ? 5.5 + Math.random() * 4.5 : 2.2 + Math.random() * 3.8;
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -18 - Math.random() * 30,
        radius,
        speedY: 18 + Math.random() * 34 + radius * 2.2,
        driftAmp: 10 + Math.random() * 24,
        driftFreq: 0.45 + Math.random() * 0.85,
        phase: Math.random() * Math.PI * 2,
        alpha: isCrystal ? 0.55 + Math.random() * 0.35 : 0.45 + Math.random() * 0.45,
        crystal: isCrystal,
      };
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Số lượng bông tuyết gọn nhẹ tối ưu cho mobile & desktop
      const targetCount = width < 640 ? 32 : width < 1024 ? 46 : 62;
      if (flakes.length === 0) {
        flakes = Array.from({ length: targetCount }, () => createFlake(true));
      } else if (flakes.length < targetCount) {
        while (flakes.length < targetCount) flakes.push(createFlake(true));
      } else if (flakes.length > targetCount) {
        flakes.length = targetCount;
      }
    };

    resize();

    const frame = (now: number) => {
      if (paused) return;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.speedY * dt;
        const swayX = Math.sin(elapsed * f.driftFreq + f.phase) * f.driftAmp * dt;
        f.x += swayX + 6 * dt; // gió đông nhẹ sang phải

        if (f.y > height + 20) {
          flakes[i] = createFlake(false);
          continue;
        }
        if (f.x > width + 20) f.x = -20;
        else if (f.x < -20) f.x = width + 20;

        ctx.globalAlpha = f.alpha;
        const size = f.radius * 2;
        ctx.drawImage(
          f.crystal ? sprites.crystal : sprites.dot,
          f.x - f.radius,
          f.y - f.radius,
          size,
          size
        );
      }
      ctx.globalAlpha = 1;

      rafId = window.requestAnimationFrame(frame);
    };

    const start = () => {
      if (paused) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(frame);
    };

    const onVisibilityChange = () => {
      paused = document.hidden;
      if (paused) {
        if (rafId) window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!rafId) {
        start();
      }
    };

    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    const onResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 150);
    };

    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    start();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (resizeTimer) clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      ctx.clearRect(0, 0, width, height);
    };
  }, [mounted, snowEnabled, isAdminRoute]);

  const toggleSnow = () => {
    setSnowEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, next ? "visible" : "hidden");
      } catch {
        // ignore
      }
      return next;
    });
  };

  if (!mounted || isAdminRoute) return null;

  return (
    <>
      {snowEnabled && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-30"
        />
      )}

      {/* Nút Hide Snow / Show Snow phong cách Antigravity gọn nhẹ */}
      <button
        type="button"
        onClick={toggleSnow}
        aria-label={snowEnabled ? "Ẩn hiệu ứng tuyết rơi" : "Bật hiệu ứng tuyết rơi Giáng sinh"}
        title={snowEnabled ? "Ẩn hiệu ứng tuyết rơi" : "Bật hiệu ứng tuyết rơi Giáng sinh"}
        className={`fixed bottom-[72px] right-3 md:bottom-4 md:right-4 z-40 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold tracking-tight backdrop-blur-md transition-all duration-200 cursor-pointer select-none active:scale-95 ${
          snowEnabled
            ? "bg-slate-900/75 text-white/95 border border-white/15 shadow-lg shadow-slate-900/20 hover:bg-slate-900/90"
            : "bg-white/85 text-slate-600 border border-slate-200/90 shadow-md shadow-slate-900/5 hover:bg-white hover:text-ueh"
        }`}
      >
        <Snowflake
          size={13}
          className={snowEnabled ? "text-sky-300" : "text-slate-400"}
        />
        <span>{snowEnabled ? "Hide Snow" : "Show Snow"}</span>
      </button>
    </>
  );
}
