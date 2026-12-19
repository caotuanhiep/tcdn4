import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { loadRegistrations, saveRegistrations } from "@/app/api/registrations/route";
import { loadBankConfigServer } from "@/lib/bank-server";
import { readPrivateJson, writePrivateJson } from "@/lib/private-storage";
import { requireAdmin } from "@/lib/supabase/requestAuth";
import { getInternalApiSecret } from "@/lib/internal-secret";
import {
  loadCharityFundStore,
  recordCharityDonation,
  shouldRouteSepayToCharityFund,
} from "@/lib/charity-fund-server";
import fs from "fs";
import path from "path";

const CLOUD_SEPAY_LOGS_PATH = "settings/sepay-webhook-logs.json";
const SEPAY_LOGS_PATH = path.join(process.cwd(), "data", "sepay-webhook-logs.json");

async function loadSepayLogs(): Promise<any[]> {
  // 1. Ưu tiên đọc từ Private Bucket `alumni-private` (hoạt động trên Vercel Production)
  try {
    const parsed = await readPrivateJson<any[]>(CLOUD_SEPAY_LOGS_PATH);
    if (Array.isArray(parsed)) return parsed;
  } catch {}

  // 2. Fallback file local
  try {
    if (fs.existsSync(SEPAY_LOGS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(SEPAY_LOGS_PATH, "utf-8"));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}

  return [];
}

async function appendSepayLog(entry: any) {
  try {
    const logs = await loadSepayLogs();
    logs.unshift({
      time: new Date().toISOString(),
      ...entry,
    });
    const trimmed = logs.slice(0, 30);
    const json = JSON.stringify(trimmed, null, 2);

    // Lưu local
    try {
      const dir = path.dirname(SEPAY_LOGS_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(SEPAY_LOGS_PATH, json, "utf-8");
    } catch {}

    // Lưu kín vào Private Bucket `alumni-private`
    try {
      await writePrivateJson(CLOUD_SEPAY_LOGS_PATH, trimmed);
    } catch {}
  } catch {}
}

function removeVietnameseTones(str: string) {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

function normalizeUpper(str: string) {
  return removeVietnameseTones((str || "").toUpperCase());
}

/**
 * Làm sạch nội dung chuyển khoản trước khi đối soát:
 * 1. Bỏ phần thông tin NGƯỜI NHẬN mà ngân hàng tự gắn vào đuôi (VD: "toi 94766562206 CAO TUAN HIEP tai TPBANK")
 *    để không bao giờ khớp nhầm sang chủ tài khoản lớp (Cao Tuấn Hiệp).
 * 2. Bỏ tiền tố mã giao dịch ngân hàng (MBVCB.xxx.xxx, BankAPINotify, FTxxx) và số tài khoản ngân hàng
 *    để tránh khớp nhầm 4-6 số cuối SĐT vào mã giao dịch / STK.
 */
function sanitizeTransferContentForMatching(
  rawText: string,
  recipientAccountNumber?: string,
  recipientAccountName?: string
): {
  matchingText: string;
  spacedContent: string;
  cleanContent: string;
  contentWords: Set<string>;
  standaloneDigitTokens: string[];
} {
  let text = normalizeUpper(rawText || "");

  // Bỏ nhãn hệ thống ngân hàng
  text = text.replace(/\bBANKAPINOTIFY\b/g, " ");

  // Cắt bỏ toàn bộ phần thông tin tài khoản NGƯỜI NHẬN ở đuôi (VD: "TOI 94766562206 CAO TUAN HIEP TAI TPBANK")
  text = text.replace(/\b(TOI|DEN|TO)\s+\d{6,20}\b[\s\S]*$/i, " ");

  // Nếu có STK người nhận (từ bankConfig) xuất hiện kèm tên chủ TK lớp ở phần cuối -> loại bỏ
  const recAcct = (recipientAccountNumber || "").replace(/[^0-9]/g, "");
  if (recAcct.length >= 6) {
    const recAcctRegex = new RegExp(`\\b${recAcct}\\b[\\s\\S]*$`, "i");
    text = text.replace(recAcctRegex, " ");
  }

  // Bỏ các cụm tiền tố mã giao dịch VCB/TPB/MB/Techcombank để số trong mã GD không bị nhầm thành SĐT
  text = text.replace(/\bMBVCB\.[0-9]+\.[A-Z0-9]+\.?/g, " ");
  text = text.replace(/\bFT\d{8,}\b/g, " ");
  // Bỏ cụm "CT TU <STK>" (bỏ cả chữ "TU" để tránh dính "TU NGUYEN" -> nhầm thành tên "Tú Nguyễn"!), giữ lại HỌ TÊN người gửi ngay sau đó
  text = text.replace(/\bCT\s+TU\s+\d{6,20}\b/g, " ");
  text = text.replace(/\bCT\s+TU\b/g, " ");

  // Nếu tên chủ TK lớp vẫn dính ngay sau chữ TAI <BANK> mà không có prefix TCDN4
  const recNameUpper = normalizeUpper(recipientAccountName || "").trim();
  if (recNameUpper.length >= 5) {
    const tailRecipient = new RegExp(`\\b(TOI|DEN|TO)\\s+${recNameUpper.replace(/\s+/g, "\\s+")}\\b.*$`, "i");
    text = text.replace(tailRecipient, " ");
  }

  const normalizedWords = text
    .replace(/[^A-Z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const wordsArr = normalizedWords ? normalizedWords.split(" ") : [];
  const contentWords = new Set(wordsArr);
  const standaloneDigitTokens = wordsArr.filter((w) => /^\d{4,12}$/.test(w));

  return {
    matchingText: normalizedWords,
    spacedContent: ` ${normalizedWords} `,
    cleanContent: normalizedWords.replace(/\s+/g, ""),
    contentWords,
    standaloneDigitTokens,
  };
}

/**
 * Chọn nội dung hiển thị gọn sạch cho Zalo (tránh lặp 2 lần khi SePay gửi cả content và description giống nhau).
 */
function pickDisplayContent(content?: string, description?: string, code?: string): string {
  const c = String(content || "").trim();
  const d = String(description || "").trim();
  if (c) return c;
  if (d) return d.replace(/^BankAPINotify\s+/i, "").trim();
  return String(code || "").trim();
}

/**
 * Trích xuất tên người chuyển gợi ý từ nội dung CK khi chưa có hồ sơ trên website
 * (VD: "TCDN4 VU THI BICH DAO 0368883236" -> "VU THI BICH DAO").
 */
function extractFallbackSenderName(matchingText: string, syntaxPrefix?: string): string | null {
  const prefix = normalizeUpper(syntaxPrefix || "TCDN4").replace(/[^A-Z0-9]/g, "");
  if (prefix) {
    const m = matchingText.match(
      new RegExp(`\\b${prefix}\\s+(?:AO\\s+)?([A-Z]{2,}(?:\\s+[A-Z]{2,}){1,4})`)
    );
    if (m?.[1]) return m[1].trim();
  }
  const ctMatch = matchingText.match(/\bCT\s+TU\s+([A-Z]{2,}(?:\s+[A-Z]{2,}){1,4})/);
  if (ctMatch?.[1]) return ctMatch[1].trim();
  return null;
}

/**
 * Chấm điểm mức độ khớp giữa nội dung chuyển khoản ngân hàng (ĐÃ LÀM SẠCH) và một thành viên.
 * Dùng khớp nguyên từ (word-boundary) để tuyệt đối tránh khớp nhầm chuỗi con (VD: "YEN" trong "NGUYEN").
 * Trả về điểm số (0 = không khớp; càng cao càng chính xác).
 */
function scoreMemberMatch(
  cleanContent: string,
  spacedContent: string,
  contentWords: Set<string>,
  standaloneDigitTokens: string[],
  member: { id?: string; fullName?: string; phone?: string; className?: string }
): { score: number; reason: string } {
  const phoneDigits = (member.phone || "").replace(/[^0-9]/g, "");
  const phoneNoZero = phoneDigits.startsWith("0") ? phoneDigits.slice(1) : phoneDigits;
  const phoneWith84 = phoneNoZero ? `84${phoneNoZero}` : "";
  const phoneLast6 = phoneDigits.length >= 6 ? phoneDigits.slice(-6) : "";
  const phoneLast4 = phoneDigits.length >= 4 ? phoneDigits.slice(-4) : "";

  const idClean = (member.id || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const nameUpper = normalizeUpper(member.fullName || "");
  const nameClean = nameUpper.replace(/[^A-Z0-9]/g, "");
  const nameTokens = nameUpper
    .replace(/[^A-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  // 1. Khớp đầy đủ số điện thoại (có 0, bỏ 0, hoặc 84...)
  if (
    phoneDigits.length >= 9 &&
    (cleanContent.includes(phoneDigits) ||
      (phoneNoZero.length >= 8 && cleanContent.includes(phoneNoZero)) ||
      (phoneWith84.length >= 10 && cleanContent.includes(phoneWith84)))
  ) {
    return { score: 100, reason: "full_phone" };
  }

  // 2. Khớp mã ID đăng ký (khi độ dài >= 6)
  if (idClean.length >= 6 && cleanContent.includes(idClean)) {
    return { score: 95, reason: "registration_id" };
  }

  // 3. Khớp chính xác nguyên họ tên (nguyên cụm có khoảng trắng hoặc viết liền >= 7 ký tự)
  if (nameTokens.length >= 2) {
    const exactSpaced = ` ${nameTokens.join(" ")} `;
    if (spacedContent.includes(exactSpaced) || (nameClean.length >= 7 && cleanContent.includes(nameClean))) {
      return { score: 90, reason: "exact_full_name" };
    }
  }

  // 4. Khớp ĐỦ 100% các từ trong họ tên bất kể thứ tự — BẮT BUỘC KHỚP NGUYÊN TỪ
  if (nameTokens.length >= 2 && nameTokens.every((t) => contentWords.has(t))) {
    return { score: 85, reason: "all_name_tokens_any_order" };
  }

  // 5. Khớp 6 số cuối SĐT trong một nhóm số độc lập (không khớp giữa mã giao dịch dài)
  if (
    phoneLast6.length === 6 &&
    standaloneDigitTokens.some((tok) => tok === phoneLast6 || (tok.length <= 11 && tok.endsWith(phoneLast6)))
  ) {
    return { score: 80, reason: "phone_last6" };
  }

  // 6. Khớp 4 số cuối SĐT — BẮT BUỘC đi kèm ít nhất 1 từ nguyên vẹn của họ tên
  if (
    phoneLast4.length === 4 &&
    standaloneDigitTokens.some((tok) => tok === phoneLast4 || (tok.length <= 11 && tok.endsWith(phoneLast4)))
  ) {
    const hasWholeNameWord = nameTokens.some((t) => t.length >= 3 && contentWords.has(t));
    if (hasWholeNameWord) {
      return { score: 75, reason: "phone_last4_with_name" };
    }
  }

  // 7. Khớp tên gọi (2 từ cuối đứng liền kề nguyên vẹn, VD: " YEN LINH ", " BICH DAO ", " PHUC NGHIA ")
  if (nameTokens.length >= 2) {
    const lastTwo = nameTokens.slice(-2);
    const lastTwoSpaced = ` ${lastTwo.join(" ")} `;
    if (lastTwo.join("").length >= 5 && spacedContent.includes(lastTwoSpaced)) {
      return { score: 70, reason: "last_two_name_words" };
    }

    // Khớp ít nhất 2 từ NGUYÊN VẸN (length >= 3) trong họ tên VÀ phải chứa TÊN GỌI (từ cuối cùng)
    // (Tránh trùng họ phổ biến như TRAN/NGUYEN hoặc từ lót, và tuyệt đối không khớp chuỗi con như YEN trong NGUYEN)
    const givenName = nameTokens[nameTokens.length - 1];
    const matchedWholeTokens = nameTokens.filter((t) => t.length >= 3 && contentWords.has(t));
    if (
      matchedWholeTokens.length >= 2 &&
      matchedWholeTokens.join("").length >= 6 &&
      (nameTokens.length === 2 || contentWords.has(givenName))
    ) {
      return { score: 62, reason: "two_name_tokens" };
    }
  }

  return { score: 0, reason: "none" };
}

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status, headers: { "Cache-Control": "no-store" } }
    );
  }
  const logs = await loadSepayLogs();
  return NextResponse.json(
    {
      status: "active",
      endpoint: "https://tcdn4.top/api/sepay-webhook",
      logsCount: logs.length,
      recentLogs: logs.slice(0, 20),
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        Pragma: "no-cache",
      },
    }
  );
}

export async function POST(request: Request) {
  try {
    // 1. Đọc cấu hình Ngân hàng & SePay API Key từ Cloud Storage (ưu tiên cao nhất)
    const { config: bankConfig } = await loadBankConfigServer();
    const configuredApiKey = (bankConfig.sepayApiKey || process.env.SEPAY_API_KEY || "").trim();

    // Kiểm tra API Key từ Header (hỗ trợ Apikey, Bearer, raw Authorization, x-api-key)
    const authHeader =
      request.headers.get("authorization") ||
      request.headers.get("Authorization") ||
      request.headers.get("x-api-key") ||
      request.headers.get("X-Api-Key") ||
      "";

    if (configuredApiKey !== "") {
      const token = authHeader
        .replace(/^(Apikey|Bearer)\s+/i, "")
        .trim();
      if (!token || token !== configuredApiKey) {
        await appendSepayLog({
          status: "unauthorized",
          receivedAuth: authHeader ? `${authHeader.slice(0, 12)}...` : "(none)",
          message: "API Key trong Header không khớp với API Key SePay đã lưu trong Admin",
        });
        return NextResponse.json(
          { success: false, message: "Unauthorized API Key" },
          { status: 401 }
        );
      }
    }

    // 2. Parse body từ SePay
    let data: any = {};
    try {
      data = await request.json();
    } catch {
      data = {};
    }

    const {
      id: sepayTxId,
      gateway,
      transactionDate,
      accountNumber,
      code,
      content,
      description,
      transferType,
      transferAmount,
      referenceCode,
    } = data;

    // Chỉ xử lý giao dịch tiền vào (tiền vào tài khoản lớp)
    if (transferType && String(transferType).toLowerCase() !== "in") {
      await appendSepayLog({
        status: "ignored_not_in",
        transferType,
        amount: transferAmount,
        content: content || description || "",
      });
      return NextResponse.json({
        success: true,
        message: "Ignored: Giao dịch không phải tiền vào",
      });
    }

    const displayContent = pickDisplayContent(content, description, code);
    const {
      matchingText,
      spacedContent,
      cleanContent,
      contentWords,
      standaloneDigitTokens,
    } = sanitizeTransferContentForMatching(
      displayContent,
      bankConfig.accountNumber || accountNumber,
      bankConfig.accountName
    );
    const combinedRawContent = displayContent;
    const amountNum = Number(transferAmount) || 0;
    const txRef = String(referenceCode || sepayTxId || gateway || "SEPAY_AUTO");

    // 2B. ƯU TIÊN KIỂM TRA QUỸ TC4 ĐỒNG HÀNH CÙNG SƠN (dùng chung tài khoản TPBank)
    try {
      const charityStore = await loadCharityFundStore();
      const charityCheck = shouldRouteSepayToCharityFund(
        charityStore.config,
        combinedRawContent,
        amountNum
      );

      if (charityCheck.match) {
        const recorded = await recordCharityDonation({
          amount: amountNum,
          source: "sepay",
          rawContent: combinedRawContent,
          referenceCode: txRef,
          bankGateway: gateway || bankConfig.bankName || accountNumber || "TPBank",
          note: `SePay tự động ghi nhận (${charityCheck.reason})`,
        });

        await appendSepayLog({
          status: recorded.duplicate ? "charity_fund_duplicate" : "charity_fund_matched",
          matchReason: charityCheck.reason,
          saveOk: recorded.ok,
          amount: amountNum,
          gateway,
          accountNumber,
          content: combinedRawContent,
          cleanContent,
          transactionDate,
          referenceCode: txRef,
          matchedMember: `${charityStore.config.title} (Tổng: ${recorded.totalAmount.toLocaleString("vi-VN")}đ)`,
        });

        if (!recorded.duplicate) {
          // Phát sóng Realtime để cả trang chủ, /dong-hanh-cung-son và Admin nhảy tổng quỹ tức thì
          try {
            const supabase = getSupabaseAdmin();
            const ch = supabase.channel("tcdn4-realtime");
            await ch.send({
              type: "broadcast",
              event: "data_updated",
              payload: {
                reason: "charity_fund",
                totalAmount: recorded.totalAmount,
                donationCount: recorded.donationCount,
                time: Date.now(),
              },
            });
          } catch {}

          // Tự động bắn thông báo ẨN DANH qua Zalo Bot (tôn trọng chế độ Demo BLL / Nhóm Chung trong Admin)
          try {
            const origin = new URL(request.url).origin;
            const siteUrl =
              origin && !origin.includes("localhost")
                ? origin
                : process.env.NEXT_PUBLIC_SITE_URL || origin || "https://tcdn4.top";
            const internalHeaders: Record<string, string> = { "Content-Type": "application/json" };
            const internalSecret = getInternalApiSecret();
            if (internalSecret) internalHeaders["x-internal-secret"] = internalSecret;

            await fetch(`${siteUrl}/api/zalo-bot`, {
              method: "POST",
              headers: internalHeaders,
              body: JSON.stringify({
                type: "charity_donation",
                amount: amountNum,
                totalAmount: recorded.totalAmount,
                donationCount: recorded.donationCount,
                isDemo: false,
                forceBllDemo: false,
              }),
            });
          } catch (zErr) {
            console.warn("Lỗi gửi tin Zalo Bot Quỹ Đồng Hành Cùng Sơn:", zErr);
          }
        }

        return NextResponse.json({
          success: true,
          channel: "charity_fund",
          matched: true,
          duplicate: recorded.duplicate,
          matchReason: charityCheck.reason,
          saveOk: recorded.ok,
          totalAmount: recorded.totalAmount,
          donationCount: recorded.donationCount,
          message: recorded.duplicate
            ? "Giao dịch đã được ghi nhận vào Quỹ trước đó"
            : `Đã ghi nhận +${amountNum.toLocaleString("vi-VN")}đ vào ${charityStore.config.title}`,
        });
      }
    } catch (chErr) {
      console.warn("Lỗi kiểm tra luồng Quỹ Đồng Hành Cùng Sơn:", chErr);
    }

    const fallbackSender = extractFallbackSenderName(matchingText, bankConfig.syntaxPrefix);
    let matchedName = fallbackSender || "Thành viên TCDN4";
    let matchedClass = "TC4";
    let matchedShirtSize = "L (Nam)";
    let matchedRegType: "attending" | "shirt_only" = "attending";
    let isMatched = false;
    let matchReason = "none";
    let matchedId = "";
    let saveOk = false;

    // 3. Đối soát HỢP NHẤT trên CẢ danh sách đăng ký (allRegs) VÀ toàn bộ danh bạ (dbProfiles) cùng lúc
    //    -> Đảm bảo khớp SĐT chính xác (100đ) trong danh bạ LUÔN thắng điểm khớp mờ ở danh sách cũ,
    //       và tuyệt đối không ghi đè thành viên đã xác nhận nếu chỉ khớp mờ (< 95đ).
    try {
      const supabase = getSupabaseAdmin();
      const [allRegs, profilesRes] = await Promise.all([
        loadRegistrations(),
        supabase.from("profiles").select("*"),
      ]);
      const dbProfiles = profilesRes?.data || [];

      type Candidate =
        | {
            source: "reg";
            regIdx: number;
            reg: (typeof allRegs)[number];
            score: number;
            effectiveScore: number;
            reason: string;
          }
        | {
            source: "profile";
            profile: any;
            score: number;
            effectiveScore: number;
            reason: string;
          };

      let bestCandidate: Candidate | null = null;
      const regIdsSet = new Set(allRegs.map((r) => (r.id || "").toLowerCase()).filter(Boolean));
      const regPhonesSet = new Set(
        allRegs
          .map((r) => (r.phone || "").replace(/[^0-9]/g, ""))
          .filter((p) => p.length >= 9)
      );

      // 3a. Chấm điểm toàn bộ danh sách đăng ký hiện có
      for (let idx = 0; idx < allRegs.length; idx++) {
        const reg = allRegs[idx];
        const { score, reason } = scoreMemberMatch(
          cleanContent,
          spacedContent,
          contentWords,
          standaloneDigitTokens,
          {
            id: reg.id,
            fullName: reg.fullName,
            phone: reg.phone,
            className: reg.className,
          }
        );
        if (score <= 0) continue;
        // Không bao giờ khớp mờ lại vào người ĐÃ xác nhận thanh toán (chỉ cho phép nếu khớp SĐT đầy đủ / ID >= 95đ)
        if (reg.status === "confirmed" && score < 95) continue;
        const effectiveScore = reg.status === "pending" ? score + 12 : score;
        if (!bestCandidate || effectiveScore > bestCandidate.effectiveScore) {
          bestCandidate = {
            source: "reg",
            regIdx: idx,
            reg,
            score,
            effectiveScore,
            reason,
          };
        }
      }

      // 3b. Chấm điểm toàn bộ thành viên trong bảng profiles (kể cả chưa bấm Lưu bước 2)
      for (const p of dbProfiles) {
        const pId = (p.id || "").toLowerCase();
        const pPhone = (p.phone || "").replace(/[^0-9]/g, "");
        if ((pId && regIdsSet.has(pId)) || (pPhone.length >= 9 && regPhonesSet.has(pPhone))) {
          continue; // Đã chấm trong allRegs
        }
        const { score, reason } = scoreMemberMatch(
          cleanContent,
          spacedContent,
          contentWords,
          standaloneDigitTokens,
          {
            id: p.id,
            fullName: p.full_name,
            phone: p.phone,
            className: p.class_name,
          }
        );
        if (score <= 0) continue;
        // Ưu tiên thành viên chưa đóng phí (+8) hơn người đã confirmed (+0)
        const effectiveScore = score + 8;
        if (!bestCandidate || effectiveScore > bestCandidate.effectiveScore) {
          bestCandidate = {
            source: "profile",
            profile: p,
            score,
            effectiveScore,
            reason: `profile_${reason}`,
          };
        }
      }

      if (bestCandidate && bestCandidate.source === "reg") {
        const target = bestCandidate.reg;
        const bestIdx = bestCandidate.regIdx;
        const bestReason = bestCandidate.reason;
        const looksLikeShirtOnly =
          target.registrationType === "shirt_only" ||
          (target.status !== "confirmed" &&
            amountNum > 0 &&
            amountNum < 500000 &&
            (spacedContent.includes(" AO ") || cleanContent.includes("TCDN4AO")));
        matchedRegType = looksLikeShirtOnly ? "shirt_only" : "attending";
        isMatched = true;
        matchReason = bestReason;
        matchedName = target.fullName;
        matchedClass = target.className;
        matchedId = target.id;
        matchedShirtSize = target.shirtSize || "L (Nam)";
        const targetPhoneClean = (target.phone || "").replace(/[^0-9]/g, "");

        // Cập nhật trạng thái sang confirmed (cập nhật luôn mọi bản ghi trùng ID/SĐT nếu có)
        const updated = allRegs.map((reg, idx) => {
          const regPhoneClean = (reg.phone || "").replace(/[^0-9]/g, "");
          const isSamePerson =
            idx === bestIdx ||
            (target.id && reg.id === target.id) ||
            (targetPhoneClean.length >= 9 && regPhoneClean === targetPhoneClean);

          if (isSamePerson) {
            const alreadyRecordedTx =
              Boolean(txRef) &&
              (reg.paymentRef === txRef ||
                (reg.paymentRef || "").includes(txRef) ||
                (reg.note || "").includes(txRef));
            const prevPaid = Number(reg.paidAmount) || 0;
            const isAdditionalTransfer =
              reg.status === "confirmed" &&
              prevPaid > 0 &&
              amountNum > 0 &&
              !alreadyRecordedTx;
            const resolvedPaidAmount = isAdditionalTransfer
              ? prevPaid + amountNum
              : amountNum > 0
              ? amountNum
              : prevPaid ||
                (matchedRegType === "shirt_only"
                  ? bankConfig.shirtOnlyAmount || 250000
                  : bankConfig.amount || 1000000);
            const resolvedPaymentRef =
              isAdditionalTransfer && reg.paymentRef && txRef
                ? `${reg.paymentRef} + ${txRef}`
                : txRef || reg.paymentRef;

            return {
              ...reg,
              registrationType:
                isAdditionalTransfer && resolvedPaidAmount >= (bankConfig.amount || 1000000)
                  ? "attending"
                  : matchedRegType,
              status: "confirmed" as const,
              paidAmount: resolvedPaidAmount,
              paymentRef: resolvedPaymentRef,
              confirmedAt: new Date().toISOString(),
              note: alreadyRecordedTx
                ? reg.note
                : (reg.note ? reg.note + " | " : "") +
                  `SePay tự động khớp (${bestReason}${isAdditionalTransfer ? `, cộng dồn +${amountNum.toLocaleString("vi-VN")}đ` : ""}): ${txRef}`,
            };
          }
          return reg;
        });

        saveOk = await saveRegistrations(updated);

        // Đồng bộ attendance_status trên bảng profiles (giữ đúng shirt_only nếu là đặt áo kỷ niệm)
        try {
          if (matchedId && !matchedId.startsWith("reg-") && !matchedId.startsWith("profile-")) {
            await supabase.from("profiles").update({ attendance_status: matchedRegType }).eq("id", matchedId);
          }
        } catch {}
      } else if (bestCandidate && bestCandidate.source === "profile") {
        const bestProfile = bestCandidate.profile;
        const bestReason = bestCandidate.reason;
        const isProfileShirtOnly =
          bestProfile.attendance_status === "shirt_only" ||
          (amountNum > 0 && amountNum < 500000);
        matchedRegType = isProfileShirtOnly ? "shirt_only" : "attending";
        isMatched = true;
        matchReason = bestReason;
        matchedName = bestProfile.full_name || "Thành viên K33";
        matchedClass = (bestProfile.class_name as any) || "TC10";
        matchedId = bestProfile.id;
        matchedShirtSize = bestProfile.shirt_size || "L (Nam)";
        const pPhone = (bestProfile.phone || "").replace(/[^0-9]/g, "");

        // Cập nhật profile theo đúng loại (attending hoặc shirt_only)
        try {
          await supabase.from("profiles").update({ attendance_status: matchedRegType }).eq("id", bestProfile.id);
        } catch {}

        // Cập nhật / Thêm mới vào danh sách registrations
        const currentRegs = [...allRegs];
        const newConfirmedReg = {
          id: bestProfile.id || `reg-${Date.now()}`,
          fullName: bestProfile.full_name || "Thành viên K33",
          className: (bestProfile.class_name as any) || "TC10",
          phone: bestProfile.phone || "",
          shirtSize: bestProfile.shirt_size || "L (Nam)",
          address:
            bestProfile.delivery_address ||
            (bestProfile.location_region === "hn" ? "Hà Nội" : "TP. Hồ Chí Minh"),
          avatarUrl: bestProfile.avatar_url || undefined,
          guestsCount: 0,
          registrationType: matchedRegType,
          status: "confirmed" as const,
          paidAmount:
            amountNum > 0
              ? amountNum
              : matchedRegType === "shirt_only"
              ? bankConfig.shirtOnlyAmount || 250000
              : bankConfig.amount || 1000000,
          paymentRef: txRef,
          confirmedAt: new Date().toISOString(),
          createdAt: new Date().toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }),
          note: `SePay tự động khớp từ danh bạ (${bestReason}): ${txRef}`,
        };

        const existingIdx = currentRegs.findIndex(
          (r: any) =>
            r.id === bestProfile.id ||
            (pPhone.length >= 9 && (r.phone || "").replace(/[^0-9]/g, "") === pPhone)
        );
        if (existingIdx >= 0) {
          currentRegs[existingIdx] = { ...currentRegs[existingIdx], ...newConfirmedReg };
        } else {
          currentRegs.unshift(newConfirmedReg);
        }
        saveOk = await saveRegistrations(currentRegs);
      }
    } catch (err) {
      console.warn("Lỗi khớp lệnh manifest registrations:", err);
    }

    // 5. Phát sóng Supabase Realtime Broadcast để mọi trình duyệt (Admin & User QR) tự đổi trạng thái ngay lập tức
    if (isMatched) {
      try {
        const supabase = getSupabaseAdmin();
        const ch = supabase.channel("tcdn4-realtime");
        await ch.send({
          type: "broadcast",
          event: "data_updated",
          payload: { reason: "registration", id: matchedId, status: "confirmed", paidAmount: amountNum, time: Date.now() },
        });
      } catch {}
    }

    // 6. Ghi log SePay tập trung (Cloud + Local) để kiểm tra đối soát trong Admin
    await appendSepayLog({
      status: isMatched ? "matched" : "unmatched",
      matchReason,
      saveOk,
      amount: amountNum,
      gateway,
      accountNumber,
      content: combinedRawContent,
      cleanContent,
      transactionDate,
      referenceCode: txRef,
      matchedMember: isMatched ? `${matchedName} (${matchedClass})` : null,
    });

    // 7. Tự động bắn thông báo xác nhận chuyển khoản vào Zalo Bot (nhóm Ban Liên Lạc / nhóm bật nhận tin chuyển khoản)
    try {
      const origin = new URL(request.url).origin;
      const siteUrl = origin && !origin.includes("localhost") ? origin : (process.env.NEXT_PUBLIC_SITE_URL || origin || "https://tcdn4.top");
      const internalHeaders: Record<string, string> = { "Content-Type": "application/json" };
      const internalSecret = getInternalApiSecret();
      if (internalSecret) internalHeaders["x-internal-secret"] = internalSecret;
      await fetch(`${siteUrl}/api/zalo-bot`, {
        method: "POST",
        headers: internalHeaders,
        body: JSON.stringify({
          type: "payment",
          fullName: matchedName,
          className: matchedClass,
          paidAmount: amountNum,
          shirtSize: matchedShirtSize || "L (Nam)",
          registrationType: matchedRegType,
          bankGateway: gateway || bankConfig.bankName || accountNumber || "Tài khoản lớp",
          content: combinedRawContent || "",
          transactionDate: transactionDate || new Date().toLocaleString("vi-VN"),
          referenceCode: txRef,
        }),
      });
    } catch (zErr) {
      console.warn("Lỗi gửi tin Zalo Bot từ SePay webhook:", zErr);
    }

    return NextResponse.json({
      success: true,
      matched: isMatched,
      matchReason,
      saveOk,
      matchedMember: isMatched ? `${matchedName} (${matchedClass})` : null,
      message: isMatched
        ? `Đã khớp thành công cho ${matchedName} (${matchedClass}) [${matchReason}]`
        : "Đã nhận webhook giao dịch nhưng chưa khớp được với thành viên nào",
    });
  } catch (err: any) {
    console.error("SePay webhook error:", err);
    await appendSepayLog({
      status: "error",
      error: err.message,
    });
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
