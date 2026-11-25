import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Package,
  PackageCheck,
  RefreshCw,
  Store,
  X,
  XCircle,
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
  extractApiErrorMessage,
  warehouseApi,
  type ProductDTO,
  type StockInInvoiceDTO,
  type StockMovementDTO,
} from "@/lib/api";

export type WarehouseManagerTabKey =
  | "warehouse-pending"
  | "warehouse-accepted"
  | "warehouse-movements";

interface WarehouseManagerSectionProps {
  invoices: StockInInvoiceDTO[];
  movements: StockMovementDTO[];
  products?: ProductDTO[];
  activeTab: WarehouseManagerTabKey;
  onSelectTab?: (tab: WarehouseManagerTabKey) => void;
  isLoading?: boolean;
  onRefetch?: () => void;
}

export const WarehouseManagerSection: React.FC<
  WarehouseManagerSectionProps
> = ({
  invoices,
  movements,
  products = [],
  activeTab,
  onSelectTab,
  isLoading = false,
  onRefetch,
}) => {
  const queryClient = useQueryClient();

  // Map: invoiceId -> { itemId -> acceptedQuantityString }
  const [acceptedQtyMap, setAcceptedQtyMap] = useState<
    Record<number, Record<number, string>>
  >({});
  // Map: invoiceId -> notes
  const [invoiceNotesMap, setInvoiceNotesMap] = useState<
    Record<number, string>
  >({});

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const pendingInvoices = useMemo(
    () =>
      invoices.filter(
        (inv) => inv.status === "DRAFT" || inv.status === "SUBMITTED"
      ),
    [invoices]
  );

  const acceptedInvoices = useMemo(
    () => invoices.filter((inv) => inv.status === "ACCEPTED"),
    [invoices]
  );

  const processedInvoices = useMemo(
    () =>
      invoices.filter(
        (inv) =>
          inv.status === "ACCEPTED" ||
          inv.status === "REJECTED" ||
          inv.status === "CANCELLED"
      ),
    [invoices]
  );

  // Initialize default accepted_quantity inputs to declared_quantity for pending invoices
  useEffect(() => {
    setAcceptedQtyMap((prev) => {
      const next = { ...prev };
      for (const inv of pendingInvoices) {
        if (!next[inv.id]) {
          const itemMap: Record<number, string> = {};
          for (const item of inv.items) {
            const initialQty =
              item.accepted_quantity > 0
                ? item.accepted_quantity
                : item.declared_quantity;
            itemMap[item.id] = String(initialQty);
          }
          next[inv.id] = itemMap;
        }
      }
      return next;
    });
  }, [pendingInvoices]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["invoices"] }),
        queryClient.invalidateQueries({ queryKey: ["movements"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
      ]);
      onRefetch?.();
    } finally {
      setTimeout(() => setIsRefreshing(false), 400);
    }
  };

  const handleQtyChange = (
    invoiceId: number,
    itemId: number,
    value: string
  ) => {
    setAcceptedQtyMap((prev) => ({
      ...prev,
      [invoiceId]: {
        ...(prev[invoiceId] || {}),
        [itemId]: value,
      },
    }));
  };

  const handleNoteChange = (invoiceId: number, value: string) => {
    setInvoiceNotesMap((prev) => ({
      ...prev,
      [invoiceId]: value,
    }));
  };

  const acceptMutation = useMutation({
    mutationFn: ({
      invoiceId,
      items,
      notes,
    }: {
      invoiceId: number;
      items: { id: number; accepted_quantity: number }[];
      notes?: string;
    }) =>
      warehouseApi.acceptInvoice(invoiceId, {
        items,
        ...(notes ? { notes } : {}),
      }),
    onSuccess: async (accepted) => {
      setErrorMessage(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["invoices"] }),
        queryClient.invalidateQueries({ queryKey: ["movements"] }),
        queryClient.invalidateQueries({ queryKey: ["deficits"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["variants"] }),
      ]);
      onRefetch?.();
      setSuccessMessage(
        `${accepted.invoice_number} nakladnoyi muvaffaqiyatli qabul qilindi va SKU ombor qoldiqlari oshirildi.`
      );
    },
    onError: (err) => {
      setErrorMessage(
        extractApiErrorMessage(
          err,
          "Nakladnoyni qabul qilishda xatolik yuz berdi."
        )
      );
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({
      invoiceId,
      notes,
    }: {
      invoiceId: number;
      notes?: string;
    }) =>
      warehouseApi.rejectInvoice(
        invoiceId,
        notes ? { notes, reason: notes } : {}
      ),
    onSuccess: async (rejected) => {
      setErrorMessage(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["invoices"] }),
        queryClient.invalidateQueries({ queryKey: ["movements"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
      ]);
      onRefetch?.();
      setSuccessMessage(
        `${rejected.invoice_number} nakladnoyi rad etildi (REJECTED).`
      );
    },
    onError: (err) => {
      setErrorMessage(
        extractApiErrorMessage(
          err,
          "Nakladnoyni rad etishda xatolik yuz berdi."
        )
      );
    },
  });

  const handleAcceptClick = (inv: StockInInvoiceDTO) => {
    setErrorMessage(null);
    const itemInputs = acceptedQtyMap[inv.id] || {};
    const itemsPayload: { id: number; accepted_quantity: number }[] = [];

    for (const item of inv.items) {
      const rawVal =
        itemInputs[item.id] !== undefined
          ? itemInputs[item.id]
          : String(item.declared_quantity);
      const parsed = Number(rawVal);
      if (rawVal.trim() === "" || Number.isNaN(parsed) || parsed < 0) {
        setErrorMessage(
          `${item.sku_code} uchun qabul qilingan miqdor (accepted_quantity) 0 yoki undan katta butun son bo'lishi shart.`
        );
        return;
      }
      itemsPayload.push({
        id: item.id,
        accepted_quantity: Math.floor(parsed),
      });
    }

    const notes = (invoiceNotesMap[inv.id] || "").trim();
    acceptMutation.mutate({
      invoiceId: inv.id,
      items: itemsPayload,
      notes: notes || undefined,
    });
  };

  const handleRejectClick = (inv: StockInInvoiceDTO) => {
    setErrorMessage(null);
    const notes = (invoiceNotesMap[inv.id] || "").trim();
    rejectMutation.mutate({
      invoiceId: inv.id,
      notes: notes || undefined,
    });
  };

  const isBusy = acceptMutation.isPending || rejectMutation.isPending;

  const renderPendingSection = () => (
    <Card className="border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90">
      <CardHeader className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <ClipboardList className="h-5 w-5 text-amber-500" />
              Kutilayotgan nakladnoylar ({pendingInvoices.length})
            </CardTitle>
            <CardDescription className="mt-1 text-xs">
              Sotuvchilar tomonidan omborga yuborilgan yuk xatlarini tekshiring,
              haqiqiy qabul qilingan sonni (accepted_quantity) kiriting va
              tasdiqlang yoki rad eting
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleManualRefresh()}
            disabled={isRefreshing}
            className="gap-1.5"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            <span>Yangilash</span>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
        {isLoading ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-neutral-400">
            Yuklanmoqda...
          </p>
        ) : pendingInvoices.length === 0 ? (
          <EmptyState
            title="Kutilayotgan nakladnoylar yo'q"
            description="Hozirda tasdiqlash kutilayotgan kirim nakladnoylar mavjud emas. Sotuvchi 'Omborga jo'natish / Yangi kirim' orqali yuborganda shu yerda avtomatik chiqadi."
          />
        ) : (
          <div className="space-y-5">
            {pendingInvoices.map((inv) => {
              const totalDeclared = inv.items.reduce(
                (acc, item) => acc + item.declared_quantity,
                0
              );
              const invQtyMap = acceptedQtyMap[inv.id] || {};

              return (
                <div
                  key={inv.id}
                  className="rounded-2xl border border-amber-500/30 bg-slate-50/80 p-4 shadow-sm dark:border-amber-500/30 dark:bg-neutral-950/80"
                >
                  {/* Invoice header info */}
                  <div className="mb-4 flex flex-col gap-3 border-b border-slate-200 pb-3 dark:border-neutral-800 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                          {inv.invoice_number}
                        </span>
                        <Badge variant="warning">{inv.status}</Badge>
                        {inv.seller_store_name && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-blue-500/15 px-2.5 py-0.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                            <Store className="h-3 w-3" />
                            {inv.seller_store_name}
                            {inv.seller_username
                              ? ` (@${inv.seller_username})`
                              : ""}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-neutral-400">
                        Ombor:{" "}
                        <span className="font-medium text-slate-800 dark:text-neutral-200">
                          {inv.warehouse_location}
                        </span>{" "}
                        · Kutilgan sana:{" "}
                        <span className="font-medium text-slate-800 dark:text-neutral-200">
                          {inv.expected_delivery_date || "-"}
                        </span>{" "}
                        · Jami e&apos;lon qilingan:{" "}
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {inv.items.length} SKU ({totalDeclared} dona)
                        </span>
                      </p>
                      {inv.notes && (
                        <p className="text-xs text-slate-600 dark:text-neutral-300">
                          Sotuvchi izohi: &ldquo;{inv.notes}&rdquo;
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Invoice SKU items table with accepted_quantity input */}
                  <div className="mb-4 overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>SKU kodi</TableHead>
                          <TableHead>Mahsulot nomi</TableHead>
                          <TableHead>
                            Yuborilgan (declared_quantity)
                          </TableHead>
                          <TableHead className="w-56">
                            Haqiqiy qabul (accepted_quantity)
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {inv.items.map((item) => {
                          const currentVal =
                            invQtyMap[item.id] !== undefined
                              ? invQtyMap[item.id]
                              : String(item.declared_quantity);
                          return (
                            <TableRow key={item.id}>
                              <TableCell className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                                {item.sku_code}
                              </TableCell>
                              <TableCell className="text-sm font-medium text-slate-800 dark:text-neutral-200">
                                {item.product_title}
                              </TableCell>
                              <TableCell className="font-bold text-slate-900 dark:text-white">
                                {item.declared_quantity} dona
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="number"
                                    min={0}
                                    step={1}
                                    aria-label={`Accepted quantity for ${item.sku_code}`}
                                    value={currentVal}
                                    onChange={(e) =>
                                      handleQtyChange(
                                        inv.id,
                                        item.id,
                                        e.target.value
                                      )
                                    }
                                    className="h-9 w-28 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-bold text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                                  />
                                  <span className="text-xs text-slate-500 dark:text-neutral-400">
                                    dona
                                  </span>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Notes & Approve/Reject action bar */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <input
                      type="text"
                      value={invoiceNotesMap[inv.id] || ""}
                      onChange={(e) =>
                        handleNoteChange(inv.id, e.target.value)
                      }
                      placeholder="Omborchi izohi yoki rad etish sababi (ixtiyoriy)..."
                      className="h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:placeholder:text-neutral-500"
                    />
                    <div className="flex items-center gap-2.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleRejectClick(inv)}
                        className="border-rose-500/40 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
                      >
                        <XCircle className="h-4 w-4" />
                        Rad etish
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleAcceptClick(inv)}
                        className="bg-emerald-600 text-white hover:bg-emerald-500"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Qabul qilish (Tasdiqlash)
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );

  const renderSellerProductsSection = () => (
    <Card className="border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90">
      <CardHeader className="p-4 sm:p-6">
        <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
          <Package className="h-5 w-5 text-orange-500" />
          Sotuvchilar mahsulotlari va SKU qoldiqlari ({products.length})
        </CardTitle>
        <CardDescription className="text-xs">
          Sotuvchilar bazaga qo&apos;shgan barcha mahsulotlar, ularning SKU
          kodlari va joriy ombor qoldig&apos;i
        </CardDescription>
      </CardHeader>
      <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
        {isLoading ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-neutral-400">
            Yuklanmoqda...
          </p>
        ) : products.length === 0 ? (
          <EmptyState
            title="Mahsulotlar topilmadi"
            description="Sotuvchilar tomonidan hali mahsulot qo'shilmagan."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mahsulot / MXIK</TableHead>
                  <TableHead>Sotuvchi / Do&apos;kon</TableHead>
                  <TableHead>SKU Variantlar</TableHead>
                  <TableHead>Ombordagi qoldiq</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((prod) => {
                  const totalStock = prod.variants.reduce(
                    (sum, v) => sum + (Number(v.in_stock) || 0),
                    0
                  );
                  return (
                    <TableRow key={prod.id}>
                      <TableCell>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {prod.title}
                        </div>
                        <div className="font-mono text-xs text-slate-500 dark:text-neutral-400">
                          MXIK: {prod.mxik_code}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1 rounded-md bg-blue-500/15 px-2 py-0.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                          <Store className="h-3 w-3" />
                          {prod.seller_store_name || "Do'kon"}
                          {prod.seller_username
                            ? ` (@${prod.seller_username})`
                            : ""}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1.5">
                          {prod.variants.map((v) => (
                            <span
                              key={v.id}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-800 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-200"
                            >
                              {v.sku_code}
                              {(v.color || v.size) && (
                                <span className="text-slate-500 dark:text-neutral-400">
                                  ({v.color || "-"} / {v.size || "-"})
                                </span>
                              )}
                              <strong className="ml-1 text-emerald-600 dark:text-emerald-400">
                                {v.in_stock} dona
                              </strong>
                            </span>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        {totalStock > 0 ? (
                          <Badge variant="success">{totalStock} dona omborda</Badge>
                        ) : (
                          <Badge variant="warning">
                            0 dona (Kirim kutilmoqda)
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );

  const renderAcceptedSection = () => (
    <Card className="border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90">
      <CardHeader className="p-4 sm:p-6">
        <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
          <PackageCheck className="h-5 w-5 text-emerald-500" />
          Qabul qilinganlar ({acceptedInvoices.length})
        </CardTitle>
        <CardDescription className="text-xs">
          Omborchi tomonidan ko&apos;rib chiqilgan (qabul qilingan yoki rad
          etilgan) nakladnoylar ro&apos;yxati
        </CardDescription>
      </CardHeader>
      <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
        {isLoading ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-neutral-400">
            Yuklanmoqda...
          </p>
        ) : processedInvoices.length === 0 ? (
          <EmptyState
            title="Qabul qilingan nakladnoylar topilmadi"
            description="Hozircha tasdiqlangan yoki ko'rib chiqilgan nakladnoylar mavjud emas."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice #</TableHead>
                <TableHead>Sotuvchi / Do&apos;kon</TableHead>
                <TableHead>Ombor Hub</TableHead>
                <TableHead>SKU (Qabul / E&apos;lon qilingan)</TableHead>
                <TableHead>Tasdiqladi</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {processedInvoices.map((inv) => {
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
                    <TableCell className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                      {inv.invoice_number}
                    </TableCell>
                    <TableCell>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {inv.seller_store_name || "-"}
                      </div>
                      {inv.seller_username && (
                        <div className="text-xs text-slate-500 dark:text-neutral-400">
                          @{inv.seller_username}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-slate-700 dark:text-neutral-300">
                      {inv.warehouse_location}
                    </TableCell>
                    <TableCell>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {totalAccepted} / {totalDeclared} dona
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                        {inv.items
                          .map(
                            (i) =>
                              `${i.sku_code} (${i.accepted_quantity}/${i.declared_quantity})`
                          )
                          .join(", ")}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600 dark:text-neutral-400">
                      {inv.accepted_by_username
                        ? `@${inv.accepted_by_username}`
                        : "-"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          inv.status === "ACCEPTED"
                            ? "success"
                            : inv.status === "REJECTED" ||
                              inv.status === "CANCELLED"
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
  );

  const renderMovementsSection = () => (
    <Card className="border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90">
      <CardHeader className="p-4 sm:p-6">
        <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
          <ArrowLeftRight className="h-5 w-5 text-blue-500" />
          Ombor harakatlari tarixi ({movements.length})
        </CardTitle>
        <CardDescription className="text-xs">
          Ombordagi barcha SKU qoldiqlari o&apos;zgarishi (StockMovement audit
          jurnali)
        </CardDescription>
      </CardHeader>
      <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
        {isLoading ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-neutral-400">
            Yuklanmoqda...
          </p>
        ) : movements.length === 0 ? (
          <EmptyState
            title="Ombor harakatlari tarixi bo'sh"
            description="Hozircha omborda kirim yoki chiqim harakatlari qayd etilmagan."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>SKU / Mahsulot</TableHead>
                <TableHead>Do&apos;kon</TableHead>
                <TableHead>Harakat turi</TableHead>
                <TableHead>O&apos;zgarish</TableHead>
                <TableHead>Oldin → Keyin</TableHead>
                <TableHead>Hujjat / Izoh</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movements.map((mov) => (
                <TableRow key={mov.id}>
                  <TableCell>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {mov.product_title}
                    </div>
                    <div className="font-mono text-xs text-slate-500 dark:text-neutral-400">
                      {mov.sku_code}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-slate-700 dark:text-neutral-300">
                    {mov.seller_store_name || "-"}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-slate-700 dark:text-neutral-300">
                    {mov.movement_type}
                  </TableCell>
                  <TableCell
                    className={`font-bold ${
                      mov.quantity_change >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {mov.quantity_change >= 0 ? "+" : ""}
                    {mov.quantity_change} dona
                  </TableCell>
                  <TableCell className="text-xs text-slate-600 dark:text-neutral-400">
                    {mov.stock_before} → {mov.stock_after}
                  </TableCell>
                  <TableCell className="text-xs text-slate-500 dark:text-neutral-400">
                    {mov.reference_id || mov.notes || "-"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      {/* Ombor Qabul Paneli Header & KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => onSelectTab?.("warehouse-pending")}
          className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
            activeTab === "warehouse-pending"
              ? "border-amber-500/50 bg-amber-500/10 ring-1 ring-amber-500/30"
              : "border-slate-200 bg-white hover:bg-slate-50 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:bg-neutral-800"
          }`}
        >
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-neutral-400">
              Kutilayotgan nakladnoylar
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
              {pendingInvoices.length}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
            <ClipboardList className="h-5 w-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab?.("warehouse-accepted")}
          className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
            activeTab === "warehouse-accepted"
              ? "border-emerald-500/50 bg-emerald-500/10 ring-1 ring-emerald-500/30"
              : "border-slate-200 bg-white hover:bg-slate-50 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:bg-neutral-800"
          }`}
        >
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-neutral-400">
              Qabul qilinganlar
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
              {acceptedInvoices.length}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
            <ClipboardCheck className="h-5 w-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab?.("warehouse-movements")}
          className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
            activeTab === "warehouse-movements"
              ? "border-blue-500/50 bg-blue-500/10 ring-1 ring-blue-500/30"
              : "border-slate-200 bg-white hover:bg-slate-50 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:bg-neutral-800"
          }`}
        >
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-neutral-400">
              Ombor harakatlari tarixi
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
              {movements.length}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-500">
            <ArrowLeftRight className="h-5 w-5" />
          </div>
        </button>
      </div>

      {errorMessage && (
        <div className="flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-rose-600 hover:text-rose-800 dark:text-rose-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {successMessage && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="text-emerald-600 hover:text-emerald-800 dark:text-emerald-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Render active section first, followed by the remaining warehouse manager sections */}
      {activeTab === "warehouse-pending" && (
        <>
          {renderPendingSection()}
          {renderSellerProductsSection()}
          {renderAcceptedSection()}
          {renderMovementsSection()}
        </>
      )}

      {activeTab === "warehouse-accepted" && (
        <>
          {renderAcceptedSection()}
          {renderPendingSection()}
          {renderSellerProductsSection()}
          {renderMovementsSection()}
        </>
      )}

      {activeTab === "warehouse-movements" && (
        <>
          {renderMovementsSection()}
          {renderPendingSection()}
          {renderSellerProductsSection()}
          {renderAcceptedSection()}
        </>
      )}
    </div>
  );
};
