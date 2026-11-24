import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Clock,
  Package,
  PackageCheck,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { cn, formatCompactSom, formatSom, formatUZS } from "@/lib/utils";
import type {
  BalanceTransactionDTO,
  DeficitForecastDTO,
  ProductDTO,
  SellerBalanceDTO,
} from "@/lib/api";
import type { SellerSectionKey } from "@/components/layout/SidebarLayout";

interface OverviewSectionProps {
  balance?: SellerBalanceDTO;
  products: ProductDTO[];
  deficits: DeficitForecastDTO[];
  transactions: BalanceTransactionDTO[];
  isLoading?: boolean;
  onNavigate?: (section: SellerSectionKey) => void;
}

type TopProductMetric = "final_price" | "net_payout" | "stock";

function formatShortDate(iso?: string | null): string {
  if (!iso) return "-";
  const d = iso.slice(0, 10);
  const parts = d.split("-");
  if (parts.length === 3) {
    return `${parts[2]}.${parts[1]}.${parts[0]}`;
  }
  return d;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  balance,
  products,
  deficits,
  transactions,
  isLoading = false,
  onNavigate,
}) => {
  const [topMetric, setTopMetric] = useState<TopProductMetric>("final_price");

  const available = balance ? Number(balance.available_balance) : 0;
  const hold = balance ? Number(balance.hold_balance) : 0;
  const activeSkus = products.reduce((acc, p) => acc + p.variants.length, 0);
  const criticalDeficits = deficits.filter(
    (d) => d.risk_level === "CRITICAL" || d.risk_level === "OUT_OF_STOCK"
  ).length;

  // Build real backend activity feed from transactions and critical deficits
  const recentFeed = useMemo(() => {
    const items: {
      id: string;
      date: string;
      tag: string;
      title: string;
      description: string;
      badgeText: string;
      accent: "emerald" | "purple" | "rose";
      targetSection: SellerSectionKey;
    }[] = [];

    for (const def of deficits.slice(0, 2)) {
      if (def.risk_level === "CRITICAL" || def.risk_level === "OUT_OF_STOCK") {
        items.push({
          id: `def-${def.id}`,
          date: `${def.days_until_stockout} kun qoldi`,
          tag: "Muhim",
          title: `Ombor zaxirasi kamaydi: ${def.product_title}`,
          description: `SKU: ${def.sku_code} — Sotuvdagi qoldiq: ${def.sellable_stock} dona. Tavsiya etilgan kirim: +${def.recommended_restock_quantity} dona.`,
          badgeText: `${def.sellable_stock} dona`,
          accent: "rose",
          targetSection: "warehouse",
        });
      }
    }

    for (const tx of transactions.slice(0, 3)) {
      const amountNum = Number(tx.amount) || 0;
      items.push({
        id: `tx-${tx.id}`,
        date: formatShortDate(tx.created_at),
        tag: tx.bucket === "AVAILABLE" ? "Balans" : "Jarayonda",
        title: tx.description || tx.transaction_type,
        description: `Buyurtma / Hujjat: ${
          tx.reference_order_id || "#" + tx.id
        } · Summa: ${amountNum >= 0 ? "+" : ""}${formatSom(amountNum)}`,
        badgeText: tx.bucket === "AVAILABLE" ? "AVAILABLE" : "HOLD",
        accent: amountNum >= 0 ? "emerald" : "purple",
        targetSection: "finance",
      });
    }

    return items.slice(0, 3);
  }, [deficits, transactions]);

  // Top 5 products from real backend catalog
  const topProducts = useMemo(() => {
    if (products.length === 0) return [];
    const enriched = products.map((p) => {
      const totalStock = p.variants.reduce((sum, v) => sum + v.in_stock, 0);
      const metricValue =
        topMetric === "final_price"
          ? Number(p.final_customer_price) || 0
          : topMetric === "net_payout"
          ? Number(p.net_seller_payout) || 0
          : totalStock;
      return {
        product: p,
        totalStock,
        metricValue,
      };
    });

    enriched.sort((a, b) => b.metricValue - a.metricValue);
    return enriched.slice(0, 5);
  }, [products, topMetric]);

  const maxTopMetricValue = useMemo(() => {
    if (topProducts.length === 0) return 1;
    return Math.max(...topProducts.map((item) => item.metricValue), 1);
  }, [topProducts]);

  const chartData = useMemo(() => {
    if (transactions.length === 0) return [];

    const byDate = new Map<
      string,
      { day: string; revenue: number; inTransitOrders: number }
    >();

    for (const tx of transactions) {
      const day = tx.created_at.slice(0, 10);
      const entry = byDate.get(day) ?? { day, revenue: 0, inTransitOrders: 0 };
      const amount = Number(tx.amount) || 0;

      if (tx.bucket === "AVAILABLE" && amount > 0) {
        entry.revenue += amount;
      }
      if (tx.transaction_type === "ORDER_TRANSIT_HOLD") {
        entry.inTransitOrders += 1;
      }
      byDate.set(day, entry);
    }

    return Array.from(byDate.values()).sort((a, b) =>
      a.day.localeCompare(b.day)
    );
  }, [transactions]);

  return (
    <div className="space-y-5">
      {/* Top Feed Card (Stok Market mobile "Yangiliklar / So'nggi e'lonlar" layout with real backend events) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900/90">
        <div className="mb-3.5 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              So&apos;nggi jarayonlar
            </h2>
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              Balans va ombor bo&apos;yicha oxirgi yangilanishlar
            </p>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate("finance")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-orange-500 transition hover:text-orange-400"
            >
              <span>Barchasi</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {isLoading ? (
          <p className="py-6 text-center text-xs text-slate-500 dark:text-neutral-400">
            Yuklanmoqda...
          </p>
        ) : recentFeed.length === 0 ? (
          <EmptyState
            title="Ma'lumot topilmadi"
            description="Hozircha yangi moliyaviy tranzaksiyalar yoki defitsit ogohlantirishlari mavjud emas."
          />
        ) : (
          <div className="space-y-3">
            {recentFeed.map((item) => (
              <div
                key={item.id}
                onClick={() => onNavigate?.(item.targetSection)}
                role={onNavigate ? "button" : undefined}
                tabIndex={onNavigate ? 0 : undefined}
                className={cn(
                  "flex gap-3.5 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3.5 transition dark:border-neutral-800 dark:bg-neutral-950/60",
                  onNavigate &&
                    "cursor-pointer hover:border-orange-500/40 dark:hover:border-orange-500/40"
                )}
              >
                {/* Left visual banner thumbnail matching screenshot 1 */}
                <div
                  className={cn(
                    "flex h-16 w-24 shrink-0 flex-col justify-between rounded-xl p-2 text-white shadow-inner",
                    item.accent === "emerald" &&
                      "bg-gradient-to-br from-indigo-950 via-slate-900 to-emerald-900 ring-1 ring-emerald-500/30",
                    item.accent === "purple" &&
                      "bg-gradient-to-br from-purple-700 via-indigo-700 to-violet-900 ring-1 ring-purple-400/30",
                    item.accent === "rose" &&
                      "bg-gradient-to-br from-rose-900 via-rose-800 to-orange-900 ring-1 ring-rose-400/30"
                  )}
                >
                  <span className="text-[9px] font-semibold uppercase tracking-wider text-white/80">
                    BaseMarket
                  </span>
                  <span className="self-end rounded-md bg-lime-400 px-1.5 py-0.5 text-[10px] font-black text-neutral-950">
                    {item.badgeText}
                  </span>
                </div>

                {/* Right text content */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-slate-400 dark:text-neutral-500">
                      {item.date}
                    </span>
                    <span className="font-semibold text-rose-500">
                      {item.tag}
                    </span>
                  </div>
                  <h3 className="mt-0.5 truncate text-sm font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-neutral-400">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Top Mahsulotlar Card (Matches Screenshot 1 bottom card) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900/90">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Top mahsulotlar
            </h2>
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              {topMetric === "final_price"
                ? "Sotuv narxi bo'yicha eng yaxshi 5 ta"
                : topMetric === "net_payout"
                ? "Sof foyda bo'yicha eng yaxshi 5 ta"
                : "Ombor qoldig'i bo'yicha eng yaxshi 5 ta"}
            </p>
          </div>

          {/* Segmented period/metric pill matching Screenshot 1 ("Bugun | 7 kun | 30 kun" style) */}
          <div className="flex items-center rounded-xl bg-slate-100 p-1 text-xs font-semibold dark:bg-neutral-800">
            <button
              type="button"
              onClick={() => setTopMetric("stock")}
              className={cn(
                "rounded-lg px-2.5 py-1 transition",
                topMetric === "stock"
                  ? "bg-orange-500 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white"
              )}
            >
              Ombor
            </button>
            <button
              type="button"
              onClick={() => setTopMetric("net_payout")}
              className={cn(
                "rounded-lg px-2.5 py-1 transition",
                topMetric === "net_payout"
                  ? "bg-orange-500 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white"
              )}
            >
              Sof tushum
            </button>
            <button
              type="button"
              onClick={() => setTopMetric("final_price")}
              className={cn(
                "rounded-lg px-2.5 py-1 transition",
                topMetric === "final_price"
                  ? "bg-orange-500 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white"
              )}
            >
              Narx
            </button>
          </div>
        </div>

        {isLoading ? (
          <p className="py-6 text-center text-xs text-slate-500 dark:text-neutral-400">
            Yuklanmoqda...
          </p>
        ) : topProducts.length === 0 ? (
          <EmptyState
            title="Ma'lumot topilmadi"
            description="Top mahsulotlarni ko'rsatish uchun bazada mahsulotlar mavjud emas."
          />
        ) : (
          <div className="space-y-3.5">
            {topProducts.map(({ product, totalStock, metricValue }) => {
              const ratio = Math.max(
                0.08,
                Math.min(1, metricValue / maxTopMetricValue)
              );
              const barWidthPx = Math.round(ratio * 44);
              return (
                <div
                  key={product.id}
                  onClick={() => onNavigate?.("products")}
                  role={onNavigate ? "button" : undefined}
                  tabIndex={onNavigate ? 0 : undefined}
                  className="flex items-center justify-between gap-3 rounded-xl py-1 transition hover:bg-slate-50 dark:hover:bg-neutral-800/40"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-600 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                      <Package className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-slate-700 dark:text-neutral-300">
                        {product.title}
                      </p>
                      <p className="truncate text-[10px] text-slate-400 dark:text-neutral-500">
                        MXIK: {product.mxik_code} · Omborda: {totalStock} dona
                      </p>
                    </div>
                  </div>

                  {/* Orange proportional bar + amount matching Screenshot 1 */}
                  <div className="flex shrink-0 items-center gap-2">
                    <div
                      style={{ width: `${barWidthPx}px` }}
                      className="h-4 rounded-sm bg-orange-500 transition-all"
                    />
                    <span className="min-w-[78px] text-right text-xs font-bold text-slate-900 dark:text-white">
                      {topMetric === "stock"
                        ? `${totalStock} dona`
                        : formatCompactSom(metricValue)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* KPI Cards (2x2 on mobile, 4 cols on desktop) */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Card
          onClick={() => onNavigate?.("finance")}
          className={cn(
            "border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90",
            onNavigate && "cursor-pointer transition hover:border-emerald-500/40"
          )}
        >
          <CardHeader className="flex flex-row items-center justify-between p-4 pb-1.5">
            <CardDescription className="text-xs">
              Yechib olish mumkin
            </CardDescription>
            <Wallet className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-lg font-extrabold text-slate-900 dark:text-white sm:text-2xl">
              {isLoading ? "..." : formatSom(available)}
            </div>
            <p className="mt-1 flex items-center text-[11px] text-emerald-600 dark:text-emerald-400">
              <ArrowUpRight className="mr-0.5 h-3 w-3 shrink-0" />
              Available balans
            </p>
          </CardContent>
        </Card>

        <Card
          onClick={() => onNavigate?.("finance")}
          className={cn(
            "border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90",
            onNavigate && "cursor-pointer transition hover:border-amber-500/40"
          )}
        >
          <CardHeader className="flex flex-row items-center justify-between p-4 pb-1.5">
            <CardDescription className="text-xs">
              Jarayonda (Hold)
            </CardDescription>
            <Clock className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-lg font-extrabold text-slate-900 dark:text-white sm:text-2xl">
              {isLoading ? "..." : formatSom(hold)}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-neutral-400">
              Yo&apos;ldagi buyurtmalar
            </p>
          </CardContent>
        </Card>

        <Card
          onClick={() => onNavigate?.("products")}
          className={cn(
            "border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90",
            onNavigate && "cursor-pointer transition hover:border-blue-500/40"
          )}
        >
          <CardHeader className="flex flex-row items-center justify-between p-4 pb-1.5">
            <CardDescription className="text-xs">Aktiv SKUlar</CardDescription>
            <PackageCheck className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-lg font-extrabold text-slate-900 dark:text-white sm:text-2xl">
              {isLoading ? "..." : activeSkus}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-neutral-400">
              {products.length} ta mahsulot
            </p>
          </CardContent>
        </Card>

        <Card
          onClick={() => onNavigate?.("warehouse")}
          className={cn(
            "border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90",
            onNavigate && "cursor-pointer transition hover:border-rose-500/40"
          )}
        >
          <CardHeader className="flex flex-row items-center justify-between p-4 pb-1.5">
            <CardDescription className="text-xs">
              Defitsit ogohlantirish
            </CardDescription>
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-lg font-extrabold text-slate-900 dark:text-white sm:text-2xl">
                {isLoading ? "..." : criticalDeficits}
              </span>
              {criticalDeficits > 0 && (
                <Badge variant="danger" className="text-[10px]">
                  Kirim zarur
                </Badge>
              )}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-neutral-400">
              7 kundan kam qolgan SKU
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-5 lg:grid-cols-7">
        <Card className="border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90 lg:col-span-4">
          <CardHeader className="p-4 sm:p-6">
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="h-4 w-4 text-orange-500" />
              Sotuv tushumi dinamikasi (UZS)
            </CardTitle>
            <CardDescription className="text-xs">
              Tranzaksiyalar asosidagi kunlik tushum dinamikasi
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64 p-4 pt-0 sm:h-72 sm:p-6 sm:pt-0">
            {chartData.length === 0 ? (
              <EmptyState
                title="Ma'lumot topilmadi"
                description="Grafik ko'rsatish uchun bazada tranzaksiyalar mavjud emas."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f97316" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="day" fontSize={11} stroke="#94a3b8" />
                  <YAxis
                    fontSize={11}
                    stroke="#94a3b8"
                    tickFormatter={(v) => `${(v / 1000000).toFixed(1)}M`}
                  />
                  <Tooltip
                    formatter={(value: number) => [formatUZS(value), "Tushum"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#f97316"
                    strokeWidth={2}
                    fill="url(#revFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90 lg:col-span-3">
          <CardHeader className="p-4 sm:p-6">
            <CardTitle className="text-base">
              Yo&apos;ldagi buyurtmalar (In-Transit)
            </CardTitle>
            <CardDescription className="text-xs">
              Yo&apos;ldagi buyurtmalar bo&apos;yicha kunlik hold tranzaksiyalari
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64 p-4 pt-0 sm:h-72 sm:p-6 sm:pt-0">
            {chartData.length === 0 ? (
              <EmptyState
                title="Ma'lumot topilmadi"
                description="Yo'ldagi buyurtmalar bo'yicha ma'lumot mavjud emas."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="day" fontSize={11} stroke="#94a3b8" />
                  <YAxis fontSize={11} stroke="#94a3b8" />
                  <Tooltip />
                  <Bar
                    dataKey="inTransitOrders"
                    name="In-Transit Orders"
                    fill="#f97316"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
