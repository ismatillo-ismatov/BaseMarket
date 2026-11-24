import React, { useState } from "react";
import axios from "axios";
import {
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  KeyRound,
  LogOut,
  Moon,
  RefreshCw,
  ShieldCheck,
  Store,
  Sun,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { useTheme } from "@/lib/theme";
import {
  API_BASE_URL,
  syncApi,
  type LiderSyncStatusDTO,
  type UserProfileDTO,
} from "@/lib/api";

interface LiderSyncSectionProps {
  syncStatus?: LiderSyncStatusDTO;
  user?: UserProfileDTO;
  isLoading?: boolean;
  onRefreshStatus: () => void;
  onLogout?: () => void;
}

export const LiderSyncSection: React.FC<LiderSyncSectionProps> = ({
  syncStatus,
  user,
  isLoading = false,
  onRefreshStatus,
  onLogout,
}) => {
  const { theme, toggleTheme } = useTheme();
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const shopName =
    user?.seller_profile?.shop_name ||
    user?.store_profile?.store_name ||
    "Ma'lumot topilmadi";
  const fullName =
    [user?.first_name, user?.last_name].filter(Boolean).join(" ").trim() ||
    user?.username ||
    "Sotuvchi";

  const extractError = (err: unknown, fallback: string): string => {
    if (axios.isAxiosError(err)) {
      const detail = err.response?.data?.detail;
      if (typeof detail === "string" && detail.trim()) return detail;
    }
    return fallback;
  };

  const handlePullProducts = async () => {
    setBusy(true);
    setActionMessage(null);
    try {
      const res = await syncApi.pullProducts();
      setActionMessage(
        `Sinxronizatsiya yakunlandi: ${res.created_products} ta yaratildi, ${res.updated_products} ta yangilandi.`
      );
      onRefreshStatus();
    } catch (err) {
      setActionMessage(
        extractError(
          err,
          "Mahsulotlarni tortib olishda xatolik yuz berdi. Backend va Lider_crm sozlamalarini tekshiring."
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePushStock = async () => {
    setBusy(true);
    setActionMessage(null);
    try {
      const res = await syncApi.pushStock();
      setActionMessage(`${res.pushed_skus} ta SKU qoldig'i yuborildi.`);
      onRefreshStatus();
    } catch (err) {
      setActionMessage(
        extractError(
          err,
          "Qoldiqlarni yuborishda xatolik yuz berdi. Backend va Lider_crm sozlamalarini tekshiring."
        )
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Yana &amp; Lider CRM
          </h2>
          <p className="text-xs text-slate-500 dark:text-neutral-400">
            Do&apos;kon sozlamalari va Lider CRM integratsiyasi
          </p>
        </div>
      </div>

      {/* Store & Seller Profile Card (Especially useful on mobile "Yana" tab) */}
      {user && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900/90 sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-500 via-purple-500 to-orange-400 text-white shadow-md">
                <Store className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-base font-bold text-slate-900 dark:text-white">
                  {shopName}
                </h3>
                <p className="truncate text-xs text-slate-500 dark:text-neutral-400">
                  {fullName} (@{user.username})
                  {user.email ? ` · ${user.email}` : ""}
                </p>
                {user.store_profile?.legal_company_name && (
                  <p className="mt-0.5 truncate text-[11px] text-slate-400 dark:text-neutral-500">
                    {user.store_profile.legal_company_name}
                    {user.store_profile.inn_pinfl
                      ? ` · STIR: ${user.store_profile.inn_pinfl}`
                      : ""}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-200 dark:hover:bg-neutral-800 sm:flex-initial"
              >
                {theme === "dark" ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-400" />
                    <span>Kunduzgi rejim</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 text-slate-600" />
                    <span>Tungi rejim</span>
                  </>
                )}
              </button>

              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-rose-500 sm:flex-initial"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Chiqish</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {!isLoading && !syncStatus ? (
        <Card className="border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90">
          <CardContent className="pt-6">
            <EmptyState
              title="Ma'lumot topilmadi"
              description="Lider CRM sinxronizatsiya holatini API dan olish imkoni bo'lmadi."
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-3.5 md:grid-cols-3">
            <Card className="border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90">
              <CardHeader className="flex flex-row items-center justify-between p-4 pb-2">
                <CardDescription className="text-xs">
                  LIDER_CRM_API_URL
                </CardDescription>
                <RefreshCw className="h-4 w-4 text-orange-500" />
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      syncStatus?.api_url_configured ? "success" : "warning"
                    }
                  >
                    {syncStatus?.api_url_configured
                      ? "Sozlangan"
                      : "Sozlanmagan"}
                  </Badge>
                </div>
                <p className="mt-2 truncate font-mono text-xs text-slate-500 dark:text-neutral-400">
                  {syncStatus?.lider_api_url || "Kiritilmagan"}
                </p>
              </CardContent>
            </Card>

            <Card className="border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90">
              <CardHeader className="flex flex-row items-center justify-between p-4 pb-2">
                <CardDescription className="text-xs">
                  LIDER_CRM_API_KEY
                </CardDescription>
                <KeyRound className="h-4 w-4 text-emerald-500" />
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <Badge
                  variant={
                    syncStatus?.api_key_configured ? "success" : "warning"
                  }
                >
                  {syncStatus?.api_key_configured
                    ? ".env dan yuklangan"
                    : "Topilmadi"}
                </Badge>
                <p className="mt-2 text-xs text-slate-500 dark:text-neutral-400">
                  Faqat backend muhitida saqlanadi
                </p>
              </CardContent>
            </Card>

            <Card className="border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90">
              <CardHeader className="flex flex-row items-center justify-between p-4 pb-2">
                <CardDescription className="text-xs">
                  Webhook HMAC Verification
                </CardDescription>
                <ShieldCheck className="h-4 w-4 text-blue-500" />
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <Badge
                  variant={
                    syncStatus?.webhook_secret_configured ? "success" : "warning"
                  }
                >
                  {syncStatus?.webhook_secret_configured
                    ? "HMAC-SHA256 Faol"
                    : "Kalit sozlanmagan"}
                </Badge>
                <p className="mt-2 truncate font-mono text-xs text-slate-500 dark:text-neutral-400">
                  {API_BASE_URL}/sync/webhook/
                </p>
              </CardContent>
            </Card>
          </div>

          <Card className="border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90">
            <CardHeader className="p-4 sm:p-6">
              <CardTitle className="text-base">
                Ikki tomonlama sinxronizatsiya boshqaruvi
              </CardTitle>
              <CardDescription className="text-xs">
                Lider_crm dan mahsulotlarni tortish yoki BaseMarket MXIK
                katalogi va SKU qoldiqlarini yuborish.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  onClick={() => void handlePullProducts()}
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-orange-500/20 transition hover:bg-orange-600 disabled:opacity-50"
                >
                  <CloudDownload className="h-4 w-4" />
                  Lider_crm dan mahsulotlarni olish
                </button>
                <button
                  type="button"
                  onClick={() => void handlePushStock()}
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                >
                  <CloudUpload className="h-4 w-4" />
                  Qoldiqlarni Lider_crm ga yuborish
                </button>
              </div>

              {actionMessage && (
                <div className="flex items-center gap-2 rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-2.5 text-xs text-orange-600 dark:text-orange-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{actionMessage}</span>
                </div>
              )}

              {syncStatus && syncStatus.total_products === 0 ? (
                <EmptyState
                  title="Ma'lumot topilmadi"
                  description="Sinxronizatsiya uchun bazada mahsulotlar mavjud emas."
                />
              ) : (
                <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-neutral-800 dark:bg-neutral-950/60 sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-neutral-400">
                      Jami mahsulotlar
                    </p>
                    <p className="mt-0.5 text-lg font-extrabold text-slate-900 dark:text-white">
                      {syncStatus?.total_products ?? 0}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-neutral-400">
                      Sinxronlangan
                    </p>
                    <p className="mt-0.5 text-lg font-extrabold text-emerald-500">
                      {syncStatus?.synced_products ?? 0}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-neutral-400">
                      Kutilmoqda
                    </p>
                    <p className="mt-0.5 text-lg font-extrabold text-amber-500">
                      {syncStatus?.pending_products ?? 0}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-neutral-400">
                      Xatolik
                    </p>
                    <p className="mt-0.5 text-lg font-extrabold text-rose-500">
                      {syncStatus?.failed_products ?? 0}
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};
