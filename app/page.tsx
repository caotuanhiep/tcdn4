"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Hero from "@/components/Hero";
import CharityFundSection from "@/components/CharityFundSection";
import AlumniDirectory from "@/components/AlumniDirectory";

// Tách nhỏ JS bundle cho các khu vực bên dưới màn hình đầu tiên để trang mở lên tức thì
const EventSection = dynamic(() => import("@/components/EventSection"), {
  loading: () => <div className="h-96 bg-slate-50/40" aria-hidden="true" />,
});
const MemoriesGallery = dynamic(() => import("@/components/MemoriesGallery"), {
  loading: () => <div className="h-96 bg-white" aria-hidden="true" />,
});
const MigrationMap = dynamic(() => import("@/components/MigrationMap"), {
  loading: () => <div className="h-80 bg-slate-50/40" aria-hidden="true" />,
});
const GuestbookSection = dynamic(() => import("@/components/GuestbookSection"), {
  loading: () => <div className="h-80 bg-white" aria-hidden="true" />,
});
const CommitteeSection = dynamic(() => import("@/components/CommitteeSection"), {
  loading: () => <div className="h-64 bg-slate-50/40" aria-hidden="true" />,
});

export default function HomePage() {
  const [selectedRegion, setSelectedRegion] = useState<string>("all");

  return (
    <>
      {/* 1. Hero Section (Ưu tiên LCP tối đa) */}
      <Hero />

      {/* 1B. Quỹ TC4 Đồng Hành Cùng Sơn (TC12) - Hiển thị nổi bật ngay dưới Hero khi đang mở */}
      <CharityFundSection />

      {/* 2. Danh bạ Cựu sinh viên (Đặt ngay dưới để tra cứu toàn khóa 132 bạn) */}
      <AlumniDirectory
        selectedRegion={selectedRegion}
        onSelectRegion={setSelectedRegion}
      />

      {/* 3-7. Các khu vực dưới màn hình đầu dùng content-visibility: auto để trình duyệt bỏ qua layout/paint cho đến khi cuộn tới */}
      <div style={{ contentVisibility: "auto", containIntrinsicSize: "auto 800px" }}>
        <EventSection />
      </div>

      <div style={{ contentVisibility: "auto", containIntrinsicSize: "auto 900px" }}>
        <MemoriesGallery />
      </div>

      <div style={{ contentVisibility: "auto", containIntrinsicSize: "auto 680px" }}>
        <MigrationMap
          selectedRegion={selectedRegion}
          onSelectRegion={setSelectedRegion}
        />
      </div>

      <div style={{ contentVisibility: "auto", containIntrinsicSize: "auto 620px" }}>
        <GuestbookSection />
      </div>

      <div style={{ contentVisibility: "auto", containIntrinsicSize: "auto 520px" }}>
        <CommitteeSection />
      </div>
    </>
  );
}
