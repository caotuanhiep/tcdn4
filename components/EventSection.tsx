"use client";

import { useCallback, useEffect, useState } from "react";
import { BookOpen, CloudDownload, ExternalLink, Film } from "lucide-react";
import { DATA_UPDATED_EVENT } from "@/lib/api";
import { extractYouTubeId } from "@/lib/stage";

const DEFAULT_DRIVE_URL =
  "https://drive.google.com/drive/folders/1YTqU2QTtq-_DpoZcILfS7rzNLC9-Wo8l?usp=sharing";

interface YearbookVideo {
  id: string;
  title: string;
  url: string;
  description?: string;
  createdAt: string;
}

function extractDriveFileId(url: string): string | null {
  const m = (url || "").match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  return m?.[1] || null;
}

export default function EventSection() {
  const [driveUrl, setDriveUrl] = useState(DEFAULT_DRIVE_URL);
  const [videos, setVideos] = useState<YearbookVideo[]>([]);

  const loadYearbook = useCallback(async () => {
    try {
      const res = await fetch(`/api/yearbook?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && data.yearbook) {
        setDriveUrl(data.yearbook.driveUrl || DEFAULT_DRIVE_URL);
        setVideos(Array.isArray(data.yearbook.videos) ? data.yearbook.videos : []);
      }
    } catch {
      // keep defaults
    }
  }, []);

  useEffect(() => {
    void loadYearbook();
    const onUpdate = () => {
      void loadYearbook();
    };
    window.addEventListener(DATA_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(DATA_UPDATED_EVENT, onUpdate);
  }, [loadYearbook]);

  return (
    <section
      id="event"
      className="scroll-mt-16 bg-gradient-to-b from-white via-[#F8FBFF] to-slate-50/50 py-14 sm:py-20"
    >
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        {/* Section Header ngắn gọn, tinh tế */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3.5 py-1 text-xs font-bold text-ueh-orange uppercase tracking-wide mb-3 border border-amber-200/80">
            <BookOpen size={14} className="text-ueh-orange" /> Kỷ yếu 12/12/2026
          </div>
          <h2 className="text-3xl font-black text-ueh sm:text-5xl tracking-tight leading-tight">
            Sổ Kỷ Yếu Họp Mặt 15 Năm
          </h2>
          <div className="mx-auto mt-3 h-1.5 w-20 rounded-full bg-gradient-to-r from-ueh to-ueh-orange" />
          <p className="mx-auto mt-3.5 max-w-xl text-sm sm:text-base text-slate-600 leading-relaxed">
            Lưu giữ thước phim và bộ ảnh gốc ngày hội ngộ 15 năm TCDN4 – K33 UEH (12/12/2026).
          </p>

          {/* Nút lớn tải trọn bộ ảnh gốc Google Drive */}
          <div className="mt-6 flex justify-center">
            <a
              href={driveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-ueh-orange to-amber-500 px-7 py-3.5 sm:px-9 sm:py-4 text-sm sm:text-base font-black text-white shadow-xl shadow-orange-900/20 transition-all hover:-translate-y-0.5 hover:brightness-105"
            >
              <CloudDownload size={20} className="shrink-0" />
              <span>Tải Trọn Bộ Ảnh Gốc (Google Drive)</span>
              <ExternalLink
                size={16}
                className="shrink-0 opacity-90 transition-transform group-hover:translate-x-0.5"
              />
            </a>
          </div>
        </div>

        {/* Khu vực Thước Phim Kỷ Niệm 15 Năm (Quản trị & gắn link YouTube trong Admin Hub) */}
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-7 shadow-sm">
          <div className="flex items-center gap-3 mb-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-ueh text-ueh-gold shadow-xs">
              <Film size={19} />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-ueh">
                Thước Phim Kỷ Niệm Hội Ngộ 15 Năm
              </h3>
              <p className="text-xs text-slate-500">
                Video tổng hợp hình ảnh &amp; khoảnh khắc đáng nhớ ngày 12/12/2026
              </p>
            </div>
          </div>

          {videos.length > 0 ? (
            <div
              className={`grid gap-5 ${
                videos.length === 1 ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-2"
              }`}
            >
              {videos.map((vid) => {
                const ytId = extractYouTubeId(vid.url);
                const driveId = extractDriveFileId(vid.url);
                return (
                  <div
                    key={vid.id}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-md flex flex-col"
                  >
                    <div className="relative aspect-video w-full bg-black">
                      {ytId ? (
                        <iframe
                          src={`https://www.youtube.com/embed/${ytId}?rel=0&modestbranding=1`}
                          title={vid.title}
                          allow="fullscreen; encrypted-media"
                          allowFullScreen
                          className="h-full w-full border-0"
                        />
                      ) : driveId ? (
                        <iframe
                          src={`https://drive.google.com/file/d/${driveId}/preview`}
                          title={vid.title}
                          allow="fullscreen"
                          allowFullScreen
                          className="h-full w-full border-0"
                        />
                      ) : (
                        <video
                          src={vid.url}
                          controls
                          playsInline
                          className="h-full w-full bg-black object-contain"
                        />
                      )}
                    </div>
                    <div className="bg-white p-4">
                      <h4 className="font-bold text-slate-900 text-sm sm:text-base">{vid.title}</h4>
                      {vid.description && (
                        <p className="text-xs text-slate-500 mt-1">{vid.description}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-5 py-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-ueh mb-3">
                <Film size={22} />
              </div>
              <p className="text-sm sm:text-base font-bold text-slate-800">
                Video kỷ yếu 15 năm đang được biên tập và sẽ sớm lên sóng tại đây
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Trong lúc chờ video, các bạn có thể bấm nút phía trên để tải trọn bộ ảnh gốc nhé!
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
