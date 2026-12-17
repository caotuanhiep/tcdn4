export type StageSectionId =
  | "lecture_polaroid"
  | "gala_journey_video"
  | "award_far_away"
  | "award_top_f1"
  | "award_transformation"
  | "team_singles"
  | "birthday_dec"
  | "remote_wishes_video"
  | "live_qa"
  | "random_spotlight";

export interface SectionAudioConfig {
  musicUrl: string;
  musicTitle: string;
  volume: number; // 0 to 1
  loop: boolean;
  startSec?: number | null; // Giây bắt đầu phát (vd: 45 = 0:45)
  endSec?: number | null; // Giây kết thúc phát (vd: 90 = 1:30; trống = hết bài)
  fadeInSec?: number; // Thời gian lớn dần (giây, mặc định 1.5s)
  fadeOutSec?: number; // Thời gian nhỏ dần trước khi kết thúc/lặp (giây, mặc định 2s)
}

export interface PolaroidFrame {
  id: string;
  mediaType: "image" | "video";
  mediaUrl: string;
  milestone: string; // e.g., "2007 • Nhập học K33"
  caption: string; // note below frame
  tiltDeg?: number; // subtle polaroid tilt
  durationSec?: number; // how long to stay on this frame (for images)
  videoStartSec?: number | null; // optional start timestamp (seconds) for embedded video
  videoEndSec?: number | null; // optional end timestamp (seconds) for embedded video
}

export interface MemoryChapter {
  id: string;
  title: string; // VD: "Hội trại sinh viên Suối Tiên"
  timeLabel: string; // Mốc thời gian của bộ ảnh, VD: "2008 • Năm nhất K33"
  description?: string;
  items: PolaroidFrame[];
}

export interface AwardNominee {
  id: string;
  profileId?: string;
  fullName: string;
  className?: string;
  avatarUrl?: string;
  familyPhotoUrl?: string; // Ảnh lớn nhân vật & các bé F1 hiển thị khi bấm vào thẻ trên sân khấu
  highlight: string; // e.g., "Từ Mỹ bay về" or "4 bé F1"
  note?: string;
  rank?: number; // 1, 2, 3
  metricValue?: number;
}

export interface TransformationPair {
  id: string;
  category: "most_changed" | "unchanged";
  fullName: string;
  className?: string;
  beforeImageUrl: string;
  beforeLabel: string;
  afterImageUrl: string;
  afterLabel: string;
  funCaption: string;
}

export interface SingleMemberCard {
  id: string;
  profileId?: string;
  fullName: string;
  className?: string;
  avatarUrl?: string;
  jobInfo?: string;
  location?: string;
  slogan: string;
}

export interface BirthdayMember {
  id: string;
  profileId?: string;
  fullName: string;
  className?: string;
  avatarUrl?: string;
  birthdayLabel: string; // e.g., "12/12"
  wishNote?: string;
}

export interface RemoteWishVideo {
  id: string;
  senderName: string;
  className?: string;
  location: string;
  avatarUrl?: string;
  videoUrl: string;
  message: string;
}

export interface StageConfig {
  version: number;
  updatedAt: string;
  eventTitle: string;
  eventSubtitle: string;
  audio: Record<StageSectionId, SectionAudioConfig>;

  // 1. Giảng đường: Dòng Ký Ức 15 Năm (Các bộ ảnh/video theo thư mục & mốc thời gian)
  lecture: {
    bannerTitle: string;
    bannerSubtitle: string;
    bannerImageUrl: string;
    autoSlideEnabled: boolean;
    slideIntervalSec: number;
    chapters: MemoryChapter[];
    frames: PolaroidFrame[];
  };

  // 2. Nhà hàng: Video hành trình 15 năm
  galaJourney: {
    title: string;
    subtitle: string;
    videoUrl: string;
    posterUrl: string;
    description: string;
  };

  // 3. Trao giải cảm ơn Team từ xa trở về
  farAway: {
    title: string;
    subtitle: string;
    mcPrompt: string;
    members: AwardNominee[];
  };

