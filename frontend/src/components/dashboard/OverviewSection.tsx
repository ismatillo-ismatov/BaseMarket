import React, { useMemo } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  PackageCheck,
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
import { formatUZS } from "@/lib/utils";
import type {
  BalanceTransactionDTO,
  DeficitForecastDTO,
  ProductDTO,
  SellerBalanceDTO,
} from "@/lib/api";

interface OverviewSectionProps {
  balance?: SellerBalanceDTO;
  products: ProductDTO[];
  deficits: DeficitForecastDTO[];
  transactions: BalanceTransactionDTO[];
  isLoading?: boolean;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  balance,
  products,
  deficits,
  transactions,
  isLoading = false,
}) => {
  const available = balance ? Number(balance.available_balance) : 0;
  const hold = balance ? Number(balance.hold_balance) : 0;
  const activeSkus = products.reduce((acc, p) => acc + p.variants.length, 0);
  const criticalDeficits = deficits.filter(
    (d) => d.risk_level === "CRITICAL" || d.risk_level === "OUT_OF_STOCK"
  ).length;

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
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Available Balance</CardDescription>
            <Wallet className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">
              {isLoading ? "..." : formatUZS(available)}
            </div>
            <p className="mt-1 flex items-center text-xs text-emerald-600">
              <ArrowUpRight className="mr-1 h-3.5 w-3.5" />
              Yechib olish uchun tayyor
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Hold Balance (In Transit)</CardDescription>
            <Clock className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">
              {isLoading ? "..." : formatUZS(hold)}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Yetkazib berilgandan keyin ochiladi
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Active Catalog SKUs</CardDescription>
            <PackageCheck className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">
              {isLoading ? "..." : activeSkus}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {products.length} ta mahsulot (MXIK bilan)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Deficit Warnings</CardDescription>
            <AlertTriangle className="h-4 w-4 text-rose-600" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold text-slate-900">
                {isLoading ? "..." : criticalDeficits}
              </span>
              {criticalDeficits > 0 && (
                <Badge variant="danger">Restock Needed</Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              7 kundan kam qolgan SKUlar
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-7">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Seller Revenue Trend (UZS)</CardTitle>
            <CardDescription>
              Tranzaksiyalar asosidagi kunlik tushum dinamikasi
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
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
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="day" fontSize={12} stroke="#64748b" />
                  <YAxis
                    fontSize={12}
                    stroke="#64748b"
                    tickFormatter={(v) => `${(v / 1000000).toFixed(1)}M`}
                  />
                  <Tooltip
                    formatter={(value: number) => [formatUZS(value), "Revenue"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#2563eb"
                    strokeWidth={2}
                    fill="url(#revFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>In-Transit Orders</CardTitle>
            <CardDescription>
              Yo'ldagi buyurtmalar bo'yicha kunlik hold tranzaksiyalari
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {chartData.length === 0 ? (
              <EmptyState
                title="Ma'lumot topilmadi"
                description="Yo'ldagi buyurtmalar bo'yicha ma'lumot mavjud emas."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="day" fontSize={12} stroke="#64748b" />
                  <YAxis fontSize={12} stroke="#64748b" />
                  <Tooltip />
                  <Bar
                    dataKey="inTransitOrders"
                    name="In-Transit Orders"
                    fill="#0f172a"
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
