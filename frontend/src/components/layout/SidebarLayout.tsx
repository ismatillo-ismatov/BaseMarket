import React, { useState } from "react";
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  LayoutGrid,
  LogOut,
  Moon,
  MoreHorizontal,
  Package,
  RefreshCw,
  ShieldCheck,
  Store,
  Sun,
  User as UserIcon,
  Wallet,
  Warehouse,
  X,
} from "lucide-react";
import {
  APP_NAME,
  isWarehouseManagerUser,
  type UserProfileDTO,
} from "@/lib/api";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export type SellerSectionKey =
  | "overview"
  | "products"
  | "warehouse"
  | "finance"
  | "lider-sync";

export type WarehouseManagerSectionKey =
  | "warehouse-pending"
  | "warehouse-accepted"
  | "warehouse-movements";

export type DashboardSectionKey =
  | SellerSectionKey
  | WarehouseManagerSectionKey;

interface SidebarLayoutProps {
  activeSection: DashboardSectionKey;
  onSelectSection: (section: DashboardSectionKey) => void;
  user: UserProfileDTO;
  liderConnected: boolean;
  onLogout: () => void;
  children: React.ReactNode;
}

const SELLER_NAV_ITEMS: {
  key: SellerSectionKey;
  label: string;
  mobileLabel: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  mobileIcon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: "overview",
    label: "Asosiy (Overview)",
    mobileLabel: "Asosiy",
    subtitle: "KPIs & top mahsulotlar",
    icon: BarChart3,
    mobileIcon: LayoutGrid,
  },
  {
    key: "finance",
    label: "Mablag'lar (Finance)",
    mobileLabel: "Mablag'lar",
    subtitle: "Balans, yechib olish va tranzaksiyalar",
    icon: Wallet,
    mobileIcon: Wallet,
  },
  {
    key: "products",
    label: "Mahsulotlar (Products & SKUs)",
    mobileLabel: "Mahsulotlar",
    subtitle: "MXIK & offer narx kalkulyatori",
    icon: Package,
    mobileIcon: Store,
  },
  {
    key: "warehouse",
    label: "Kirim va Ombor (Warehouse)",
    mobileLabel: "Kirim",
    subtitle: "Nakladnoy va defitsit prognoz",
    icon: Warehouse,
    mobileIcon: Package,
  },
  {
    key: "lider-sync",
    label: "Lider CRM & Sozlamalar",
    mobileLabel: "Yana",
    subtitle: "API & webhook sinxronizatsiya",
    icon: RefreshCw,
    mobileIcon: MoreHorizontal,
  },
];

const WAREHOUSE_NAV_ITEMS: {
  key: WarehouseManagerSectionKey;
  label: string;
  mobileLabel: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  mobileIcon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: "warehouse-pending",
    label: "Kutilayotgan nakladnoylar",
    mobileLabel: "Kutilayotgan",
    subtitle: "Tasdiqlash va qabul qilish",
    icon: ClipboardList,
    mobileIcon: ClipboardList,
  },
  {
    key: "warehouse-accepted",
    label: "Qabul qilinganlar",
    mobileLabel: "Qabul qilingan",
    subtitle: "Tasdiqlangan yuk xatlari",
    icon: ClipboardCheck,
    mobileIcon: ClipboardCheck,
  },
  {
    key: "warehouse-movements",
    label: "Ombor harakatlari tarixi",
    mobileLabel: "Harakatlar",
    subtitle: "Kirim-chiqim audit jurnali",
    icon: ArrowLeftRight,
    mobileIcon: ArrowLeftRight,
  },
];

