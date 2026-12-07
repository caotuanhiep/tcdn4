import { NextRequest, NextResponse } from "next/server";
import { getServerSupabase, requireAdmin } from "@/lib/supabase/requestAuth";
import { NO_CACHE_HEADERS } from "@/lib/alumni-server";
import { readPrivateJson, writePrivateJson } from "@/lib/private-storage";
import { mergeStageConfig, type StageConfig } from "@/lib/stage";

const STAGE_CONFIG_PATH = "stage/stage-config.json";

// GET /api/admin/stage - Chỉ Admin mới được đọc cấu hình sân khấu trình chiếu (chưa public)
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status, headers: NO_CACHE_HEADERS }
    );
  }

  try {
    const supabase = getServerSupabase(req);
    const stored = await readPrivateJson<Partial<StageConfig>>(STAGE_CONFIG_PATH, supabase);
    const config = mergeStageConfig(stored);
    return NextResponse.json(
      { success: true, config, hasSavedCloud: Boolean(stored) },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi đọc cấu hình sân khấu";
    return NextResponse.json(
      { success: false, error: msg },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

// PUT /api/admin/stage - Chỉ Admin mới được lưu cấu hình sân khấu vào bucket kín alumni-private
export async function PUT(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status, headers: NO_CACHE_HEADERS }
    );
  }

  try {
    const body = await req.json();
    const rawConfig = body?.config as Partial<StageConfig> | undefined;
    if (!rawConfig || typeof rawConfig !== "object") {
      return NextResponse.json(
        { success: false, error: "Dữ liệu cấu hình sân khấu không hợp lệ" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const config = mergeStageConfig({
      ...rawConfig,
      updatedAt: new Date().toISOString(),
    });

    const supabase = getServerSupabase(req);
    const result = await writePrivateJson(STAGE_CONFIG_PATH, config, supabase);
    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: `Không lưu được lên Cloud kín: ${result.error}` },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, config },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi lưu cấu hình sân khấu";
    return NextResponse.json(
      { success: false, error: msg },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

export const POST = PUT;
