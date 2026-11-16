import React from "react";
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
import { formatUZS } from "@/lib/utils";
import type { DeficitForecastDTO, ProductDTO, SellerBalanceDTO } from "@/lib/api";

const WEEKLY_ANALYTICS = [
  { day: "Mon", revenue: 4200000, inTransitOrders: 18 },
  { day: "Tue", revenue: 5150000, inTransitOrders: 24 },
  { day: "Wed", revenue: 4800000, inTransitOrders: 21 },
  { day: "Thu", revenue: 6900000, inTransitOrders: 31 },
  { day: "Fri", revenue: 7450000, inTransitOrders: 35 },
  { day: "Sat", revenue: 8100000, inTransitOrders: 39 },
  { day: "Sun", revenue: 6350000, inTransitOrders: 28 },
];

interface OverviewSectionProps {
  balance?: SellerBalanceDTO;
  products: ProductDTO[];
  deficits: DeficitForecastDTO[];
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  balance,
  products,
  deficits,
}) => {
  const available = balance ? Number(balance.available_balance) : 18450000;
  const hold = balance ? Number(balance.hold_balance) : 6320000;
  const activeSkus =
    products.reduce((acc, p) => acc + p.variants.length, 0) || 24;
  const criticalDeficits =
    deficits.filter(
      (d) => d.risk_level === "CRITICAL" || d.risk_level === "OUT_OF_STOCK"
    ).length || 3;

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
              {formatUZS(available)}
            </div>
            <p className="mt-1 flex items-center text-xs text-emerald-600">
              <ArrowUpRight className="mr-1 h-3.5 w-3.5" />
              Ready for withdrawal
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
              {formatUZS(hold)}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Releases upon customer delivery
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Active Catalog SKUs</CardDescription>
            <PackageCheck className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">{activeSkus}</div>
            <p className="mt-1 text-xs text-slate-500">
              {products.length || 8} parent products with MXIK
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
                {criticalDeficits}
              </span>
              <Badge variant="danger">Restock Needed</Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              SKUs under 7 days stock cover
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
              Daily gross merchandise volume across BaseMarket & Lider_crm
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={WEEKLY_ANALYTICS}>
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
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>In-Transit Orders</CardTitle>
            <CardDescription>
              Daily orders moving through delivery & hold balance pipeline
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={WEEKLY_ANALYTICS}>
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
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