  // 4. Trao giải năng suất tạo F1 nhất
  topF1: {
    title: string;
    subtitle: string;
    mcPrompt: string;
    winners: AwardNominee[];
  };

  // 5. Người thay đổi nhiều nhất vs Không thay đổi gì
  transformation: {
    title: string;
    subtitle: string;
    mcPrompt: string;
    pairs: TransformationPair[];
  };

  // 6. Giới thiệu Team độc thân vui tính TC4
  singles: {
    title: string;
    subtitle: string;
    mcPrompt: string;
    members: SingleMemberCard[];
  };

  // 7. Tổ chức sinh nhật Mem tháng 12
  birthdayDec: {
    title: string;
    subtitle: string;
    mcPrompt: string;
    wishMessage: string;
    members: BirthdayMember[];
  };

  // 8. Video chia sẻ của các bạn ở xa không về được
  remoteWishes: {
    title: string;
    subtitle: string;
    mcPrompt: string;
    videos: RemoteWishVideo[];
  };

  // 9. Quét QR Đặt Câu Hỏi & Gửi Lời Chúc Trực Tiếp
  liveQa: {
    title: string;
    subtitle: string;
    mcPrompt: string;
    customBaseUrl?: string;
  };

  // 10. Vòng Quay Gương Mặt Bất Ngờ (Random chọn 1 bạn tham dự tự giới thiệu)
  randomSpotlight: {
    title: string;
    subtitle: string;
    mcPrompt: string;
    introPrompts: string[];
  };
}

export interface StageSectionMeta {
  id: StageSectionId;
  code: string;
  venue: "lecture" | "restaurant";
  label: string;
  shortLabel: string;
  description: string;
  accent: string;
  optional?: boolean;
}

export const STAGE_SECTIONS: StageSectionMeta[] = [
  {
    id: "gala_journey_video",
    code: "1",
    venue: "lecture",
    label: "Ngược Về Thanh Xuân TC4",
    shortLabel: "Ngược Về Thanh Xuân",
    description: "Video YouTube / MP4 chiếu mở màn tại Giảng đường UEH đưa cả lớp trở về ký ức thanh xuân.",
    accent: "from-sky-500 to-blue-700",
  },
  {
    id: "lecture_polaroid",
    code: "2",
    venue: "restaurant",
    label: "Dòng Ký Ức 15 Năm",
    shortLabel: "Dòng Ký Ức 15 Năm",
    description: "Chạy nền mặc định trên TV nhà hàng: 6 bộ thẻ ảnh nối dây tự động trượt qua các mốc thời gian (tự tắt nhạc khi chiếu video).",
    accent: "from-amber-500 to-orange-500",
  },
  {
    id: "award_far_away",
    code: "3",
    venue: "restaurant",
    label: "Giải Team Từ Xa Trở Về",
    shortLabel: "Team Từ Xa",
    description: "Vinh danh và cảm ơn các thành viên vượt đường xa / từ nước ngoài trở về hội ngộ.",
    accent: "from-emerald-500 to-teal-600",
  },
  {
    id: "award_top_f1",
    code: "4",
    venue: "restaurant",
    label: "Giải Năng Suất Tạo F1 Nhất",
    shortLabel: "Top F1",
    description: "Bảng vàng bóc tem bí mật Top F1 kèm trống dồn, pháo hoa và đồng bộ ảnh cựu sinh viên.",
    accent: "from-yellow-500 to-amber-600",
  },
  {
    id: "award_transformation",
    code: "5",
    venue: "restaurant",
    label: "Thay Đổi Nhiều Nhất vs Không Đổi",
    shortLabel: "Before / After",
    description: "So sánh ảnh Ngày ấy (2011) vs Bây giờ (2026) — lật ảnh bất ngờ cực vui.",
    accent: "from-violet-500 to-purple-600",
  },
  {
    id: "team_singles",
    code: "6",
    venue: "restaurant",
    label: "Team Độc Thân Vui Tính TC4",
    shortLabel: "Team Độc Thân",
    description: "Màn hình giới thiệu hồ sơ cực phẩm độc thân vui tính lớp mình lên sân khấu giao lưu.",
    accent: "from-pink-500 to-rose-500",
  },
  {
    id: "birthday_dec",
    code: "7",
    venue: "restaurant",
    label: "Sinh Nhật Mem Tháng 12",
    shortLabel: "Sinh Nhật T12",
    description: "Bánh kem lung linh, nến thổi tắt trực tiếp, pháo hoa & nhạc Happy Birthday.",
    accent: "from-rose-500 to-orange-500",
  },
  {
    id: "remote_wishes_video",
    code: "8",
    venue: "restaurant",
    label: "Video Bạn Ở Xa Không Về Được",
    shortLabel: "Video Bạn Ở Xa",
    description: "Danh sách video lời chúc gửi từ các thành viên đang ở xa không kịp về dự.",
    accent: "from-cyan-500 to-blue-600",
  },
  {
    id: "live_qa",
    code: "9",
    venue: "restaurant",
    label: "Hỏi Đáp & Lời Chúc Trực Tiếp (QR)",
    shortLabel: "QR Hỏi Đáp",
    description: "Bật mã QR cho cả lớp quét điện thoại gửi câu hỏi / lời chúc (ẩn danh hoặc để tên, không cần đăng nhập) hiện ngay lên sân khấu.",
    accent: "from-emerald-500 to-sky-600",
  },
  {
    id: "random_spotlight",
    code: "10",
    venue: "restaurant",
    label: "Vòng Quay Gương Mặt Bất Ngờ",
    shortLabel: "Random Tự Giới Thiệu",
    description: "Quay ngẫu nhiên 1 thành viên trong danh sách tham dự lên sóng tự giới thiệu & giao lưu (bật khi cần).",
    accent: "from-fuchsia-500 to-amber-500",
    optional: true,
  },
];

