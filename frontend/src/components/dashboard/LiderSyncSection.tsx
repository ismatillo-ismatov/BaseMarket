import React, { useState } from "react";
import axios from "axios";
import {
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  KeyRound,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { API_BASE_URL, syncApi, type LiderSyncStatusDTO } from "@/lib/api";

interface LiderSyncSectionProps {
  syncStatus?: LiderSyncStatusDTO;
  isLoading?: boolean;
  onRefreshStatus: () => void;
}

export const LiderSyncSection: React.FC<LiderSyncSectionProps> = ({
  syncStatus,
  isLoading = false,
  onRefreshStatus,
}) => {
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  if (!isLoading && !syncStatus) {
    return (
      <Card>
        <CardContent className="pt-6">
          <EmptyState
            title="Ma'lumot topilmadi"
            description="Lider CRM sinxronizatsiya holatini API dan olish imkoni bo'lmadi."
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>LIDER_CRM_API_URL</CardDescription>
            <RefreshCw className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Badge
                variant={syncStatus?.api_url_configured ? "success" : "warning"}
              >
                {syncStatus?.api_url_configured
                  ? "Sozlangan"
                  : "Sozlanmagan"}
              </Badge>
            </div>
            <p className="mt-2 truncate font-mono text-xs text-slate-500">
              {syncStatus?.lider_api_url || "Kiritilmagan"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>LIDER_CRM_API_KEY</CardDescription>
            <KeyRound className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <Badge
              variant={syncStatus?.api_key_configured ? "success" : "warning"}
            >
              {syncStatus?.api_key_configured
                ? ".env dan yuklangan"
                : "Topilmadi"}
            </Badge>
            <p className="mt-2 text-xs text-slate-500">
              Faqat backend muhitida saqlanadi
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Webhook HMAC Verification</CardDescription>
            <ShieldCheck className="h-4 w-4 text-slate-700" />
          </CardHeader>
          <CardContent>
            <Badge
              variant={
                syncStatus?.webhook_secret_configured ? "success" : "warning"
              }
            >
              {syncStatus?.webhook_secret_configured
                ? "HMAC-SHA256 Faol"
                : "Kalit sozlanmagan"}
            </Badge>
            <p className="mt-2 font-mono text-xs text-slate-500">
              {API_BASE_URL}/sync/webhook/
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Ikki tomonlama sinxronizatsiya boshqaruvi</CardTitle>
          <CardDescription>
            Lider_crm dan mahsulotlarni tortish yoki BaseMarket MXIK katalogi va
            SKU qoldiqlarini yuborish.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={handlePullProducts} disabled={busy}>
              <CloudDownload className="h-4 w-4" />
              Lider_crm dan mahsulotlarni olish
            </Button>
            <Button
              variant="outline"
              onClick={handlePushStock}
              disabled={busy}
            >
              <CloudUpload className="h-4 w-4" />
              Qoldiqlarni Lider_crm ga yuborish
            </Button>
          </div>

          {actionMessage && (
            <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-800">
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
            <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-slate-500">Jami mahsulotlar</p>
                <p className="text-lg font-bold text-slate-900">
                  {syncStatus?.total_products ?? 0}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Sinxronlangan</p>
                <p className="text-lg font-bold text-emerald-700">
                  {syncStatus?.synced_products ?? 0}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Kutilmoqda</p>
                <p className="text-lg font-bold text-amber-700">
                  {syncStatus?.pending_products ?? 0}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Xatolik</p>
                <p className="text-lg font-bold text-rose-700">
                  {syncStatus?.failed_products ?? 0}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
