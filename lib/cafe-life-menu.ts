export type CafeCategoryId =
  | "new"
  | "coffee"
  | "tea"
  | "yogurt"
  | "juice"
  | "soft";

export interface CafeDrinkItem {
  id: string;
  name: string;
  price: number;
  priceLabel: string;
  category: CafeCategoryId;
  badge?: string;
}

export interface CafeCategory {
  id: CafeCategoryId;
  label: string;
  emoji: string;
}

export const CAFE_LIFE_INFO = {
  name: "Quán Cafe LIFE",
  location: "Bên trong UEH Cơ sở B (279 Nguyễn Tri Phương, Q.10)",
  meetingTime: "09:00 sáng Thứ 7, 12/12/2026",
};

export const CAFE_LIFE_CATEGORIES: CafeCategory[] = [
  { id: "new", label: "Món Mới", emoji: "✨" },
  { id: "coffee", label: "Cà Phê", emoji: "☕" },
  { id: "tea", label: "Trà & Trà Sữa", emoji: "🧋" },
  { id: "yogurt", label: "Sữa Chua", emoji: "🍓" },
  { id: "juice", label: "Nước Ép", emoji: "🍊" },
  { id: "soft", label: "Nước Ngọt", emoji: "🥤" },
];

export const CAFE_LIFE_QUICK_NOTES = [
  "Ít đá",
  "Ít đường",
  "Không đường",
  "Đá riêng",
  "Uống nóng",
] as const;

