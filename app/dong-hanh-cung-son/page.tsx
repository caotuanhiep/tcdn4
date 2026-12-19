import type { Metadata } from "next";
import CharityFundSection from "@/components/CharityFundSection";

export const metadata: Metadata = {
  title: "QUỸ ĐỒNG HÀNH TC4 — Cùng Sơn (TC12) | TCDN4 Alumni Hub",
  description:
    "Cổng tiếp nhận ủng hộ bạn Trần Trường Sơn (lớp TC12 - TCDN4 K33 UEH) điều trị bệnh Ung thư Trung Thất. Công khai tổng quỹ realtime, ẩn danh người gửi, đóng quỹ ngày 26/12/2026.",
};

export default function CharityFundPage() {
  return <CharityFundSection standalone />;
}
