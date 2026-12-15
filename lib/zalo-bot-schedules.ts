import type { DirectoryMember } from "@/lib/alumni-directory";
import { formatPlainTextForZalo } from "@/lib/zalo-format";

export interface StudentMemoryMilestone {
  id: string;
  title: string;
  day: number;
  month: number;
  year: number;
  dateDisplay: string;
  albumHint: string;
  defaultTemplate: string;
}

export interface MajorHolidayItem {
  id: string;
  title: string;
  dateLabel: string;
  day?: number;
  month?: number;
  lunarTet?: boolean;
  defaultMessage: string;
}

// Ngày Mùng 1 Tết Nguyên Đán (Dương lịch) cho các năm 2026 - 2032
export const TET_SOLAR_DATES: Record<number, { month: number; day: number }> = {
  2026: { month: 2, day: 17 },
  2027: { month: 2, day: 6 },
  2028: { month: 1, day: 26 },
  2029: { month: 2, day: 13 },
  2030: { month: 2, day: 3 },
  2031: { month: 1, day: 23 },
  2032: { month: 2, day: 11 },
};

export const STUDENT_MEMORY_MILESTONES: StudentMemoryMilestone[] = [
  {
    id: "grad-2011",
    title: "Ngày nhận bằng tốt nghiệp TCDN4 K33",
    day: 28,
    month: 7,
    year: 2011,
    dateDisplay: "28/07/2011",
    albumHint: "Thời sinh viên • Lễ tốt nghiệp",
    defaultTemplate:
      "🎓 NGÀY NÀY {so_nam} NĂM TRƯỚC (28/07/2011) — NGÀY NHẬN BẰNG TỐT NGHIỆP TCDN4 K33!\n\nMới đó mà đã {so_nam} năm kể từ ngày tụi mình khoác lên mình bộ lễ phục cử nhân UEH, tay cầm tấm bằng tốt nghiệp và tung nón rợp trời trước Cơ sở B!\n\nChúc đại gia đình TC10 • TC11 • TC12 dù đi muôn phương vẫn luôn mạnh khỏe, vững bước và mãi nhớ về ngày ra trường đầy tự hào ấy nhé! ❤️\n👉 Xem lại bộ ảnh Lễ tốt nghiệp: https://tcdn4.top/#memories",
  },
  {
    id: "paradise-2009",
    title: "Buổi cắm trại Paradise Vũng Tàu",
    day: 10,
    month: 11,
    year: 2009,
    dateDisplay: "10/11/2009",
    albumHint: "Dã ngoại • Paradise Vũng Tàu",
    defaultTemplate:
      "⛺ NGÀY NÀY {so_nam} NĂM TRƯỚC (10/11/2009) — CẮM TRẠI PARADISE VŨNG TÀU!\n\nCả nhà còn nhớ chuyến cắm trại biển Paradise Vũng Tàu cách đây {so_nam} năm không? Lửa trại, tiếng hát xuyên đêm, gió biển và những trận cười vỡ bụng thời sinh viên K33!\n\nAi còn giữ ảnh dìm hàng chuyến Vũng Tàu đó nhớ thả vào Góc Kỷ Niệm nhé! 🌊🔥\n👉 Xem lại ảnh Paradise Vũng Tàu: https://tcdn4.top/#memories",
  },
  {
    id: "suoitien-2010",
    title: "Hội trại sinh viên Suối Tiên",
    day: 20,
    month: 3,
    year: 2010,
    dateDisplay: "20/03/2010",
    albumHint: "Dã ngoại • Suối Tiên",
    defaultTemplate:
      "🎪 NGÀY NÀY {so_nam} NĂM TRƯỚC (20/03/2010) — HỘI TRẠI SINH VIÊN SUỐI TIÊN!\n\nĐã {so_nam} năm kể từ ngày TCDN4 K33 kéo quân đi Hội trại sinh viên ở Suối Tiên — nắng cháy da nhưng tinh thần quẩy hết mình của TC10 • TC11 • TC12 thì không ai địch nổi!\n\nChúc cả nhà một ngày thật nhiều năng lượng trẻ trung như thuở đôi mươi nha! ☀️🎉\n👉 Xem lại ảnh Hội trại Suối Tiên: https://tcdn4.top/#memories",
  },
  {
    id: "phanthiet-2010",
    title: "Picnic Phan Thiết",
    day: 28,
    month: 10,
    year: 2010,
    dateDisplay: "28/10/2010",
    albumHint: "Dã ngoại • Phan Thiết",
    defaultTemplate:
      "🏖️ NGÀY NÀY {so_nam} NĂM TRƯỚC (28/10/2010) — PICNIC PHAN THIẾT CÙNG TCDN4!\n\n{so_nam} năm trước, cả tập thể TCDN4 đã có một chuyến đi Phan Thiết đáng nhớ với teambuilding hết sức và đêm Night Gala cháy hết mình!\n\nHôm nay cùng nhau lật lại album Phan Thiết để xem ai là người 'lột xác' ngoạn mục nhất sau từng ấy năm nhé! 📸🍻\n👉 Xem lại album Phan Thiết: https://tcdn4.top/#memories",
  },
  {
    id: "lastclass-2010",
    title: "Buổi học cuối năm tại giảng đường UEH",
    day: 9,
    month: 12,
    year: 2010,
    dateDisplay: "09/12/2010",
    albumHint: "Thời sinh viên • Đời sinh viên",
    defaultTemplate:
      "📚 NGÀY NÀY {so_nam} NĂM TRƯỚC (09/12/2010) — BUỔI HỌC CUỐI NĂM THỜI SINH VIÊN!\n\nThấm thoắt đã {so_nam} năm kể từ buổi học cuối cùng năm đó trên giảng đường Cơ sở B UEH — những tiết học cuối, mấy dòng lưu bút vội và cả sự bồi hồi trước khi bước vào kỳ thực tập tốt nghiệp.\n\nCảm ơn vì sau {so_nam} năm, chúng ta vẫn còn có nhau trong đại gia đình TCDN4! 🎓❤️\n👉 Ghé thăm Alumni Hub: https://tcdn4.top/#memories",
  },
  {
    id: "galanight-2010",
    title: "Buổi Gala Night TC4",
    day: 22,
    month: 12,
    year: 2010,
    dateDisplay: "22/12/2010",
    albumHint: "Thời sinh viên • Gala Night",
    defaultTemplate:
      "✨ NGÀY NÀY {so_nam} NĂM TRƯỚC (22/12/2010) — ĐÊM GALA NIGHT TCDN4!\n\nĐã {so_nam} năm kể từ đêm Gala Night rực rỡ của tập thể TC10 • TC11 • TC12 — những tiết mục văn nghệ cây nhà lá vườn, những tràng pháo tay và ký ức thanh xuân đẹp nhất thời đại học!\n\nAi còn giữ kỷ niệm hay hình ảnh đêm Gala hôm đó thì vào chia sẻ cùng cả lớp nhé! 🎶🥂\n👉 Xem lại góc Gala Night: https://tcdn4.top/#memories",
  },
];

