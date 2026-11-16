import React, { useState } from "react";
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
import { API_BASE_URL, syncApi, type LiderSyncStatusDTO } from "@/lib/api";

interface LiderSyncSectionProps {
  syncStatus?: LiderSyncStatusDTO;
  onRefreshStatus: () => void;
}

export const LiderSyncSection: React.FC<LiderSyncSectionProps> = ({
  syncStatus,
  onRefreshStatus,
}) => {
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handlePullProducts = async () => {
    setBusy(true);
    setActionMessage(null);
    try {
      const res = await syncApi.pullProducts();
      setActionMessage(
        `Pull complete: ${res.created_products} created, ${res.updated_products} updated.`
      );
      onRefreshStatus();
    } catch (err) {
      setActionMessage(
        "Sync request requires authenticated session & valid Lider_crm env configuration."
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
      setActionMessage(`Pushed stock levels for ${res.pushed_skus} SKUs.`);
      onRefreshStatus();
    } catch (err) {
      setActionMessage(
        "Stock push requires authenticated session & valid Lider_crm env configuration."
      );
    } finally {
      setBusy(false);
    }
  };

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
                  ? "Configured"
                  : "Awaiting Auth / Env"}
              </Badge>
            </div>
            <p className="mt-2 truncate font-mono text-xs text-slate-500">
              {syncStatus?.lider_api_url || "Injected via backend .env"}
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
                ? "Loaded from .env"
                : "Not Verified"}
            </Badge>
            <p className="mt-2 text-xs text-slate-500">
              Never exposed to client bundle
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
                ? "HMAC-SHA256 Active"
                : "Awaiting Secret"}
            </Badge>
            <p className="mt-2 font-mono text-xs text-slate-500">
              {API_BASE_URL}/sync/webhook/
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Bidirectional Synchronization Controls</CardTitle>
          <CardDescription>
            Pull products from Lider_crm or push updated BaseMarket MXIK catalog
            & SKU stock buckets via Celery / HTTPX.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={handlePullProducts} disabled={busy}>
              <CloudDownload className="h-4 w-4" />
              Pull Products from Lider_crm
            </Button>
            <Button
              variant="outline"
              onClick={handlePushStock}
              disabled={busy}
            >
              <CloudUpload className="h-4 w-4" />
              Push Stock Levels to Lider_crm
            </Button>
          </div>

          {actionMessage && (
            <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{actionMessage}</span>
            </div>
          )}

          <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
            <div>
              <p className="text-xs text-slate-500">Total Products</p>
              <p className="text-lg font-bold text-slate-900">
                {syncStatus?.total_products ?? 0}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Synced</p>
              <p className="text-lg font-bold text-emerald-700">
                {syncStatus?.synced_products ?? 0}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Pending</p>
              <p className="text-lg font-bold text-amber-700">
                {syncStatus?.pending_products ?? 0}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Failed</p>
              <p className="text-lg font-bold text-rose-700">
                {syncStatus?.failed_products ?? 0}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
