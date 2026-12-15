"use client";

import { useState } from "react";
import Hero from "@/components/Hero";
import EventSection from "@/components/EventSection";
import MigrationMap from "@/components/MigrationMap";
import AlumniDirectory from "@/components/AlumniDirectory";
import MemoriesGallery from "@/components/MemoriesGallery";
import GuestbookSection from "@/components/GuestbookSection";
import CommitteeSection from "@/components/CommitteeSection";

export default function HomePage() {
  const [selectedRegion, setSelectedRegion] = useState<string>("all");

  return (
    <>
      {/* 1. Hero Section (Tiêu đề cực to, Ảnh banner, thống kê 132 thành viên) */}
      <Hero />

      {/* 2. Danh bạ Cựu sinh viên (Đặt ngay dưới Hero để tra cứu toàn khóa 132 bạn) */}
      <AlumniDirectory
        selectedRegion={selectedRegion}
        onSelectRegion={setSelectedRegion}
      />

      {/* 3. Chương trình 15 năm Gặp mặt */}
      <EventSection />

      {/* 4. Góc kỷ niệm nổi bật (Layout album theo chủ đề & bộ ảnh) */}
      <MemoriesGallery />

      {/* 5. Từ UEH ta đã đi ... (Bản đồ phân bổ cựu sinh viên, điểm vàng Cơ sở B: 279 Nguyễn Tri Phương Q.10) */}
      <MigrationMap
        selectedRegion={selectedRegion}
        onSelectRegion={setSelectedRegion}
      />

      {/* 6. Lưu bút TCDN4 (Hiệu ứng thẻ thiệp đêm hội ngộ lung linh) */}
      <GuestbookSection />

      {/* 7. Ban Liên Lạc TCDN4 (Đội ngũ phụ trách 15 năm K33) */}
      <CommitteeSection />
    </>
  );
}