export const MAJOR_HOLIDAYS: MajorHolidayItem[] = [
  {
    id: "new-year",
    title: "Chúc mừng Năm Mới (Tết Dương lịch)",
    dateLabel: "01/01",
    day: 1,
    month: 1,
    defaultMessage:
      "🎆 CHÚC MỪNG NĂM MỚI ĐẠI GIA ĐÌNH TCDN4 - K33 UEH! 🎆\n\nThay mặt Ban Liên Lạc, mến chúc toàn thể anh chị em TC10 • TC11 • TC12 cùng gia đình một năm mới thật nhiều sức khỏe, bình an, sự nghiệp hanh thông và luôn giữ tinh thần vui tươi gắn kết!\n\nChúc năm mới có thêm thật nhiều kèo cà phê và hội ngộ ấm áp cùng nhau nhé! 🥂✨\n👉 Kết nối cùng lớp: https://tcdn4.top/#directory",
  },
  {
    id: "tet-nguyen-dan",
    title: "Chúc mừng Tết Nguyên Đán",
    dateLabel: "Mùng 1 Tết Âm lịch",
    lunarTet: true,
    defaultMessage:
      "🧧 CHÚC MỪNG NĂM MỚI — XUÂN AN KHANG THỊNH VƯỢNG! 🧧\n\nThay mặt Ban Liên Lạc TCDN4 K33 UEH, kính chúc toàn thể bạn bè và gia đình một mùa Xuân sum vầy, vạn sự như ý, tài lộc dồi dào, các F1 hay ăn chóng lớn và cả nhà luôn bình an hạnh phúc!\n\nChúc anh chị em ăn Tết thật vui, nhớ chia sẻ ảnh du xuân vào nhóm nhé! 🌸🍊🎉",
  },
  {
    id: "valentine",
    title: "Ngày Lễ Tình Nhân (Valentine 14/2)",
    dateLabel: "14/02",
    day: 14,
    month: 2,
    defaultMessage:
      "💘 HAPPY VALENTINE'S DAY 14/02 — ĐẠI GIA ĐÌNH TCDN4! 💘\n\nThay mặt Ban Liên Lạc, chúc các cặp đôi TCDN4 luôn ngọt ngào như thuở mới yêu, còn Team Độc Thân Vui Tính của lớp thì cứ rạng rỡ tự tin — biết đâu chân ái đang ở ngay quanh nhóm Zalo này cũng nên! 😄🌹\n\nChúc cả lớp một ngày 14/02 thật nhiều yêu thương và niềm vui! ❤️",
  },
  {
    id: "women-0803",
    title: "Ngày Quốc tế Phụ nữ (8/3)",
    dateLabel: "08/03",
    day: 8,
    month: 3,
    defaultMessage:
      "💐 CHÚC MỪNG NGÀY QUỐC TẾ PHỤ NỮ 08/03! 💐\n\nThay mặt Ban Liên Lạc và toàn thể anh em TCDN4 K33 UEH, xin gửi những lời chúc ngọt ngào nhất tới tất cả các 'bóng hồng' xinh đẹp của TC10 • TC11 • TC12!\n\nChúc chị em luôn trẻ trung, rạng rỡ, thành công trong công việc, hạnh phúc viên mãn và hôm nay nhận hoa nhận quà mỏi tay nhé! 🌷✨",
  },
  {
    id: "children-0106",
    title: "Ngày Quốc tế Thiếu nhi (1/6)",
    dateLabel: "01/06",
    day: 1,
    month: 6,
    defaultMessage:
      "🎈 CHÚC MỪNG TẾT THIẾU NHI 01/06 — CÁC THÀNH VIÊN NHÍ F1 TCDN4! 🎈\n\nThay mặt Ban Liên Lạc, gửi ngàn lời chúc đáng yêu tới toàn thể các bé F1 của đại gia đình TC10 • TC11 • TC12: luôn khỏe mạnh, ngoan ngoãn, học giỏi và cười tươi mỗi ngày!\n\nCũng chúc các bố mẹ K33 hôm nay dẫn các bé đi chơi thật vui và luôn giữ một chút hồn nhiên thời sinh viên nhé! 🍦🎡❤️",
  },
  {
    id: "women-2010",
    title: "Ngày Phụ nữ Việt Nam (20/10)",
    dateLabel: "20/10",
    day: 20,
    month: 10,
    defaultMessage:
      "🌹 CHÚC MỪNG NGÀY PHỤ NỮ VIỆT NAM 20/10! 🌹\n\nThay mặt Ban Liên Lạc TCDN4 K33 UEH, mến chúc toàn thể các bạn nữ của lớp mình luôn duyên dáng, bản lĩnh, bình an và thật nhiều niềm vui trong cuộc sống!\n\nCảm ơn các bạn đã luôn mang đến năng lượng tích cực và dịu dàng cho đại gia đình TCDN4 suốt từ giảng đường UEH đến tận hôm nay! 💖💐",
  },
  {
    id: "singles-1111",
    title: "Ngày Độc Thân (11/11)",
    dateLabel: "11/11",
    day: 11,
    month: 11,
    defaultMessage:
      "🌟 CHÚC MỪNG NGÀY ĐỘC THÂN 11/11 — TEAM ĐỘC THÂN VUI TÍNH TC4! 🌟\n\nThay mặt Ban Liên Lạc, gửi lời chúc cực kỳ hào sảng tới Hội Độc Thân Sáng Giá của TCDN4 K33: độc thân là đặc quyền tự do, vui vẻ, giàu có và luôn sẵn sàng cho những cuộc vui bất ngờ!\n\nAi muốn 'thoát ế' hay muốn tìm đồng đội săn sale 11/11 cứ mạnh dạn lên tiếng trong nhóm nhé! 😄🥂\n👉 Xem danh bạ kết nối: https://tcdn4.top/#directory",
  },
  {
    id: "men-1911",
    title: "Ngày Quốc tế Đàn ông (19/11)",
    dateLabel: "19/11",
    day: 19,
    month: 11,
    defaultMessage:
      "🍻 CHÚC MỪNG NGÀY QUỐC TẾ ĐÀN ÔNG 19/11 — CÁC NAM THẦN TCDN4! 🍻\n\nThay mặt Ban Liên Lạc và chị em TC10 • TC11 • TC12, chúc toàn thể anh em TCDN4 K33 luôn phong độ, vững vàng, công danh rực rỡ, sức khỏe dồi dào và giữ mãi chất hào sảng của trai Tài Chính UEH!\n\nHôm nay anh em nhớ tự thưởng cho mình một buổi thật thư giãn nhé! 💪🎉",
  },
  {
    id: "christmas",
    title: "Lễ Giáng Sinh An Lành (24/12)",
    dateLabel: "24/12",
    day: 24,
    month: 12,
    defaultMessage:
      "🎄 MERRY CHRISTMAS — GIÁNG SINH AN LÀNH TỚI ĐẠI GIA ĐÌNH TCDN4! 🎄\n\nThay mặt Ban Liên Lạc TCDN4 K33 UEH, xin gửi lời chúc mừng mùa Giáng Sinh đặc biệt ấm áp, bình an và tràn đầy hồng ân tới các bạn Công giáo trong lớp, cùng lời chúc an lành, hạnh phúc tới toàn thể anh chị em TC10 • TC11 • TC12 và gia đình!\n\nChúc cả nhà một đêm Giáng Sinh thật ấm cúng, sum vầy và ngập tràn tiếng cười! ⭐🎅❤️",
  },
];

