import React from "react";
import { AlertCircle, ClipboardList, Truck } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { DeficitForecastDTO, StockInInvoiceDTO } from "@/lib/api";

interface WarehouseSectionProps {
  invoices: StockInInvoiceDTO[];
  deficits: DeficitForecastDTO[];
}

const SAMPLE_INVOICES: StockInInvoiceDTO[] = [
  {
    id: 1,
    invoice_number: "KN-20261116-8A1F",
    status: "ACCEPTED",
    warehouse_location: "Tashkent Main Fulfillment Hub",
    expected_delivery_date: "2026-11-16",
    created_at: "2026-11-15T10:20:00Z",
    items: [
      {
        id: 1,
        sku_code: "BM-P1-MATB-1L-A9F21C",
        product_title: "Thermal Insulated Flask 1L",
        declared_quantity: 150,
        accepted_quantity: 150,
      },
    ],
  },
  {
    id: 2,
    invoice_number: "KN-20261116-3D9C",
    status: "SUBMITTED",
    warehouse_location: "Tashkent Main Fulfillment Hub",
    expected_delivery_date: "2026-11-18",
    created_at: "2026-11-16T08:45:00Z",
    items: [
      {
        id: 2,
        sku_code: "BM-P2-DARK-PRO-C31E02",
        product_title: "Wireless Barcode Scanner 2D",
        declared_quantity: 50,
        accepted_quantity: 0,
      },
    ],
  },
];

const SAMPLE_DEFICITS: DeficitForecastDTO[] = [
  {
    id: 1,
    sku_code: "BM-P2-DARK-PRO-C31E02",
    product_title: "Wireless Barcode Scanner 2D",
    in_stock: 32,
    in_transit: 7,
    reserved: 4,
    sellable_stock: 28,
    average_daily_sales: "5.20",
    days_until_stockout: 5,
    recommended_restock_quantity: 82,
    risk_level: "CRITICAL",
  },
  {
    id: 2,
    sku_code: "BM-P1-MATB-1L-A9F21C",
    product_title: "Thermal Insulated Flask 1L",
    in_stock: 140,
    in_transit: 18,
    reserved: 12,
    sellable_stock: 128,
    average_daily_sales: "4.00",
    days_until_stockout: 32,
    recommended_restock_quantity: 0,
    risk_level: "HEALTHY",
  },
];

export const WarehouseSection: React.FC<WarehouseSectionProps> = ({
  invoices,
  deficits,
}) => {
  const displayInvoices = invoices.length > 0 ? invoices : SAMPLE_INVOICES;
  const displayDeficits = deficits.length > 0 ? deficits : SAMPLE_DEFICITS;

  return (
    <div className="space-y-6">
      {/* Kirim Nakladnoy Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-blue-600" />
              Kirim Nakladnoy (Stock-In Invoices)
            </CardTitle>
            <CardDescription>
              Inbound fulfillment shipments received into BaseMarket warehouses
            </CardDescription>
          </div>
          {invoices.length === 0 && (
            <Badge variant="outline">Preview Data</Badge>
          )}
        </CardHeader>
        <CardContent>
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
              {displayInvoices.map((inv) => {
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
                      {inv.items.length} SKU(s) · {totalDeclared} units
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
              21-day target inventory coverage based on average daily sales
            </CardDescription>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Truck className="h-4 w-4" />
            Sellable = in_stock - reserved
          </div>
        </CardHeader>
        <CardContent>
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
              {displayDeficits.map((row) => (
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
                    {row.sellable_stock} units
                  </TableCell>
                  <TableCell>{row.average_daily_sales} / day</TableCell>
                  <TableCell>{row.days_until_stockout} days</TableCell>
                  <TableCell className="font-medium text-blue-700">
                    {row.recommended_restock_quantity > 0
                      ? `+${row.recommended_restock_quantity} units`
                      : "Sufficient"}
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
        </CardContent>
      </Card>
    </div>
  );
};
