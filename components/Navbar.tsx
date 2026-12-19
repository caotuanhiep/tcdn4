"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { 
  Calendar, 
  Heart,
  ImageIcon, 
  LayoutDashboard, 
  LogOut, 
  Menu, 
  MessageSquare, 
  UserCircle2, 
  Users, 
  X,
  HeartHandshake,
  UserCheck
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { getAvatarInitials } from "@/lib/avatar";

interface NavItem {
  href: string;
  label: string;
  icon: any;
  isSubtle?: boolean;
  isCharity?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "#dong-hanh-cung-son", label: "Cùng Sơn", icon: Heart, isCharity: true },
  { href: "#directory", label: "Danh bạ", icon: Users },
  { href: "#event", label: "Kỷ yếu 15N", icon: Calendar },
  { href: "#memories", label: "Kỷ niệm", icon: ImageIcon },
  { href: "#guestbook", label: "Lưu bút", icon: MessageSquare },
  { href: "#committee", label: "Ban liên lạc", icon: HeartHandshake },
];

export default function Navbar() {
  const router = useRouter();
  const { user, profile, loading, isAdmin, openLogin, openProfile, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Register Service Worker
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 15);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const scrollTo = (hash: string) => {
    setMobileOpen(false);
    const id = hash.replace("#", "");
    const elem = document.getElementById(id);
    if (elem) {
      elem.scrollIntoView({ behavior: "smooth" });
    } else {
      router.push(`/${hash}`);
    }
  };

  const name =
    profile?.full_name ??
    (user?.user_metadata?.full_name as string | undefined) ??
    user?.email ??
    "Alumni";
  const avatarUrl = profile?.avatar_url ?? (user?.user_metadata?.avatar_url as string | undefined) ?? null;
  const initial = getAvatarInitials(name);

  return (
    <>
      <nav
        className={`sticky top-0 z-50 transition-all duration-200 ${
          scrolled
            ? "border-b border-orange-200/80 bg-[#FFF8F2]/95 backdrop-blur-md shadow-xs"
            : "border-b border-orange-100/70 bg-[#FFF7F0]/90 backdrop-blur-md"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          
          {/* Logo Brand */}
          <Link href="/" className="group flex items-center gap-2.5 transition-transform hover:opacity-95">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo-header.png"
              alt="TCDN4 Alumni Hub - K33 UEH"
              className="h-9 sm:h-11 w-auto max-w-[180px] sm:max-w-[220px] object-contain transition-transform group-hover:scale-102"
            />
          </Link>

          {/* Desktop Nav Items */}
          <div className="hidden items-center gap-5 md:flex lg:gap-6">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.href}
                onClick={() => scrollTo(item.href)}
                className={`text-xs lg:text-sm font-bold transition-colors cursor-pointer ${
                  item.isCharity
                    ? "inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200/90 px-3 py-1 text-rose-700 hover:bg-rose-100"
                    : item.isSubtle
                      ? "text-slate-400 hover:text-ueh"
                      : "text-slate-700 hover:text-ueh"
                }`}
              >
                {item.isCharity && <Heart size={13} className="fill-rose-500 text-rose-500" />}
                {item.label}
              </button>
            ))}

            <div className="h-4 w-px bg-slate-200 mx-1" />

            {/* User Auth Info or Login Button */}
            {loading ? (
              <div className="h-9 w-9 animate-pulse rounded-full bg-slate-100" />
            ) : user ? (
              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setMenuOpen((o) => !o)}
                  aria-label="Menu tài khoản"
                  className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 p-1 pr-3 hover:border-ueh transition-colors"
                >
                  <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-ueh font-bold text-xs text-white shadow-xs">
                    {avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarUrl}
                        alt={name}
                        className="h-full w-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      initial
                    )}
                  </div>
                  <span className="text-xs font-bold text-slate-800 max-w-[100px] truncate">
                    {name}
                  </span>
                </button>

                {/* Dropdown Menu */}
                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-64 overflow-hidden rounded-2xl border border-slate-100 bg-white py-2 shadow-xl animate-in fade-in zoom-in-95 duration-150">
                    <div className="border-b border-slate-100 px-4 pb-3 pt-1">
                      <p className="truncate text-sm font-bold text-slate-900">{name}</p>
                      <p className="truncate text-xs text-slate-500">{user.email}</p>
                      {profile?.class_name && (
                        <span className="inline-block mt-1 text-[10px] font-bold text-ueh bg-blue-50 px-2 py-0.5 rounded">
                          Lớp {profile.class_name}
                        </span>
                      )}
                    </div>

                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        openProfile();
                      }}
                      className="flex w-full items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      <UserCircle2 size={16} className="text-ueh" /> Điểm danh & Hồ sơ
                    </button>

                    {isAdmin && (
                      <Link
                        href="/admin"
                        onClick={() => setMenuOpen(false)}
                        className="flex w-full items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        <LayoutDashboard size={16} className="text-ueh-orange" /> Quản trị &amp; Sân khấu
                      </Link>
                    )}

                    <div className="my-1 border-t border-slate-100" />

                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        signOut();
                      }}
                      className="flex w-full items-center gap-2.5 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      <LogOut size={16} /> Đăng xuất
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={openLogin}
                className="flex items-center gap-2 rounded-full bg-ueh px-5 py-2 text-xs font-bold text-white shadow-md shadow-blue-900/20 transition-all hover:bg-ueh-light hover:shadow-lg"
              >
                <UserCheck size={16} className="text-ueh-gold" />
                <span>Điểm danh TC4-ers</span>
              </button>
            )}
          </div>

          {/* Mobile Right Controls: Login Icon/Avatar + Hamburger */}
          <div className="flex items-center gap-1.5 md:hidden">
            {/* Icon Login hoặc Avatar trên Mobile Header */}
            {user ? (
              <button
                onClick={() => openProfile()}
                className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-ueh text-white font-bold text-xs shadow-2xs"
              >
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatarUrl} alt={name} className="h-full w-full object-cover" />
                ) : (
                  initial
                )}
              </button>
            ) : (
              <button
                onClick={openLogin}
                title="Điểm danh TC4-ers"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-ueh text-white shadow-2xs"
              >
                <UserCheck size={17} className="text-ueh-gold" />
              </button>
            )}

            <button
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-ueh focus:outline-none"
              onClick={() => setMobileOpen((o) => !o)}
              aria-label="Mở menu"
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileOpen && (
          <div className="border-t border-orange-100 bg-[#FFF9F4] px-4 py-4 shadow-xl md:hidden">
            <div className="flex flex-col gap-1.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.href}
                    onClick={() => scrollTo(item.href)}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold ${
                      item.isCharity
                        ? "bg-rose-50 text-rose-700 border border-rose-200/80"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Icon
                      size={17}
                      className={item.isCharity ? "text-rose-500 fill-rose-500" : "text-ueh"}
                    />
                    <span>{item.isCharity ? "Quỹ TC4 Đồng Hành Cùng Sơn" : item.label}</span>
                  </button>
                );
              })}

              <div className="my-2 border-t border-slate-100" />

              {user ? (
                <>
                  <button
                    onClick={() => {
                      setMobileOpen(false);
                      openProfile();
                    }}
                    className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <UserCircle2 size={17} className="text-ueh" />
                    <span>Hồ sơ cá nhân ({name})</span>
                  </button>

                  {isAdmin && (
                    <Link
                      href="/admin"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <LayoutDashboard size={17} className="text-ueh-orange" />
                      <span>Trang Quản trị &amp; Sân khấu</span>
                    </Link>
                  )}

                  <button
                    onClick={() => {
                      setMobileOpen(false);
                      signOut();
                    }}
                    className="flex items-center gap-3 rounded-xl bg-rose-50 px-3.5 py-2.5 text-left text-sm font-bold text-rose-600"
                  >
                    <LogOut size={17} />
                    <span>Đăng xuất</span>
                  </button>
                </>
              ) : (
                <button
                  onClick={() => {
                    setMobileOpen(false);
                    openLogin();
                  }}
                  className="flex items-center justify-center gap-2 rounded-xl bg-ueh py-3 text-center text-sm font-bold text-white shadow-md shadow-blue-900/20"
                >
                  <UserCheck size={18} className="text-ueh-gold" />
                  <span>Điểm danh TC4-ers</span>
                </button>
              )}
            </div>
          </div>
        )}
      </nav>
    </>
  );
}
