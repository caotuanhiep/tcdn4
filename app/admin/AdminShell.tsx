"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  BookOpen,
  Bot,
  CalendarCheck,
  Clapperboard,
  CreditCard,
  Heart,
  HeartHandshake,
  ImageIcon,
  Loader2,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import ImagesPanel from "./ImagesPanel";
import UsersPanel from "./UsersPanel";
import RegistrationsPanel from "./RegistrationsPanel";
import ZaloBotSettings from "./ZaloBotSettings";
import PaymentSettingsPanel from "./PaymentSettingsPanel";
import CommitteePanel from "./CommitteePanel";
import StagePanel from "./StagePanel";
import YearbookPanel from "./YearbookPanel";
import CharityFundPanel from "./CharityFundPanel";

type Tab = "charity" | "zalobot" | "users" | "yearbook" | "images" | "committee" | "reunion15y";
type ReunionSubTab = "stage" | "registrations" | "payment";

const TABS: Array<{
  id: Tab;
  label: string;
  shortLabel: string;
  icon: typeof Bot;
  badge?: string;
  accent?: "rose";
}> = [
  {
    id: "charity",
    label: "Quỹ Đồng Hành Cùng Sơn",
    shortLabel: "Quỹ Cùng Sơn",
    icon: Heart,
    badge: "Đang mở",
    accent: "rose",
  },
  { id: "zalobot", label: "Đấu nối Bot Zalo", shortLabel: "Bot Zalo", icon: Bot },
  { id: "users", label: "Danh bạ cựu sinh viên", shortLabel: "Danh bạ", icon: Users },
  { id: "yearbook", label: "Sổ Kỷ Yếu 15 Năm", shortLabel: "Kỷ yếu 15N", icon: BookOpen },
  { id: "images", label: "Quản lý hình ảnh", shortLabel: "Hình ảnh", icon: ImageIcon },
  { id: "committee", label: "Ban Liên Lạc", shortLabel: "Ban Liên Lạc", icon: HeartHandshake },
  {
    id: "reunion15y",
    label: "Gặp mặt 15 năm",
    shortLabel: "Gặp mặt 15N",
    icon: Archive,
    badge: "Lưu trữ",
  },
];

const REUNION_SUBTABS: Array<{
  id: ReunionSubTab;
  label: string;
  icon: typeof Clapperboard;
}> = [
  { id: "registrations", label: "Đăng ký & Quỹ 15 Năm", icon: CalendarCheck },
  { id: "stage", label: "Sân khấu & Trình chiếu", icon: Clapperboard },
  { id: "payment", label: "Cấu hình Ngân hàng & QR", icon: CreditCard },
];