const DEFAULT_AUDIO_ITEM: SectionAudioConfig = {
  musicUrl: "",
  musicTitle: "",
  volume: 0.75,
  loop: true,
  startSec: null,
  endSec: null,
  fadeInSec: 1.5,
  fadeOutSec: 2,
};

export const MEMORY_TIME_PRESETS = [
  "2007 • Năm nhất K33",
  "2008 • Hội trại K33",
  "2009 • Mùa hè thanh xuân",
  "2010 • Đêm hội TC4",
  "2007 – 2011 • Giảng đường UEH",
  "2011 • Ngày tốt nghiệp",
  "2011 – 2026 • 15 năm qua",
] as const;

export function createDefaultMemoryChapters(): MemoryChapter[] {
  return [
    {
      id: "ch-suoi-tien",
      title: "Hội trại sinh viên Suối Tiên",
      timeLabel: "2008 • Năm nhất K33",
      description: "Những ngày đầu bỡ ngỡ cùng nhau cháy hết mình tại hội trại sinh viên.",
      items: [],
    },
    {
      id: "ch-phan-thiet",
      title: "Cắm trại Phan Thiết",
      timeLabel: "2009 • Mùa hè thanh xuân",
      description: "Biển xanh, cát trắng, lửa trại và những tiếng cười khó quên của đại gia đình TC4.",
      items: [],
    },
    {
      id: "ch-giang-duong",
      title: "Giảng đường TC4",
      timeLabel: "2007 – 2011 • Giảng đường UEH",
      description: "Những tiết học, bài thuyết trình và hàng ghế giảng đường Cơ sở B thân thương.",
      items: [],
    },
    {
      id: "ch-night-gala",
      title: "Đêm Night Gala TC4",
      timeLabel: "2010 • Đêm hội bùng nổ",
      description: "Ánh đèn sân khấu, văn nghệ cây nhà lá vườn và những khoảnh khắc rực rỡ nhất.",
      items: [],
    },
    {
      id: "ch-tot-nghiep",
      title: "Ngày tốt nghiệp",
      timeLabel: "2011 • Lễ trao bằng Cử nhân",
      description: "Khoảnh khắc tung nón cử nhân, khép lại thời sinh viên và hẹn ngày hội ngộ.",
      items: [],
    },
    {
      id: "ch-15-nam",
      title: "15 năm qua",
      timeLabel: "2011 – 2026 • Hành trình trưởng thành",
      description: "Chặng đường 15 năm trưởng thành, gắn kết và trở về hội ngộ cùng nhau hôm nay.",
      items: [],
    },
  ];
}

