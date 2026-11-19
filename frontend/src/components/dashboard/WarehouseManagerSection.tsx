import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  PackageCheck,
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
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-amber-600" />
          Kutilayotgan nakladnoylar ({pendingInvoices.length})
        </CardTitle>
        <CardDescription>
          Sotuvchilar tomonidan omborga yuborilgan yuk xatlarini tekshiring,
          haqiqiy qabul qilingan sonni (accepted_quantity) kiriting va
          tasdiqlang yoki rad eting
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="py-6 text-center text-sm text-slate-500">
            Yuklanmoqda...
          </p>
        ) : pendingInvoices.length === 0 ? (
          <EmptyState
            title="Kutilayotgan nakladnoylar yo'q"
            description="Hozirda tasdiqlash kutilayotgan kirim nakladnoylar mavjud emas."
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
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 shadow-sm"
                >
                  {/* Invoice header info */}
                  <div className="mb-4 flex flex-col gap-3 border-b border-slate-200 pb-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-sm font-bold text-slate-900">
                          {inv.invoice_number}
                        </span>
                        <Badge variant="warning">{inv.status}</Badge>
                        {inv.seller_store_name && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 ring-1 ring-blue-200/60">
                            <Store className="h-3 w-3" />
                            {inv.seller_store_name}
                            {inv.seller_username
                              ? ` (@${inv.seller_username})`
                              : ""}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        Ombor:{" "}
                        <span className="font-medium text-slate-700">
                          {inv.warehouse_location}
                        </span>{" "}
                        · Kutilgan sana:{" "}
                        <span className="font-medium text-slate-700">
                          {inv.expected_delivery_date || "-"}
                        </span>{" "}
                        · Jami e&apos;lon qilingan:{" "}
                        <span className="font-semibold text-slate-800">
                          {inv.items.length} SKU ({totalDeclared} dona)
                        </span>
                      </p>
                      {inv.notes && (
                        <p className="text-xs text-slate-600">
                          Sotuvchi izohi: &ldquo;{inv.notes}&rdquo;
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Invoice SKU items table with accepted_quantity input */}
                  <div className="mb-4 overflow-x-auto rounded-lg border border-slate-200 bg-white">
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
                              <TableCell className="font-mono text-xs font-semibold text-slate-900">
                                {item.sku_code}
                              </TableCell>
                              <TableCell className="text-sm text-slate-700">
                                {item.product_title}
                              </TableCell>
                              <TableCell className="font-semibold text-slate-800">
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
                                    className="h-9 w-28 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                                  />
                                  <span className="text-xs text-slate-500">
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
                      className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                    />
                    <div className="flex items-center gap-2.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleRejectClick(inv)}
                        className="border-rose-300 bg-white text-rose-700 hover:bg-rose-50"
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

  const renderAcceptedSection = () => (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PackageCheck className="h-5 w-5 text-emerald-600" />
          Qabul qilinganlar ({acceptedInvoices.length})
        </CardTitle>
        <CardDescription>
          Omborchi tomonidan ko&apos;rib chiqilgan (qabul qilingan yoki rad
          etilgan) nakladnoylar ro&apos;yxati
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="py-6 text-center text-sm text-slate-500">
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
                    <TableCell className="font-mono text-xs font-semibold">
                      {inv.invoice_number}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-slate-900">
                        {inv.seller_store_name || "-"}
                      </div>
                      {inv.seller_username && (
                        <div className="text-xs text-slate-500">
                          @{inv.seller_username}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-slate-700">
                      {inv.warehouse_location}
                    </TableCell>
                    <TableCell>
                      <div className="text-xs font-semibold text-slate-900">
                        {totalAccepted} / {totalDeclared} dona
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {inv.items
                          .map(
                            (i) =>
                              `${i.sku_code} (${i.accepted_quantity}/${i.declared_quantity})`
                          )
                          .join(", ")}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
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
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ArrowLeftRight className="h-5 w-5 text-blue-600" />
          Ombor harakatlari tarixi ({movements.length})
        </CardTitle>
        <CardDescription>
          Ombordagi barcha SKU qoldiqlari o&apos;zgarishi (StockMovement audit
          jurnali)
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="py-6 text-center text-sm text-slate-500">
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
                    <div className="font-medium text-slate-900">
                      {mov.product_title}
                    </div>
                    <div className="font-mono text-xs text-slate-500">
                      {mov.sku_code}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-slate-700">
                    {mov.seller_store_name || "-"}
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
                    {mov.quantity_change} dona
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
  );

  return (
    <div className="space-y-6">
      {/* Ombor Qabul Paneli Header & KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => onSelectTab?.("warehouse-pending")}
          className={`flex items-center justify-between rounded-xl border p-4 text-left transition ${
            activeTab === "warehouse-pending"
              ? "border-amber-300 bg-amber-50/70 ring-1 ring-amber-200"
              : "border-slate-200 bg-white hover:bg-slate-50"
          }`}
        >
          <div>
            <p className="text-xs font-medium text-slate-500">
              Kutilayotgan nakladnoylar
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {pendingInvoices.length}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <ClipboardList className="h-5 w-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab?.("warehouse-accepted")}
          className={`flex items-center justify-between rounded-xl border p-4 text-left transition ${
            activeTab === "warehouse-accepted"
              ? "border-emerald-300 bg-emerald-50/70 ring-1 ring-emerald-200"
              : "border-slate-200 bg-white hover:bg-slate-50"
          }`}
        >
          <div>
            <p className="text-xs font-medium text-slate-500">
              Qabul qilinganlar
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {acceptedInvoices.length}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <ClipboardCheck className="h-5 w-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab?.("warehouse-movements")}
          className={`flex items-center justify-between rounded-xl border p-4 text-left transition ${
            activeTab === "warehouse-movements"
              ? "border-blue-300 bg-blue-50/70 ring-1 ring-blue-200"
              : "border-slate-200 bg-white hover:bg-slate-50"
          }`}
        >
          <div>
            <p className="text-xs font-medium text-slate-500">
              Ombor harakatlari tarixi
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {movements.length}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
            <ArrowLeftRight className="h-5 w-5" />
          </div>
        </button>
      </div>

      {errorMessage && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-rose-700 hover:text-rose-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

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

      {/* Render active section first, followed by the remaining warehouse manager sections */}
      {activeTab === "warehouse-pending" && (
        <>
          {renderPendingSection()}
          {renderAcceptedSection()}
          {renderMovementsSection()}
        </>
      )}

      {activeTab === "warehouse-accepted" && (
        <>
          {renderAcceptedSection()}
          {renderPendingSection()}
          {renderMovementsSection()}
        </>
      )}

      {activeTab === "warehouse-movements" && (
        <>
          {renderMovementsSection()}
          {renderPendingSection()}
          {renderAcceptedSection()}
        </>
      )}
    </div>
  );
};
