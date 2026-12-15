import { NextResponse } from "next/server";
import { loadZaloBotConfig } from "@/app/api/settings/zalo/route";
import {
  loadAuthEmailMap,
  loadDirectoryMaster,
  loadProfilesFromDb,
  mergeDirectoryWithProfiles,
} from "@/lib/alumni-server";
import { normalizeVietnameseText } from "@/lib/alumni-directory";
import { generatePersonalizedBirthdayWish } from "@/lib/zalo-bot-schedules";

export async function POST(request: Request) {
  try {
    const { memberId, name, className, date, apiKey, model } = await request.json();
    const [botConfig, master, profiles, authEmailMap] = await Promise.all([
      loadZaloBotConfig().catch(() => null),
      loadDirectoryMaster().catch(() => []),
      loadProfilesFromDb().catch(() => []),
      loadAuthEmailMap().catch(() => new Map<string, string>()),
    ]);
    const directory = mergeDirectoryWithProfiles(master, profiles, authEmailMap);

    const targetNorm = normalizeVietnameseText(name);
    const matchedMember =
      directory.find((d) => memberId && (d.id === memberId || d.matched_profile_id === memberId)) ||
      directory.find(
        (d) =>
          targetNorm &&
          (normalizeVietnameseText(d.full_name) === targetNorm ||
            normalizeVietnameseText(d.official_name) === targetNorm)
      ) ||
      null;

    const result = await generatePersonalizedBirthdayWish({
      name: matchedMember?.full_name || name || "Đồng môn K33",
      className: matchedMember?.class_name || className || "TC4",
      dateDisplay: date || "hôm nay",
      member: matchedMember,
      apiKey: apiKey || botConfig?.aiApiKey,
      model: model || botConfig?.aiModel || "claude-sonnet-4-6",
      fallbackTemplate: botConfig?.birthdayTemplate,
    });

    return NextResponse.json({
      success: true,
      wish: result.wish,
      provider: result.provider,
      facebookUrl: matchedMember?.facebook_url || null,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || "Lỗi tạo lời chúc" },
      { status: 500 }
    );
  }
}
