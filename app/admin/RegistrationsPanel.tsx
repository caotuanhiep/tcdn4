"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Coffee,
  Copy,
  Loader2,
  QrCode,
  Receipt,
  Search,
  Shirt,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import { useAlumniData } from "@/components/AlumniDataProvider";
import { authFetch, broadcastDataUpdate } from "@/lib/api";
import { getAvatarInitials } from "@/lib/avatar";
import { DEFAULT_BANK_INFO, fetchBankInfo, getBankInfo, type BankConfig } from "@/lib/bank";
import { formatDrinkDisplay } from "@/lib/cafe-life-menu";
import { isPlannedExpense, type ExpenseItem } from "@/lib/expenses";
import MemberQrModal, { type QrTargetMember } from "@/app/admin/MemberQrModal";
import ExpensesSection from "@/app/admin/ExpensesSection";

function formatShortPaidAmount(
  amount?: number,
  fallback = 1000000,
  isFree = false
): string {
  if (isFree) return "0đ";
  const val = typeof amount === "number" && amount >= 0 ? amount : fallback;
  if (val === 0) return "0đ";
  if (val >= 1000000) {
    const millions = val / 1000000;
    return Number.isInteger(millions)
      ? `${millions} triệu`
      : `${millions.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} triệu`;
  }
  return `${Math.round(val / 1000)}k`;
}

function formatRegistrationDate(val?: string) {
  if (!val) return "—";
  if (val.includes("T")) {
    const d = new Date(val);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
    }
  }
  return val;
}

