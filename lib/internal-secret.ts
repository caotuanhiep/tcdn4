import crypto from "crypto";

/**
 * Khóa nội bộ server-to-server (dùng cho SePay webhook -> Zalo Bot nội bộ).
 * Tự suy dẫn bằng HMAC từ SUPABASE_SERVICE_ROLE_KEY hoặc INTERNAL_API_SECRET nếu chưa cấu hình riêng.
 */
export function getInternalApiSecret(): string {
  const base =
    process.env.INTERNAL_API_SECRET ||
    process.env.CRON_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "";
  if (!base) return "";
  return crypto.createHmac("sha256", base).update("tcdn4-internal-api-v1").digest("hex");
}

export function verifyInternalApiSecret(candidate?: string | null): boolean {
  const expected = getInternalApiSecret();
  const actual = (candidate || "").trim();
  if (!expected || !actual) return false;
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
