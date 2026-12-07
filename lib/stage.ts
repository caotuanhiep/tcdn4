export type StageSectionId =
  | "lecture_polaroid"
  | "gala_journey_video"
  | "award_far_away"
  | "award_top_f1"
  | "award_transformation"
  | "team_singles"
  | "birthday_dec"
  | "remote_wishes_video"
  | "game_guess_name";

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

export interface AwardNominee {
  id: string;
  profileId?: string;
  fullName: string;
  className?: string;
  avatarUrl?: string;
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

export interface GuessNameRound {
  id: string;
  title: string; // e.g., "Vòng 1: Ảnh giảng đường B1"
  imageUrl: string;
  hint: string;
  timeLimitSec: number;
  answers: string[]; // list of names in the photo
}

export interface StageConfig {
  version: number;
  updatedAt: string;
  eventTitle: string;
  eventSubtitle: string;
  audio: Record<StageSectionId, SectionAudioConfig>;

  // 1. Giảng đường: Banner + Polaroid Auto-Slide
  lecture: {
    bannerTitle: string;
    bannerSubtitle: string;
    bannerImageUrl: string;
    autoSlideEnabled: boolean;
    slideIntervalSec: number;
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

  // 2a. Trao giải cảm ơn Team từ xa trở về
  farAway: {
    title: string;
    subtitle: string;
    coverImageUrl: string;
    members: AwardNominee[];
  };

  // 2b. Trao giải năng suất tạo F1 nhất
  topF1: {
    title: string;
    subtitle: string;
    coverImageUrl: string;
    winners: AwardNominee[];
  };

  // 2c. Người thay đổi nhiều nhất vs Không thay đổi gì
  transformation: {
    title: string;
    subtitle: string;
    coverImageUrl: string;
    pairs: TransformationPair[];
  };

  // 2d. Giới thiệu Team độc thân vui tính TC4
  singles: {
    title: string;
    subtitle: string;
    coverImageUrl: string;
    members: SingleMemberCard[];
  };

  // 2e. Tổ chức sinh nhật Mem tháng 12
  birthdayDec: {
    title: string;
    subtitle: string;
    wishMessage: string;
    members: BirthdayMember[];
  };

  // 2f. Video chia sẻ của các bạn ở xa không về được
  remoteWishes: {
    title: string;
    subtitle: string;
    videos: RemoteWishVideo[];
  };

  // 2g. Trò chơi đoán tên nhận thưởng qua ảnh
  guessGame: {
    title: string;
    subtitle: string;
    prizeText: string;
    rounds: GuessNameRound[];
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
}

export const STAGE_SECTIONS: StageSectionMeta[] = [
  {
    id: "lecture_polaroid",
    code: "1",
    venue: "lecture",
    label: "Banner & Polaroid 15 Năm",
    shortLabel: "Polaroid Giảng đường",
    description: "Banner chào mừng + khung Polaroid ảnh/video tự động trượt qua các mốc thời gian kèm ghi chú & nhạc nền.",
    accent: "from-amber-500 to-orange-500",
  },
  {
    id: "gala_journey_video",
    code: "2",
    venue: "restaurant",
    label: "Video Hành Trình 15 Năm",
    shortLabel: "Video 15 Năm",
    description: "Video tổng kết hành trình 15 năm TCDN4 K33 UEH chiếu khai tiệc tại nhà hàng.",
    accent: "from-sky-500 to-blue-700",
  },
  {
    id: "award_far_away",
    code: "2a",
    venue: "restaurant",
    label: "Giải Team Từ Xa Trở Về",
    shortLabel: "Team Từ Xa",
    description: "Vinh danh và cảm ơn các thành viên vượt đường xa / từ nước ngoài trở về hội ngộ.",
    accent: "from-emerald-500 to-teal-600",
  },
  {
    id: "award_top_f1",
    code: "2b",
    venue: "restaurant",
    label: "Giải Năng Suất Tạo F1 Nhất",
    shortLabel: "Top F1",
    description: "Bảng vàng bóc tem bí mật Top 3 → Top 1 kèm trống dồn và pháo hoa chúc mừng.",
    accent: "from-yellow-500 to-amber-600",
  },
  {
    id: "award_transformation",
    code: "2c",
    venue: "restaurant",
    label: "Thay Đổi Nhiều Nhất vs Không Đổi",
    shortLabel: "Before / After",
    description: "So sánh ảnh Ngày ấy (2011) vs Bây giờ (2026) — lật ảnh bất ngờ cực vui.",
    accent: "from-violet-500 to-purple-600",
  },
  {
    id: "team_singles",
    code: "2d",
    venue: "restaurant",
    label: "Team Độc Thân Vui Tính TC4",
    shortLabel: "Team Độc Thân",
    description: "Màn hình giới thiệu hồ sơ cực phẩm độc thân vui tính lớp mình.",
    accent: "from-pink-500 to-rose-500",
  },
  {
    id: "birthday_dec",
    code: "2e",
    venue: "restaurant",
    label: "Sinh Nhật Mem Tháng 12",
    shortLabel: "Sinh Nhật T12",
    description: "Bánh kem lung linh, nến thổi tắt trực tiếp, pháo hoa & nhạc Happy Birthday.",
    accent: "from-rose-500 to-orange-500",
  },
  {
    id: "remote_wishes_video",
    code: "2f",
    venue: "restaurant",
    label: "Video Bạn Ở Xa Không Về Được",
    shortLabel: "Video Bạn Ở Xa",
    description: "Danh sách video lời chúc gửi từ các thành viên đang ở xa không kịp về dự.",
    accent: "from-cyan-500 to-blue-600",
  },
  {
    id: "game_guess_name",
    code: "2g",
    venue: "restaurant",
    label: "Game Đoán Tên Nhận Thưởng",
    shortLabel: "Game Đoán Tên",
    description: "Chiếu ảnh kỷ niệm + đếm ngược thời gian + lật đáp án tên từng người + tính điểm.",
    accent: "from-indigo-500 to-fuchsia-600",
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

export function createDefaultStageConfig(): StageConfig {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    eventTitle: "TCDN4 K33 UEH • 15 NĂM HỘI NGỘ",
    eventSubtitle: "2011 – 2026 • Trở về thanh xuân, gắn kết tương lai",
    audio: {
      lecture_polaroid: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc nền Giảng đường (nhẹ nhàng)" },
      gala_journey_video: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc intro Hành trình 15 năm", loop: false },
      award_far_away: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc trao giải Team từ xa" },
      award_top_f1: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc trao giải Năng suất F1" },
      award_transformation: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc vui Before / After" },
      team_singles: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc sôi động Team Độc thân" },
      birthday_dec: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Happy Birthday TCDN4" },
      remote_wishes_video: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc nền lời chúc từ xa" },
      game_guess_name: { ...DEFAULT_AUDIO_ITEM, musicTitle: "Nhạc nền Mini-game đoán tên" },
    },
    lecture: {
      bannerTitle: "CHÀO MỪNG TRỞ LẠI GIẢNG ĐƯỜNG UEH",
      bannerSubtitle: "TCDN4 K33 • 15 Năm Một Chặng Đường Thanh Xuân (2011 – 2026)",
      bannerImageUrl: "/images/ueh-group.jpg",
      autoSlideEnabled: true,
      slideIntervalSec: 6,
      frames: [
        {
          id: "frame-1",
          mediaType: "image",
          mediaUrl: "/images/ueh-group.jpg",
          milestone: "2007 • Ngày đầu nhập học K33",
          caption: "Lần đầu gặp nhau tại giảng đường UEH — còn bỡ ngỡ mà đã rộn ràng tiếng cười!",
          tiltDeg: -2.5,
          durationSec: 6,
        },
        {
          id: "frame-2",
          mediaType: "image",
          mediaUrl: "/images/banner-1.png",
          milestone: "2009 • Những mùa thi & dã ngoại",
          caption: "Cày bài thuyết trình Tài chính doanh nghiệp xuyên đêm rồi rủ nhau đi ăn vặt.",
          tiltDeg: 2,
          durationSec: 6,
        },
        {
          id: "frame-3",
          mediaType: "image",
          mediaUrl: "/images/banner-2.png",
          milestone: "2011 • Lễ Tốt nghiệp rực rỡ",
          caption: "Tung nón cử nhân, ôm nhau hẹn ngày gặp lại sau 15 năm!",
          tiltDeg: -1.8,
          durationSec: 6,
        },
        {
          id: "frame-4",
          mediaType: "image",
          mediaUrl: "/images/banner-3.png",
          milestone: "2026 • 15 Năm Hội Ngộ TCDN4",
          caption: "Chào mừng cả nhà trở về mái trường xưa — thanh xuân vẫn còn nguyên vẹn!",
          tiltDeg: 2.2,
          durationSec: 6,
        },
      ],
    },
    galaJourney: {
      title: "HÀNH TRÌNH 15 NĂM TCDN4 K33",
      subtitle: "Từ giảng đường Nguyễn Đình Chiểu đến ngày hội ngộ 2026",
      videoUrl: "",
      posterUrl: "/images/ueh-group.jpg",
      description: "Gắn link video hoặc nạp trực tiếp file .mp4 từ ổ cứng laptop để phát toàn màn hình không độ trễ.",
    },
    farAway: {
      title: "XIN CẢM ƠN TEAM VƯỢT NGÀN DẶM VỀ HỌP LỚP",
      subtitle: "Cảm ơn những chuyến bay & chặng đường dài để có mặt trọn vẹn cùng TCDN4",
      coverImageUrl: "",
      members: [],
    },
    topF1: {
      title: "GIẢI THƯỞNG NĂNG SUẤT NHẤT TC4",
      subtitle: "Vinh danh những gia đình đông vui & đóng góp tích cực nhất cho thế hệ F1 TCDN4",
      coverImageUrl: "",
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
      title: "THAY ĐỔI NHIỀU NHẤT, ÍT NHẤT",
      subtitle: "2 gương mặt thay đổi rõ rệt & 1 gương mặt không thay đổi sau 15 năm",
      coverImageUrl: "",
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
      title: "TEAM CÒN ZIN — ĐỘC THÂN YÊU ĐỜI",
      subtitle: "Độc thân sáng giá — vui tính, tự do và luôn cháy hết mình cùng TCDN4!",
      coverImageUrl: "",
      members: [],
    },
    birthdayDec: {
      title: "CHÚC MỪNG SINH NHẬT MEM THÁNG 12",
      subtitle: "Happy Birthday các thành viên TCDN4 sinh vào tháng 12 ấm áp",
      wishMessage: "Chúc các bạn tuổi mới thật nhiều sức khỏe, bình an, rực rỡ và luôn giữ lửa tình bạn TCDN4!",
      members: [],
    },
    remoteWishes: {
      title: "LỜI CHÚC TỪ NHỮNG NGƯỜI BẠN Ở XA",
      subtitle: "Dù cách trở địa lý nhưng trái tim luôn hướng về đêm hội ngộ TCDN4",
      videos: [],
    },
    guessGame: {
      title: "MINI-GAME: ĐOÁN ĐÚNG TÊN — RINH QUÀ NGAY!",
      subtitle: "Đoán chính xác toàn bộ tên các gương mặt trong bức ảnh kỷ niệm 15 năm trước",
      prizeText: "Phần thưởng đặc biệt từ Ban Liên Lạc cho đội/bạn đoán đúng hết!",
      rounds: [
        {
          id: "round-1",
          title: "Vòng 1 • Bức ảnh thanh xuân K33",
          imageUrl: "/images/ueh-group.jpg",
          hint: "Ảnh chụp thời sinh viên tại sân trường UEH — thử gọi tên từ trái sang phải!",
          timeLimitSec: 45,
          answers: ["Nguyễn Văn A", "Trần Thị B", "Lê Văn C"],
        },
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
    ...def,
    ...raw,
    audio: mergedAudio,
    lecture: {
      ...def.lecture,
      ...(raw.lecture || {}),
      frames: Array.isArray(raw.lecture?.frames) ? raw.lecture.frames : def.lecture.frames,
    },
    galaJourney: {
      ...def.galaJourney,
      ...(raw.galaJourney || {}),
    },
    farAway: {
      ...def.farAway,
      ...(raw.farAway || {}),
      members: Array.isArray(raw.farAway?.members) ? raw.farAway.members : def.farAway.members,
    },
    topF1: {
      ...def.topF1,
      ...(raw.topF1 || {}),
      winners: Array.isArray(raw.topF1?.winners) ? raw.topF1.winners : def.topF1.winners,
    },
    transformation: {
      ...def.transformation,
      ...(raw.transformation || {}),
      pairs: Array.isArray(raw.transformation?.pairs) ? raw.transformation.pairs : def.transformation.pairs,
    },
    singles: {
      ...def.singles,
      ...(raw.singles || {}),
      members: Array.isArray(raw.singles?.members) ? raw.singles.members : def.singles.members,
    },
    birthdayDec: {
      ...def.birthdayDec,
      ...(raw.birthdayDec || {}),
      members: Array.isArray(raw.birthdayDec?.members) ? raw.birthdayDec.members : def.birthdayDec.members,
    },
    remoteWishes: {
      ...def.remoteWishes,
      ...(raw.remoteWishes || {}),
      videos: Array.isArray(raw.remoteWishes?.videos) ? raw.remoteWishes.videos : def.remoteWishes.videos,
    },
    guessGame: {
      ...def.guessGame,
      ...(raw.guessGame || {}),
      rounds: Array.isArray(raw.guessGame?.rounds) ? raw.guessGame.rounds : def.guessGame.rounds,
    },
  };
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
