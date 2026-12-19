"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FlaskConical,
  Heart,
  ImageIcon,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Zap,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { authFetch, broadcastDataUpdate, DATA_UPDATED_EVENT } from "@/lib/api";
import { getSupabase } from "@/lib/supabase/client";
import {
  type CharityDonationItem,
  type CharityFundConfig,
  type CharityFundStatus,
  type CharityZaloNotifyMode,
  CHARITY_FUND_UPDATED_EVENT,
  DEFAULT_CHARITY_FUND_CONFIG,
  DEFAULT_CHARITY_ZALO_TEMPLATE,
  buildCharityZaloMessage,
  formatDeadlineDisplay,
} from "@/lib/charity-fund";

interface BankSummary {
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  phoneReceive: string;
  hasSepayKey: boolean;
}

interface ZaloGroupSummary {
  id: string;
  name: string;
  verifyCode: string;
  hasChatId: boolean;
  status: string;
}

interface FundStats {
  totalAmount: number;
  donationCount: number;
  demoCount: number;
  daysRemaining: number;
  isExpired: boolean;
}

type SubTab = "campaign" | "automation" | "ledger";

const BUCKET_NAME = "alumni-media";

export default function CharityFundPanel() {
  const toast = useToast();
  const [subTab, setSubTab] = useState<SubTab>("campaign");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [config, setConfig] = useState<CharityFundConfig>(DEFAULT_CHARITY_FUND_CONFIG);
  const [storyText, setStoryText] = useState(
    DEFAULT_CHARITY_FUND_CONFIG.storyParagraphs.join("\n\n")
  );
  const [matchKeywordsText, setMatchKeywordsText] = useState(
    DEFAULT_CHARITY_FUND_CONFIG.matchKeywords.join(", ")
  );
  const [excludeKeywordsText, setExcludeKeywordsText] = useState(
    DEFAULT_CHARITY_FUND_CONFIG.excludeKeywords.join(", ")
  );
  const [donations, setDonations] = useState<CharityDonationItem[]>([]);
  const [stats, setStats] = useState<FundStats>({
    totalAmount: 0,
    donationCount: 0,
    demoCount: 0,
    daysRemaining: 7,
    isExpired: false,
  });
  const [bank, setBank] = useState<BankSummary | null>(null);
  const [zaloGroups, setZaloGroups] = useState<ZaloGroupSummary[]>([]);

  // Banner upload
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  // Manual entry
  const [manualAmount, setManualAmount] = useState("");
  const [manualContent, setManualContent] = useState("");
  const [manualNote, setManualNote] = useState("");
  const [manualNotifyZalo, setManualNotifyZalo] = useState(false);
  const [addingManual, setAddingManual] = useState(false);

  // Demo test
  const [demoAmount, setDemoAmount] = useState("500000");
  const [testingZalo, setTestingZalo] = useState(false);
  const [simulatingSepay, setSimulatingSepay] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [clearingDemos, setClearingDemos] = useState(false);

  const loadAdminFund = useCallback(async () => {
    try {
      const res = await authFetch(`/api/charity-fund?admin=1&t=${Date.now()}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không tải được dữ liệu Quỹ");
      }
      const cfg: CharityFundConfig = data.config || DEFAULT_CHARITY_FUND_CONFIG;
      setConfig(cfg);
      setStoryText((cfg.storyParagraphs || []).join("\n\n"));
      setMatchKeywordsText((cfg.matchKeywords || []).join(", "));
      setExcludeKeywordsText((cfg.excludeKeywords || []).join(", "));
      setDonations(Array.isArray(data.donations) ? data.donations : []);
      if (data.stats) setStats(data.stats);
      if (data.bank) setBank(data.bank);
      if (Array.isArray(data.zaloGroups)) setZaloGroups(data.zaloGroups);
    } catch (err: any) {
      toast.error(err?.message || "Lỗi tải cấu hình Quỹ Đồng Hành Cùng Sơn");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadAdminFund();
    const onRefresh = () => void loadAdminFund();
    window.addEventListener(CHARITY_FUND_UPDATED_EVENT, onRefresh);
    window.addEventListener(DATA_UPDATED_EVENT, onRefresh);
    return () => {
      window.removeEventListener(CHARITY_FUND_UPDATED_EVENT, onRefresh);
      window.removeEventListener(DATA_UPDATED_EVENT, onRefresh);
    };
  }, [loadAdminFund]);

  const buildPayloadConfig = (): CharityFundConfig => {
    const paragraphs = storyText
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);
    const matchKeywords = matchKeywordsText
      .split(",")
      .map((k) => k.trim().toUpperCase())
      .filter(Boolean);
    const excludeKeywords = excludeKeywordsText
      .split(",")
      .map((k) => k.trim().toUpperCase())
      .filter(Boolean);

    return {
      ...config,
      deadlineDisplay: formatDeadlineDisplay(config.deadlineDate),
      storyParagraphs: paragraphs.length > 0 ? paragraphs : config.storyParagraphs,
      matchKeywords: matchKeywords.length > 0 ? matchKeywords : config.matchKeywords,
      excludeKeywords,
    };
  };

  const handleSaveConfig = async (overridePatch?: Partial<CharityFundConfig>) => {
    setSaving(true);
    try {
      const merged = {
        ...buildPayloadConfig(),
        ...(overridePatch || {}),
      };
      const res = await authFetch("/api/charity-fund", {
        method: "PUT",
        body: JSON.stringify({ config: merged }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không lưu được cấu hình Quỹ");
      }
      setConfig(data.config);
      if (data.stats) setStats(data.stats);
      broadcastDataUpdate("charity_fund");
      toast.success("Đã lưu cấu hình Quỹ TC4 Đồng Hành Cùng Sơn!");
    } catch (err: any) {
      toast.error(err?.message || "Lỗi lưu cấu hình Quỹ");
    } finally {
      setSaving(false);
    }
  };

  const handleUploadBanner = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Vui lòng chọn file ảnh (JPG, PNG, WEBP)");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      toast.error("Ảnh vượt quá 25MB, vui lòng nén nhẹ trước khi tải lên");
      return;
    }

    setUploadingBanner(true);
    try {
      const signRes = await authFetch("/api/charity-fund", {
        method: "POST",
        body: JSON.stringify({
          action: "sign-banner-upload",
          fileName: file.name,
        }),
      });
      const signData = await signRes.json().catch(() => null);
      if (!signRes.ok || !signData?.success || !signData.path || !signData.token) {
        throw new Error(signData?.error || "Không tạo được phiên tải ảnh lên Cloud");
      }

      const supabase = getSupabase();
      const { error: upErr } = await supabase.storage
        .from(BUCKET_NAME)
        .uploadToSignedUrl(signData.path, signData.token, file, {
          contentType: file.type || "image/jpeg",
          cacheControl: "3600",
        });

      if (upErr) {
        throw new Error(upErr.message || "Lỗi đẩy ảnh lên Supabase Storage");
      }

      const publicUrl = String(signData.publicUrl || "");
      setConfig((prev) => ({ ...prev, bannerUrl: publicUrl }));
      await handleSaveConfig({ bannerUrl: publicUrl });
    } catch (err: any) {
      toast.error(err?.message || "Không tải được ảnh banner lên Cloud");
    } finally {
      setUploadingBanner(false);
      if (bannerInputRef.current) bannerInputRef.current.value = "";
    }
  };

  const handleTestZaloDemo = async () => {
    setTestingZalo(true);
    setTestFeedback(null);
    try {
      const amt = Math.max(50000, Number(demoAmount.replace(/[^0-9]/g, "")) || 500000);
      const res = await authFetch("/api/charity-fund", {
        method: "POST",
        body: JSON.stringify({
          action: "test-zalo",
          amount: amt,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        const groupsText = Array.isArray(data?.zaloResult?.sendResults)
          ? data.zaloResult.sendResults
              .filter((r: any) => r.ok)
              .map((r: any) => r.group)
              .join(", ")
          : "Ban Liên Lạc";
        setTestFeedback({
          ok: true,
          text: `✓ Đã gửi tin nhắn DEMO ẩn danh tới nhóm: ${groupsText}. (Không gửi nhóm chung, không cộng quỹ thật)`,
        });
        toast.success("Đã gửi tin nhắn Demo về nhóm Ban Liên Lạc!");
      } else {
        const msg = data?.message || data?.error || "Gửi Demo thất bại";
        setTestFeedback({ ok: false, text: `✗ ${msg}` });
        toast.error(msg);
      }
    } catch (err: any) {
      setTestFeedback({ ok: false, text: `✗ Lỗi kết nối: ${err.message}` });
      toast.error("Lỗi khi gửi tin Demo");
    } finally {
      setTestingZalo(false);
    }
  };

  const handleSimulateSepay = async () => {
    setSimulatingSepay(true);
    setTestFeedback(null);
    try {
      const amt = Math.max(50000, Number(demoAmount.replace(/[^0-9]/g, "")) || 500000);
      const res = await authFetch("/api/charity-fund", {
        method: "POST",
        body: JSON.stringify({
          action: "simulate-sepay",
          amount: amt,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        if (Array.isArray(data.donations)) setDonations(data.donations);
        if (data.stats) setStats(data.stats);
        setTestFeedback({
          ok: true,
          text: `✓ ${data.message}`,
        });
        toast.success("Đã chạy thử luồng SePay Demo → Zalo BLL!");
      } else {
        const msg = data?.message || data?.error || "Giả lập thất bại";
        setTestFeedback({ ok: false, text: `✗ ${msg}` });
        toast.error(msg);
      }
    } catch (err: any) {
      setTestFeedback({ ok: false, text: `✗ Lỗi: ${err.message}` });
      toast.error("Lỗi khi giả lập SePay");
    } finally {
      setSimulatingSepay(false);
    }
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.round(Number(manualAmount.replace(/[^0-9]/g, "")) || 0);
    if (amt <= 0) {
      toast.error("Vui lòng nhập số tiền hợp lệ");
      return;
    }
    setAddingManual(true);
    try {
      const res = await authFetch("/api/charity-fund", {
        method: "POST",
        body: JSON.stringify({
          action: "add-manual",
          amount: amt,
          rawContent: manualContent.trim() || undefined,
          note: manualNote.trim() || "Ban Liên Lạc ghi nhận thủ công",
          notifyZalo: manualNotifyZalo,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không lưu được khoản đóng góp");
      }
      if (Array.isArray(data.donations)) setDonations(data.donations);
      if (data.stats) setStats(data.stats);
      setManualAmount("");
      setManualContent("");
      setManualNote("");
      setManualNotifyZalo(false);
      broadcastDataUpdate("charity_fund");
      toast.success(`Đã ghi nhận +${amt.toLocaleString("vi-VN")} VNĐ vào Quỹ!`);
    } catch (err: any) {
      toast.error(err?.message || "Lỗi thêm giao dịch");
    } finally {
      setAddingManual(false);
    }
  };

  const handleDeleteDonation = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await authFetch(`/api/charity-fund?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không xóa được giao dịch");
      }
      if (Array.isArray(data.donations)) setDonations(data.donations);
      if (data.stats) setStats(data.stats);
      broadcastDataUpdate("charity_fund");
      toast.success("Đã xóa giao dịch khỏi sổ quỹ!");
    } catch (err: any) {
      toast.error(err?.message || "Lỗi xóa giao dịch");
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearDemos = async () => {
    setClearingDemos(true);
    try {
      const res = await authFetch("/api/charity-fund?clearDemos=1", {
        method: "DELETE",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không dọn được giao dịch Demo");
      }
      if (Array.isArray(data.donations)) setDonations(data.donations);
      if (data.stats) setStats(data.stats);
      toast.success("Đã dọn sạch toàn bộ giao dịch Demo!");
    } catch (err: any) {
      toast.error(err?.message || "Lỗi dọn giao dịch Demo");
    } finally {
      setClearingDemos(false);
    }
  };

  const handleExportCsv = () => {
    const rows = [
      ["STT", "Thời gian", "Số tiền (VNĐ)", "Nguồn", "Mã giao dịch", "Nội dung CK gốc (Nội bộ BLL)", "Ghi chú"],
      ...donations
        .filter((d) => !d.isDemo && d.source !== "demo")
        .map((d, idx) => [
          String(idx + 1),
          new Date(d.createdAt).toLocaleString("vi-VN"),
          String(d.amount),
          d.source === "sepay" ? "SePay Tự động" : "BLL Thủ công",
          d.referenceCode || "",
          (d.rawContent || "").replace(/"/g, '""'),
          (d.note || "").replace(/"/g, '""'),
        ]),
    ];
    const csvContent =
      "\uFEFF" +
      rows.map((r) => r.map((cell) => `"${cell}"`).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `quy-tc4-dong-hanh-cung-son-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Đã xuất bảng sao kê đối soát CSV cho Ban Liên Lạc!");
  };

  const previewZaloMessage = useMemo(() => {
    const amt = Math.max(50000, Number(demoAmount.replace(/[^0-9]/g, "")) || 500000);
    return buildCharityZaloMessage({
      config: {
        ...config,
        deadlineDisplay: formatDeadlineDisplay(config.deadlineDate),
      },
      amount: amt,
      totalAmount: stats.totalAmount + amt,
      donationCount: stats.donationCount + 1,
      isDemo: config.zaloNotifyMode === "bll_demo",
    });
  }, [config, demoAmount, stats.totalAmount, stats.donationCount]);

  const toggleMainGroup = (groupId: string) => {
    setConfig((prev) => {
      const current = prev.zaloMainGroupIds || [];
      const exists = current.includes(groupId);
      const next = exists ? current.filter((id) => id !== groupId) : [...current, groupId];
      return { ...prev, zaloMainGroupIds: next.length > 0 ? next : [groupId] };
    });
  };

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-3xl border border-slate-200 bg-white">
        <Loader2 className="h-7 w-7 animate-spin text-rose-600" />
      </div>
    );
  }

  const bllGroup = zaloGroups.find(
    (g) =>
      g.id === "grp-bll" ||
      (g.verifyCode || "").toUpperCase().includes("BLL") ||
      /ban liên lạc/i.test(g.name)
  );

  return (
    <div className="space-y-5">
      {/* HEADER + KPI CARDS */}
      <div className="rounded-3xl border border-rose-200/80 bg-gradient-to-br from-rose-50/70 via-white to-amber-50/50 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-[11px] font-extrabold text-rose-800 border border-rose-200 mb-2">
              <Heart size={12} className="fill-rose-600 text-rose-600" />
              <span>Quản trị Quỹ Thiện Nguyện TCDN4</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">
              {config.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Hỗ trợ bạn <strong>{config.recipientName} ({config.recipientClass})</strong> • Tự động đối soát TPBank qua SePay &amp; thông báo Zalo <strong>ẩn danh người gửi</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dong-hanh-cung-son"
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 transition-colors shadow-2xs"
            >
              <ExternalLink size={13} />
              <span>Mở Cổng Công Khai</span>
            </Link>
            <button
              type="button"
              onClick={() => void loadAdminFund()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:border-ueh hover:text-ueh transition-colors cursor-pointer"
            >
              <RefreshCw size={13} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-rose-200/70 bg-white p-3.5 sm:p-4 shadow-2xs">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
              Tổng Quỹ Hiện Tại
            </p>
            <p className="mt-1 text-xl sm:text-2xl font-black text-rose-600 tabular-nums">
              {stats.totalAmount.toLocaleString("vi-VN")} <span className="text-xs font-bold">VNĐ</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Cập nhật realtime từ TPBank
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200/70 bg-white p-3.5 sm:p-4 shadow-2xs">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
              Lượt Chung Tay
            </p>
            <p className="mt-1 text-xl sm:text-2xl font-black text-amber-600 tabular-nums">
              {stats.donationCount} <span className="text-xs font-bold">lượt</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {stats.demoCount > 0 ? `+ ${stats.demoCount} giao dịch demo (chưa cộng)` : "100% ẩn danh công khai"}
            </p>
          </div>

          <div className="rounded-2xl border border-blue-200/70 bg-white p-3.5 sm:p-4 shadow-2xs">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
              Ngày Đóng Quỹ
            </p>
            <p className="mt-1 text-xl sm:text-2xl font-black text-ueh tabular-nums">
              {formatDeadlineDisplay(config.deadlineDate)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {stats.isExpired ? "Đã hết hạn nhận quỹ" : `Còn ${stats.daysRemaining} ngày`}
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200/70 bg-white p-3.5 sm:p-4 shadow-2xs">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
              Chế Độ Zalo Bot
            </p>
            <p
              className={`mt-1 text-sm sm:text-base font-black ${
                config.zaloNotifyMode === "main_group"
                  ? "text-emerald-700"
                  : config.zaloNotifyMode === "bll_demo"
                    ? "text-amber-600"
                    : "text-slate-500"
              }`}
            >
              {config.zaloNotifyMode === "main_group"
                ? "🟢 Đẩy Nhóm Chung"
                : config.zaloNotifyMode === "bll_demo"
                  ? "🟡 Demo → Nhóm BLL"
                  : "⚫ Đang tắt"}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {config.zaloNotifyMode === "bll_demo"
                ? "An toàn — chưa bắn nhóm chung"
                : config.zaloNotifyMode === "main_group"
                  ? "Tự động báo ẩn danh nhóm chung"
                  : "Không tự gửi tin Zalo"}
            </p>
          </div>
        </div>

        {/* Sub-tab Navigation */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-rose-100 pt-4">
          {[
            { id: "campaign" as SubTab, label: "Banner & Nội Dung Quỹ", icon: ImageIcon },
            { id: "automation" as SubTab, label: "SePay & Zalo Bot (Test Demo)", icon: Bell },
            {
              id: "ledger" as SubTab,
              label: `Sổ Đối Soát (${donations.length})`,
              icon: FileSpreadsheet,
            },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
                subTab === id
                  ? "bg-rose-600 text-white shadow-sm"
                  : "bg-white text-slate-700 border border-slate-200 hover:border-rose-300 hover:text-rose-700"
              }`}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* =====================================================================
          SUB-TAB 1: BANNER & NỘI DUNG CHIẾN DỊCH
         ===================================================================== */}
      {subTab === "campaign" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Cột trái: Upload ảnh Banner & Trạng thái */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <ImageIcon size={16} className="text-rose-600" /> Ảnh Banner Quỹ Của Sơn
                </h3>
                {config.bannerUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setConfig((prev) => ({ ...prev, bannerUrl: "" }));
                      void handleSaveConfig({ bannerUrl: "" });
                    }}
                    className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    Xóa ảnh
                  </button>
                )}
              </div>

              <div className="relative aspect-[3/2] w-full overflow-hidden rounded-2xl border-2 border-dashed border-rose-200 bg-gradient-to-br from-slate-900 via-[#0E2B42] to-rose-950 flex items-center justify-center">
                {config.bannerUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={config.bannerUrl}
                    alt={config.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="p-6 text-center text-rose-100/90 space-y-2">
                    <Heart size={32} className="mx-auto text-rose-400" />
                    <p className="text-xs font-bold">Chưa tải ảnh banner của Sơn</p>
                    <p className="text-[11px] text-rose-200/70">
                      Tỉ lệ khuyến nghị 3:2 ngang (VD: 1500×1000px). Khi bạn tải ảnh lên sẽ tự động hiển thị trên Hero Website và Cổng Quỹ.
                    </p>
                  </div>
                )}
              </div>

              <input
                ref={bannerInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUploadBanner(file);
                }}
              />

              <button
                type="button"
                disabled={uploadingBanner}
                onClick={() => bannerInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {uploadingBanner ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Upload size={15} />
                )}
                <span>
                  {uploadingBanner
                    ? "Đang tải ảnh gốc lên Cloud..."
                    : config.bannerUrl
                      ? "Thay ảnh Banner mới cho Sơn"
                      : "Tải ảnh Banner của Sơn lên ngay"}
                </span>
              </button>

              {/* Tùy chọn hiển thị trên Website */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <label className="flex items-start gap-2.5 cursor-pointer rounded-xl border border-slate-200/80 p-3 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={config.showOnHome}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, showOnHome: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 rounded accent-rose-600"
                  />
                  <div className="text-xs">
                    <div className="font-bold text-slate-900">
                      Hiển thị mục Quỹ Đồng Hành Cùng Sơn trên Trang chủ
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Hiển thị thành 1 section riêng gọn gàng ngay dưới Hero (giữ nguyên ảnh tập thể lớp ở Hero).
                    </p>
                  </div>
                </label>
              </div>
            </div>

            {/* Trạng thái & Thời hạn */}
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3.5">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Settings size={16} className="text-ueh" /> Trạng Thái &amp; Thời Hạn Đóng Quỹ
              </h3>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "active", label: "Đang mở", tone: "emerald" },
                    { id: "paused", label: "Tạm dừng", tone: "amber" },
                    { id: "closed", label: "Đã đóng", tone: "slate" },
                  ] as { id: CharityFundStatus; label: string; tone: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, status: item.id }))}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
                      config.status === item.id
                        ? item.tone === "emerald"
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : item.tone === "amber"
                            ? "border-amber-500 bg-amber-500 text-white"
                            : "border-slate-700 bg-slate-800 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-white"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Ngày đóng quỹ
                  </label>
                  <input
                    type="date"
                    value={config.deadlineDate}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        deadlineDate: e.target.value,
                        deadlineDisplay: formatDeadlineDisplay(e.target.value),
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900 focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Mục tiêu (0 = Tùy tâm)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000000}
                    value={config.targetAmount}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        targetAmount: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900 focus:border-rose-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Số dư khởi điểm / điều chỉnh đầu kỳ (VNĐ)
                </label>
                <input
                  type="number"
                  min={0}
                  step={100000}
                  value={config.openingBalance}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      openingBalance: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900 focus:border-rose-500 focus:outline-none"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Để 0 nếu bắt đầu cộng hoàn toàn từ các giao dịch mới trên TPBank.
                </p>
              </div>
            </div>
          </div>

          {/* Cột phải: Nội dung & Câu chuyện */}
          <div className="lg:col-span-7 rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Sparkles size={16} className="text-amber-500" /> Nội Dung Banner &amp; Câu Chuyện Kêu Gọi
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Tên Quỹ
                </label>
                <input
                  type="text"
                  value={config.title}
                  onChange={(e) => setConfig((prev) => ({ ...prev, title: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-900 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Tiêu đề lớn trên Banner Hero
                </label>
                <input
                  type="text"
                  value={config.heroHeadline}
                  onChange={(e) => setConfig((prev) => ({ ...prev, heroHeadline: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-900 focus:border-rose-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Vài dòng dẫn ngắn ngay trên Banner Hero
              </label>
              <textarea
                rows={2}
                value={config.heroLead}
                onChange={(e) => setConfig((prev) => ({ ...prev, heroLead: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-800 leading-relaxed focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Câu trích dẫn nổi bật (Thông điệp nghĩa tình TCDN4)
              </label>
              <textarea
                rows={2}
                value={config.calloutQuote}
                onChange={(e) => setConfig((prev) => ({ ...prev, calloutQuote: e.target.value }))}
                className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3.5 py-2 text-xs italic font-medium text-slate-800 leading-relaxed focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Hoàn cảnh chi tiết của bạn Trần Trường Sơn (mỗi đoạn cách nhau 1 dòng trống)
              </label>
              <textarea
                rows={9}
                value={storyText}
                onChange={(e) => setStoryText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs text-slate-800 leading-relaxed focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveConfig()}
                className="inline-flex items-center gap-2 rounded-xl bg-ueh px-6 py-2.5 text-xs font-bold text-white shadow-md hover:bg-ueh-light disabled:opacity-50 cursor-pointer"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>{saving ? "Đang lưu..." : "Lưu Thay Đổi Nội Dung & Banner"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 2: ĐỐI SOÁT SEPAY & THÔNG BÁO ZALO BOT + TEST DEMO
         ===================================================================== */}
      {subTab === "automation" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Cột trái: Cấu hình SePay & Chế độ Zalo */}
          <div className="lg:col-span-7 space-y-5">
            {/* Tài khoản TPBank liên kết */}
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <CreditCard size={16} className="text-emerald-600" /> Tài Khoản Nhận Quỹ (Dùng chung TPBank + SePay)
                </h3>
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                  {bank?.hasSepayKey ? "SePay API Key OK" : "SePay Sẵn sàng"}
                </span>
              </div>

              {bank && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400">Ngân hàng</span>
                    <div className="font-bold text-slate-800 mt-0.5">{bank.bankName}</div>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400">Số tài khoản</span>
                    <div className="font-mono font-black text-ueh mt-0.5">{bank.accountNumber}</div>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400">Chủ tài khoản</span>
                    <div className="font-bold text-slate-800 mt-0.5">{bank.accountName}</div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Cú pháp CK gợi ý cho bạn bè
                  </label>
                  <input
                    type="text"
                    value={config.syntaxHint}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, syntaxHint: e.target.value.toUpperCase() }))
                    }
                    placeholder="UNG HO SON"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs font-bold uppercase text-slate-900 focus:border-ueh focus:outline-none"
                  />
                </div>
                <div className="flex items-end">
                  <label className="flex w-full items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 px-3 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.routeAllIncomingToFund}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          routeAllIncomingToFund: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 accent-emerald-600"
                    />
                    <span className="text-xs font-bold text-emerald-900 leading-tight">
                      Tự động ghi nhận MỌI tiền vào TPBank cho Quỹ Sơn
                    </span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Từ khóa nhận diện (phân tách dấu phẩy)
                  </label>
                  <input
                    type="text"
                    value={matchKeywordsText}
                    onChange={(e) => setMatchKeywordsText(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-[11px] text-slate-800 focus:border-ueh focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Từ khóa loại trừ (VD: mua áo họp lớp)
                  </label>
                  <input
                    type="text"
                    value={excludeKeywordsText}
                    onChange={(e) => setExcludeKeywordsText(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-[11px] text-slate-800 focus:border-ueh focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Cấu hình Chế độ Zalo Bot */}
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Bell size={16} className="text-amber-500" /> Chế Độ Thông Báo Zalo Bot (Ẩn Danh 100%)
                </h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                  <Lock size={10} /> Không lộ tên người gửi
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    {
                      id: "bll_demo" as CharityZaloNotifyMode,
                      title: "🟡 Demo (Chỉ Nhóm BLL)",
                      desc: "Test trước trong Ban Liên Lạc, không bắn ra nhóm chung.",
                    },
                    {
                      id: "main_group" as CharityZaloNotifyMode,
                      title: "🟢 Chính Thức (Nhóm Chung)",
                      desc: "Tự động báo ẩn danh vào Nhóm Chung Toàn Khóa.",
                    },
                    {
                      id: "off" as CharityZaloNotifyMode,
                      title: "⚫ Tắt Báo Zalo",
                      desc: "Chỉ cộng sổ quỹ web, không gửi tin nhắn Zalo.",
                    },
                  ]
                ).map((mode) => {
                  const active = config.zaloNotifyMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({ ...prev, zaloNotifyMode: mode.id }))
                      }
                      className={`rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                        active
                          ? mode.id === "main_group"
                            ? "border-emerald-500 bg-emerald-50/80 ring-2 ring-emerald-500/20"
                            : mode.id === "bll_demo"
                              ? "border-amber-500 bg-amber-50/80 ring-2 ring-amber-500/20"
                              : "border-slate-500 bg-slate-100"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <div className="text-xs font-black text-slate-900">{mode.title}</div>
                      <p className="text-[11px] text-slate-600 mt-1 leading-snug">{mode.desc}</p>
                    </button>
                  );
                })}
              </div>

              {config.zaloNotifyMode === "main_group" && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2">
                  <p className="text-[11px] font-bold uppercase text-emerald-900">
                    Chọn nhóm Zalo nhận tin chính thức:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {zaloGroups.map((grp) => {
                      const checked = (config.zaloMainGroupIds || []).includes(grp.id);
                      return (
                        <button
                          key={grp.id}
                          type="button"
                          onClick={() => toggleMainGroup(grp.id)}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                            checked
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:border-emerald-400"
                          }`}
                        >
                          <span>{grp.name}</span>
                          {!grp.hasChatId && (
                            <span className="text-[10px] opacity-75">(chưa verify)</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <label className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 cursor-pointer">
                <div className="flex items-center gap-2 text-xs">
                  {config.showAmountInZalo ? (
                    <Eye size={15} className="text-ueh" />
                  ) : (
                    <EyeOff size={15} className="text-slate-500" />
                  )}
                  <div>
                    <span className="font-bold text-slate-800">
                      Hiển thị số tiền của từng lần chuyển trong tin Zalo
                    </span>
                    <p className="text-[11px] text-slate-500">
                      Tắt (khuyến nghị) sẽ chỉ thông báo &quot;vừa có thêm 1 khoản đóng góp mới&quot; + Tổng quỹ hiện tại. Tên người gửi luôn ẩn 100%.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.showAmountInZalo}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, showAmountInZalo: e.target.checked }))
                  }
                  className="h-4 w-4 accent-ueh shrink-0"
                />
              </label>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold uppercase text-slate-600">
                    Mẫu tin nhắn Zalo Bot (Hỗ trợ biến: {"{tong_quy}"}, {"{so_luot}"}, {"{ngay_dong}"}, {"{so_tien_dong}"})
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        zaloTemplate: DEFAULT_CHARITY_ZALO_TEMPLATE,
                      }))
                    }
                    className="text-[11px] font-bold text-ueh hover:underline cursor-pointer"
                  >
                    Khôi phục mặc định
                  </button>
                </div>
                <textarea
                  rows={6}
                  value={config.zaloTemplate}
                  onChange={(e) => setConfig((prev) => ({ ...prev, zaloTemplate: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs font-mono text-slate-800 leading-relaxed focus:border-ueh focus:outline-none"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveConfig()}
                  className="inline-flex items-center gap-2 rounded-xl bg-ueh px-6 py-2.5 text-xs font-bold text-white shadow-md hover:bg-ueh-light disabled:opacity-50 cursor-pointer"
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  <span>{saving ? "Đang lưu..." : "Lưu Cấu Hình SePay & Zalo"}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Cột phải: Xem trước & Khu vực Test Demo về Ban Liên Lạc */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50/70 via-white to-orange-50/40 p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                  <FlaskConical size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">
                    Test Demo An Toàn (Chỉ Gửi Nhóm BLL)
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Đích test khóa cứng: <strong>{bllGroup?.name || "Ban Liên Lạc (#TCDN4-BLL)"}</strong>{" "}
                    {bllGroup?.hasChatId ? "✅" : "⚠️ (chưa kết nối Chat ID)"}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Số tiền giả lập để test (VNĐ)
                </label>
                <input
                  type="number"
                  step={50000}
                  value={demoAmount}
                  onChange={(e) => setDemoAmount(e.target.value)}
                  className="w-full rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-900 focus:border-amber-500 focus:outline-none"
                />
              </div>

              {/* Live Preview Box */}
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                  Xem trước tin nhắn Zalo gửi đi:
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 leading-relaxed">
                  {previewZaloMessage}
                </pre>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={testingZalo}
                  onClick={() => void handleTestZaloDemo()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-amber-700 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {testingZalo ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  <span>
                    {testingZalo ? "Đang gửi Demo về BLL..." : "1. Gửi thử tin Zalo về nhóm BLL"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={simulatingSepay}
                  onClick={() => void handleSimulateSepay()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {simulatingSepay ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Zap size={14} className="text-amber-300" />
                  )}
                  <span>
                    {simulatingSepay
                      ? "Đang giả lập luồng..."
                      : "2. Giả lập full SePay → Sổ Demo → Zalo BLL"}
                  </span>
                </button>
              </div>

              {testFeedback && (
                <div
                  className={`rounded-xl border p-3 text-xs font-semibold leading-relaxed ${
                    testFeedback.ok
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-200 bg-rose-50 text-rose-800"
                  }`}
                >
                  {testFeedback.text}
                </div>
              )}

              <p className="text-[11px] text-slate-500 leading-relaxed">
                <strong>Cam kết an toàn:</strong> Hai nút test trên luôn khóa đích gửi là nhóm{" "}
                <strong>Ban Liên Lạc</strong>, tuyệt đối không đẩy ra nhóm chung toàn khóa và không cộng vào tổng quỹ công khai. Khi BLL kiểm tra xong mẫu tin, chỉ cần chuyển chế độ sang{" "}
                <strong>🟢 Chính Thức (Nhóm Chung)</strong> và bấm Lưu!
              </p>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 3: SỔ ĐỐI SOÁT GIAO DỊCH (CHỈ ADMIN XEM CHI TIẾT)
         ===================================================================== */}
      {subTab === "ledger" && (
        <div className="space-y-5">
          {/* Form ghi nhận thủ công */}
          <form
            onSubmit={handleAddManual}
            className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Plus size={16} className="text-emerald-600" /> Ghi Nhận Đóng Góp Thủ Công (Tiền mặt / Ngoài TPBank)
              </h3>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                <ShieldCheck size={13} className="text-emerald-600" /> Công khai vẫn ẩn danh 100%
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Số tiền (VNĐ) *
                </label>
                <input
                  type="number"
                  required
                  min={10000}
                  step={50000}
                  placeholder="VD: 1000000"
                  value={manualAmount}
                  onChange={(e) => setManualAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Nội dung / Người gửi (chỉ BLL thấy)
                </label>
                <input
                  type="text"
                  placeholder="VD: Tiền mặt lớp TC12 gửi"
                  value={manualContent}
                  onChange={(e) => setManualContent(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Ghi chú đối soát
                </label>
                <input
                  type="text"
                  placeholder="VD: Nhận trực tiếp"
                  value={manualNote}
                  onChange={(e) => setManualNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={manualNotifyZalo}
                  onChange={(e) => setManualNotifyZalo(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
                <span>Đồng thời gửi thông báo Zalo Bot ẩn danh cho khoản này</span>
              </label>

              <button
                type="submit"
                disabled={addingManual}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {addingManual ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                <span>Ghi nhận vào Quỹ</span>
              </button>
            </div>
          </form>

          {/* Bảng danh sách giao dịch */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Chi Tiết Sổ Quỹ Nội Bộ Ban Liên Lạc ({donations.length} bản ghi)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Lưu kín trong Private Storage. Ngoài trang công khai chỉ hiển thị &quot;Một tấm lòng TCDN4&quot; + số tiền &amp; tổng quỹ.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {stats.demoCount > 0 && (
                  <button
                    type="button"
                    disabled={clearingDemos}
                    onClick={() => void handleClearDemos()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                  >
                    {clearingDemos ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Trash2 size={13} />
                    )}
                    <span>Dọn {stats.demoCount} giao dịch Demo</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-ueh hover:text-ueh cursor-pointer"
                >
                  <Download size={13} />
                  <span>Xuất CSV Đối Soát</span>
                </button>
              </div>
            </div>

            {donations.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-10 text-center text-xs text-slate-500">
                Chưa có giao dịch đóng góp nào được ghi nhận. Bạn có thể bấm nút <strong>Giả lập SePay Demo</strong> ở tab bên cạnh để kiểm thử toàn bộ luồng trước khi công bố.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 pr-3">Thời gian</th>
                      <th className="py-2.5 px-3">Số tiền</th>
                      <th className="py-2.5 px-3">Nguồn</th>
                      <th className="py-2.5 px-3">Nội dung đối soát (Nội bộ BLL)</th>
                      <th className="py-2.5 pl-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {donations.map((item) => {
                      const isDemo = Boolean(item.isDemo || item.source === "demo");
                      return (
                        <tr
                          key={item.id}
                          className={isDemo ? "bg-amber-50/50" : "hover:bg-slate-50/80"}
                        >
                          <td className="py-3 pr-3 whitespace-nowrap text-slate-600 font-medium">
                            {new Date(item.createdAt).toLocaleString("vi-VN", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap font-black text-emerald-700 tabular-nums">
                            +{item.amount.toLocaleString("vi-VN")} đ
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                isDemo
                                  ? "bg-amber-100 text-amber-800 border border-amber-300"
                                  : item.source === "sepay"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-blue-100 text-blue-800"
                              }`}
                            >
                              {isDemo
                                ? "DEMO (Không cộng)"
                                : item.source === "sepay"
                                  ? "SePay Auto"
                                  : "Thủ công"}
                            </span>
                          </td>
                          <td className="py-3 px-3 max-w-md">
                            {item.rawContent && (
                              <div className="font-mono text-[11px] text-slate-800 break-words">
                                {item.rawContent}
                              </div>
                            )}
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {item.referenceCode ? `Mã GD: ${item.referenceCode}` : ""}
                              {item.referenceCode && item.note ? " • " : ""}
                              {item.note || ""}
                            </div>
                          </td>
                          <td className="py-3 pl-3 text-right">
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => void handleDeleteDonation(item.id)}
                              title="Xóa giao dịch này"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                            >
                              {deletingId === item.id ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <Trash2 size={13} />
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
