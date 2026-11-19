import React from "react";
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  ClipboardCheck,
  ClipboardList,
  LogOut,
  Moon,
  Package,
  RefreshCw,
  ShieldCheck,
  Store,
  Sun,
  User as UserIcon,
  Wallet,
  Warehouse,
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
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: "overview",
    label: "Overview",
    subtitle: "KPIs & order flow",
    icon: BarChart3,
  },
  {
    key: "products",
    label: "Products & SKUs",
    subtitle: "MXIK & offer calculator",
    icon: Package,
  },
  {
    key: "warehouse",
    label: "Warehouse / Invoices",
    subtitle: "Kirim & deficit forecast",
    icon: Warehouse,
  },
  {
    key: "finance",
    label: "Finance",
    subtitle: "Available vs hold payout",
    icon: Wallet,
  },
  {
    key: "lider-sync",
    label: "Lider CRM Sync Status",
    subtitle: "API & webhook bridge",
    icon: RefreshCw,
  },
];

const WAREHOUSE_NAV_ITEMS: {
  key: WarehouseManagerSectionKey;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: "warehouse-pending",
    label: "Kutilayotgan nakladnoylar",
    subtitle: "Tasdiqlash va qabul qilish",
    icon: ClipboardList,
  },
  {
    key: "warehouse-accepted",
    label: "Qabul qilinganlar",
    subtitle: "Tasdiqlangan yuk xatlari",
    icon: ClipboardCheck,
  },
  {
    key: "warehouse-movements",
    label: "Ombor harakatlari tarixi",
    subtitle: "Kirim-chiqim audit jurnali",
    icon: ArrowLeftRight,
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
  const { theme, toggleTheme } = useTheme();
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
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="hidden w-72 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-6">
          <div
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-lg text-white shadow-sm",
              isWarehouseManager ? "bg-emerald-600" : "bg-blue-600"
            )}
          >
            <Boxes className="h-5 w-5" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight text-slate-900">
              {APP_NAME}
            </p>
            <p className="text-xs text-slate-500">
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
          <div className="mx-4 mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
                <Store className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {shopName}
                </p>
                <p className="truncate text-xs text-slate-500">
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
                      : "bg-blue-50 text-blue-700 shadow-sm ring-1 ring-blue-200/70"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                <Icon
                  className={cn(
                    "h-5 w-5 shrink-0",
                    isActive
                      ? isWarehouseManager
                        ? "text-emerald-600"
                        : "text-blue-600"
                      : "text-slate-400"
                  )}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{item.label}</p>
                  <p className="truncate text-[11px] text-slate-400">
                    {item.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-slate-200 p-4">
          {!isWarehouseManager && (
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-xs font-medium text-slate-600">
                Lider CRM
              </span>
              <Badge variant={liderConnected ? "success" : "warning"}>
                {liderConnected ? "Env Ready" : "Check Env"}
              </Badge>
            </div>
          )}

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <div
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                  isWarehouseManager
                    ? "bg-emerald-50 text-emerald-600"
                    : "bg-blue-50 text-blue-600"
                )}
              >
                <UserIcon className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {fullName}
                </p>
                <p className="truncate text-[11px] text-slate-500">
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

      {/* Main Content */}
      <div className="flex flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:px-8">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">
              {isWarehouseManager
                ? `Ombor Qabul Paneli — ${activeMeta?.label}`
                : activeMeta?.label}
            </h1>
            <p className="text-xs text-slate-500">{activeMeta?.subtitle}</p>
          </div>

          {/* Mobile quick tabs */}
          <div className="flex items-center gap-1.5 lg:hidden">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectSection(item.key)}
                  title={item.label}
                  className={cn(
                    "rounded-lg p-2",
                    activeSection === item.key
                      ? "bg-blue-50 text-blue-600"
                      : "text-slate-500 hover:bg-slate-100"
                  )}
                >
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
            <button
              type="button"
              onClick={toggleTheme}
              title={
                theme === "dark"
                  ? "Yorug' (Light) rejimga o'tish"
                  : "Tungi (Dark) rejimga o'tish"
              }
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Chiqish"
              className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>

          <div className="hidden items-center gap-3 lg:flex">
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
              <Badge variant="outline" className="text-slate-600">
                {shopName}
              </Badge>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
};