export function createDefaultStageConfig(): StageConfig {
  return {
    version: 3,
    updatedAt: new Date().toISOString(),
    eventTitle: "TCDN4 K33 UEH • 15 NĂM HỘI NGỘ",
    eventSubtitle: "2011 – 2026 • Trở về thanh xuân, gắn kết tương lai",
    audio: {
      lecture_polaroid: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc nền Dòng Ký Ức 15 Năm (TV Nhà hàng)" },
      gala_journey_video: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc chờ Giảng đường (tự tắt khi phát YouTube)", loop: false },
      award_far_away: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc trao giải Team từ xa" },
      award_top_f1: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc trao giải Năng suất F1" },
      award_transformation: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc vui Before / After" },
      team_singles: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc sôi động Team Độc thân" },
      birthday_dec: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Happy Birthday TCDN4" },
      remote_wishes_video: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc nền lời chúc từ xa" },
      live_qa: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc nền nhẹ nhàng phần Hỏi Đáp QR" },
      random_spotlight: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc sôi động Vòng Quay Bất Ngờ" },
    },
    lecture: {
      bannerTitle: "DÒNG KÝ ỨC 15 NĂM TCDN4 K33",
      bannerSubtitle: "Hành trình từ giảng đường UEH đến ngày hội ngộ (2011 – 2026)",
      bannerImageUrl: "/images/ueh-group.jpg",
      autoSlideEnabled: true,
      slideIntervalSec: 5,
      chapters: createDefaultMemoryChapters(),
      frames: [],
    },
    galaJourney: {
      title: "NGƯỢC VỀ THANH XUÂN TC4",
      subtitle: "Hành trình 15 năm từ giảng đường Cơ sở B UEH đến ngày hội ngộ 2026",
      videoUrl: "",
      posterUrl: "/images/ueh-group.jpg",
      description: "Dán link YouTube (hoặc upload / nạp file MP4 từ máy tính) để bật toàn màn hình tại Giảng đường UEH.",
    },
    farAway: {
      title: "VINH DANH TEAM VƯỢT NGÀN DẶM VỀ HỌP LỚP",
      subtitle: "Cảm ơn những chuyến bay & chặng đường xa xôi để có mặt trọn vẹn cùng đại gia đình TCDN4",
      mcPrompt: "Mời các \"chiến binh đường xa\" bước lên sân khấu nhận quà tri ân, giao lưu và chụp tấm hình kỷ niệm thật rực rỡ nào!",
      members: [],
    },
    topF1: {
      title: "GIẢI THƯỞNG NĂNG SUẤT NHẤT TCDN4",
      subtitle: "Vinh danh những gia đình đông vui & đóng góp tích cực nhất cho đội hình F1 nhí của khóa K33",
      mcPrompt: "Mời các \"nhà vô địch sản xuất F1\" bước lên sân khấu nhận cúp, bật mí bí kíp và chụp hình lưu niệm cùng cả lớp nào!",
      winners: [
        {
          id: "f1-default-1",
          fullName: "Tùng TC12",
          className: "TC12",
          rank: 1,
          metricValue: 4,
          highlight: "4 F1 (boys) được ghi nhận chính thức",
          note: "",
        },
        {
          id: "f1-default-2",
          fullName: "Khoa TC12",
          className: "TC12",
          rank: 2,
          metricValue: 3,
          highlight: "3 F1 (boys) và còn có thể tăng tiếp...",
          note: "",
        },
      ],
    },
    transformation: {
      title: "15 NĂM DẬY THÌ THÀNH CÔNG & KHÔNG TUỔI",
      subtitle: "Ai \"lột xác\" ngoạn mục nhất và ai bị thời gian bỏ quên sau 15 năm rời giảng đường UEH?",
      mcPrompt: "Mời các nhân vật chính lên sân khấu tạo lại đúng dáng chụp 15 năm trước để cả lớp chiêm ngưỡng & chụp hình kỷ niệm nào!",
      pairs: [
        {
          id: "pair-1",
          category: "most_changed",
          fullName: "Người thay đổi rõ rệt #1",
          className: "TC10",
          beforeImageUrl: "/images/avatar-boy.png",
          beforeLabel: "2011 • Sinh viên K33",
          afterImageUrl: "/images/avatar-boy.png",
          afterLabel: "2026 • Sau 15 năm",
          funCaption: "Thay đổi ngoạn mục nhất sau 15 năm!",
        },
        {
          id: "pair-2",
          category: "most_changed",
          fullName: "Người thay đổi rõ rệt #2",
          className: "TC11",
          beforeImageUrl: "/images/avatar-boy.png",
          beforeLabel: "2011 • Sinh viên K33",
          afterImageUrl: "/images/avatar-boy.png",
          afterLabel: "2026 • Sau 15 năm",
          funCaption: "Nhìn ảnh xưa tưởng ai, nhìn ảnh nay trầm trồ!",
        },
        {
          id: "pair-3",
          category: "unchanged",
          fullName: "Người không thay đổi #1",
          className: "TC12",
          beforeImageUrl: "/images/avatar-boy.png",
          beforeLabel: "2011 • Thanh xuân K33",
          afterImageUrl: "/images/avatar-boy.png",
          afterLabel: "2026 • 15 năm vẫn y nguyên",
          funCaption: "Thời gian quên ghé thăm — 15 năm y như ngày ra trường!",
        },
      ],
    },
    singles: {
      title: "TEAM ĐỘC THÂN VUI TÍNH TCDN4",
      subtitle: "Hội cực phẩm sáng giá — tự do, chất chơi và luôn sẵn sàng cháy hết mình trong mọi cuộc vui!",
      mcPrompt: "Mời toàn thể cực phẩm Team Độc Thân bước lên sân khấu giao lưu, \"phát tín hiệu vũ trụ\" và làm ngay pô hình chốt đơn thật cháy nhé!",
      members: [],
    },
    birthdayDec: {
      title: "CHÚC MỪNG SINH NHẬT MEM THÁNG 12",
      subtitle: "Happy Birthday các thành viên TCDN4 sinh vào tháng 12 ấm áp",
      mcPrompt: "Mời các chủ nhân sinh nhật tháng 12 bước lên sân khấu cùng thổi nến, ước nguyện và chụp tấm hình kỷ niệm thật lung linh nhé!",
      wishMessage: "Chúc các bạn tuổi mới thật nhiều sức khỏe, bình an, rực rỡ và luôn giữ lửa tình bạn TCDN4!",
      members: [],
    },
    remoteWishes: {
      title: "LỜI CHÚC TỪ NHỮNG NGƯỜI BẠN PHƯƠNG XA",
      subtitle: "Dù cách trở địa lý nhưng trái tim vẫn luôn hướng về đêm hội ngộ 15 năm TCDN4",
      mcPrompt: "Cả hội trường cùng hướng mắt lên màn hình và vỗ tay thật lớn đón nhận tình cảm từ những người bạn phương xa nhé!",
      videos: [],
    },
    liveQa: {
      title: "QUÉT MÃ QR — HỎI XOÁY ĐÁP XOAY & LỜI CHÚC K33",
      subtitle: "Mở camera điện thoại quét QR để gửi ngay câu hỏi giao lưu hoặc lời chúc (có thể ẩn danh, không cần đăng nhập!)",
      mcPrompt: "Cả nhà cùng rút điện thoại quét mã QR bên trái — câu hỏi hóc búa hay lời nhắn ẩn danh nào sẽ lên sóng ngay bây giờ đây?",
      customBaseUrl: "",
    },
    randomSpotlight: {
      title: "VÒNG QUAY GƯƠNG MẶT BẤT NGỜ",
      subtitle: "Chạm tay định mệnh — Chọn ngẫu nhiên 1 thành viên tham dự lên sóng tự giới thiệu & giao lưu cùng cả lớp!",
      mcPrompt: "Trống dồn nổi lên! Ai sẽ là gương mặt may mắn tiếp theo cầm micro chia sẻ đôi lời và chụp hình kỷ niệm nào?",
      introPrompts: [
        "Môn học \"ám ảnh\" nhất thời TCDN4 của bạn là môn nào, và hồi đó bạn đã vượt qua bằng cách nào?",
        "Trong lớp hồi xưa, ai là người bạn hay ngồi chung — hôm nay người đó có ngồi đây không?",
        "Kỷ niệm đi chơi tập thể nào thời đại học mà đến giờ nghĩ lại bạn vẫn bật cười?",
        "15 năm rồi — hết thời hiệu truy cứu: Hồi đại học bạn có từng \"crush thầm\" ai trong TCDN4 không? (Bật mí 1 chữ cái đầu tên thôi cũng được!)",
        "Hiện tại bạn có còn làm đúng ngành Tài chính Doanh nghiệp không, hay đã có cú \"bẻ lái\" sự nghiệp cực gắt nào?",
        "Nếu có anh em TCDN4 cần kết nối công việc hoặc ghé khu vực bạn đang sống, bạn có thể \"support\" mọi người ở mảng nào nhất?",
        "Điều gì đã khiến bạn quyết định gác lại công việc/gia đình để có mặt trong buổi hội ngộ hôm nay?",
        "Hãy chọn 1 người bạn đang có mặt ở đây mà bạn muốn mời đứng dậy cụng 1 ly ngay lúc này và nói lý do!",
        "Nếu được nhắn 1 câu tới các bạn ở xa / nước ngoài hôm nay không kịp về dự, bạn muốn gửi gắm điều gì?",
        "Người bạn cũ mà bạn muốn gặp lại nhất mà không thể tham gia buổi gặp mặt này? Lý do là gì?",
      ],
    },
  };
}

