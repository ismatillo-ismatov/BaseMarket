import React from "react";
import { AlertCircle, ArrowLeftRight, ClipboardList, Truck } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  DeficitForecastDTO,
  StockInInvoiceDTO,
  StockMovementDTO,
} from "@/lib/api";

interface WarehouseSectionProps {
  invoices: StockInInvoiceDTO[];
  movements: StockMovementDTO[];
  deficits: DeficitForecastDTO[];
  isLoading?: boolean;
}

export const WarehouseSection: React.FC<WarehouseSectionProps> = ({
  invoices,
  movements,
  deficits,
  isLoading = false,
}) => {
  return (
    <div className="space-y-6">
      {/* Kirim Nakladnoy Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-blue-600" />
            Kirim Nakladnoy (Stock-In Invoices)
          </CardTitle>
          <CardDescription>
            BaseMarket omborlariga yuborilgan kirim yuk xatlari
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Yuklanmoqda...
            </p>
          ) : invoices.length === 0 ? (
            <EmptyState
              title="Ma'lumot topilmadi"
              description="Hozircha kirim nakladnoylar mavjud emas."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice #</TableHead>
                  <TableHead>Warehouse Hub</TableHead>
                  <TableHead>Items / Declared Qty</TableHead>
                  <TableHead>Expected Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((inv) => {
                  const totalDeclared = inv.items.reduce(
                    (sum, item) => sum + item.declared_quantity,
                    0
                  );
                  return (
                    <TableRow key={inv.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        {inv.invoice_number}
                      </TableCell>
                      <TableCell>{inv.warehouse_location}</TableCell>
                      <TableCell>
                        {inv.items.length} SKU · {totalDeclared} dona
                      </TableCell>
                      <TableCell>{inv.expected_delivery_date || "-"}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            inv.status === "ACCEPTED"
                              ? "success"
                              : inv.status === "CANCELLED"
                              ? "danger"
                              : "warning"
                          }
                        >
                          {inv.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Stock Movement History Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ArrowLeftRight className="h-5 w-5 text-slate-600" />
            Ombor harakatlari tarixi (Stock Movements)
          </CardTitle>
          <CardDescription>
            SKU qoldiqlaridagi barcha kirim va chiqim o'zgarishlari
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Yuklanmoqda...
            </p>
          ) : movements.length === 0 ? (
            <EmptyState
              title="Ma'lumot topilmadi"
              description="Ombor harakatlari tarixi bo'sh."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>SKU / Mahsulot</TableHead>
                  <TableHead>Harakat turi</TableHead>
                  <TableHead>O'zgarish</TableHead>
                  <TableHead>Oldin / Keyin</TableHead>
                  <TableHead>Hujjat / Izoh</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movements.map((mov) => (
                  <TableRow key={mov.id}>
                    <TableCell>
                      <div className="font-medium text-slate-900">
                        {mov.product_title}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        {mov.sku_code}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {mov.movement_type}
                    </TableCell>
                    <TableCell
                      className={`font-semibold ${
                        mov.quantity_change >= 0
                          ? "text-emerald-700"
                          : "text-rose-700"
                      }`}
                    >
                      {mov.quantity_change >= 0 ? "+" : ""}
                      {mov.quantity_change}
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      {mov.stock_before} → {mov.stock_after}
                    </TableCell>
                    <TableCell className="text-xs text-slate-500">
                      {mov.reference_id || mov.notes || "-"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Deficit Forecast Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-amber-600" />
              Deficit (Out-of-Stock) Forecast
            </CardTitle>
            <CardDescription>
              Kunlik sotuv tezligiga ko'ra 21 kunlik zaxira prognozi
            </CardDescription>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Truck className="h-4 w-4" />
            Sellable = in_stock - reserved
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Yuklanmoqda...
            </p>
          ) : deficits.length === 0 ? (
            <EmptyState
              title="Ma'lumot topilmadi"
              description="Defitsit prognozi bo'yicha yozuvlar mavjud emas."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>SKU / Product</TableHead>
                  <TableHead>Sellable Stock</TableHead>
                  <TableHead>Avg Daily Sales</TableHead>
                  <TableHead>Days Until Stockout</TableHead>
                  <TableHead>Recommended Restock</TableHead>
                  <TableHead>Risk Level</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {deficits.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className="font-medium text-slate-900">
                        {row.product_title}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        {row.sku_code}
                      </div>
                    </TableCell>
                    <TableCell className="font-semibold">
                      {row.sellable_stock} dona
                    </TableCell>
                    <TableCell>{row.average_daily_sales} / kun</TableCell>
                    <TableCell>{row.days_until_stockout} kun</TableCell>
                    <TableCell className="font-medium text-blue-700">
                      {row.recommended_restock_quantity > 0
                        ? `+${row.recommended_restock_quantity} dona`
                        : "Yetarli"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          row.risk_level === "HEALTHY"
                            ? "success"
                            : row.risk_level === "WARNING"
                            ? "warning"
                            : "danger"
                        }
                      >
                        {row.risk_level}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
