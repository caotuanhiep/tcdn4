"use client";

import { useEffect, useState } from "react";
import {
  ChevronRight,
  CloudDownload,
  ExternalLink,
  Pause,
  Play,
  Quote,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useAlumniData } from "@/components/AlumniDataProvider";
import { DATA_UPDATED_EVENT } from "@/lib/api";

const ZALO_GROUP_URL = "https://zalo.me/g/yodibu606";
const REUNION_DRIVE_URL =
  "https://drive.google.com/drive/folders/1YTqU2QTtq-_DpoZcILfS7rzNLC9-Wo8l?usp=sharing";

export default function Hero() {
  const { user, openLogin, openProfile } = useAuth();
  const [isMarqueePaused, setIsMarqueePaused] = useState(false);
  const [heroBannerUrl, setHeroBannerUrl] = useState("/images/reunion-15y-hero.jpg");
  const [driveUrl, setDriveUrl] = useState(REUNION_DRIVE_URL);

  useEffect(() => {
    const loadHeroYearbook = async () => {
      try {
        const res = await fetch(`/api/yearbook?t=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (data?.success && data.yearbook) {
          if (data.yearbook.heroBannerUrl) setHeroBannerUrl(data.yearbook.heroBannerUrl);
          if (data.yearbook.driveUrl) setDriveUrl(data.yearbook.driveUrl);
        }
      } catch {}
    };
    void loadHeroYearbook();
    window.addEventListener(DATA_UPDATED_EVENT, loadHeroYearbook);
    return () => window.removeEventListener(DATA_UPDATED_EVENT, loadHeroYearbook);
  }, []);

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

      <div className="relative mx-auto max-w-5xl text-center">
        {/* Logo TCDN4 */}
        <div className="mb-4 flex justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logo-tcdn4-transparent.png"
            alt="Logo TCDN4 K33 UEH"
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
          className="hero-marquee-container relative mx-auto max-w-5xl mb-4 sm:mb-5 rounded-2xl border border-amber-300/50 bg-gradient-to-r from-[#003350] via-[#004A73] to-[#003350] p-1.5 sm:p-2 text-white shadow-lg shadow-ueh/15 ring-1 ring-white/10"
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

        {/* 4. Ảnh lớn tập thể hội ngộ 15 năm tại UEH (ảnh gốc sắc nét) */}
        <div className="relative mx-auto max-w-5xl mb-8">
          <div className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-2 sm:p-3 shadow-xl">
            <div className="relative aspect-[3/2] w-full overflow-hidden rounded-2xl bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={heroBannerUrl}
                alt="Tập thể TCDN4 - Khóa 33 UEH (TC10, TC11, TC12) trong ngày hội ngộ 15 năm tại Cơ sở B UEH"
                fetchPriority="high"
                decoding="async"
                className="h-full w-full object-cover object-center"
              />

              {/* Subtle bottom gradient + caption pill + Tải bộ ảnh gốc */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/65 via-slate-950/20 to-transparent" />
              <div className="absolute inset-x-3 bottom-3 sm:inset-x-5 sm:bottom-4 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/65 border border-white/20 backdrop-blur-md px-3 py-1 text-[11px] sm:text-xs font-bold text-white shadow-sm">
                  <Sparkles size={12} className="text-ueh-gold shrink-0" />
                  <span>Hội ngộ 15 Năm TCDN4 • UEH Cơ sở B (12/12/2026)</span>
                </span>
                <a
                  href={driveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-ueh-orange/95 hover:bg-ueh-orange px-3.5 py-1.5 text-[11px] sm:text-xs font-extrabold text-white shadow-md transition-transform hover:scale-103"
                >
                  <CloudDownload size={13} />
                  <span>Tải bộ ảnh gốc</span>
                  <ExternalLink size={12} />
                </a>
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
              {stats.checkedInCount > 0 ? `${stats.checkedInCount} Bạn` : "0 Bạn"}
            </div>
            <div className="text-[11px] sm:text-xs font-bold text-slate-700 mt-1">
              Thành viên đã điểm danh
            </div>
            <div className="text-[10px] text-slate-400">Hồ sơ TC10 • TC11 • TC12</div>
            <div className="absolute top-0 right-0 h-1 w-full bg-ueh" />
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-orange-100 bg-white p-3.5 sm:p-4 text-center shadow-xs transition-transform hover:-translate-y-0.5">
            <div className="text-2xl sm:text-4xl font-black text-ueh-orange">
              {stats.attendingCount > 0 ? `${stats.attendingCount} Bạn` : "0 Bạn"}
            </div>
            <div className="text-[11px] sm:text-xs font-bold text-slate-700 mt-1">
              Hội ngộ 15 năm (12/12)
            </div>
            <div className="text-[10px] text-slate-400">Trở về giảng đường UEH</div>
            <div className="absolute top-0 right-0 h-1 w-full bg-ueh-orange" />
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-rose-100 bg-white p-3.5 sm:p-4 text-center shadow-xs transition-transform hover:-translate-y-0.5">
            <div className="text-2xl sm:text-4xl font-black text-rose-600">
              {stats.singleCount > 0 ? `${stats.singleCount} Bạn` : "0 Bạn"}
            </div>
            <div className="text-[11px] sm:text-xs font-bold text-slate-700 mt-1">
              Team Độc Thân Vui Tính
            </div>
            <div className="text-[10px] text-slate-400">Hội độc thân sáng giá TC4</div>
            <div className="absolute top-0 right-0 h-1 w-full bg-rose-500" />
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-emerald-100 bg-white p-3.5 sm:p-4 text-center shadow-xs transition-transform hover:-translate-y-0.5">
            <div className="text-2xl sm:text-4xl font-black text-emerald-600">15 Năm</div>
            <div className="text-[11px] sm:text-xs font-bold text-slate-700 mt-1">
              2011 – 2026 &amp; Mãi Về Sau
            </div>
            <div className="text-[10px] text-slate-400">Một lần TCDN4, mãi là gia đình</div>
            <div className="absolute top-0 right-0 h-1 w-full bg-emerald-500" />
          </div>
        </div>
      </div>
    </section>
  );
}
