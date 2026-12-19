import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/requestAuth";
import { BUCKET_NAME, NO_CACHE_HEADERS } from "@/lib/alumni-server";
import { loadBankConfigServer } from "@/lib/bank-server";
import { loadZaloBotConfig } from "@/app/api/settings/zalo/route";
import { getInternalApiSecret } from "@/lib/internal-secret";
import {
  computeCharityStats,
  formatDeadlineDisplay,
} from "@/lib/charity-fund";
import {
  buildPublicCharityFundPayload,
  loadCharityFundStore,
  normalizeCharityConfig,
  recordCharityDonation,
  saveCharityFundStore,
} from "@/lib/charity-fund-server";

const PUBLIC_SHORT_CACHE_HEADERS = {
  "Cache-Control": "public, max-age=10, s-maxage=15, stale-while-revalidate=60",
};

async function broadcastCharityUpdate(payload: Record<string, any> = {}) {
  try {
    const supabase = getSupabaseAdmin();
    const ch = supabase.channel("tcdn4-realtime");
    await ch.send({
      type: "broadcast",
      event: "data_updated",
      payload: { reason: "charity_fund", time: Date.now(), ...payload },
    });
  } catch {}
}

function resolveSiteUrl(req: NextRequest): string {
  const origin = new URL(req.url).origin;
  if (origin && !origin.includes("localhost")) return origin;
  return origin || process.env.NEXT_PUBLIC_SITE_URL || "https://tcdn4.top";
}

async function triggerCharityZaloAlert(
  req: NextRequest,
  params: {
    amount: number;
    totalAmount: number;
    donationCount: number;
    isDemo?: boolean;
    forceBllDemo?: boolean;
  }
) {
  const siteUrl = resolveSiteUrl(req);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const secret = getInternalApiSecret();
  if (secret) headers["x-internal-secret"] = secret;

  const res = await fetch(`${siteUrl}/api/zalo-bot`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      type: "charity_donation",
      amount: params.amount,
      totalAmount: params.totalAmount,
      donationCount: params.donationCount,
      isDemo: Boolean(params.isDemo),
      forceBllDemo: Boolean(params.forceBllDemo),
    }),
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok && Boolean(data?.success), status: res.status, data };
}