export const UNCHECKED_BIRTHDAY_PS =
  "P/S: Hiện tại bạn chưa Checkin, nếu ai có thông tin thì update và báo bạn điểm danh tại website TC4 Alumni Hub nhé: https://tcdn4.top/#directory";

export function getVietnamDateParts(date = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  isoDate: string;
  display: string;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const year = Number(parts.find((p) => p.type === "year")?.value) || date.getFullYear();
  const month = Number(parts.find((p) => p.type === "month")?.value) || date.getMonth() + 1;
  const day = Number(parts.find((p) => p.type === "day")?.value) || date.getDate();
  const rawHour = Number(parts.find((p) => p.type === "hour")?.value);
  const hour = Number.isFinite(rawHour) ? rawHour % 24 : 0;
  return {
    year,
    month,
    day,
    hour,
    isoDate: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    display: `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`,
  };
}

export function buildMemoryMessage(
  milestone: StudentMemoryMilestone,
  currentYear: number,
  customTemplate?: string
): string {
  const yearsAgo = Math.max(1, currentYear - milestone.year);
  const tpl = (customTemplate || "").trim() || milestone.defaultTemplate;
  return formatPlainTextForZalo(
    tpl
      .replace(/\{so_nam\}/g, String(yearsAgo))
      .replace(/\{ngay\}/g, milestone.dateDisplay)
      .replace(/\{tieu_de\}/g, milestone.title)
  );
}

