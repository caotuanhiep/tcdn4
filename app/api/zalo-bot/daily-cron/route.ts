import { NextRequest, NextResponse } from "next/server";
import { loadZaloBotConfig } from "@/app/api/settings/zalo/route";
import {
  loadAuthEmailMap,
  loadDirectoryMaster,
  loadProfilesFromDb,
  mergeDirectoryWithProfiles,
} from "@/lib/alumni-server";
import { requireAdmin } from "@/lib/supabase/requestAuth";
import { readPrivateJson, writePrivateJson } from "@/lib/private-storage";
import {
  buildMemoryMessage,
  generatePersonalizedBirthdayWish,
  getHolidaysForDate,
  getMemoriesForDate,
  getVietnamDateParts,
} from "@/lib/zalo-bot-schedules";
import { formatPlainTextForZalo } from "@/lib/zalo-format";

const DAILY_SENT_LOG_PATH = "settings/zalo-daily-sent.json";

function parseMonthDay(raw?: string | null): { month: number; day: number } | null {
  if (!raw) return null;
  const s = String(raw).trim();
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return { month: Number(iso[2]), day: Number(iso[3]) };
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})/);
  if (dmy) return { day: Number(dmy[1]), month: Number(dmy[2]) };
  return null;
}

async function sendToZaloGroups(
  botToken: string,
  groups: Array<{ chatId?: string; name: string; receiveBirthday?: boolean }>,
  text: string
): Promise<number> {
  if (!botToken) return 0;
  const targets = groups.filter((g) => g.chatId && g.receiveBirthday !== false);
  const url = `https://bot-api.zaloplatforms.com/bot${botToken}/sendMessage`;
  let okCount = 0;
  for (const g of targets) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: g.chatId, text: formatPlainTextForZalo(text) }),
      });
      if (res.ok) okCount++;
    } catch {}
  }
  return okCount;
}

async function runDailyBotCheck(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const dryRun = searchParams.get("dryRun") === "1";

  // Cho phép Vercel Cron (CRON_SECRET) hoặc Admin đang đăng nhập gọi
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization") || "";
  const isCronAuthorized = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);
  if (!isCronAuthorized) {
    const adminCheck = await requireAdmin(req);
    if (!adminCheck.ok) {
      return NextResponse.json(
        { success: false, error: adminCheck.error },
        { status: adminCheck.status }
      );
    }
  }

  const vn = getVietnamDateParts();
  const [botConfig, master, profiles, authEmailMap, sentKeysRaw] = await Promise.all([
    loadZaloBotConfig(),
    loadDirectoryMaster(),
    loadProfilesFromDb(),
    loadAuthEmailMap(),
    readPrivateJson<string[]>(DAILY_SENT_LOG_PATH).catch(() => []),
  ]);

  const sentKeys = new Set<string>(Array.isArray(sentKeysRaw) ? sentKeysRaw : []);
  const directory = mergeDirectoryWithProfiles(master, profiles, authEmailMap);
  const groups = Array.isArray(botConfig.groups) ? botConfig.groups : [];
  const botToken = botConfig.botToken || process.env.ZALO_BOT_TOKEN || "";

  const actions: Array<{
    kind: "birthday" | "memory" | "holiday";
    key: string;
    title: string;
    alreadySent: boolean;
    sentCount: number;
    preview: string;
  }> = [];

  let changedSentLog = false;

  // 1. Sinh nhật hôm nay trên toàn bộ 132 thành viên
  if (botConfig.autoBirthday !== false) {
    const todayBirthdays = directory.filter((m) => {
      const md = parseMonthDay(m.birthday);
      return Boolean(md && md.month === vn.month && md.day === vn.day);
    });

    for (const member of todayBirthdays) {
      const key = `bday:${vn.isoDate}:${member.id}`;
      const alreadySent = sentKeys.has(key);
      const { wish } = await generatePersonalizedBirthdayWish({
        name: member.full_name,
        className: member.class_name,
        dateDisplay: vn.display,
        member,
        apiKey: botConfig.useAiBirthday !== false ? botConfig.aiApiKey : undefined,
        model: botConfig.aiModel,
        fallbackTemplate: botConfig.birthdayTemplate,
      });

      let sentCount = 0;
      if (!dryRun && !alreadySent) {
        sentCount = await sendToZaloGroups(botToken, groups, wish);
        if (sentCount > 0) {
          sentKeys.add(key);
          changedSentLog = true;
        }
      }

      actions.push({
        kind: "birthday",
        key,
        title: `Sinh nhật: ${member.full_name} (${member.class_name})`,
        alreadySent,
        sentCount,
        preview: wish,
      });
    }
  }

  // 2. Kỷ niệm thời sinh viên hôm nay
  if (botConfig.autoMemories !== false) {
    const todayMemories = getMemoriesForDate(vn.month, vn.day);
    for (const mem of todayMemories) {
      const key = `memory:${vn.isoDate}:${mem.id}`;
      const alreadySent = sentKeys.has(key);
      const msg = buildMemoryMessage(mem, vn.year, botConfig.memoryTemplates?.[mem.id]);

      let sentCount = 0;
      if (!dryRun && !alreadySent) {
        sentCount = await sendToZaloGroups(botToken, groups, msg);
        if (sentCount > 0) {
          sentKeys.add(key);
          changedSentLog = true;
        }
      }

      actions.push({
        kind: "memory",
        key,
        title: `Kỷ niệm: ${mem.title} (${mem.dateDisplay})`,
        alreadySent,
        sentCount,
        preview: msg,
      });
    }
  }

  // 3. Các ngày lễ lớn hôm nay
  if (botConfig.autoHolidays !== false) {
    const todayHolidays = getHolidaysForDate(vn.year, vn.month, vn.day);
    for (const hol of todayHolidays) {
      const key = `holiday:${vn.isoDate}:${hol.id}`;
      const alreadySent = sentKeys.has(key);
      const msg = formatPlainTextForZalo(
        botConfig.holidayTemplates?.[hol.id] || hol.defaultMessage
      );

      let sentCount = 0;
      if (!dryRun && !alreadySent) {
        sentCount = await sendToZaloGroups(botToken, groups, msg);
        if (sentCount > 0) {
          sentKeys.add(key);
          changedSentLog = true;
        }
      }

      actions.push({
        kind: "holiday",
        key,
        title: `Ngày lễ: ${hol.title}`,
        alreadySent,
        sentCount,
        preview: msg,
      });
    }
  }

  if (changedSentLog) {
    // Giữ tối đa 500 khóa gần nhất
    const recent = Array.from(sentKeys).slice(-500);
    await writePrivateJson(DAILY_SENT_LOG_PATH, recent).catch(() => {});
  }

  return NextResponse.json({
    success: true,
    date: vn.display,
    dryRun,
    totalEventsToday: actions.length,
    actions,
  });
}

export async function GET(req: NextRequest) {
  return runDailyBotCheck(req);
}

export async function POST(req: NextRequest) {
  return runDailyBotCheck(req);
}