export const CAFE_LIFE_MENU: CafeDrinkItem[] = [
  // Món Mới
  { id: "rau-ma-nuoc-dua", name: "Rau Má Nước Dừa", price: 25000, priceLabel: "25k", category: "new", badge: "Món mới" },
  { id: "tra-buoi-full-topping", name: "Trà Bưởi (Full Topping)", price: 25000, priceLabel: "25k", category: "new", badge: "Món mới" },
  { id: "tra-chanh-full-topping", name: "Trà Chanh (Full Topping)", price: 25000, priceLabel: "25k", category: "new", badge: "Món mới" },

  // Cà Phê
  { id: "ca-phe-da", name: "Cà phê đá", price: 17000, priceLabel: "17k", category: "coffee" },
  { id: "ca-phe-sua-da", name: "Cà phê sữa đá", price: 20000, priceLabel: "20k", category: "coffee", badge: "Phổ biến" },
  { id: "bac-xiu", name: "Bạc Xỉu", price: 22000, priceLabel: "22k", category: "coffee", badge: "Phổ biến" },
  { id: "ca-phe-sua-tuoi", name: "Cà Phê Sữa Tươi", price: 25000, priceLabel: "25k", category: "coffee" },
  { id: "ca-phe-muoi", name: "Cà Phê Muối", price: 25000, priceLabel: "25k", category: "coffee", badge: "Best" },
  { id: "ca-phe-sua-suong-sao", name: "Cà Phê Sữa Sương Sáo", price: 25000, priceLabel: "25k", category: "coffee" },
  { id: "sua-milo", name: "Sữa MILO Nóng/Đá", price: 20000, priceLabel: "20k", category: "coffee" },
  { id: "matcha-latte", name: "Matcha Latte", price: 30000, priceLabel: "30k", category: "coffee" },
  { id: "socola-latte", name: "Socola Latte", price: 30000, priceLabel: "30k", category: "coffee" },
  { id: "khoai-mon-latte", name: "Khoai Môn Latte", price: 30000, priceLabel: "30k", category: "coffee" },

  // Trà – Trà Sữa (Full Topping)
  { id: "tra-tac-xi-muoi", name: "Trà Tắc Xí Muội", price: 20000, priceLabel: "20k", category: "tea" },
  { id: "tra-dao", name: "Trà Đào", price: 25000, priceLabel: "25k", category: "tea", badge: "Phổ biến" },
  { id: "tra-dau", name: "Trà Dâu", price: 25000, priceLabel: "25k", category: "tea" },
  { id: "tra-vai", name: "Trà Vải", price: 25000, priceLabel: "25k", category: "tea" },
  { id: "tra-oi", name: "Trà Ổi", price: 25000, priceLabel: "25k", category: "tea" },
  { id: "tra-bi-dao-suong-sao", name: "Trà bí đao sương sáo hạt chia", price: 25000, priceLabel: "25k", category: "tea" },
  { id: "tra-sua-duong-den", name: "Trà Sữa Đường Đen", price: 25000, priceLabel: "25k", category: "tea" },
  { id: "tra-sua-matcha", name: "Trà Sữa Matcha", price: 25000, priceLabel: "25k", category: "tea" },
  { id: "tra-sua-khoai-mon", name: "Trà Sữa Khoai Môn", price: 25000, priceLabel: "25k", category: "tea" },
  { id: "tra-sua-thai-xanh", name: "Trà Sữa Thái Xanh", price: 25000, priceLabel: "25k", category: "tea" },
  { id: "hong-tra-sua", name: "Hồng Trà Sữa", price: 25000, priceLabel: "25k", category: "tea" },
  { id: "tra-sua-gao-rang", name: "Trà Sữa Gạo Rang", price: 30000, priceLabel: "30k", category: "tea" },

  // Sữa Chua
  { id: "sua-chua-viet-quat", name: "Sữa Chua Việt Quất", price: 25000, priceLabel: "25k", category: "yogurt" },
  { id: "sua-chua-chanh-day", name: "Sữa Chua Chanh Dây", price: 25000, priceLabel: "25k", category: "yogurt" },
  { id: "sua-chua-dau", name: "Sữa Chua Dâu", price: 25000, priceLabel: "25k", category: "yogurt" },
  { id: "sua-chua-dao", name: "Sữa Chua Đào", price: 25000, priceLabel: "25k", category: "yogurt" },
  { id: "sua-chua-dau-tam", name: "Sữa Chua Dâu Tằm", price: 25000, priceLabel: "25k", category: "yogurt" },

  // Nước Ép & Trái Cây
  { id: "nuoc-ep-dua-hau", name: "Nước Ép Dưa Hấu", price: 15000, priceLabel: "15k", category: "juice" },
  { id: "nuoc-ep-cam", name: "Nước Ép Cam", price: 15000, priceLabel: "15k", category: "juice", badge: "Phổ biến" },
  { id: "chanh-day", name: "Chanh Dây", price: 18000, priceLabel: "18k", category: "juice" },
  { id: "nuoc-dau-tam", name: "Nước Dâu Tằm", price: 20000, priceLabel: "20k", category: "juice" },
  { id: "nuoc-ep-thom", name: "Nước Ép Thơm", price: 20000, priceLabel: "20k", category: "juice" },

  // Nước Ngọt & Đóng Chai
  { id: "nuoc-suoi-aquafina", name: "Nước Suối Aquafina", price: 7000, priceLabel: "7k", category: "soft" },
  { id: "pepsi", name: "Pepsi", price: 12000, priceLabel: "12k", category: "soft" },
  { id: "7up", name: "7up", price: 12000, priceLabel: "12k", category: "soft" },
  { id: "sting-do", name: "Sting đỏ", price: 12000, priceLabel: "12k", category: "soft" },
  { id: "revive", name: "Revive", price: 12000, priceLabel: "12k", category: "soft" },
  { id: "tra-olong-tea-plus", name: "Trà OLong Tea Plus", price: 12000, priceLabel: "12k", category: "soft" },
  { id: "tra-olong-chanh-tea-plus", name: "Trà OLong Chanh Tea Plus", price: 12000, priceLabel: "12k", category: "soft" },
  { id: "redbull", name: "RedBull", price: 18000, priceLabel: "18k", category: "soft" },
];

export function formatDrinkDisplay(drinkOrder?: string | null, drinkNote?: string | null): string {
  const drink = (drinkOrder || "").trim();
  if (!drink) return "";
  const note = (drinkNote || "").trim();
  return note ? `${drink} (${note})` : drink;
}

export function findCafeDrinkPrice(drinkName?: string | null): number {
  if (!drinkName) return 0;
  const clean = drinkName.trim().toLowerCase();
  const found = CAFE_LIFE_MENU.find((item) => item.name.toLowerCase() === clean);
  return found?.price || 0;
}
