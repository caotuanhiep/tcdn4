import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { loadZaloBotConfig } from "@/app/api/settings/zalo/route";
import { sendZaloBotMessage } from "@/app/api/zalo-bot/route";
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
const CLOUD_WEBHOOK_LOGS_PATH = "settings/zalo-webhook-logs.json";

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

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
): Promise<{ okCount: number; results: Array<{ group: string; ok: boolean; error: string | null }> }> {
  if (!botToken) return { okCount: 0, results: [] };
  const targets = groups.filter((g) => g.chatId && g.receiveBirthday !== false);
  let okCount = 0;
  const results: Array<{ group: string; ok: boolean; error: string | null }> = [];

  for (const g of targets) {
    const res = await sendZaloBotMessage(botToken, String(g.chatId), text);
    results.push({ group: g.name, ok: res.ok, error: res.error || null });
    if (res.ok) okCount++;
  }
  return { okCount, results };
}

async function appendDailyCronLog(entry: Record<string, unknown>) {
  try {
    const existing = (await readPrivateJson<any[]>(CLOUD_WEBHOOK_LOGS_PATH).catch(() => [])) || [];
    const list = Array.isArray(existing) ? existing : [];
    list.unshift({ time: new Date().toISOString(), ...entry });
    await writePrivateJson(CLOUD_WEBHOOK_LOGS_PATH, list.slice(0, 25));
  } catch {}
}

async function runDailyBotCheck(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const dryRun = searchParams.get("dryRun") === "1";
  const vn = getVietnamDateParts();

  // Xác thực 3 lớp:
  // 1. CRON_SECRET (Bearer header) nếu đã cấu hình trên Vercel Env
  // 2. Vercel Cron header nội bộ (x-vercel-cron: 1 hoặc user-agent vercel-cron) khi chưa đặt CRON_SECRET (chỉ cho chạy thật sau 07:00 VN, không trả preview/PII)
  // 3. Admin đang đăng nhập (cho phép bấm Test / DryRun trong Admin Hub)
  const cronSecret = (process.env.CRON_SECRET || "").trim();
  const authHeader = req.headers.get("authorization") || "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const isSecretCron = Boolean(cronSecret && bearerToken && safeEqual(bearerToken, cronSecret));
  const isVercelCronHeader =
    !cronSecret &&
    !dryRun &&
    vn.hour >= 7 &&
    (req.headers.get("x-vercel-cron") === "1" ||
      (req.headers.get("user-agent") || "").toLowerCase().includes("vercel-cron"));

  let isAdminCaller = false;
  if (!isSecretCron && !isVercelCronHeader) {
    const adminCheck = await requireAdmin(req);
    if (!adminCheck.ok) {
      return NextResponse.json(
        { success: false, error: adminCheck.error },
        { status: adminCheck.status }
      );
    }
    isAdminCaller = true;
  }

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
    errors?: string[];
  }> = [];

  let changedSentLog = false;

  // 1. Sinh nhật hôm nay trên toàn bộ 132 thành viên (mặc định TẮT, chỉ chạy khi Admin chủ động bật autoBirthday = true)
  if (botConfig.autoBirthday === true) {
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
      let errors: string[] = [];
      if (!dryRun && !alreadySent) {
        const res = await sendToZaloGroups(botToken, groups, wish);
        sentCount = res.okCount;
        errors = res.results.filter((r) => !r.ok && r.error).map((r) => `${r.group}: ${r.error}`);
        if (sentCount > 0) {
          sentKeys.add(key);
          changedSentLog = true;
        }
        await appendDailyCronLog({
          event: sentCount > 0 ? "daily_birthday_sent" : "daily_birthday_failed",
          type: "birthday",
          title: `Sinh nhật: ${member.full_name} (${member.class_name})`,
          sentSuccessCount: sentCount,
          sendResults: res.results,
        });
      }

      actions.push({
        kind: "birthday",
        key,
        title: `Sinh nhật: ${member.full_name} (${member.class_name})`,
        alreadySent,
        sentCount,
        preview: wish,
        ...(errors.length > 0 ? { errors } : {}),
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
      let errors: string[] = [];
      if (!dryRun && !alreadySent) {
        const res = await sendToZaloGroups(botToken, groups, msg);
        sentCount = res.okCount;
        errors = res.results.filter((r) => !r.ok && r.error).map((r) => `${r.group}: ${r.error}`);
        if (sentCount > 0) {
          sentKeys.add(key);
          changedSentLog = true;
        }
        await appendDailyCronLog({
          event: sentCount > 0 ? "daily_memory_sent" : "daily_memory_failed",
          type: "memory",
          title: `Kỷ niệm: ${mem.title}`,
          sentSuccessCount: sentCount,
          sendResults: res.results,
        });
      }

      actions.push({
        kind: "memory",
        key,
        title: `Kỷ niệm: ${mem.title} (${mem.dateDisplay})`,
        alreadySent,
        sentCount,
        preview: msg,
        ...(errors.length > 0 ? { errors } : {}),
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
      let errors: string[] = [];
      if (!dryRun && !alreadySent) {
        const res = await sendToZaloGroups(botToken, groups, msg);
        sentCount = res.okCount;
        errors = res.results.filter((r) => !r.ok && r.error).map((r) => `${r.group}: ${r.error}`);
        if (sentCount > 0) {
          sentKeys.add(key);
          changedSentLog = true;
        }
        await appendDailyCronLog({
          event: sentCount > 0 ? "daily_holiday_sent" : "daily_holiday_failed",
          type: "holiday",
          title: `Ngày lễ: ${hol.title}`,
          sentSuccessCount: sentCount,
          sendResults: res.results,
        });
      }

      actions.push({
        kind: "holiday",
        key,
        title: `Ngày lễ: ${hol.title}`,
        alreadySent,
        sentCount,
        preview: msg,
        ...(errors.length > 0 ? { errors } : {}),
      });
    }
  }

  if (changedSentLog) {
    const recent = Array.from(sentKeys).slice(-500);
    await writePrivateJson(DAILY_SENT_LOG_PATH, recent).catch(() => {});
  }

  // Cron không cần trả chi tiết PII/preview ra response
  if (!isAdminCaller) {
    return NextResponse.json({
      success: true,
      date: vn.display,
      totalEventsToday: actions.length,
      sentTotal: actions.reduce((sum, a) => sum + a.sentCount, 0),
    });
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