export function getMemoriesForDate(month: number, day: number): StudentMemoryMilestone[] {
  return STUDENT_MEMORY_MILESTONES.filter((m) => m.month === month && m.day === day);
}

export function getHolidaysForDate(year: number, month: number, day: number): MajorHolidayItem[] {
  const tet = TET_SOLAR_DATES[year];
  return MAJOR_HOLIDAYS.filter((h) => {
    if (h.lunarTet) {
      return Boolean(tet && tet.month === month && tet.day === day);
    }
    return h.month === month && h.day === day;
  });
}

async function callAiText(
  prompt: string,
  options: { apiKey?: string; model?: string; maxTokens?: number }
): Promise<{ text: string; provider: string } | null> {
  const activeKey =
    options.apiKey ||
    process.env.ANTHROPIC_API_KEY ||
    process.env.CLAUDE_API_KEY ||
    process.env.GEMINI_API_KEY;
  if (!activeKey) return null;

  const selectedModel = options.model || "claude-sonnet-4-6";
  const isClaudeKey =
    activeKey.startsWith("sk-ant") || (!activeKey.startsWith("AIza") && activeKey.startsWith("sk-"));

  if (isClaudeKey && !selectedModel.startsWith("gemini")) {
    const candidates = [selectedModel, "claude-sonnet-4-6", "claude-haiku-4-5-20251001"].filter(
      (v, i, a) => v && v.startsWith("claude") && a.indexOf(v) === i
    );
    for (const model of candidates) {
      try {
        const res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": activeKey,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model,
            max_tokens: options.maxTokens || 450,
            messages: [{ role: "user", content: prompt }],
          }),
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          const text = data?.content?.[0]?.text;
          if (text && text.trim().length > 10) {
            return { text: formatPlainTextForZalo(text.trim()), provider: `claude:${model}` };
          }
        }
      } catch {}
    }
  }

  if (activeKey.startsWith("AIza") || selectedModel.startsWith("gemini")) {
    const gemModels = [
      selectedModel.startsWith("gemini") ? selectedModel : "gemini-2.0-flash",
      "gemini-2.0-flash",
    ].filter((v, i, a) => a.indexOf(v) === i);
    for (const gm of gemModels) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${gm}:generateContent?key=${activeKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
            }),
          }
        );
        if (res.ok) {
          const data = await res.json().catch(() => null);
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text && text.trim().length > 10) {
            return { text: formatPlainTextForZalo(text.trim()), provider: `gemini:${gm}` };
          }
        }
      } catch {}
    }
  }

  return null;
}