export function mergeStageConfig(raw: Partial<StageConfig> | null | undefined): StageConfig {
  const def = createDefaultStageConfig();
  if (!raw || typeof raw !== "object") return def;

  const mergedAudio: Record<StageSectionId, SectionAudioConfig> = { ...def.audio };
  if (raw.audio && typeof raw.audio === "object") {
    for (const meta of STAGE_SECTIONS) {
      const incoming = (raw.audio as Record<string, Partial<SectionAudioConfig>>)[meta.id];
      if (incoming) {
        mergedAudio[meta.id] = {
          ...def.audio[meta.id],
          ...incoming,
        };
      }
    }
  }

  return {
    version: def.version,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : def.updatedAt,
    eventTitle: typeof raw.eventTitle === "string" && raw.eventTitle.trim() ? raw.eventTitle : def.eventTitle,
    eventSubtitle:
      typeof raw.eventSubtitle === "string" && raw.eventSubtitle.trim()
        ? raw.eventSubtitle
        : def.eventSubtitle,
    audio: mergedAudio,
    lecture: {
      ...def.lecture,
      ...(raw.lecture || {}),
      chapters:
        Array.isArray(raw.lecture?.chapters) && raw.lecture.chapters.length > 0
          ? raw.lecture.chapters.map((ch, i) => ({
              id: ch.id || `ch-${i + 1}`,
              title: ch.title || `Bộ ảnh #${i + 1}`,
              timeLabel: ch.timeLabel || "",
              description: ch.description || "",
              items: Array.isArray(ch.items) ? ch.items : [],
            }))
          : def.lecture.chapters,
      frames: Array.isArray(raw.lecture?.frames) ? raw.lecture.frames : def.lecture.frames,
    },
    galaJourney: {
      ...def.galaJourney,
      ...(raw.galaJourney || {}),
      title:
        !raw.galaJourney?.title || raw.galaJourney.title === "HÀNH TRÌNH 15 NĂM TCDN4 K33"
          ? def.galaJourney.title
          : raw.galaJourney.title,
    },
    farAway: {
      title: raw.farAway?.title || def.farAway.title,
      subtitle: raw.farAway?.subtitle || def.farAway.subtitle,
      mcPrompt: raw.farAway?.mcPrompt || def.farAway.mcPrompt,
      members: Array.isArray(raw.farAway?.members) ? raw.farAway.members : def.farAway.members,
    },
    topF1: {
      title: raw.topF1?.title || def.topF1.title,
      subtitle: raw.topF1?.subtitle || def.topF1.subtitle,
      mcPrompt: raw.topF1?.mcPrompt || def.topF1.mcPrompt,
      winners: Array.isArray(raw.topF1?.winners) ? raw.topF1.winners : def.topF1.winners,
    },
    transformation: {
      title: raw.transformation?.title || def.transformation.title,
      subtitle: raw.transformation?.subtitle || def.transformation.subtitle,
      mcPrompt: raw.transformation?.mcPrompt || def.transformation.mcPrompt,
      pairs: Array.isArray(raw.transformation?.pairs) ? raw.transformation.pairs : def.transformation.pairs,
    },
    singles: {
      title: raw.singles?.title || def.singles.title,
      subtitle: raw.singles?.subtitle || def.singles.subtitle,
      mcPrompt: raw.singles?.mcPrompt || def.singles.mcPrompt,
      members: Array.isArray(raw.singles?.members) ? raw.singles.members : def.singles.members,
    },
    birthdayDec: {
      title: raw.birthdayDec?.title || def.birthdayDec.title,
      subtitle: raw.birthdayDec?.subtitle || def.birthdayDec.subtitle,
      mcPrompt: raw.birthdayDec?.mcPrompt || def.birthdayDec.mcPrompt,
      wishMessage: raw.birthdayDec?.wishMessage || def.birthdayDec.wishMessage,
      members: Array.isArray(raw.birthdayDec?.members) ? raw.birthdayDec.members : def.birthdayDec.members,
    },
    remoteWishes: {
      title: raw.remoteWishes?.title || def.remoteWishes.title,
      subtitle: raw.remoteWishes?.subtitle || def.remoteWishes.subtitle,
      mcPrompt: raw.remoteWishes?.mcPrompt || def.remoteWishes.mcPrompt,
      videos: Array.isArray(raw.remoteWishes?.videos) ? raw.remoteWishes.videos : def.remoteWishes.videos,
    },
    liveQa: {
      title: raw.liveQa?.title || def.liveQa.title,
      subtitle: raw.liveQa?.subtitle || def.liveQa.subtitle,
      mcPrompt: raw.liveQa?.mcPrompt || def.liveQa.mcPrompt,
      customBaseUrl: typeof raw.liveQa?.customBaseUrl === "string" ? raw.liveQa.customBaseUrl : "",
    },
    randomSpotlight: {
      title: raw.randomSpotlight?.title || def.randomSpotlight.title,
      subtitle: raw.randomSpotlight?.subtitle || def.randomSpotlight.subtitle,
      mcPrompt: raw.randomSpotlight?.mcPrompt || def.randomSpotlight.mcPrompt,
      introPrompts:
        Array.isArray(raw.randomSpotlight?.introPrompts) && raw.randomSpotlight.introPrompts.length > 0
          ? raw.randomSpotlight.introPrompts
          : def.randomSpotlight.introPrompts,
    },
  };
}