export const SidebarLayout: React.FC<SidebarLayoutProps> = ({
  activeSection,
  onSelectSection,
  user,
  liderConnected,
  onLogout,
  children,
}) => {
  const { theme, setTheme, toggleTheme } = useTheme();
  const [mobileProfileOpen, setMobileProfileOpen] = useState(false);

  const isWarehouseManager = isWarehouseManagerUser(user);
  const navItems = isWarehouseManager ? WAREHOUSE_NAV_ITEMS : SELLER_NAV_ITEMS;
  const activeMeta =
    navItems.find((item) => item.key === activeSection) || navItems[0];

  const shopName =
    user.seller_profile?.shop_name ||
    user.store_profile?.store_name ||
    "Ma'lumot topilmadi";
  const fullName =
    [user.first_name, user.last_name].filter(Boolean).join(" ").trim() ||
    user.username;

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-neutral-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-72 flex-col border-r border-slate-200 bg-white dark:border-neutral-800 dark:bg-neutral-900 lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-6 dark:border-neutral-800">
          <div
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-xl text-neutral-950 shadow-sm",
              isWarehouseManager
                ? "bg-emerald-500 text-white"
                : "bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 font-black"
            )}
          >
            <Boxes className="h-5 w-5" />
          </div>
          <div>
            <p className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
              {APP_NAME}
            </p>
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              {isWarehouseManager
                ? "Ombor Qabul Paneli"
                : "B2B Seller & Warehouse"}
            </p>
          </div>
        </div>

        {/* Role / Shop Card */}
        {isWarehouseManager ? (
          <div className="mx-4 mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700 text-white">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-emerald-950">
                  Ombor Qabul Paneli
                </p>
                <p className="truncate text-xs text-emerald-700">
                  Omborchi: {fullName}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="mx-4 mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-neutral-800 dark:bg-neutral-950/60">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-amber-500 text-white">
                <Store className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                  {shopName}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-neutral-400">
                  Sotuvchi: {fullName}
                </p>
              </div>
            </div>
          </div>
        )}

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectSection(item.key)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all",
                  isActive
                    ? isWarehouseManager
                      ? "bg-emerald-50 text-emerald-800 shadow-sm ring-1 ring-emerald-200/80"
                      : "bg-orange-500/10 text-orange-600 shadow-sm ring-1 ring-orange-500/30 dark:bg-orange-500/15 dark:text-orange-400"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-neutral-400 dark:hover:bg-neutral-800/70 dark:hover:text-white"
                )}
              >
                <Icon
                  className={cn(
                    "h-5 w-5 shrink-0",
                    isActive
                      ? isWarehouseManager
                        ? "text-emerald-600"
                        : "text-orange-500"
                      : "text-slate-400 dark:text-neutral-500"
                  )}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{item.label}</p>
                  <p className="truncate text-[11px] text-slate-400 dark:text-neutral-500">
                    {item.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-slate-200 p-4 dark:border-neutral-800">
          {!isWarehouseManager && (
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-neutral-950">
              <span className="text-xs font-medium text-slate-600 dark:text-neutral-400">
                Lider CRM
              </span>
              <Badge variant={liderConnected ? "success" : "warning"}>
                {liderConnected ? "Env Ready" : "Check Env"}
              </Badge>
            </div>
          )}

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-neutral-800 dark:bg-neutral-950">
            <div className="flex min-w-0 items-center gap-2">
              <div
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                  isWarehouseManager
                    ? "bg-emerald-50 text-emerald-600"
                    : "bg-orange-500/15 text-orange-500"
                )}
              >
                <UserIcon className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {fullName}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-neutral-400">
                  @{user.username}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onLogout}
              title="Chiqish (Logout)"
              className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Chiqish
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar (matches Stok Market Seller Mobile header) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-3.5 backdrop-blur dark:border-neutral-800/90 dark:bg-neutral-950/95 lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-neutral-950 shadow-sm">
              <Boxes className="h-4 w-4 stroke-[2.5]" />
            </div>
            <div className="leading-none">
              <p className="text-base font-black tracking-tight text-slate-900 dark:text-white">
                base
              </p>
              <p className="text-[10px] font-semibold tracking-wide text-slate-500 dark:text-neutral-400">
                market
              </p>
            </div>
            <span className="ml-1.5 max-w-[110px] truncate text-xs font-medium text-slate-600 dark:text-neutral-300">
              {activeMeta?.mobileLabel}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Theme pill switcher styled like the mobile header pill */}
            <div className="flex items-center rounded-full border border-slate-200 bg-slate-100 p-0.5 text-[10px] font-bold dark:border-neutral-800 dark:bg-neutral-900">
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={cn(
                  "rounded-full px-2 py-0.5 transition",
                  theme === "dark"
                    ? "bg-neutral-800 text-white shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                )}
              >
                TUN
              </button>
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={cn(
                  "rounded-full px-2 py-0.5 transition",
                  theme === "light"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-neutral-400 hover:text-white"
                )}
              >
                KUN
              </button>
            </div>

            {/* Store / Profile Avatar trigger with chevron */}
            <button
              type="button"
              onClick={() => setMobileProfileOpen(true)}
              aria-label="Profil va do'kon menyusi"
              className="flex items-center gap-1 rounded-full py-0.5 pl-1 pr-1 transition hover:bg-slate-100 dark:hover:bg-neutral-800"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 via-purple-500 to-orange-400 text-white shadow-sm ring-2 ring-amber-400/40">
                <Store className="h-4 w-4" />
              </div>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400 dark:text-neutral-400" />
            </button>
          </div>
        </header>

        {/* Desktop Header */}
        <header className="sticky top-0 z-20 hidden h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-8 backdrop-blur dark:border-neutral-800 dark:bg-neutral-900/90 lg:flex">
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
              {isWarehouseManager
                ? `Ombor Qabul Paneli — ${activeMeta?.label}`
                : activeMeta?.label}
            </h1>
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              {activeMeta?.subtitle}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={toggleTheme}
              title={
                theme === "dark"
                  ? "Light rejimga o'tish"
                  : "Dark rejimga o'tish"
              }
              className="gap-1.5"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  <span>Light rejim</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-slate-600" />
                  <span>Dark rejim</span>
                </>
              )}
            </Button>

            {isWarehouseManager ? (
              <Badge variant="success">
                Omborchi ({user.role || "WAREHOUSE"})
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="text-slate-600 dark:text-neutral-300"
              >
                {shopName}
              </Badge>
            )}
          </div>
        </header>

        {/* Main Page Content (with extra bottom padding on mobile for fixed Bottom Nav) */}
        <main className="flex-1 px-3.5 pb-24 pt-4 sm:px-5 lg:p-8">
          {children}
        </main>
      </div>

      {/* Fixed Mobile Bottom Navigation Bar (matches Stok Market mobile bottom nav) */}
      <nav
        aria-label="Mobil pastki navigatsiya"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md dark:border-neutral-800/90 dark:bg-neutral-950/95 lg:hidden"
      >
        <div
          className={cn(
            "mx-auto grid max-w-md items-center px-1 py-1.5",
            isWarehouseManager ? "grid-cols-4" : "grid-cols-5"
          )}
        >
          {navItems.map((item) => {
            const Icon = item.mobileIcon;
            const isActive = activeSection === item.key;
            const isMoreTab = item.key === "lider-sync";
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectSection(item.key)}
                className={cn(
                  "group relative flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition-colors",
                  isActive
                    ? "text-orange-500"
                    : "text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-neutral-200"
                )}
              >
                <div className="relative">
                  <Icon
                    className={cn(
                      "h-5 w-5 transition-transform",
                      isActive ? "scale-105 stroke-[2.25]" : "stroke-[1.8]"
                    )}
                  />
                  {isMoreTab && (
                    <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-orange-500 ring-2 ring-white dark:ring-neutral-950" />
                  )}
                </div>
                <span
                  className={cn(
                    "max-w-full truncate px-1 text-[11px] leading-none",
                    isActive ? "font-bold text-orange-500" : "font-medium"
                  )}
                >
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}

          {isWarehouseManager && (
            <button
              type="button"
              onClick={() => setMobileProfileOpen(true)}
              className="flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-neutral-200"
            >
              <UserIcon className="h-5 w-5 stroke-[1.8]" />
              <span className="text-[11px] font-medium leading-none">
                Profil
              </span>
            </button>
          )}
        </div>
      </nav>

      {/* Mobile Profile & Store Drawer Sheet */}
      {mobileProfileOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4 lg:hidden">
          <div className="w-full max-w-md rounded-t-3xl border-t border-slate-200 bg-white p-5 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900 sm:rounded-2xl sm:border">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-neutral-800">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-500 via-purple-500 to-orange-400 text-white shadow-md">
                  <Store className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {isWarehouseManager ? "Ombor Qabul Paneli" : shopName}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-neutral-400">
                    {fullName} (@{user.username})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileProfileOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-neutral-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              {!isWarehouseManager && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-neutral-800 dark:bg-neutral-950">
                  <div>
                    <p className="text-xs font-semibold text-slate-800 dark:text-neutral-200">
                      Lider CRM integratsiyasi
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                      Ikki tomonlama sinxronizatsiya
                    </p>
                  </div>
                  <Badge variant={liderConnected ? "success" : "warning"}>
                    {liderConnected ? "Faol (Ready)" : "Sozlanmagan"}
                  </Badge>
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-neutral-800 dark:bg-neutral-950">
                <div>
                  <p className="text-xs font-semibold text-slate-800 dark:text-neutral-200">
                    Interfeys rejimi
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                    {theme === "dark" ? "Tungi (Dark) rejim" : "Kunduzgi (Light) rejim"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                >
                  {theme === "dark" ? (
                    <>
                      <Sun className="h-3.5 w-3.5 text-amber-400" />
                      <span>Light rejim</span>
                    </>
                  ) : (
                    <>
                      <Moon className="h-3.5 w-3.5 text-slate-600" />
                      <span>Dark rejim</span>
                    </>
                  )}
                </button>
              </div>

              {!isWarehouseManager && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectSection("lider-sync");
                    setMobileProfileOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-left text-xs font-semibold text-slate-800 transition hover:bg-slate-50 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-200 dark:hover:bg-neutral-800/70"
                >
                  <span className="flex items-center gap-2">
                    <RefreshCw className="h-4 w-4 text-orange-500" />
                    Lider CRM sinxronizatsiya bo&apos;limi
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setMobileProfileOpen(false);
                  onLogout();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 py-3 text-sm font-bold text-white shadow-lg shadow-rose-600/20 transition hover:bg-rose-500"
              >
                <LogOut className="h-4 w-4" />
                Hisobdan chiqish (Logout)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