// GET /api/charity-fund — Công khai (ẩn danh 100%) hoặc ?admin=1 (đầy đủ cho BLL)
export async function GET(req: NextRequest) {
  try {
    const isAdminQuery = req.nextUrl.searchParams.get("admin") === "1";

    if (isAdminQuery) {
      const auth = await requireAdmin(req);
      if (!auth.ok) {
        return NextResponse.json(
          { success: false, error: auth.error },
          { status: auth.status, headers: NO_CACHE_HEADERS }
        );
      }

      const [store, bankLoaded, zaloConfig] = await Promise.all([
        loadCharityFundStore(),
        loadBankConfigServer(),
        loadZaloBotConfig(),
      ]);

      const stats = computeCharityStats(store.config, store.donations);
      const groups = (zaloConfig.groups || []).map((g) => ({
        id: g.id,
        name: g.name,
        verifyCode: g.verifyCode,
        hasChatId: Boolean(g.chatId),
        status: g.status,
      }));

      return NextResponse.json(
        {
          success: true,
          config: store.config,
          donations: store.donations,
          stats,
          bank: {
            bankCode: bankLoaded.config.bankCode,
            bankName: bankLoaded.config.bankName,
            accountNumber: bankLoaded.config.accountNumber,
            accountName: bankLoaded.config.accountName,
            phoneReceive: bankLoaded.config.phoneReceive,
            hasSepayKey: Boolean(bankLoaded.config.sepayApiKey),
          },
          zaloGroups: groups,
        },
        { headers: NO_CACHE_HEADERS }
      );
    }

    const bypass = req.nextUrl.searchParams.has("t");
    const data = await buildPublicCharityFundPayload();
    return NextResponse.json(
      { success: true, fund: data },
      { headers: bypass ? NO_CACHE_HEADERS : PUBLIC_SHORT_CACHE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Không tải được dữ liệu Quỹ Đồng Hành Cùng Sơn" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

// PUT /api/charity-fund — Admin cập nhật cấu hình Quỹ (Banner, Nội dung, SePay, Zalo)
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
    const store = await loadCharityFundStore();

    const mergedRaw = {
      ...store.config,
      ...(body?.config && typeof body.config === "object" ? body.config : body),
    };
    if (mergedRaw.deadlineDate) {
      mergedRaw.deadlineDisplay = formatDeadlineDisplay(mergedRaw.deadlineDate);
    }
    mergedRaw.updatedAt = new Date().toISOString();
    mergedRaw.updatedBy = auth.user.email || auth.user.id;

    const nextConfig = normalizeCharityConfig(mergedRaw);
    const saved = await saveCharityFundStore({
      config: nextConfig,
      donations: store.donations,
    });

    if (!saved.ok) {
      return NextResponse.json(
        { success: false, error: saved.error || "Không lưu được cấu hình Quỹ" },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    await broadcastCharityUpdate({ action: "config_updated" });

    return NextResponse.json(
      {
        success: true,
        message: "Đã lưu cấu hình Quỹ TC4 Đồng Hành Cùng Sơn!",
        config: nextConfig,
        stats: computeCharityStats(nextConfig, store.donations),
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi cập nhật cấu hình Quỹ" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

// POST /api/charity-fund — Admin: sign-banner-upload | add-manual | test-zalo | simulate-sepay
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status, headers: NO_CACHE_HEADERS }
    );
  }

  try {
    const body = await req.json();
    const action = String(body?.action || "").trim();

    // 1. Cấp Signed Upload URL upload ảnh Banner của Sơn thẳng lên Supabase Storage (bỏ qua giới hạn 4.5MB Vercel)
    if (action === "sign-banner-upload") {
      const fileName = String(body?.fileName || "banner-son.jpg");
      const ext =
        (fileName.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
      const filePath = `charity/son-banner-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
      const supabase = getSupabaseAdmin();

      const { data: signed, error: signErr } = await supabase.storage
        .from(BUCKET_NAME)
        .createSignedUploadUrl(filePath);

      if (signErr || !signed?.signedUrl) {
        return NextResponse.json(
          { success: false, error: signErr?.message || "Không tạo được phiên tải ảnh lên Cloud" },
          { status: 500, headers: NO_CACHE_HEADERS }
        );
      }

      const { data: pub } = supabase.storage.from(BUCKET_NAME).getPublicUrl(filePath);
      return NextResponse.json(
        {
          success: true,
          path: signed.path || filePath,
          token: signed.token,
          signedUrl: signed.signedUrl,
          publicUrl: pub.publicUrl,
        },
        { headers: NO_CACHE_HEADERS }
      );
    }

    // 2. Ghi nhận đóng góp thủ công (tiền mặt hoặc chuyển khoản ngoài)
    if (action === "add-manual") {
      const amount = Math.round(Number(body?.amount) || 0);
      if (amount <= 0) {
        return NextResponse.json(
          { success: false, error: "Số tiền đóng góp phải lớn hơn 0" },
          { status: 400, headers: NO_CACHE_HEADERS }
        );
      }

      const recorded = await recordCharityDonation({
        amount,
        source: "manual",
        rawContent: body?.rawContent ? String(body.rawContent).trim() : undefined,
        note: body?.note ? String(body.note).trim() : "Ban Liên Lạc ghi nhận thủ công",
        bankGateway: "Ghi nhận BLL",
        referenceCode: body?.referenceCode ? String(body.referenceCode).trim() : undefined,
      });

      if (!recorded.ok) {
        return NextResponse.json(
          { success: false, error: recorded.error || "Không lưu được khoản đóng góp" },
          { status: 500, headers: NO_CACHE_HEADERS }
        );
      }

      await broadcastCharityUpdate({
        action: "donation_added",
        totalAmount: recorded.totalAmount,
        donationCount: recorded.donationCount,
      });

      let zaloResult: any = null;
      if (body?.notifyZalo) {
        zaloResult = await triggerCharityZaloAlert(req, {
          amount,
          totalAmount: recorded.totalAmount,
          donationCount: recorded.donationCount,
          isDemo: false,
          forceBllDemo: false,
        });
      }

      return NextResponse.json(
        {
          success: true,
          message: "Đã ghi nhận khoản đóng góp vào Quỹ!",
          donation: recorded.donation,
          donations: recorded.store.donations,
          stats: computeCharityStats(recorded.store.config, recorded.store.donations),
          zaloResult,
        },
        { headers: NO_CACHE_HEADERS }
      );
    }

    // 3. Gửi tin nhắn Zalo TEST / DEMO — CHỈ ĐẨY VÀO NHÓM BAN LIÊN LẠC (KHÔNG GỬI NHÓM CHUNG, KHÔNG CỘNG QUỸ THẬT)
    if (action === "test-zalo") {
      const store = await loadCharityFundStore();
      const stats = computeCharityStats(store.config, store.donations);
      const demoAmount = Math.max(50000, Math.round(Number(body?.amount) || 500000));

      const zaloRes = await triggerCharityZaloAlert(req, {
        amount: demoAmount,
        totalAmount: stats.totalAmount + demoAmount,
        donationCount: stats.donationCount + 1,
        isDemo: true,
        forceBllDemo: true,
      });

      return NextResponse.json(
        {
          success: zaloRes.ok,
          message: zaloRes.ok
            ? "Đã gửi tin nhắn DEMO thành công về nhóm Ban Liên Lạc!"
            : zaloRes.data?.message || zaloRes.data?.error || "Không gửi được tin nhắn Zalo Demo",
          zaloResult: zaloRes.data,
        },
        { status: zaloRes.ok ? 200 : 400, headers: NO_CACHE_HEADERS }
      );
    }

    // 4. Giả lập toàn bộ luồng SePay -> Ghi sổ Demo -> Gửi tin Zalo về nhóm Ban Liên Lạc
    if (action === "simulate-sepay") {
      const demoAmount = Math.max(50000, Math.round(Number(body?.amount) || 500000));
      const refCode = `DEMO_SON_${Date.now()}`;

      const recorded = await recordCharityDonation({
        amount: demoAmount,
        source: "demo",
        isDemo: true,
        rawContent: "UNG HO SON TC12 (GIAO DICH GIA LAP DEMO)",
        referenceCode: refCode,
        bankGateway: "TPBank (Demo)",
        note: "Giao dịch giả lập kiểm thử luồng SePay -> Zalo BLL (không cộng vào tổng quỹ công khai)",
      });

      const stats = computeCharityStats(recorded.store.config, recorded.store.donations);

      const zaloRes = await triggerCharityZaloAlert(req, {
        amount: demoAmount,
        totalAmount: stats.totalAmount + demoAmount,
        donationCount: stats.donationCount + 1,
        isDemo: true,
        forceBllDemo: true,
      });

      return NextResponse.json(
        {
          success: recorded.ok,
          message: zaloRes.ok
            ? "Đã ghi sổ giao dịch Demo (không tính vào tổng quỹ công khai) và gửi thông báo thử về nhóm Ban Liên Lạc!"
            : `Đã ghi sổ giao dịch Demo, nhưng Zalo báo: ${zaloRes.data?.message || zaloRes.data?.error || "chưa gửi được"}`,
          donation: recorded.donation,
          donations: recorded.store.donations,
          stats,
          zaloResult: zaloRes.data,
        },
        { headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: false, error: `Action không hợp lệ: ${action}` },
      { status: 400, headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi xử lý yêu cầu Quỹ" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

// DELETE /api/charity-fund?id=... hoặc ?clearDemos=1 — Admin xóa giao dịch nhầm hoặc dọn giao dịch Demo
export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status, headers: NO_CACHE_HEADERS }
    );
  }

  try {
    const clearDemos = req.nextUrl.searchParams.get("clearDemos") === "1";
    const id = req.nextUrl.searchParams.get("id") || "";
    const store = await loadCharityFundStore();

    let nextDonations = store.donations;
    if (clearDemos) {
      nextDonations = store.donations.filter((d) => !d.isDemo && d.source !== "demo");
    } else if (id) {
      nextDonations = store.donations.filter((d) => d.id !== id);
    } else {
      return NextResponse.json(
        { success: false, error: "Thiếu ID giao dịch cần xóa" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const saved = await saveCharityFundStore({
      config: store.config,
      donations: nextDonations,
    });

    if (!saved.ok) {
      return NextResponse.json(
        { success: false, error: saved.error || "Không xóa được giao dịch" },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    const stats = computeCharityStats(store.config, nextDonations);
    await broadcastCharityUpdate({
      action: "donation_deleted",
      totalAmount: stats.totalAmount,
      donationCount: stats.donationCount,
    });

    return NextResponse.json(
      {
        success: true,
        message: clearDemos ? "Đã dọn sạch toàn bộ giao dịch Demo!" : "Đã xóa giao dịch khỏi sổ quỹ!",
        donations: nextDonations,
        stats,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Lỗi xóa giao dịch Quỹ" },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