/**
 * Chia danh sách thẻ thành các hàng cân đối (vd: 7 thẻ -> 4 trên + 3 dưới, 5 thẻ -> 3 + 2, 6 thẻ -> 3 + 3, 9 thẻ -> 5 + 4).
 */
export function splitBalancedRows<T>(items: T[], maxPerRowOverride?: number): T[][] {
  const n = items.length;
  if (n === 0) return [];
  const maxPerRow = maxPerRowOverride ?? (n <= 8 ? 4 : 5);
  if (n <= maxPerRow) return [items];

  const rowCount = Math.ceil(n / maxPerRow);
  const base = Math.floor(n / rowCount);
  const extra = n % rowCount;

  const rows: T[][] = [];
  let cursor = 0;
  for (let r = 0; r < rowCount; r++) {
    const size = base + (r < extra ? 1 : 0);
    rows.push(items.slice(cursor, cursor + size));
    cursor += size;
  }
  return rows;
}

/** Extract YouTube video ID if the user pastes a YouTube / Shorts / Unlisted link */
export function extractYouTubeId(url: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

/** Extract Google Drive File ID from share / preview / open / uc links */
export function extractDriveFileId(url: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const patterns = [
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/,
    /drive\.google\.com\/open\?(?:[^#]*&)?id=([a-zA-Z0-9_-]{10,})/,
    /drive\.google\.com\/uc\?(?:[^#]*&)?id=([a-zA-Z0-9_-]{10,})/,
    /drive\.google\.com\/thumbnail\?(?:[^#]*&)?id=([a-zA-Z0-9_-]{10,})/,
    /lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})/,
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

/** Trả về danh sách URL thumbnail ứng viên (ưu tiên custom -> Drive -> YouTube) để fallback mượt */
export function getVideoThumbnailCandidates(
  url: string,
  customThumbnailUrl?: string | null
): string[] {
  const candidates: string[] = [];
  const custom = (customThumbnailUrl || "").trim();
  if (custom) candidates.push(custom);

  const ytId = extractYouTubeId(url);
  if (ytId) {
    candidates.push(`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`);
    candidates.push(`https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`);
    return candidates;
  }

  const driveId = extractDriveFileId(url);
  if (driveId) {
    candidates.push(`https://drive.google.com/thumbnail?id=${driveId}&sz=w1000`);
    candidates.push(`https://lh3.googleusercontent.com/d/${driveId}=w1000`);
    return candidates;
  }

  return candidates;
}

export function getVideoSourceInfo(url: string): {
  kind: "gdrive" | "youtube" | "mp4";
  label: string;
  embedUrl: string;
  driveId?: string;
  ytId?: string;
} {
  const driveId = extractDriveFileId(url);
  if (driveId) {
    return {
      kind: "gdrive",
      label: "Google Drive",
      embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      driveId,
    };
  }
  const ytId = extractYouTubeId(url);
  if (ytId) {
    return {
      kind: "youtube",
      label: "YouTube",
      embedUrl: `https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0&modestbranding=1`,
      ytId,
    };
  }
  return {
    kind: "mp4",
    label: "Video",
    embedUrl: url,
  };
}

/** Check if a birthday string (YYYY-MM-DD or DD/MM or DD/MM/YYYY) falls in December */
export function isDecemberBirthday(birthday?: string | null): { match: boolean; label: string } {
  if (!birthday) return { match: false, label: "" };
  const s = birthday.trim();
  // YYYY-MM-DD
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const m = Number(iso[2]);
    const d = Number(iso[3]);
    if (m === 12) return { match: true, label: `${String(d).padStart(2, "0")}/12` };
    return { match: false, label: "" };
  }
  // DD/MM or DD/MM/YYYY or DD-MM
  const vn = s.match(/^(\d{1,2})[\/\-](\d{1,2})/);
  if (vn) {
    const d = Number(vn[1]);
    const m = Number(vn[2]);
    if (m === 12) return { match: true, label: `${String(d).padStart(2, "0")}/12` };
  }
  return { match: false, label: "" };
}

/** Parse "mm:ss", "hh:mm:ss", or plain seconds string into seconds (or null if empty/invalid) */
export function parseTimeToSec(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : null;
  }
  const parts = trimmed.split(":").map((p) => Number(p.trim()));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) {
    return Math.round((parts[0] * 60 + parts[1]) * 10) / 10;
  }
  if (parts.length === 3) {
    return Math.round((parts[0] * 3600 + parts[1] * 60 + parts[2]) * 10) / 10;
  }
  return null;
}

/** Format seconds into "m:ss" (returns "" when null/undefined) */
export function formatSecToTime(sec?: number | null): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec) || sec < 0) return "";
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}