export async function generatePersonalizedBirthdayWish(params: {
  name: string;
  className?: string;
  dateDisplay?: string;
  member?: Partial<DirectoryMember> | null;
  apiKey?: string;
  model?: string;
  fallbackTemplate?: string;
}): Promise<{ wish: string; provider: string }> {
  const { name, className = "TC4", dateDisplay = "hôm nay", member, apiKey, model, fallbackTemplate } =
    params;

  const profileBits: string[] = [];
  if (member?.job_title || member?.company) {
    profileBits.push(
      `Công việc hiện tại: ${[member.job_title, member.company].filter(Boolean).join(" tại ")}`
    );
  }
  if (member?.specific_location && member.specific_location !== "Chưa xác định") {
    profileBits.push(`Nơi ở: ${member.specific_location}`);
  }
  if (member?.hometown) {
    profileBits.push(`Quê quán: ${member.hometown}`);
  }
  if (member?.education && member.education.length < 140) {
    profileBits.push(`Học vấn: ${member.education}`);
  }
  if (member?.marital_status === "married") {
    profileBits.push(
      `Gia đình: Đã lập gia đình${
        typeof member.children_count === "number" && member.children_count > 0
          ? ` (${member.children_count} bé F1)`
          : ""
      }`
    );
  } else if (member?.marital_status === "single") {
    profileBits.push("Tình trạng: Độc thân vui tính");
  }
  if (member?.bio) {
    profileBits.push(`Chia sẻ của bạn: "${member.bio}"`);
  }

  const fbUrl = (member?.facebook_url || "").trim();
  const isUncheckedIn = Boolean(member && member.is_checked_in === false);
  const fbFooter = fbUrl
    ? `\n👉 Gửi lời chúc tới ${name} qua Facebook: ${fbUrl}`
    : isUncheckedIn
    ? ""
    : `\n👉 Xem danh bạ & gửi lời chúc: https://tcdn4.top/#directory`;
  const uncheckedPs = isUncheckedIn ? `\n\n${UNCHECKED_BIRTHDAY_PS}` : "";
  const fullFooter = `${fbFooter}${uncheckedPs}`;

  const prompt = `Bạn là trợ lý đại diện tập thể Cựu Sinh Viên Tài Chính Doanh Nghiệp 4, Khóa 33 Đại học Kinh tế TP.HCM (TCDN4 - K33 UEH).
Hãy viết một tin nhắn chúc mừng sinh nhật đăng vào nhóm Zalo lớp cho bạn ${name} (Lớp ${className}), nhân dịp sinh nhật ngày ${dateDisplay}.

Thông tin hồ sơ có sẵn của bạn (có thể ít hoặc nhiều):
${profileBits.length > 0 ? profileBits.map((b) => `- ${b}`).join("\n") : "- Chưa có nhiều thông tin chi tiết ngoài tên và lớp."}

Yêu cầu QUAN TRỌNG:
1. Văn phong ấm áp, vui vẻ, tinh tế, duyên dáng kiểu bạn học đại học lâu năm — TUYỆT ĐỐI KHÔNG quá phô trương, không sến súa hay vô duyên, không nhắc chi tiết nhạy cảm.
2. Nếu có thông tin công việc/nơi ở/gia đình phù hợp, khéo léo lồng ghép tự nhiên 1 chi tiết nhỏ để lời chúc có tâm (nếu không có nhiều thông tin thì viết lời chúc đồng môn chân thành, không bịa đặt).
3. Không nhắc chuyện kêu gọi đóng tiền hay đi họp 12/12 nữa (vì sự kiện 12/12 đã qua), hãy hướng tới sự gắn kết lâu dài của đại gia đình K33.
4. Độ dài 3–4 câu gọn gàng, dùng 2–4 emoji vừa phải (🎂, 🎉, ✨, ❤️).
5. TUYỆT ĐỐI KHÔNG dùng Markdown (**in đậm**, *nghiêng*, [text](url)). Chỉ viết plain text sạch sẽ. Không tự thêm link URL hay P/S (hệ thống sẽ tự gắn link Facebook và P/S ở cuối).`;

  const ai = await callAiText(prompt, { apiKey, model, maxTokens: 380 });
  if (ai?.text) {
    return {
      wish: `${ai.text.trim()}${fullFooter}`,
      provider: ai.provider,
    };
  }

  const careerHint =
    member?.job_title || member?.company
      ? ` Chúc công việc tại ${member.company || member.job_title} ngày càng thuận lợi và nhiều bước tiến mới!`
      : " Chúc sự nghiệp ngày càng rực rỡ và mọi dự định đều suôn sẻ!";

  if (fallbackTemplate && fallbackTemplate.trim().length > 0) {
    const rendered = formatPlainTextForZalo(
      fallbackTemplate
        .replace(/\{ten\}/g, name)
        .replace(/\{lop\}/g, className)
        .replace(/\{facebook\}/g, fbUrl || "https://tcdn4.top/#directory")
    );
    const withFb = fbUrl && !rendered.includes(fbUrl) ? `${rendered}${fbFooter}` : rendered;
    return {
      wish: isUncheckedIn && !withFb.includes("P/S:") ? `${withFb}${uncheckedPs}` : withFb,
      provider: "template",
    };
  }

  const defaultWish =
    `🎂🎉 CHÚC MỪNG SINH NHẬT BẠN ${name.toUpperCase()} (${className})! 🎉🎂\n\n` +
    `Thay mặt đại gia đình TCDN4 - K33 UEH, chúc ${name} tuổi mới thật nhiều sức khỏe, bình an và luôn rạng rỡ năng lượng tích cực.${careerHint}\n\n` +
    `Mong rằng dù ở đâu, tình bạn thời sinh viên UEH của chúng ta vẫn luôn ấm áp và gắn kết bền lâu! ❤️${fullFooter}`;

  return { wish: defaultWish, provider: "template" };
}

