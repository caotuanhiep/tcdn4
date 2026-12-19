export type CharityFundStatus = "active" | "paused" | "closed";

export type CharityZaloNotifyMode = "bll_demo" | "main_group" | "off";

export interface CharityDonationItem {
  id: string;
  amount: number;
  createdAt: string; // ISO timestamp
  source: "sepay" | "manual" | "demo";
  /** Chỉ hiển thị trong trang Admin để Ban Liên Lạc đối soát sao kê — KHÔNG BAO GIỜ trả ra công khai */
  rawContent?: string;
  referenceCode?: string;
  bankGateway?: string;
  note?: string;
  isDemo?: boolean;
}

export interface PublicCharityDonationItem {
  id: string;
  amount: number;
  createdAt: string;
  label: string;
  source: "sepay" | "manual";
}

export interface CharityPhotoItem {
  url: string;
  caption?: string;
}

export interface CharityFundConfig {
  id: string;
  status: CharityFundStatus;
  title: string;
  badgeText: string;
  recipientName: string;
  recipientClass: string;
  /** Ảnh banner chính tùy chọn (upload qua Admin lên Supabase Storage) */
  bannerUrl: string;
  /** Bộ ảnh kỷ niệm của bạn Sơn hiển thị gọn gàng trong mục Quỹ Đồng Hành Cùng Sơn */
  galleryPhotos: CharityPhotoItem[];
  /** Tiêu đề ngắn trên slide banner Hero */
  heroHeadline: string;
  /** Vài dòng dẫn ngắn gọn, xúc động ngay trên Banner Hero */
  heroLead: string;
  /** Đưa banner Quỹ lên vị trí ưu tiên trên Hero Showcase */
  showInHero: boolean;
  /** Hiển thị khu vực Cổng Quỹ trên trang chủ */
  showOnHome: boolean;
  /** Câu chuyện & hoàn cảnh chi tiết của bạn Sơn (mỗi đoạn phân tách bằng dòng trống) */
  storyParagraphs: string[];
  /** Trích dẫn / Thông điệp kêu gọi */
  calloutQuote: string;
  /** Ngày đóng quỹ chuẩn ISO YYYY-MM-DD */
  deadlineDate: string;
  /** Hiển thị ngày đóng quỹ VD: 26/12/2026 */
  deadlineDisplay: string;
  /** Mục tiêu dự kiến (0 = không đặt giới hạn mục tiêu, tùy tâm) */
  targetAmount: number;
  /** Cú pháp chuyển khoản gợi ý */
  syntaxHint: string;
  /** Tự động ghi nhận toàn bộ tiền vào TK TPBank cho quỹ (khi sự kiện họp lớp đã kết thúc) */
  routeAllIncomingToFund: boolean;
  /** Danh sách từ khóa nhận diện khi tắt chế độ nhận toàn bộ (phân tách dấu phẩy) */
  matchKeywords: string[];
  /** Từ khóa loại trừ để không ghi nhầm tiền họp lớp/áo nếu còn sót */
  excludeKeywords: string[];
  /**
   * Chế độ gửi tin nhắn Zalo Bot:
   * - "bll_demo": Chỉ gửi về nhóm Ban Liên Lạc để test/demo trước (an toàn tuyệt đối)
   * - "main_group": Đẩy chính thức vào Nhóm Chung Toàn Khóa (hoặc danh sách nhóm đã chọn)
   * - "off": Tạm tắt thông báo Zalo
   */
  zaloNotifyMode: CharityZaloNotifyMode;
  /** Danh sách ID nhóm Zalo nhận tin khi bật chế độ "main_group" (mặc định ["grp-all"]) */
  zaloMainGroupIds: string[];
  /** Có hiển thị số tiền của từng lần chuyển trong tin Zalo không (tên người gửi LUÔN ẨN 100%) */
  showAmountInZalo: boolean;
  /** Mẫu tin nhắn Zalo (không có biến tên người gửi để đảm bảo ẩn danh tuyệt đối) */
  zaloTemplate: string;
  /** Đóng góp khởi điểm / điều chỉnh thủ công nếu cần (mặc định 0) */
  openingBalance: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface CharityFundStore {
  config: CharityFundConfig;
  donations: CharityDonationItem[];
}

export interface PublicCharityFundData {
  config: Pick<
    CharityFundConfig,
    | "id"
    | "status"
    | "title"
    | "badgeText"
    | "recipientName"
    | "recipientClass"
    | "bannerUrl"
    | "galleryPhotos"
    | "heroHeadline"
    | "heroLead"
    | "showInHero"
    | "showOnHome"
    | "storyParagraphs"
    | "calloutQuote"
    | "deadlineDate"
    | "deadlineDisplay"
    | "targetAmount"
    | "syntaxHint"
    | "updatedAt"
  >;
  stats: {
    totalAmount: number;
    donationCount: number;
    daysRemaining: number;
    isExpired: boolean;
  };
  recentDonations: PublicCharityDonationItem[];
  bank: {
    bankCode: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    phoneReceive: string;
  };
}

export const CHARITY_FUND_UPDATED_EVENT = "tcdn4_charity_fund_updated";
export const CHARITY_FUND_CACHE_KEY = "tcdn4_charity_fund_public_v1";

export const DEFAULT_CHARITY_ZALO_TEMPLATE = `💛 [QUỸ TC4 ĐỒNG HÀNH CÙNG SƠN]
Vừa có thêm 1 khoản đóng góp mới gửi tới bạn Trần Trường Sơn (TC12){so_tien_dong}.
💰 Tổng quỹ hiện tại: {tong_quy} VNĐ ({so_luot} lượt chung tay)
⏳ Quỹ sẽ đóng lại vào ngày {ngay_dong}.
🙏 Xin trân trọng cảm ơn những tấm lòng nghĩa tình của đại gia đình TCDN4! (Danh tính người ủng hộ được giữ kín theo nguyện vọng của quỹ)
👉 Xem tiến độ & chung tay cùng Sơn: https://tcdn4.top/dong-hanh-cung-son`;

export const DEFAULT_CHARITY_PHOTOS: CharityPhotoItem[] = [
  {
    url: "/images/charity/son-ueh-memory.jpg",
    caption: "Thời sinh viên TCDN4 bên thầy và bạn bè UEH",
  },
  {
    url: "/images/charity/son-friends-recent.jpg",
    caption: "Sơn (áo trắng) rạng rỡ bên đồng môn TCDN4",
  },
];

export const DEFAULT_CHARITY_FUND_CONFIG: CharityFundConfig = {
  id: "son-tc12-2026",
  status: "active",
  title: "Quỹ TC4 Đồng Hành Cùng Sơn",
  badgeText: "Nghĩa tình TCDN4 • K33 UEH",
  recipientName: "Trần Trường Sơn",
  recipientClass: "TC12",
  bannerUrl: "",
  galleryPhotos: DEFAULT_CHARITY_PHOTOS,
  heroHeadline: "QUỸ TC4 ĐỒNG HÀNH CÙNG SƠN (TC12)",
  heroLead:
    "Từ thiện đâu xa khi người bạn cùng giảng đường năm ấy đang chiến đấu với căn bệnh ung thư trung thất. Mỗi sự sẻ chia hôm nay là thêm một điểm tựa để Sơn vững vàng đi tiếp.",
  showInHero: false,
  showOnHome: true,
  storyParagraphs: [
    "Các bạn TCDN4 thân mến, sau ngày hội ngộ 15 năm đầy ắp tiếng cười, Ban Liên Lạc nhận được tin không vui về người bạn cùng khóa của chúng ta — bạn Trần Trường Sơn (lớp TC12, trước đây là Trưởng phòng Thẩm định tại Ngân hàng ACB).",
    "Từ năm 2023, Sơn không may mắc bệnh Ung thư Trung Thất. Dù đã trải qua phẫu thuật cùng nhiều đợt hóa – xạ trị đầy đau đớn, đến đầu năm nay bệnh đã di căn nhiều nơi. Hiện tại Sơn phải duy trì uống thuốc ức chế tế bào mỗi ngày để kéo dài sự sống, với chi phí riêng tiền thuốc lên đến khoảng 30 triệu đồng mỗi tháng.",
    "Hoàn cảnh gia đình Sơn hiện vô cùng chật vật: Sơn vốn là trụ cột chính trong nhà, ba mẹ đã lớn tuổi và gia đình còn nhiều khoản nợ bên ngoài mà Sơn phải gồng gánh trả thay. Khi sức khỏe suy kiệt không thể tiếp tục công việc, gánh nặng kinh tế đè nặng lên vai người bạn của chúng ta hơn bao giờ hết.",
    "Giảng đường TCDN4 không chỉ là nơi để cùng nhau tụ họp những ngày vui, mà còn ý nghĩa hơn gấp nhiều lần khi anh em biết nắm tay sẻ chia lúc khó khăn. Ban Liên Lạc chính thức mở Quỹ TC4 Đồng Hành Cùng Sơn để tập thể TC10 – TC11 – TC12 cùng góp một phần sức nhỏ, tiếp thêm nghị lực và chi phí điều trị cho Sơn.",
  ],
  calloutQuote:
    "Giảng đường mình không những tụ họp mà cần có hoạt động chia sẻ nhau lúc khó khăn mới ý nghĩa. Từ thiện đâu xa khi bạn mình đang bị ung thư...",
  deadlineDate: "2026-12-26",
  deadlineDisplay: "26/12/2026",
  targetAmount: 0,
  syntaxHint: "UNG HO SON",
  routeAllIncomingToFund: true,
  matchKeywords: [
    "SON",
    "UNG HO",
    "UNGHO",
    "UHS",
    "DONG HANH",
    "TRUONG SON",
    "TC12",
    "QUY TC4",
    "CHIA SE",
  ],
  excludeKeywords: ["AO POLO", "TCDN4 AO", "SHIP AO", "HOPLOP", "HOP LOP"],
  zaloNotifyMode: "bll_demo",
  zaloMainGroupIds: ["grp-all"],
  showAmountInZalo: false,
  zaloTemplate: DEFAULT_CHARITY_ZALO_TEMPLATE,
  openingBalance: 0,
};

export function formatDeadlineDisplay(isoDate: string): string {
  const m = String(isoDate || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return isoDate || "26/12/2026";
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function computeDaysRemaining(deadlineDate: string): {
  daysRemaining: number;
  isExpired: boolean;
} {
  const m = String(deadlineDate || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return { daysRemaining: 0, isExpired: false };
  // Cuối ngày theo giờ Việt Nam (UTC+7): 23:59:59+07:00
  const endMs = Date.parse(`${m[1]}-${m[2]}-${m[3]}T23:59:59+07:00`);
  if (!Number.isFinite(endMs)) return { daysRemaining: 0, isExpired: false };
  const diffMs = endMs - Date.now();
  if (diffMs <= 0) return { daysRemaining: 0, isExpired: true };
  return {
    daysRemaining: Math.ceil(diffMs / (24 * 60 * 60 * 1000)),
    isExpired: false,
  };
}

export function computeCharityStats(
  config: CharityFundConfig,
  donations: CharityDonationItem[]
): {
  totalAmount: number;
  donationCount: number;
  demoCount: number;
  daysRemaining: number;
  isExpired: boolean;
} {
  const realDonations = (donations || []).filter((d) => !d.isDemo && d.source !== "demo");
  const demoCount = (donations || []).filter((d) => d.isDemo || d.source === "demo").length;
  const sum = realDonations.reduce((acc, d) => acc + (Number(d.amount) || 0), 0);
  const opening = Number(config.openingBalance) || 0;
  const { daysRemaining, isExpired } = computeDaysRemaining(config.deadlineDate);

  return {
    totalAmount: Math.max(0, opening + sum),
    donationCount: realDonations.length,
    demoCount,
    daysRemaining,
    isExpired,
  };
}

export function buildCharityZaloMessage(params: {
  config: CharityFundConfig;
  amount: number;
  totalAmount: number;
  donationCount: number;
  isDemo?: boolean;
}): string {
  const { config, amount, totalAmount, donationCount, isDemo } = params;
  const amountFormatted = Number(amount || 0).toLocaleString("vi-VN");
  const totalFormatted = Number(totalAmount || 0).toLocaleString("vi-VN");
  const deadline = config.deadlineDisplay || formatDeadlineDisplay(config.deadlineDate);
  const amountInline =
    config.showAmountInZalo && Number(amount) > 0 ? ` (+${amountFormatted} VNĐ)` : "";

  const template =
    config.zaloTemplate && config.zaloTemplate.trim().length > 0
      ? config.zaloTemplate
      : DEFAULT_CHARITY_ZALO_TEMPLATE;

  let text = template
    .replace(/\{so_tien_dong\}/g, amountInline)
    .replace(/\{so_tien\}/g, amountFormatted)
    .replace(/\{tong_quy\}/g, totalFormatted)
    .replace(/\{so_luot\}/g, String(donationCount))
    .replace(/\{ngay_dong\}/g, deadline)
    .replace(/\{ten_quy\}/g, config.title || "QUỸ TC4 ĐỒNG HÀNH CÙNG SƠN");

  if (isDemo) {
    text = `🧪 [TIN NHẮN DEMO KIỂM THỬ — CHỈ GỬI BAN LIÊN LẠC]\n━━━━━━━━━━━━━━━━━━━━\n${text}`;
  }

  return text;
}

export function buildCharityVietQrUrl(params: {
  bankCode: string;
  accountNumber: string;
  accountName: string;
  amount?: number;
  addInfo?: string;
}): string {
  const bankCode = encodeURIComponent((params.bankCode || "TPB").trim());
  const accNo = encodeURIComponent((params.accountNumber || "").trim());
  const qs = new URLSearchParams();
  if (params.amount && params.amount > 0) {
    qs.set("amount", String(Math.round(params.amount)));
  }
  if (params.addInfo && params.addInfo.trim()) {
    qs.set("addInfo", params.addInfo.trim());
  }
  if (params.accountName && params.accountName.trim()) {
    qs.set("accountName", params.accountName.trim());
  }
  const query = qs.toString();
  return `https://img.vietqr.io/image/${bankCode}-${accNo}-compact2.png${query ? `?${query}` : ""}`;
}