export default function RegistrationsPanel() {
  const toast = useToast();
  const { registrations: list, profiles, lastUpdated, refresh } = useAlumniData();
  const [bankInfo, setBankInfo] = useState<BankConfig>(DEFAULT_BANK_INFO);
  const [subTab, setSubTab] = useState<"registrations" | "expenses">("registrations");
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [loadingExpenses, setLoadingExpenses] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [qrMember, setQrMember] = useState<QrTargetMember | null>(null);
  const [uploadingAvatarId, setUploadingAvatarId] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const avatarTargetProfileIdRef = useRef<string | null>(null);

  const findProfileForReg = useCallback(
    (item: { id: string; phone?: string }) => {
      const rid = (item.id || "").toLowerCase();
      const rPhone = (item.phone || "").replace(/\D/g, "");
      return (
        profiles.find((p) => {
          if (rid && p.id && p.id.toLowerCase() === rid) return true;
          const pPhone = (p.phone || "").replace(/\D/g, "");
          if (rPhone.length >= 9 && pPhone === rPhone) return true;
          return false;
        }) || null
      );
    },
    [profiles]
  );

  const handleUploadRegAvatar = async (profileId: string, file: File) => {
    setUploadingAvatarId(profileId);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("userId", profileId);
      const res = await authFetch("/api/admin/users/avatar", {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không tải được ảnh đại diện");
      }
      await refresh();
      broadcastDataUpdate("profile");
      toast.success("Đã cập nhật ảnh đại diện thành viên!");
    } catch (err: any) {
      toast.error(err?.message || "Lỗi cập nhật ảnh đại diện");
    } finally {
      setUploadingAvatarId(null);
    }
  };

  const fetchExpenses = useCallback(async () => {
    try {
      const res = await authFetch(`/api/expenses?t=${Date.now()}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success && Array.isArray(data.expenses)) {
        setExpenses(data.expenses);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoadingExpenses(false);
    }
  }, []);

  useEffect(() => {
    setBankInfo(getBankInfo());
    fetchBankInfo().then((cfg) => setBankInfo(cfg)).catch(() => {});
  }, []);

  useEffect(() => {
    void fetchExpenses();
  }, [fetchExpenses, lastUpdated]);

  const toggleStatus = async (id: string) => {
    const target = list.find((x) => x.id === id);
    if (!target || busyId) return;

    const isFreeItem = target.registrationType === "attending_free";
    if (isFreeItem) {
      toast.info(`${target.fullName} đang ở diện Miễn chi phí họp lớp (0đ). Đổi trạng thái tại mục Quản lý Thành viên nếu cần thu phí.`);
      return;
    }

    const nextStatus = target.status === "confirmed" ? "pending" : "confirmed";
    const defaultItemFee =
      target.registrationType === "shirt_only" ? bankInfo.shirtOnlyAmount || 250000 : bankInfo.amount;
    const resolvedPaidAmount =
      nextStatus === "confirmed"
        ? target.paidAmount > 0
          ? target.paidAmount
          : defaultItemFee
        : target.paidAmount;

    setBusyId(id);
    try {
      const res = await authFetch("/api/registrations", {
        method: "PUT",
        body: JSON.stringify({ id, status: nextStatus, paidAmount: resolvedPaidAmount }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không lưu được trạng thái lên máy chủ");
      }
      await refresh();
      broadcastDataUpdate("registration");
      toast.success(
        nextStatus === "confirmed"
          ? `Đã xác nhận thu phí cho ${target.fullName}!`
          : `Đã chuyển ${target.fullName} về trạng thái chờ duyệt.`
      );
    } catch (err: any) {
      toast.error(err?.message || "Lỗi cập nhật trạng thái thanh toán");
    } finally {
      setBusyId(null);
    }
  };

  const removeReg = async (id: string) => {
    const target = list.find((x) => x.id === id);
    if (!window.confirm(`Bạn có chắc chắn muốn xóa lượt đăng ký của "${target?.fullName || id}"?`)) {
      return;
    }

    setBusyId(id);
    try {
      const res = await authFetch(`/api/registrations?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không xóa được lượt đăng ký trên máy chủ");
      }
      await refresh();
      broadcastDataUpdate("registration");
      toast.success("Đã xóa lượt đăng ký và đồng bộ database gốc!");
    } catch (err: any) {
      toast.error(err?.message || "Lỗi xóa lượt đăng ký");
    } finally {
      setBusyId(null);
    }
  };

  const copyShirtSummary = () => {
    const summary: Record<string, number> = {};
    const extraNotes: string[] = [];
    let grandTotal = 0;

    list.forEach((r) => {
      const baseSize = (r.shirtSize || "L (Nam)").trim();
      summary[baseSize] = (summary[baseSize] || 0) + 1;
      grandTotal += 1;
      if (Array.isArray(r.extraShirts) && r.extraShirts.length > 0) {
        const parts: string[] = [];
        r.extraShirts.forEach((ex) => {
          const exSize = String(ex.size || "").trim();
          const qty = Math.max(0, Math.floor(Number(ex.quantity) || 0));
          if (exSize && qty > 0) {
            summary[exSize] = (summary[exSize] || 0) + qty;
            grandTotal += qty;
            parts.push(`${qty} áo ${exSize}${ex.note ? ` (${ex.note})` : ""}`);
          }
        });
        if (parts.length > 0) {
          extraNotes.push(`- ${r.fullName} (${r.className}): 1 áo ${baseSize} + ${parts.join(", ")}`);
        }
      }
    });

    const text = Object.entries(summary)
      .sort((a, b) => b[1] - a[1])
      .map(([size, count]) => `- ${size}: ${count} áo`)
      .join("\n");

    const extraSection =
      extraNotes.length > 0 ? `\n\nGHI CHÚ ĐẶT THÊM THEO NHÓM:\n${extraNotes.join("\n")}` : "";

    navigator.clipboard.writeText(
      `TỔNG HỢP SIZE ÁO TCDN4 15 NĂM (Tổng cộng: ${grandTotal} áo):\n${text}${extraSection}`
    );
    toast.success(`Đã sao chép bảng tổng hợp ${grandTotal} áo để gửi xưởng may!`);
  };

  const attendingMembers = list.filter((r) => r.registrationType !== "shirt_only");
  const drinkOrderedMembers = attendingMembers.filter((r) => Boolean(r.drinkOrder?.trim()));
  const drinkGroupedList = Object.entries(
    drinkOrderedMembers.reduce<Record<string, number>>((acc, r) => {
      const key = r.drinkOrder!.trim();
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {})
  ).sort((a, b) => b[1] - a[1]);

  const copyDrinkSummary = () => {
    if (drinkOrderedMembers.length === 0) {
      toast.info("Chưa có thành viên nào chọn món nước Cafe LIFE.");
      return;
    }
    const groupedText = drinkGroupedList
      .map(([drink, count]) => `- ${drink}: ${count} ly`)
      .join("\n");
    const detailText = drinkOrderedMembers
      .map((r, i) => `${i + 1}. ${r.fullName} (${r.className}): ${formatDrinkDisplay(r.drinkOrder, r.drinkNote)}`)
      .join("\n");
    navigator.clipboard.writeText(
      `ĐƠN ĐẶT NƯỚC QUÁN CAFE LIFE (CƠ SỞ B UEH - SÁNG 12/12)\n` +
        `Tổng cộng: ${drinkOrderedMembers.length} ly\n\n` +
        `1) TỔNG HỢP THEO MÓN:\n${groupedText}\n\n` +
        `2) CHI TIẾT TỪNG THÀNH VIÊN:\n${detailText}`
    );
    toast.success("Đã sao chép đơn đặt nước Cafe LIFE để gửi quán!");
  };

  const filtered = list.filter((item) => {
    if (classFilter !== "all" && item.className !== classFilter) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      return (
        item.fullName.toLowerCase().includes(q) ||
        item.phone.includes(q) ||
        item.address.toLowerCase().includes(q) ||
        (item.drinkOrder || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const freeCount = list.filter((r) => r.registrationType === "attending_free").length;
  const confirmedCount = list.filter((r) => r.status === "confirmed").length;
  const pendingList = list.filter((r) => r.status !== "confirmed");
  const confirmedPaidCount = list.filter(
    (r) => r.status === "confirmed" && r.registrationType !== "attending_free"
  ).length;
  const totalPaid = list
    .filter((r) => r.status === "confirmed")
    .reduce((sum, r) => {
      if (r.registrationType === "attending_free") return sum;
      const fallback =
        r.registrationType === "shirt_only" ? bankInfo.shirtOnlyAmount || 250000 : bankInfo.amount;
      const amt = typeof r.paidAmount === "number" && r.paidAmount >= 0 ? r.paidAmount : fallback;
      return sum + amt;
    }, 0);
  const totalPendingExpected = pendingList.reduce((sum, r) => {
    if (r.registrationType === "attending_free") return sum;
    const fallback =
      r.registrationType === "shirt_only" ? bankInfo.shirtOnlyAmount || 250000 : bankInfo.amount;
    const amt = typeof r.paidAmount === "number" && r.paidAmount > 0 ? r.paidAmount : fallback;
    return sum + amt;
  }, 0);
  const totalGuests = list.reduce(
    (sum, r) => sum + (r.registrationType === "shirt_only" ? 0 : Number(r.guestsCount) || 0),
    0
  );
  const totalShirtsOrdered = list.reduce((sum, r) => {
    const extraQty = Array.isArray(r.extraShirts)
      ? r.extraShirts.reduce((s, x) => s + Math.max(0, Math.floor(Number(x.quantity) || 0)), 0)
      : 0;
    return sum + 1 + extraQty;
  }, 0);
  const paidExpenses = expenses.filter((e) => !isPlannedExpense(e));
  const plannedExpenses = expenses.filter((e) => isPlannedExpense(e));
  const totalSpent = paidExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const totalPlanned = plannedExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const totalAllBudget = totalSpent + totalPlanned;
  const fundBalance = totalPaid - totalSpent;
  const projectedBalance = fundBalance - totalPlanned;
  const projectedWithPending = projectedBalance + totalPendingExpected;

  const cashflowDenominator = Math.max(totalPaid + totalPendingExpected, totalAllBudget, 1);
  const spentPct = Math.min(100, Math.round((totalSpent / cashflowDenominator) * 100));
  const plannedPct = Math.min(100 - spentPct, Math.round((totalPlanned / cashflowDenominator) * 100));
  const collectedPct = Math.min(100, Math.round((totalPaid / cashflowDenominator) * 100));
  const pendingIncomePct = Math.min(
    100 - collectedPct,
    Math.round((totalPendingExpected / cashflowDenominator) * 100)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-ueh">
            Quản lý Đăng ký 15 Năm &amp; Quỹ Họp Lớp
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Theo dõi danh sách tham dự, đối soát thu phí &amp; sổ chi tiêu minh bạch có hóa đơn chứng từ (realtime)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSubTab(subTab === "expenses" ? "registrations" : "expenses")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2 text-xs font-bold text-ueh-orange hover:bg-orange-100 transition-colors cursor-pointer"
          >
            <Receipt size={14} />
            <span>{subTab === "expenses" ? "Xem Danh sách Thu phí" : `Sổ Chi Tiêu (${expenses.length})`}</span>
          </button>
          <button
            onClick={copyDrinkSummary}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer"
          >
            <Coffee size={14} className="text-amber-700" /> Xuất Đơn Cafe LIFE ({drinkOrderedMembers.length})
          </button>
          <button
            onClick={copyShirtSummary}
            className="inline-flex items-center gap-1.5 rounded-xl bg-ueh px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-800 transition-colors cursor-pointer"
          >
            <Shirt size={14} /> Xuất Bảng Size Áo ({totalShirtsOrdered} áo)
          </button>
        </div>
      </div>

      {/* Bảng Điều Khiển Tài Chính Quỹ Họp Lớp Trực Quan (Thu - Thực Chi - Tồn Quỹ - Dự Chi 12/12) */}
      <div className="rounded-3xl border border-blue-100/90 bg-gradient-to-br from-blue-50/70 via-white to-emerald-50/50 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-ueh text-ueh-gold shadow-2xs">
              <Wallet size={14} />
            </span>
            <div>
              <h2 className="text-xs sm:text-sm font-black uppercase tracking-wide text-ueh">
                Bảng Cân Đối Thu — Thực Chi — Dự Chi Quỹ 15 Năm
              </h2>
              <p className="text-[11px] text-slate-500">
                Tổng đăng ký: <strong className="text-slate-800">{list.length}</strong> phiếu (
                <strong className="text-emerald-700">{confirmedCount}</strong> xác nhận •{" "}
                <strong className="text-amber-700">{pendingList.length}</strong> chờ CK) • Tổng đặt áo:{" "}
                <strong className="text-ueh">{totalShirtsOrdered} áo</strong>
                {totalGuests > 0 ? ` • +${totalGuests} người thân` : ""}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 font-bold text-slate-700">
              Tổng dự toán chi: {totalAllBudget.toLocaleString("vi-VN")}đ
            </span>
          </div>
        </div>

        {/* 4 Financial KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {/* 1. Tổng Thu Thực Tế */}
          <div className="rounded-2xl bg-white border border-emerald-100 p-4 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                1. Tổng Thu Thực Tế
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <TrendingUp size={15} />
              </span>
            </div>
            <div className="mt-2">
              <div className="text-xl font-black text-emerald-700 tracking-tight">
                +{totalPaid.toLocaleString("vi-VN")}đ
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {confirmedPaidCount} bạn đã CK{freeCount > 0 ? ` • ${freeCount} miễn phí` : ""}
              </div>
              {totalPendingExpected > 0 && (
                <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-sky-50 border border-sky-200/80 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                  +{totalPendingExpected.toLocaleString("vi-VN")}đ dự thu ({pendingList.length} bạn chờ CK)
                </div>
              )}
            </div>
          </div>

          {/* 2. Đã Chi Thực Tế */}
          <button
            type="button"
            onClick={() => setSubTab("expenses")}
            className="text-left rounded-2xl bg-white border border-rose-100 p-4 shadow-2xs hover:border-rose-300 transition-colors cursor-pointer flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                2. Đã Chi Thực Tế
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                <TrendingDown size={15} />
              </span>
            </div>
            <div className="mt-2">
              <div className="text-xl font-black text-rose-600 tracking-tight">
                -{totalSpent.toLocaleString("vi-VN")}đ
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {paidExpenses.length} khoản đã thanh toán
              </div>
              <div className="mt-1 text-[10px] font-bold text-rose-600">
                Bấm xem sổ chi &amp; bill →
              </div>
            </div>
          </button>

          {/* 3. Tồn Quỹ Hiện Tại (Tiền mặt còn trong TK) */}
          <div className="rounded-2xl bg-ueh text-white p-4 shadow-sm flex flex-col justify-between ring-1 ring-ueh-gold/30">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-blue-200">
                3. Tồn Quỹ Hiện Tại
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 text-ueh-gold">
                <Wallet size={15} />
              </span>
            </div>
            <div className="mt-2">
              <div
                className={`text-xl font-black tracking-tight ${
                  fundBalance < 0 ? "text-rose-300" : "text-ueh-gold"
                }`}
              >
                {fundBalance.toLocaleString("vi-VN")}đ
              </div>
              <div className="text-[11px] text-blue-100/90 mt-1">
                = Tổng thu − Đã chi thực tế
              </div>
              <div className="mt-1 text-[10px] font-semibold text-blue-200/90">
                Tiền mặt đang còn trong tài khoản quỹ
              </div>
            </div>
          </div>

          {/* 4. Dự Chi 12/12 & Dự Kiến Cuối */}
          <button
            type="button"
            onClick={() => setSubTab("expenses")}
            className="text-left rounded-2xl bg-white border border-amber-200/90 p-4 shadow-2xs hover:border-amber-400 transition-colors cursor-pointer flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-amber-800">
                4. Dự Chi 12/12 ({plannedExpenses.length} khoản)
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <ClipboardList size={15} />
              </span>
            </div>
            <div className="mt-2">
              <div className="text-xl font-black text-amber-700 tracking-tight">
                -{totalPlanned.toLocaleString("vi-VN")}đ
              </div>
              <div className="mt-1 text-[11px] font-bold text-slate-700">
                Dự kiến còn:{" "}
                <span className={projectedBalance < 0 ? "text-rose-600" : "text-emerald-700"}>
                  {projectedBalance >= 0 ? "+" : ""}
                  {projectedBalance.toLocaleString("vi-VN")}đ
                </span>
              </div>
              {totalPendingExpected > 0 && (
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Nếu thu đủ chờ CK:{" "}
                  <strong className={projectedWithPending < 0 ? "text-amber-700" : "text-emerald-700"}>
                    {projectedWithPending >= 0 ? "+" : ""}
                    {projectedWithPending.toLocaleString("vi-VN")}đ
                  </strong>
                </div>
              )}
            </div>
          </button>
        </div>

        {/* Visual Dual Progress Bar: Nguồn Thu vs Thực Chi & Dự Chi */}
        <div className="rounded-2xl bg-white/90 border border-slate-200/70 p-3.5 space-y-2.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-slate-700">
                Nguồn thu quỹ ({totalPaid.toLocaleString("vi-VN")}đ đã thu
                {totalPendingExpected > 0 ? ` + ${totalPendingExpected.toLocaleString("vi-VN")}đ chờ CK` : ""})
              </span>
              <span className="font-black text-emerald-700">
                {(totalPaid + totalPendingExpected).toLocaleString("vi-VN")}đ
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
              <div
                style={{ width: `${collectedPct}%` }}
                className="h-full bg-emerald-500 transition-all duration-500"
                title={`Đã thu thực tế: ${totalPaid.toLocaleString("vi-VN")}đ`}
              />
              {pendingIncomePct > 0 && (
                <div
                  style={{ width: `${pendingIncomePct}%` }}
                  className="h-full bg-sky-300 transition-all duration-500"
                  title={`Đang chờ chuyển khoản: ${totalPendingExpected.toLocaleString("vi-VN")}đ`}
                />
              )}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-slate-700">
                Kế hoạch chi ({totalSpent.toLocaleString("vi-VN")}đ đã chi +{" "}
                {totalPlanned.toLocaleString("vi-VN")}đ dự chi 12/12)
              </span>
              <span className="font-black text-rose-600">
                {totalAllBudget.toLocaleString("vi-VN")}đ
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
              <div
                style={{ width: `${spentPct}%` }}
                className="h-full bg-rose-500 transition-all duration-500"
                title={`Đã chi thực tế: ${totalSpent.toLocaleString("vi-VN")}đ`}
              />
              {plannedPct > 0 && (
                <div
                  style={{ width: `${plannedPct}%` }}
                  className="h-full bg-amber-400 transition-all duration-500"
                  title={`Dự chi ngày 12/12: ${totalPlanned.toLocaleString("vi-VN")}đ`}
                />
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px] text-slate-600 pt-0.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Đã thu ({totalPaid.toLocaleString("vi-VN")}đ)
            </span>
            {totalPendingExpected > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-300" /> Chờ CK ({totalPendingExpected.toLocaleString("vi-VN")}đ)
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Đã chi ({totalSpent.toLocaleString("vi-VN")}đ)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Dự chi 12/12 ({totalPlanned.toLocaleString("vi-VN")}đ)
            </span>
          </div>
        </div>
      </div>

      {/* Sub-tabs: Thu phí & Danh sách ĐK | Sổ Chi Tiêu & Dự Chi */}
      <div className="flex rounded-2xl bg-slate-100 p-1.5 gap-1.5">
        <button
          type="button"
          onClick={() => setSubTab("registrations")}
          className={`flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 px-3 text-xs font-bold transition-all cursor-pointer ${
            subTab === "registrations"
              ? "bg-white text-ueh shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Users size={15} />
          <span>Danh sách Đăng ký &amp; Thu phí ({list.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("expenses")}
          className={`flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 px-3 text-xs font-bold transition-all cursor-pointer ${
            subTab === "expenses"
              ? "bg-white text-ueh-orange shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Receipt size={15} />
          <span>
            Sổ Chi Tiêu &amp; Dự Chi ({paidExpenses.length} đã chi • {plannedExpenses.length} dự chi)
          </span>
        </button>
      </div>

      {subTab === "expenses" ? (
        <ExpensesSection
          expenses={expenses}
          loading={loadingExpenses}
          totalIncome={totalPaid}
          totalPendingIncome={totalPendingExpected}
          pendingCount={pendingList.length}
          confirmedPaidCount={confirmedPaidCount}
          freeCount={freeCount}
          onExpensesChange={setExpenses}
        />
      ) : (
        <>
          {/* Tổng hợp đặt nước Quán Cafe LIFE (Cơ sở B) */}
      <div className="rounded-2xl border border-amber-200/90 bg-gradient-to-r from-amber-50/80 via-white to-orange-50/50 p-4 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-600 text-white shadow-2xs">
              <Coffee size={17} />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-black text-amber-950">
                Tổng Hợp Đặt Nước — Quán Cafe LIFE (Cơ sở B)
              </div>
              <div className="text-[11px] text-slate-600">
                Đã chọn món:{" "}
                <strong className="text-amber-800 font-bold">
                  {drinkOrderedMembers.length} / {attendingMembers.length}
                </strong>{" "}
                thành viên tham gia trực tiếp
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={copyDrinkSummary}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition-colors cursor-pointer"
          >
            <Copy size={13} /> Sao chép gửi Cafe LIFE
          </button>
        </div>

        {drinkGroupedList.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {drinkGroupedList.map(([drinkName, count]) => (
              <span
                key={drinkName}
                className="inline-flex items-center gap-1.5 rounded-full bg-white border border-amber-200 px-2.5 py-1 text-[11px] font-bold text-slate-800 shadow-2xs"
              >
                <span>{drinkName}</span>
                <span className="rounded-full bg-amber-100 px-1.5 py-0.2 text-[10px] font-black text-amber-800">
                  ×{count}
                </span>
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-2.5 text-[11px] text-slate-500">
            Chưa có thành viên nào gọi nước. Khi các bạn đăng ký đi họp lớp truy cập website, popup chọn nước Cafe LIFE sẽ tự động hiện lên!
          </p>
        )}
      </div>

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl bg-white p-3 border border-slate-100 shadow-2xs">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
          <input
            type="text"
            placeholder="Tìm theo tên, SĐT, địa chỉ, món nước..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-ueh focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 self-start sm:self-auto">
          <span className="text-[11px] font-bold text-slate-400 uppercase">Lớp:</span>
          {(["all", "TC10", "TC11", "TC12"] as const).map((cls) => (
            <button
              key={cls}
              onClick={() => setClassFilter(cls)}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-all ${
                classFilter === cls
                  ? "bg-ueh text-white shadow-2xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {cls === "all" ? "Tất cả" : cls}
            </button>
          ))}
        </div>
      </div>

      {/* Hidden avatar input for 1-click attendee avatar update */}
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          const pid = avatarTargetProfileIdRef.current;
          if (f && pid) {
            void handleUploadRegAvatar(pid, f);
          }
          e.target.value = "";
        }}
      />

      {/* Registrations Table (Balanced wide layout — full name never wraps awkwardly) */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <table className="w-full min-w-[1080px] text-left text-xs">
          <thead className="bg-slate-50 text-[11px] uppercase font-bold tracking-wide text-slate-500 border-b border-slate-200/70">
            <tr>
              <th className="px-4 py-3.5 whitespace-nowrap min-w-[235px]">Họ và tên</th>
              <th className="px-3 py-3.5 whitespace-nowrap">Lớp</th>
              <th className="px-3 py-3.5 whitespace-nowrap">SĐT</th>
              <th className="px-3 py-3.5 whitespace-nowrap">Size Áo</th>
              <th className="px-3 py-3.5 whitespace-nowrap">Nước Cafe LIFE</th>
              <th className="px-3 py-3.5 whitespace-nowrap">Địa chỉ nhận áo</th>
              <th className="px-3 py-3.5 whitespace-nowrap">Ngày ĐK</th>
              <th className="px-3 py-3.5 text-center whitespace-nowrap">Trạng thái</th>
              <th className="px-4 py-3.5 text-right whitespace-nowrap">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((item) => {
              const matchedProfile = findProfileForReg(item);
              const avatarProfileId = matchedProfile?.id || null;
              const isUploading = Boolean(avatarProfileId && uploadingAvatarId === avatarProfileId);
              return (
              <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                <td className="px-4 py-3 font-bold text-slate-900 whitespace-nowrap min-w-[235px]">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={!avatarProfileId || isUploading}
                      onClick={() => {
                        if (!avatarProfileId) {
                          toast.info("Thành viên này chưa liên kết hồ sơ danh bạ để gắn avatar.");
                          return;
                        }
                        avatarTargetProfileIdRef.current = avatarProfileId;
                        avatarInputRef.current?.click();
                      }}
                      title={
                        avatarProfileId
                          ? "Bấm để cập nhật ảnh đại diện (Avatar)"
                          : "Chưa liên kết hồ sơ danh bạ"
                      }
                      className={`group relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-ueh/10 text-[11px] font-bold text-ueh ring-1 ring-slate-200 ${
                        avatarProfileId ? "cursor-pointer" : "opacity-70 cursor-default"
                      }`}
                    >
                      {isUploading ? (
                        <Loader2 size={14} className="animate-spin text-ueh" />
                      ) : matchedProfile?.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={matchedProfile.avatar_url}
                          alt={item.fullName}
                          className="h-full w-full object-cover object-top"
                        />
                      ) : (
                        getAvatarInitials(item.fullName)
                      )}
                      {avatarProfileId && (
                        <span className="absolute inset-0 flex items-center justify-center bg-slate-950/55 text-white opacity-0 transition group-hover:opacity-100">
                          <Camera size={13} />
                        </span>
                      )}
                    </button>
                    <div className="min-w-0">
                      <div className="whitespace-nowrap font-bold text-slate-900">
                        {item.fullName}
                      </div>
                      {item.registrationType === "attending_free" && (
                        <span className="text-[10px] text-sky-600 block font-semibold whitespace-nowrap">
                          Miễn phí họp lớp (Tỉnh xa • 0đ)
                        </span>
                      )}
                      {item.registrationType === "shirt_only" && (
                        <span className="text-[10px] text-ueh-orange block font-semibold whitespace-nowrap">
                          Chỉ nhận áo kỷ niệm (250k)
                        </span>
                      )}
                      {(item.guestsCount || 0) > 0 && item.registrationType !== "shirt_only" && (
                        <span className="text-[10px] text-emerald-600 block font-semibold whitespace-nowrap">
                          +{item.guestsCount} người thân
                        </span>
                      )}
                      {Array.isArray(item.extraShirts) && item.extraShirts.length > 0 && (
                        <span
                          title={item.note || ""}
                          className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-blue-50 border border-blue-200/80 px-1.5 py-0.5 text-[10px] font-bold text-ueh whitespace-nowrap"
                        >
                          CK 2 lần • Tổng{" "}
                          {1 + item.extraShirts.reduce((s, x) => s + (x.quantity || 0), 0)} áo
                        </span>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-3 py-3 whitespace-nowrap">
                  <span className="rounded bg-blue-50 px-2 py-0.5 font-bold text-ueh border border-blue-100">
                    {item.className}
                  </span>
                </td>
                <td className="px-3 py-3 text-slate-600 font-mono text-[11px] whitespace-nowrap">
                  {item.phone}
                </td>
                <td className="px-3 py-3 font-semibold text-slate-800 whitespace-nowrap">
                  <div className="flex flex-col gap-0.5">
                    <span>{item.shirtSize}</span>
                    {Array.isArray(item.extraShirts) &&
                      item.extraShirts.map((ex, exIdx) => (
                        <span
                          key={`${ex.size}-${exIdx}`}
                          title={ex.note || "Đặt thêm áo cho nhóm bạn"}
                          className="inline-flex w-fit items-center gap-1 rounded-md bg-orange-50 border border-orange-200 px-1.5 py-0.5 text-[10px] font-bold text-ueh-orange"
                        >
                          +{ex.quantity} áo {ex.size}
                        </span>
                      ))}
                  </div>
                </td>
                <td className="px-3 py-3 whitespace-nowrap">
                  {item.registrationType === "shirt_only" ? (
                    <span className="text-[11px] text-slate-300">—</span>
                  ) : item.drinkOrder ? (
                    <div className="max-w-[175px]">
                      <div className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-900 max-w-full">
                        <Coffee size={11} className="text-amber-600 shrink-0" />
                        <span className="truncate">{item.drinkOrder}</span>
                      </div>
                      {item.drinkNote && (
                        <div className="text-[10px] text-slate-500 mt-0.5 truncate" title={item.drinkNote}>
                          Ghi chú: {item.drinkNote}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-[11px] text-slate-400 italic">Chưa chọn</span>
                  )}
                </td>
                <td className="px-3 py-3 text-slate-500 max-w-[180px] truncate" title={item.address}>
                  {item.address}
                </td>
                <td className="px-3 py-3 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                  {formatRegistrationDate(item.createdAt)}
                </td>
                <td className="px-3 py-3 text-center whitespace-nowrap">
                  <button
                    onClick={() => void toggleStatus(item.id)}
                    disabled={busyId === item.id}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-transform active:scale-95 cursor-pointer disabled:opacity-50 ${
                      item.registrationType === "attending_free"
                        ? "bg-sky-50 text-sky-700 border border-sky-200"
                        : item.status === "confirmed"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-amber-50 text-amber-700 border border-amber-200"
                    }`}
                  >
                    {item.registrationType === "attending_free" ? (
                      <>
                        <CheckCircle2 size={12} /> Miễn phí (0đ)
                      </>
                    ) : item.status === "confirmed" ? (
                      <>
                        <CheckCircle2 size={12} /> Đã thu{" "}
                        {formatShortPaidAmount(
                          item.paidAmount,
                          item.registrationType === "shirt_only"
                            ? bankInfo.shirtOnlyAmount || 250000
                            : bankInfo.amount,
                          false
                        )}
                      </>
                    ) : (
                      <>
                        <Clock size={12} /> Chờ duyệt
                      </>
                    )}
                  </button>
                  {item.note && item.paidAmount > (bankInfo.amount || 1000000) && (
                    <div
                      title={item.note}
                      className="mt-1 text-[10px] font-medium text-slate-500 max-w-[165px] mx-auto truncate"
                    >
                      {item.note}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setQrMember({
                          fullName: item.fullName,
                          className: item.className,
                          phone: item.phone,
                          shirtSize: item.shirtSize,
                          guestsCount: item.guestsCount,
                          paidAmount: item.paidAmount,
                          registrationType: item.registrationType,
                        })
                      }
                      title="Lấy mã QR thanh toán gửi thành viên"
                      className="p-1.5 rounded-lg text-ueh hover:bg-blue-50 transition-colors cursor-pointer"
                    >
                      <QrCode size={14} />
                    </button>
                    <button
                      onClick={() => void removeReg(item.id)}
                      disabled={busyId === item.id}
                      title="Xóa phiếu đăng ký"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
        </>
      )}

      <MemberQrModal member={qrMember} onClose={() => setQrMember(null)} />
    </div>
  );
}
