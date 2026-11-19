import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  Plus,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
import {
  catalogApi,
  extractApiErrorMessage,
  warehouseApi,
  type DeficitForecastDTO,
  type ProductDTO,
  type ProductVariantDTO,
  type StockInInvoiceDTO,
  type StockMovementDTO,
} from "@/lib/api";

interface WarehouseSectionProps {
  invoices: StockInInvoiceDTO[];
  movements: StockMovementDTO[];
  deficits: DeficitForecastDTO[];
  products?: ProductDTO[];
  isLoading?: boolean;
  onRefetch?: () => void;
}

interface InvoiceLineInput {
  variantId: string;
  quantity: string;
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const WarehouseSection: React.FC<WarehouseSectionProps> = ({
  invoices,
  movements,
  deficits,
  products: propProducts,
  isLoading = false,
  onRefetch,
}) => {
  const queryClient = useQueryClient();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [warehouseLocation, setWarehouseLocation] = useState(
    "Tashkent Main Fulfillment Hub"
  );
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState<string>(() =>
    getTodayDateString()
  );
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<InvoiceLineInput[]>([
    { variantId: "", quantity: "1" },
  ]);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const { data: fetchedVariants = [], isLoading: variantsLoading } = useQuery({
    queryKey: ["variants"],
    queryFn: catalogApi.listVariants,
    retry: false,
  });

  const { data: fetchedProducts = [] } = useQuery({
    queryKey: ["products"],
    queryFn: catalogApi.listProducts,
    retry: false,
  });

  const availableSkus = useMemo<ProductVariantDTO[]>(() => {
    const map = new Map<number, ProductVariantDTO>();
    for (const v of fetchedVariants) {
      map.set(v.id, v);
    }
    const allProducts =
      propProducts && propProducts.length > 0 ? propProducts : fetchedProducts;
    for (const prod of allProducts) {
      for (const v of prod.variants || []) {
        if (!map.has(v.id)) {
          map.set(v.id, { ...v, product_title: prod.title });
        } else {
          const existing = map.get(v.id)!;
          if (!existing.product_title) {
            map.set(v.id, { ...existing, product_title: prod.title });
          }
        }
      }
    }
    return Array.from(map.values());
  }, [fetchedVariants, propProducts, fetchedProducts]);

  const resetForm = () => {
    setWarehouseLocation("Tashkent Main Fulfillment Hub");
    setExpectedDeliveryDate(getTodayDateString());
    setNotes("");
    setLines([
      {
        variantId: availableSkus[0] ? String(availableSkus[0].id) : "",
        quantity: "1",
      },
    ]);
    setFormError(null);
  };

  const openModal = () => {
    setFormError(null);
    setExpectedDeliveryDate(getTodayDateString());
    setLines([
      {
        variantId: availableSkus[0] ? String(availableSkus[0].id) : "",
        quantity: "1",
      },
    ]);
    setIsModalOpen(true);
  };

  const createInvoiceMutation = useMutation({
    mutationFn: warehouseApi.createInvoice,
    onSuccess: async (created) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["invoices"] }),
        queryClient.invalidateQueries({ queryKey: ["movements"] }),
        queryClient.invalidateQueries({ queryKey: ["deficits"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["variants"] }),
      ]);
      onRefetch?.();
      setSuccessMessage(
        `${created.invoice_number} raqamli kirim nakladnoy muvaffaqiyatli yaratildi.`
      );
      resetForm();
      setIsModalOpen(false);
    },
    onError: (err) => {
      setFormError(
        extractApiErrorMessage(
          err,
          "Kirim nakladnoyni yaratishda xatolik yuz berdi. Ma'lumotlarni tekshiring."
        )
      );
    },
  });

  const handleLineChange = (
    index: number,
    field: keyof InvoiceLineInput,
    value: string
  ) => {
    setLines((prev) =>
      prev.map((line, idx) =>
        idx === index ? { ...line, [field]: value } : line
      )
    );
  };

  const handleAddLine = () => {
    setLines((prev) => [
      ...prev,
      {
        variantId: availableSkus[0] ? String(availableSkus[0].id) : "",
        quantity: "1",
      },
    ]);
  };

  const handleRemoveLine = (index: number) => {
    if (lines.length <= 1) return;
    setLines((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (availableSkus.length === 0) {
      setFormError(
        "Kirim nakladnoy yaratish uchun avval 'Products & SKUs' bo'limida kamida bitta mahsulot va SKU qo'shing."
      );
      return;
    }

    const validItems: {
      variant: number;
      quantity: number;
      declared_quantity: number;
    }[] = [];

    for (const line of lines) {
      const variantNum = Number(line.variantId);
      const qtyNum = Number(line.quantity);
      if (!line.variantId || Number.isNaN(variantNum) || variantNum <= 0) {
        setFormError("Har bir qator uchun mavjud SKU variantini tanlang.");
        return;
      }
      if (!line.quantity || Number.isNaN(qtyNum) || qtyNum <= 0) {
        setFormError("Miqdor (quantity) 1 yoki undan katta butun son bo'lishi shart.");
        return;
      }
      validItems.push({
        variant: variantNum,
        quantity: Math.floor(qtyNum),
        declared_quantity: Math.floor(qtyNum),
      });
    }

    if (validItems.length === 0) {
      setFormError("Kamida bitta SKU va miqdor kiritilishi shart.");
      return;
    }

    createInvoiceMutation.mutate({
      warehouse_location:
        warehouseLocation.trim() || "Tashkent Main Fulfillment Hub",
      expected_delivery_date:
        expectedDeliveryDate.trim() || getTodayDateString(),
      notes: notes.trim(),
      items: validItems,
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Ombor va Kirim Nakladnoylar Boshqaruvi
          </h2>
          <p className="text-xs text-slate-500">
            Mavjud SKU variantlarini tanlab, BaseMarket omboriga yangi kirim
            nakladnoy (Stock-In Invoice) yuboring
          </p>
        </div>
        <Button
          onClick={openModal}
          className="bg-blue-600 text-white hover:bg-blue-500"
        >
          <Plus className="h-4 w-4" />
          + Yangi kirim nakladnoy
        </Button>
      </div>

      {successMessage && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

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
              description="Hozircha kirim nakladnoylar mavjud emas. '+ Yangi kirim nakladnoy' tugmasi orqali yarating."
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
                  const totalAccepted = inv.items.reduce(
                    (sum, item) => sum + item.accepted_quantity,
                    0
                  );
                  return (
                    <TableRow key={inv.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        {inv.invoice_number}
                      </TableCell>
                      <TableCell>{inv.warehouse_location}</TableCell>
                      <TableCell>
                        <div className="font-medium text-slate-900">
                          {inv.items.length} SKU · {totalDeclared} dona
                          {inv.status === "ACCEPTED" && (
                            <span className="ml-1.5 text-xs font-semibold text-emerald-700">
                              (Qabul qilindi: {totalAccepted} dona)
                            </span>
                          )}
                        </div>
                        {inv.items.length > 0 && (
                          <div className="mt-0.5 text-xs text-slate-500">
                            {inv.items
                              .map((item) =>
                                inv.status === "ACCEPTED"
                                  ? `${item.sku_code} (${item.accepted_quantity}/${item.declared_quantity} dona)`
                                  : `${item.sku_code} (${item.declared_quantity} dona)`
                              )
                              .join(", ")}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>{inv.expected_delivery_date || "-"}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              inv.status === "ACCEPTED"
                                ? "success"
                                : inv.status === "CANCELLED" ||
                                  inv.status === "REJECTED"
                                ? "danger"
                                : "warning"
                            }
                          >
                            {inv.status}
                          </Badge>
                          {(inv.status === "DRAFT" ||
                            inv.status === "SUBMITTED") && (
                            <span className="text-[11px] text-slate-500">
                              Omborchi tasdig&apos;i kutilmoqda
                            </span>
                          )}
                        </div>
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

      {/* Dark-Mode Create Stock-In Invoice Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl">
            <div className="mb-5 flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400">
                  <FilePlus2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">
                    Yangi kirim nakladnoy yaratish
                  </h3>
                  <p className="text-xs text-slate-400">
                    Mavjud SKU variantlarini tanlab, omborga kirim miqdorini
                    (quantity) kiriting
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/60 p-3.5 text-xs text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Qabul qiluvchi ombor (Warehouse Hub) *
                  </label>
                  <input
                    type="text"
                    required
                    value={warehouseLocation}
                    onChange={(e) => setWarehouseLocation(e.target.value)}
                    placeholder="Tashkent Main Fulfillment Hub"
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Qabul qilish / Kirim sanasi
                  </label>
                  <input
                    type="date"
                    value={expectedDeliveryDate}
                    onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* SKU Selection & Quantity Lines */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                      Kirim qilinadigan SKU va Miqdorlar *
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Sotuvchining mavjud SKU ro'yxatidan tanlang va miqdorni
                      kiriting
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddLine}
                    disabled={availableSkus.length === 0}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-blue-400 transition hover:bg-slate-700 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Yana SKU qo'shish
                  </button>
                </div>

                {variantsLoading ? (
                  <p className="py-4 text-center text-xs text-slate-400">
                    SKU variantlar yuklanmoqda...
                  </p>
                ) : availableSkus.length === 0 ? (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-950/40 p-3.5 text-xs text-amber-200">
                    Sizda hali hech qanday SKU varianti mavjud emas. Avval
                    &ldquo;Products &amp; SKUs&rdquo; bo&apos;limida yangi
                    mahsulot va SKU yarating.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {lines.map((line, index) => (
                      <div
                        key={index}
                        className="grid gap-3 rounded-xl border border-slate-800/90 bg-slate-900/80 p-3 sm:grid-cols-12"
                      >
                        <div className="sm:col-span-8">
                          <label className="mb-1 block text-[11px] font-medium text-slate-400">
                            SKU varianti *
                          </label>
                          <select
                            required
                            value={line.variantId}
                            onChange={(e) =>
                              handleLineChange(
                                index,
                                "variantId",
                                e.target.value
                              )
                            }
                            className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                          >
                            <option value="">SKU ni tanlang...</option>
                            {availableSkus.map((sku) => (
                              <option key={sku.id} value={sku.id}>
                                {sku.sku_code}
                                {sku.product_title
                                  ? ` — ${sku.product_title}`
                                  : ""}
                                {sku.color || sku.size
                                  ? ` (${sku.color || "-"} / ${sku.size || "-"})`
                                  : ""}
                                {` [Ombor: ${sku.in_stock} dona]`}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-3">
                          <label className="mb-1 block text-[11px] font-medium text-slate-400">
                            Miqdori (quantity) *
                          </label>
                          <input
                            type="number"
                            required
                            min={1}
                            step={1}
                            value={line.quantity}
                            onChange={(e) =>
                              handleLineChange(
                                index,
                                "quantity",
                                e.target.value
                              )
                            }
                            placeholder="10"
                            className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                          />
                        </div>

                        <div className="flex items-end justify-end sm:col-span-1">
                          <button
                            type="button"
                            disabled={lines.length <= 1}
                            onClick={() => handleRemoveLine(index)}
                            title="Qatorni o'chirish"
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-950/50 hover:text-rose-400 disabled:opacity-30"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Qo&apos;shimcha izoh (ixtiyoriy)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Masalan: 1-partiya yetkazib berish"
                  className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="h-10 rounded-xl border border-slate-700 bg-slate-800 px-4 text-sm font-medium text-slate-300 transition hover:bg-slate-700"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  disabled={
                    createInvoiceMutation.isPending ||
                    availableSkus.length === 0
                  }
                  className="h-10 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-500 disabled:opacity-50"
                >
                  {createInvoiceMutation.isPending
                    ? "Saqlanmoqda..."
                    : "Saqlash"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
