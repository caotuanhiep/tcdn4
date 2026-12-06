"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Coffee,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  CAFE_LIFE_CATEGORIES,
  CAFE_LIFE_INFO,
  CAFE_LIFE_MENU,
  CAFE_LIFE_QUICK_NOTES,
  type CafeCategoryId,
} from "@/lib/cafe-life-menu";
import { authFetch, broadcastDataUpdate } from "@/lib/api";
import { useAlumniData } from "@/components/AlumniDataProvider";
import { useToast } from "@/components/ToastProvider";

interface DrinkOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  memberId?: string;
  memberName?: string;
  initialDrink?: string;
  initialNote?: string;
  /**
   * "save": Lưu trực tiếp qua POST /api/drink-order (dùng cho popup tự động & nút Chọn nước ngoài trang)
   * "pick": Chỉ trả kết quả về form cha qua onSaved (dùng bên trong ProfileModal trước khi bấm lưu đăng ký)
   */
  mode?: "save" | "pick";
  onSaved?: (drinkOrder: string, drinkNote: string) => void;
}

export default function DrinkOrderModal({
  isOpen,
  onClose,
  memberId,
  memberName,
  initialDrink = "",
  initialNote = "",
  mode = "save",
  onSaved,
}: DrinkOrderModalProps) {
  const toast = useToast();
  const { refresh } = useAlumniData();

  const [selectedDrink, setSelectedDrink] = useState(initialDrink);
  const [note, setNote] = useState(initialNote);
  const [activeCategory, setActiveCategory] = useState<"all" | CafeCategoryId>("all");
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedDrink(initialDrink || "");
      setNote(initialNote || "");
      setSearch("");
      setActiveCategory("all");
    }
  }, [isOpen, initialDrink, initialNote]);

  // Đóng nhanh bằng phím Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const filteredMenu = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CAFE_LIFE_MENU.filter((item) => {
      if (activeCategory !== "all" && item.category !== activeCategory) return false;
      if (q) {
        return item.name.toLowerCase().includes(q) || item.priceLabel.toLowerCase().includes(q);
      }
      return true;
    });
  }, [activeCategory, search]);

  const selectedDrinkMeta = useMemo(
    () => CAFE_LIFE_MENU.find((d) => d.name === selectedDrink) || null,
    [selectedDrink]
  );

  const toggleQuickNote = (chip: string) => {
    setNote((prev) => {
      const parts = prev
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const exists = parts.some((p) => p.toLowerCase() === chip.toLowerCase());
      if (exists) {
        return parts.filter((p) => p.toLowerCase() !== chip.toLowerCase()).join(", ");
      }
      return [...parts, chip].join(", ");
    });
  };

  const handleConfirm = async () => {
    const cleanDrink = selectedDrink.trim();
    const cleanNote = note.trim();
    if (!cleanDrink) {
      toast.error("Vui lòng chạm chọn 1 món nước trong menu Cafe LIFE nhé!");
      return;
    }

    if (mode === "pick") {
      onSaved?.(cleanDrink, cleanNote);
      onClose();
      return;
    }

    setSaving(true);
    try {
      const res = await authFetch("/api/drink-order", {
        method: "POST",
        body: JSON.stringify({
          id: memberId,
          drinkOrder: cleanDrink,
          drinkNote: cleanNote,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Không thể lưu món nước lúc này");
      }

      await refresh();
      broadcastDataUpdate("registration");
      onSaved?.(cleanDrink, cleanNote);
      toast.success(`Đã lưu món "${cleanDrink}" tại Cafe LIFE! Hẹn gặp bạn sáng 12/12 nhé ☕`);
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Lỗi lưu món nước Cafe LIFE");
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-900/65 p-3 sm:p-4 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex w-full max-w-2xl max-h-[90vh] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-amber-200/60">
        {/* Header */}
        <div className="relative shrink-0 bg-gradient-to-r from-[#003B5C] via-[#0B4F75] to-[#B45309] px-4 py-4 sm:px-6 sm:py-5 text-white">
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng popup gọi nước"
            className="absolute right-3.5 top-3.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white/90 hover:bg-white/25 transition-colors cursor-pointer"
          >
            <X size={17} />
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/35 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200 mb-2">
            <Coffee size={12} />
            <span>Dành riêng cho thành viên tham gia họp lớp</span>
          </div>

          <h3 className="text-lg sm:text-xl font-black tracking-tight pr-8">
            Gọi Nước Trước — {CAFE_LIFE_INFO.name}
          </h3>
          <p className="mt-1 text-xs text-blue-100/95 leading-relaxed flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="inline-flex items-center gap-1 font-medium">
              <MapPin size={12} className="text-amber-300 shrink-0" />
              {CAFE_LIFE_INFO.location}
            </span>
            <span className="hidden sm:inline opacity-60">•</span>
            <span>
              {memberName ? `Chào ${memberName}, chọn` : "Chọn"} sẵn món nước để sáng 12/12 tới là lấy ly uống ngay!
            </span>
          </p>
        </div>

        {/* Search & Category Tabs */}
        <div className="shrink-0 border-b border-slate-100 bg-slate-50/80 px-4 py-3 sm:px-6 space-y-2.5">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm món nhanh (VD: cà phê sữa, bạc xỉu, trà đào, nước ép cam...)"
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setActiveCategory("all")}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-all cursor-pointer ${
                activeCategory === "all"
                  ? "bg-ueh text-white shadow-2xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
              }`}
            >
              Tất cả ({CAFE_LIFE_MENU.length})
            </button>
            {CAFE_LIFE_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition-all cursor-pointer ${
                  activeCategory === cat.id
                    ? "bg-amber-600 text-white shadow-2xs"
                    : "bg-white text-slate-600 border border-slate-200 hover:bg-amber-50 hover:text-amber-800"
                }`}
              >
                <span>{cat.emoji}</span>
                <span>{cat.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Menu List */}
        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-6 sm:py-4">
          {filteredMenu.length === 0 ? (
            <div className="py-10 text-center text-slate-500">
              <Coffee className="mx-auto h-9 w-9 text-slate-300 mb-2" />
              <p className="text-sm font-bold text-slate-700">Không tìm thấy món phù hợp</p>
              <p className="text-xs text-slate-400 mt-0.5">
                Thử xóa từ khóa hoặc chuyển sang tab &ldquo;Tất cả&rdquo;.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredMenu.map((item) => {
                const isSelected = selectedDrink === item.name;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedDrink(item.name)}
                    className={`group flex items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-amber-500 bg-amber-50/90 ring-2 ring-amber-400/35 shadow-xs"
                        : "border-slate-200/90 bg-white hover:border-amber-300 hover:bg-amber-50/30"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          isSelected
                            ? "border-amber-600 bg-amber-600 text-white"
                            : "border-slate-300 bg-white group-hover:border-amber-400"
                        }`}
                      >
                        {isSelected && <Check size={12} strokeWidth={3} />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-[13px] font-bold text-slate-900 truncate">
                          {item.name}
                        </div>
                        {item.badge && (
                          <span
                            className={`mt-0.5 inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[9.5px] font-bold ${
                              item.badge === "Món mới"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-orange-100 text-orange-700"
                            }`}
                          >
                            {item.badge === "Món mới" && <Sparkles size={9} />}
                            {item.badge}
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                        isSelected
                          ? "bg-amber-600 text-white"
                          : "bg-slate-100 text-slate-600 group-hover:bg-amber-100 group-hover:text-amber-800"
                      }`}
                    >
                      {item.priceLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Sticky Bottom Selection + Note + Actions */}
        <div className="shrink-0 border-t border-slate-200/90 bg-gradient-to-b from-amber-50/50 to-white px-4 py-3.5 sm:px-6 space-y-2.5">
          {/* Quick note chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 mr-0.5">Tùy chọn nhanh:</span>
            {CAFE_LIFE_QUICK_NOTES.map((chip) => {
              const active = note
                .split(",")
                .map((s) => s.trim().toLowerCase())
                .includes(chip.toLowerCase());
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => toggleQuickNote(chip)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition-all cursor-pointer ${
                    active
                      ? "border-amber-600 bg-amber-600 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:border-amber-300 hover:text-amber-800"
                  }`}
                >
                  {active ? "✓ " : "+ "}
                  {chip}
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={160}
            placeholder="Ghi chú thêm (không bắt buộc — VD: ít đá, 50% đường, hoặc ghi thêm món cho người thân đi cùng)..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
          />

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
            <div className="text-xs text-slate-600 truncate">
              {selectedDrink ? (
                <span>
                  Đang chọn:{" "}
                  <strong className="text-amber-800 font-black">
                    {selectedDrink}
                    {selectedDrinkMeta ? ` (${selectedDrinkMeta.priceLabel})` : ""}
                  </strong>
                </span>
              ) : (
                <span className="text-slate-400">Chạm vào 1 món nước ở danh sách trên để chọn</span>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                {initialDrink ? "Đóng" : "Để sau"}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirm()}
                disabled={saving || !selectedDrink}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 px-5 py-2 text-xs font-extrabold text-white shadow-md shadow-amber-600/20 hover:opacity-95 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <>
                    <Coffee size={14} />
                    <span>{mode === "pick" ? "Chọn Món Này" : "Lưu Món Nước Ngay"}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