export default function AdminShell() {
  const { user, loading, isAdmin } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("charity");
  const [visitedTabs, setVisitedTabs] = useState<Set<Tab>>(() => new Set<Tab>(["charity"]));
  const [reunionSubTab, setReunionSubTab] = useState<ReunionSubTab>("registrations");
  const [visitedReunionSubs, setVisitedReunionSubs] = useState<Set<ReunionSubTab>>(
    () => new Set<ReunionSubTab>(["registrations"])
  );

  const handleSelectTab = (nextTab: Tab) => {
    setTab(nextTab);
    setVisitedTabs((prev) => {
      if (prev.has(nextTab)) return prev;
      const next = new Set(prev);
      next.add(nextTab);
      return next;
    });
  };

  const handleSelectReunionSub = (sub: ReunionSubTab) => {
    setReunionSubTab(sub);
    setVisitedReunionSubs((prev) => {
      if (prev.has(sub)) return prev;
      const next = new Set(prev);
      next.add(sub);
      return next;
    });
  };

  useEffect(() => {
    if (!loading && (!user || !isAdmin)) {
      router.replace("/");
    }
  }, [loading, user, isAdmin, router]);

  if (loading || !isAdmin) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-ueh">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-5 px-3.5 sm:px-5 pt-5 pb-24 md:py-8 md:flex-row w-full overflow-x-hidden md:overflow-x-visible">
      {/* Sidebar (Desktop) / Grid Tabs (Mobile) */}
      <aside className="w-full min-w-0 md:w-64 md:shrink-0">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-3.5 sm:p-4 shadow-sm md:sticky md:top-24">
          <div className="flex items-center justify-between pb-3 mb-2.5 border-b border-slate-100">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Trang Quản Trị</p>
              <h2 className="text-base font-black text-ueh">TCDN4 Admin Hub</h2>
            </div>
            <Link
              href="/"
              className="p-1.5 text-slate-400 hover:text-ueh hover:bg-slate-50 rounded-lg transition-colors"
              title="Về trang chủ"
            >
              <ArrowLeft size={16} />
            </Link>
          </div>

          <nav
            aria-label="Menu quản trị"
            className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:flex md:flex-col md:gap-1.5"
          >
            {TABS.map(({ id, label, shortLabel, icon: Icon, badge, accent }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectTab(id)}
                  className={`flex min-w-0 items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-bold transition-all md:w-full cursor-pointer ${
                    active
                      ? accent === "rose"
                        ? "bg-rose-600 text-white shadow-xs"
                        : "bg-ueh text-white shadow-xs"
                      : accent === "rose"
                        ? "text-rose-700 hover:bg-rose-50 bg-rose-50/70 border border-rose-200/80"
                        : badge
                          ? "text-slate-500 hover:bg-slate-100/90 bg-slate-50/90 border border-dashed border-slate-200"
                          : "text-slate-600 hover:bg-slate-50 bg-slate-50/80 md:bg-transparent border border-slate-100 md:border-transparent"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon
                      size={15}
                      className={`shrink-0 ${
                        active
                          ? accent === "rose"
                            ? "text-rose-100 fill-rose-100"
                            : "text-ueh-gold"
                          : accent === "rose"
                            ? "text-rose-500 fill-rose-500"
                            : "text-slate-400"
                      }`}
                    />
                    <span className="truncate md:hidden">{shortLabel}</span>
                    <span className="hidden md:inline truncate">{label}</span>
                  </span>
                  {badge && (
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide ${
                        active
                          ? accent === "rose"
                            ? "bg-white/20 text-white"
                            : "bg-white/20 text-ueh-gold"
                          : accent === "rose"
                            ? "bg-rose-600 text-white"
                            : "bg-slate-200/80 text-slate-600"
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* Main Content */}
      <section className="min-w-0 flex-1">
        {visitedTabs.has("charity") && (
          <div className={tab === "charity" ? "block" : "hidden"}>
            <CharityFundPanel />
          </div>
        )}
        {visitedTabs.has("zalobot") && (
          <div className={tab === "zalobot" ? "block" : "hidden"}>
            <ZaloBotSettings />
          </div>
        )}
        {visitedTabs.has("users") && (
          <div className={tab === "users" ? "block" : "hidden"}>
            <UsersPanel />
          </div>
        )}
        {visitedTabs.has("yearbook") && (
          <div className={tab === "yearbook" ? "block" : "hidden"}>
            <YearbookPanel />
          </div>
        )}
        {visitedTabs.has("images") && (
          <div className={tab === "images" ? "block" : "hidden"}>
            <ImagesPanel />
          </div>
        )}
        {visitedTabs.has("committee") && (
          <div className={tab === "committee" ? "block" : "hidden"}>
            <CommitteePanel />
          </div>
        )}
        {visitedTabs.has("reunion15y") && (
          <div className={tab === "reunion15y" ? "block" : "hidden"}>
            <div className="mb-5 rounded-3xl border border-slate-200 bg-gradient-to-r from-slate-50 via-white to-amber-50/50 p-4 sm:p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
                    <Archive size={11} /> Lưu trữ • Sự kiện 12/12/2026
                  </div>
                  <h1 className="text-lg sm:text-xl font-black text-ueh">
                    Gặp Mặt 15 Năm TCDN4 (Lưu trữ)
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Gồm toàn bộ dữ liệu Đăng ký &amp; Quỹ 15 năm, Sân khấu trình chiếu và Cấu hình Ngân hàng &amp; QR.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {REUNION_SUBTABS.map(({ id, label, icon: SubIcon }) => {
                  const subActive = reunionSubTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleSelectReunionSub(id)}
                      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                        subActive
                          ? "bg-ueh text-white shadow-xs"
                          : "bg-white text-slate-600 border border-slate-200 hover:border-ueh hover:text-ueh"
                      }`}
                    >
                      <SubIcon size={14} className={subActive ? "text-ueh-gold" : "text-slate-400"} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {visitedReunionSubs.has("registrations") && (
              <div className={reunionSubTab === "registrations" ? "block" : "hidden"}>
                <RegistrationsPanel />
              </div>
            )}
            {visitedReunionSubs.has("stage") && (
              <div className={reunionSubTab === "stage" ? "block" : "hidden"}>
                <StagePanel />
              </div>
            )}
            {visitedReunionSubs.has("payment") && (
              <div className={reunionSubTab === "payment" ? "block" : "hidden"}>
                <PaymentSettingsPanel />
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