export async function generateFunCheckinMessage(params: {
  fullName: string;
  className?: string;
  jobTitle?: string;
  company?: string;
  location?: string;
  member?: Partial<DirectoryMember> | null;
  apiKey?: string;
  model?: string;
  fallbackTemplate?: string;
}): Promise<{ message: string; provider: string }> {
  const { fullName, className = "TC10", jobTitle, company, location, member, apiKey, model, fallbackTemplate } =
    params;

  const finalJob = (jobTitle || member?.job_title || "").trim();
  const finalCompany = (company || member?.company || "").trim();
  const finalLocation = (location || member?.specific_location || "").trim();
  const hometown = (member?.hometown || "").trim();
  const education = (member?.education || "").trim();
  const fbUrl = (member?.facebook_url || "").trim();
  const careerField = (member?.career_field || "").trim();

  const factLines: string[] = [];
  if (finalJob || finalCompany) {
    factLines.push(`Công việc: ${[finalJob, finalCompany].filter(Boolean).join(" tại ")}`);
  } else if (careerField) {
    factLines.push(`Định hướng từ thời SV: ${careerField}`);
  }
  if (finalLocation && finalLocation !== "Chưa xác định") factLines.push(`Nơi ở hiện tại: ${finalLocation}`);
  if (hometown) factLines.push(`Quê quán: ${hometown}`);
  if (education && education.length < 160) factLines.push(`Học vấn: ${education}`);
  if (member?.bio) factLines.push(`Lời nhắn: "${member.bio}"`);

  const footer =
    `${fbUrl ? `\n🔗 Facebook: ${fbUrl}` : ""}` +
    `\n👉 Vào Danh bạ kết nối ngay: https://tcdn4.top/#directory`;

  const prompt = `Bạn là Bot K33 của tập thể Cựu Sinh Viên TCDN4 (K33 UEH).
Bạn ${fullName} (Lớp ${className}) vừa mới đăng nhập và điểm danh trên cổng Alumni Hub (tcdn4.top).

Thông tin thực tế của bạn ấy (kết hợp giữa hồ sơ mới cập nhật và dữ liệu gốc của lớp):
${factLines.length > 0 ? factLines.map((f) => `- ${f}`).join("\n") : "- Mới cập nhật tên và lớp."}

Hãy viết 1 tin nhắn thông báo thật vui vẻ, dí dỏm, thân tình gửi vào nhóm Zalo lớp để chào đón ${fullName} "lộ diện" cùng anh em:
1. Nhắc nhẹ 1-2 chi tiết thú vị, phù hợp từ dữ liệu trên (công việc/nơi ở/quê quán/học vấn nếu có) để anh em nhận ra ngay và dễ bắt chuyện. Không bịa thêm thông tin và không quá lố hay vô duyên.
2. Ngắn gọn 3–4 câu, có 2–3 emoji vui tươi (🎉, 👋, ✨).
3. TUYỆT ĐỐI KHÔNG dùng Markdown (**in đậm**, *nghiêng*, [text](url)). Không tự chèn link (hệ thống sẽ tự gắn link ở cuối).`;

  const ai = await callAiText(prompt, { apiKey, model, maxTokens: 320 });
  if (ai?.text) {
    return {
      message: `${ai.text.trim()}${footer}`,
      provider: ai.provider,
    };
  }

  const jobInfo =
    finalJob || finalCompany
      ? ` đang làm ${[finalJob, finalCompany].filter(Boolean).join(" tại ")}`
      : "";
  const locInfo = finalLocation && finalLocation !== "Chưa xác định" ? ` tại ${finalLocation}` : "";
  const homeInfo = hometown ? ` (quê ${hometown})` : "";

  if (fallbackTemplate && fallbackTemplate.trim().length > 0) {
    const rendered = formatPlainTextForZalo(
      fallbackTemplate
        .replace(/\{ten\}/g, fullName)
        .replace(/\{lop\}/g, className)
        .replace(/\{nghe_nghiep\}/g, jobInfo)
        .replace(/\{cong_ty\}/g, finalCompany)
        .replace(/\{khu_vuc\}/g, locInfo)
        .replace(/\{que_quan\}/g, homeInfo)
    );
    return {
      message: fbUrl && !rendered.includes(fbUrl) ? `${rendered}\n🔗 Facebook: ${fbUrl}` : rendered,
      provider: "template",
    };
  }

  const msg =
    `🎉 CHÀO ĐÓN ĐỒNG MÔN MỚI LỘ DIỆN TRÊN TCDN4 HUB!\n\n` +
    `Bạn ${fullName} (${className})${homeInfo}${jobInfo}${locInfo} vừa chính thức điểm danh cập nhật hồ sơ cùng đại gia đình K33 UEH! 👋✨\n` +
    `Cả nhà vào chào hỏi, cập nhật tình hình và kết nối lại ngay nhé!${footer}`;

  return { message: msg, provider: "template" };
}
