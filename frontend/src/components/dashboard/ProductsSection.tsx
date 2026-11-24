import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Calculator,
  CheckCircle2,
  CloudDownload,
  Package,
  PackagePlus,
  Plus,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import { cn, formatNumberSpaces, formatSom, formatUZS } from "@/lib/utils";
import {
  catalogApi,
  extractApiErrorMessage,
  syncApi,
  type CreateProductVariantInputDTO,
  type ProductDTO,
} from "@/lib/api";

interface ProductsSectionProps {
  products: ProductDTO[];
  isLoading?: boolean;
  onRefetch?: () => void;
}

export const ProductsSection: React.FC<ProductsSectionProps> = ({
  products,
  isLoading = false,
  onRefetch,
}) => {
  const queryClient = useQueryClient();

  // Pricing calculator toggle & state
  const [showCalculator, setShowCalculator] = useState<boolean>(false);
  const [basePriceInput, setBasePriceInput] = useState<string>("0");
  const [offerPriceInput, setOfferPriceInput] = useState<string>("0");

  // Import state
  const [importingCrm, setImportingCrm] = useState(false);

  // Modal & Create Product Form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [mxikCode, setMxikCode] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [costPrice, setCostPrice] = useState<string>("");
  const [offerPrice, setOfferPrice] = useState<string>("0");
  const [variants, setVariants] = useState<CreateProductVariantInputDTO[]>([
    { sku_code: "", color: "", size: "" },
  ]);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const numericBase = Math.max(0, Number(basePriceInput) || 0);
  const numericOffer = Math.max(0, Number(offerPriceInput) || 0);

  const {
    data: pricingPreview,
    isFetching: isCalculating,
    isError: calcError,
  } = useQuery({
    queryKey: ["pricing-calculator", numericBase, numericOffer],
    queryFn: () =>
      catalogApi.calculatePrice({
        base_seller_price: numericBase,
        offer_price: numericOffer,
      }),
    retry: false,
  });

  const { data: categories = [], isLoading: categoriesLoading } = useQuery({
    queryKey: ["categories"],
    queryFn: catalogApi.listCategories,
    retry: false,
  });

  // Real aggregated totals from backend products & variants
  const inventoryTotals = useMemo(() => {
    let totalInStock = 0;
    let totalInTransit = 0;
    let totalReserved = 0;

    for (const product of products) {
      for (const variant of product.variants) {
        totalInStock += Number(variant.in_stock) || 0;
        totalInTransit += Number(variant.in_transit) || 0;
        totalReserved += Number(variant.reserved) || 0;
      }
    }

    return {
      totalInStock,
      totalInTransit,
      totalReserved,
    };
  }, [products]);

  const handleImportFromCrm = async () => {
    setImportingCrm(true);
    setSuccessMessage(null);
    try {
      const res = await syncApi.pullProducts();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["variants"] }),
        queryClient.invalidateQueries({ queryKey: ["lider-sync-status"] }),
      ]);
      onRefetch?.();
      setSuccessMessage(
        `Lider CRM dan import yakunlandi: ${res.created_products} ta yangi, ${res.updated_products} ta yangilandi.`
      );
    } catch (err) {
      setSuccessMessage(
        extractApiErrorMessage(
          err,
          "Lider CRM dan mahsulotlarni import qilishda xatolik yuz berdi."
        )
      );
    } finally {
      setImportingCrm(false);
    }
  };

  const resetForm = () => {
    setTitle("");
    setMxikCode("");
    setCategoryId("");
    setCostPrice("");
    setOfferPrice("0");
    setVariants([{ sku_code: "", color: "", size: "" }]);
    setFormError(null);
  };

  const createProductMutation = useMutation({
    mutationFn: catalogApi.createProduct,
    onSuccess: async (created) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["variants"] }),
        queryClient.invalidateQueries({ queryKey: ["lider-sync-status"] }),
      ]);
      onRefetch?.();
      setSuccessMessage(
        `"${created.title}" mahsuloti va ${created.variants.length} ta SKU varianti muvaffaqiyatli qo'shildi.`
      );
      resetForm();
      setIsModalOpen(false);
    },
    onError: (err) => {
      setFormError(
        extractApiErrorMessage(
          err,
          "Mahsulotni saqlashda xatolik yuz berdi. Ma'lumotlarni tekshiring."
        )
      );
    },
  });

  const handleVariantChange = (
    index: number,
    field: keyof CreateProductVariantInputDTO,
    value: string
  ) => {
    setVariants((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, [field]: value } : item
      )
    );
  };

  const handleAddVariantRow = () => {
    setVariants((prev) => [...prev, { sku_code: "", color: "", size: "" }]);
  };

  const handleRemoveVariantRow = (index: number) => {
    if (variants.length <= 1) return;
    setVariants((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedTitle = title.trim();
    const trimmedMxik = mxikCode.trim();

    if (!trimmedTitle) {
      setFormError("Mahsulot nomi kiritilishi shart.");
      return;
    }

    if (!/^\d{17}$/.test(trimmedMxik)) {
      setFormError(
        "MXIK kodi aniq 17 xonali raqamdan iborat bo'lishi shart (masalan: 08517120001000000)."
      );
      return;
    }

    const parsedCost = Number(costPrice);
    if (!costPrice.trim() || Number.isNaN(parsedCost) || parsedCost < 0) {
      setFormError("Tan narxi (cost_price) to'g'ri kiritilishi shart.");
      return;
    }

    const parsedOffer = Number(offerPrice || "0");
    if (Number.isNaN(parsedOffer) || parsedOffer < 0) {
      setFormError("Sotuv / Offer narxi manfiy bo'lishi mumkin emas.");
      return;
    }

    if (variants.length === 0) {
      setFormError("Kamida bitta SKU varianti kiritilishi shart.");
      return;
    }

    const preparedVariants = variants.map((v) => ({
      sku_code: v.sku_code.trim(),
      color: (v.color || "").trim(),
      size: (v.size || "").trim(),
    }));

    const hasInvalidVariant = preparedVariants.some(
      (v) => !v.sku_code && !v.color && !v.size
    );
    if (hasInvalidVariant) {
      setFormError(
        "Har bir SKU varianti uchun SKU kodi va rangi/razmerini kiriting."
      );
      return;
    }

    createProductMutation.mutate({
      title: trimmedTitle,
      mxik_code: trimmedMxik,
      category: categoryId ? Number(categoryId) : null,
      cost_price: parsedCost,
      base_seller_price: parsedCost,
      offer_price: parsedOffer,
      variants: preparedVariants,
    });
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Page Title & Top Action Buttons Bar (Exact layout of Screenshot 4) */}
      <div className="space-y-3">
        <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Mahsulotlar
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCalculator((prev) => !prev)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition",
              showCalculator
                ? "border-orange-500/50 bg-orange-500/15 text-orange-500"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
            )}
          >
            <Calculator className="h-3.5 w-3.5" />
            <span>Narx hisoblash</span>
          </button>

          <button
            type="button"
            disabled={importingCrm}
            onClick={() => void handleImportFromCrm()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <CloudDownload className="h-3.5 w-3.5" />
            <span>{importingCrm ? "Yuklanmoqda..." : "CRM dan import"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setIsModalOpen(true);
            }}
            className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-orange-500/25 transition hover:bg-orange-600 active:scale-[0.99]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Yaratish</span>
          </button>
        </div>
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

      {/* 3-Column Aggregate Summary Bar (Matches Screenshot 4: "Buyurtmalar | Omborda | Yo'lda") */}
      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-neutral-800 dark:bg-neutral-900/90">
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-neutral-400">
            Buyurtmalar
          </p>
          <p className="mt-0.5 text-base font-extrabold text-slate-900 dark:text-white">
            {isLoading ? "..." : inventoryTotals.totalReserved}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-neutral-400">
            Omborda
          </p>
          <p className="mt-0.5 text-base font-extrabold text-slate-900 dark:text-white">
            {isLoading ? "..." : inventoryTotals.totalInStock}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-neutral-400">
            Yo&apos;lda
          </p>
          <p className="mt-0.5 text-base font-extrabold text-slate-900 dark:text-white">
            {isLoading ? "..." : inventoryTotals.totalInTransit}
          </p>
        </div>
      </div>

      {/* Collapsible Backend-driven Pricing & Offer Calculator */}
      {showCalculator && (
        <Card className="border-orange-500/30 bg-white dark:bg-neutral-900/95">
          <CardHeader className="p-4 sm:p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calculator className="h-5 w-5 text-orange-500" />
                <CardTitle className="text-base">
                  Narx va CPA Offer Kalkulyatori
                </CardTitle>
              </div>
              <button
                type="button"
                onClick={() => setShowCalculator(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-neutral-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <CardDescription className="text-xs">
              Hisob-kitob to&apos;g&apos;ridan-to&apos;g&apos;ri Django API (
              <code>/catalog/calculate-price/</code>) orqali bajariladi: 150,000
              so&apos;mgacha 14%, 500,000 gacha 12%, undan yuqori 10%.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="grid gap-3 sm:grid-cols-2 lg:col-span-5">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-neutral-300">
                    Sotuvchi narxi (Base Price, UZS)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    step={1000}
                    value={basePriceInput}
                    onChange={(e) => setBasePriceInput(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-neutral-300">
                    Offer narxi / CPA komissiya (UZS)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    step={1000}
                    value={offerPriceInput}
                    onChange={(e) => setOfferPriceInput(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:col-span-7">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-neutral-800 dark:bg-neutral-950">
                  <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                    Komissiya
                  </p>
                  <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                    {isCalculating
                      ? "..."
                      : pricingPreview
                      ? `${pricingPreview.platform_commission_rate}%`
                      : "-"}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {pricingPreview
                      ? `-${formatSom(pricingPreview.platform_commission_amount)}`
                      : "API kutilmoqda"}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                  <p className="text-[11px] text-emerald-700">Sof foyda</p>
                  <p className="mt-1 text-base font-bold text-emerald-900">
                    {isCalculating
                      ? "..."
                      : pricingPreview
                      ? formatSom(pricingPreview.net_seller_payout)
                      : "-"}
                  </p>
                  <p className="text-[10px] text-emerald-700/80">
                    Sotuvchiga tushum
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                  <p className="text-[11px] text-amber-700">CPA Offer</p>
                  <p className="mt-1 text-base font-bold text-amber-900">
                    {isCalculating
                      ? "..."
                      : pricingPreview
                      ? formatSom(pricingPreview.offer_price)
                      : "-"}
                  </p>
                  <p className="text-[10px] text-amber-700/80">
                    Targetolog ulushi
                  </p>
                </div>
                <div className="rounded-xl bg-orange-500 p-3 text-white">
                  <p className="text-[11px] text-orange-100">Yakuniy narx</p>
                  <p className="mt-1 text-base font-bold">
                    {isCalculating
                      ? "..."
                      : pricingPreview
                      ? formatSom(pricingPreview.final_customer_price)
                      : "-"}
                  </p>
                  <p className="text-[10px] text-orange-100">
                    Mijoz uchun narx
                  </p>
                </div>
              </div>
            </div>
            {calcError && (
              <p className="mt-3 text-xs text-rose-500">
                Narx kalkulyatori API bilan bog&apos;lanishda xatolik yuz berdi.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Mobile & Tablet Product Cards View (Exact layout of Screenshot 4) */}
      {isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-10 text-center text-sm text-slate-500 dark:border-neutral-800 dark:bg-neutral-900/90">
          Yuklanmoqda...
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900/90">
          <EmptyState
            title="Ma'lumot topilmadi"
            description="Bazadan hech qanday mahsulot topilmadi. Yuqoridagi '+ Yaratish' tugmasi orqali yangi mahsulot qo'shing."
          />
        </div>
      ) : (
        <>
          {/* Mobile Product Cards (Screenshot 4) */}
          <div className="space-y-3.5 lg:hidden">
            {products.map((product) => {
              const prodInStock = product.variants.reduce(
                (acc, v) => acc + (Number(v.in_stock) || 0),
                0
              );
              const prodInTransit = product.variants.reduce(
                (acc, v) => acc + (Number(v.in_transit) || 0),
                0
              );
              const prodReserved = product.variants.reduce(
                (acc, v) => acc + (Number(v.reserved) || 0),
                0
              );

              return (
                <div
                  key={product.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900/90"
                >
                  {/* Top Info Row: Thumbnail + Title + ID/Variants + Price */}
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-gradient-to-br from-slate-100 to-slate-200 text-slate-700 dark:border-neutral-700 dark:from-neutral-800 dark:to-neutral-900 dark:text-orange-400">
                      <Package className="h-6 w-6" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="line-clamp-2 text-sm font-bold leading-snug text-slate-900 dark:text-white">
                        {product.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                        ID {product.id} &nbsp;·&nbsp; {product.variants.length}{" "}
                        ta variant
                        {product.category_name
                          ? ` · ${product.category_name}`
                          : ""}
                      </p>
                      <div className="mt-1 flex flex-wrap items-baseline gap-2">
                        <span className="text-base font-extrabold text-slate-900 dark:text-white">
                          {formatNumberSpaces(product.final_customer_price)}{" "}
                          <span className="text-xs font-normal text-slate-500 dark:text-neutral-400">
                            so&apos;m
                          </span>
                        </span>
                        <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          (Sof: {formatSom(product.net_seller_payout)})
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Status Badges Row (Matches Screenshot 4: "Aktiv" + "• Tasdiqlangan") */}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-500">
                      Aktiv
                    </span>

                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold",
                        product.sync_status === "SYNCED"
                          ? "bg-emerald-500/15 text-emerald-500"
                          : product.sync_status === "FAILED"
                          ? "bg-rose-500/15 text-rose-400"
                          : "bg-amber-500/15 text-amber-400"
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          product.sync_status === "SYNCED"
                            ? "bg-emerald-500"
                            : product.sync_status === "FAILED"
                            ? "bg-rose-500"
                            : "bg-amber-400"
                        )}
                      />
                      {product.sync_status === "SYNCED"
                        ? "Tasdiqlangan"
                        : product.sync_status === "FAILED"
                        ? "Sinxron xatosi"
                        : "Tasdiqlangan (Lokal)"}
                    </span>

                    <span className="font-mono text-[11px] text-slate-400 dark:text-neutral-500">
                      MXIK: {product.mxik_code}
                    </span>
                  </div>

                  {/* SKU Variant Tags */}
                  {product.variants.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {product.variants.map((v) => (
                        <span
                          key={v.id}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-300"
                        >
                          {v.sku_code}
                          {(v.color || v.size) && (
                            <span className="font-sans text-slate-400 dark:text-neutral-500">
                              ({v.color || "-"} / {v.size || "-"})
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Bottom 3-Column Metrics Row (Matches Screenshot 4: "Buyurtmalar | Omborda | Yo'lda") */}
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-200 pt-3 dark:border-neutral-800">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                        Buyurtmalar
                      </p>
                      <p className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white">
                        {prodReserved}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                        Omborda
                      </p>
                      <p className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white">
                        {prodInStock}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                        Yo&apos;lda
                      </p>
                      <p className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white">
                        {prodInTransit}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View */}
          <Card className="hidden border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90 lg:block">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Tag className="h-5 w-5 text-orange-500" />
                  Products & Variant SKUs
                </CardTitle>
                <CardDescription>
                  17 xonali MXIK kodlar, ombor qoldiqlari va Lider_crm
                  sinxronizatsiyasi
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product / MXIK</TableHead>
                    <TableHead>SKU Code</TableHead>
                    <TableHead>Stock (Avail / Transit / Res)</TableHead>
                    <TableHead>Seller Net Payout</TableHead>
                    <TableHead>Final Price</TableHead>
                    <TableHead>Lider Sync</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((product) => {
                    const variant = product.variants[0];
                    return (
                      <TableRow key={product.id}>
                        <TableCell>
                          <div className="font-medium text-slate-900">
                            {product.title}
                          </div>
                          <div className="font-mono text-xs text-slate-500">
                            MXIK: {product.mxik_code}
                          </div>
                          {product.category_name && (
                            <div className="mt-0.5 text-[11px] text-orange-500">
                              {product.category_name}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          {product.variants.length > 0 ? (
                            <div className="space-y-1">
                              {product.variants.map((v) => (
                                <div key={v.id}>
                                  <div className="font-mono text-xs font-medium text-slate-800">
                                    {v.sku_code}
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    {v.color || "-"} / {v.size || "-"}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="font-mono text-xs text-slate-400">
                              SKU yo&apos;q
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          {variant ? (
                            <div className="space-y-1">
                              {product.variants.map((v) => (
                                <div
                                  key={v.id}
                                  className="flex items-center gap-1.5 text-xs"
                                >
                                  <Badge variant="success">
                                    {v.in_stock} in
                                  </Badge>
                                  <Badge variant="warning">
                                    {v.in_transit} tr
                                  </Badge>
                                  <Badge variant="secondary">
                                    {v.reserved} res
                                  </Badge>
                                </div>
                              ))}
                            </div>
                          ) : (
                            "-"
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-emerald-700">
                            {formatUZS(product.net_seller_payout)}
                          </div>
                          <div className="text-xs text-slate-500">
                            Tan narx: {formatUZS(product.base_seller_price)} (
                            {product.platform_commission_rate}% fee)
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-semibold text-slate-900">
                            {formatUZS(product.final_customer_price)}
                          </div>
                          <div className="text-xs text-slate-500">
                            +{formatUZS(product.offer_price)} offer
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <Badge
                              variant={
                                product.sync_status === "SYNCED"
                                  ? "success"
                                  : product.sync_status === "FAILED"
                                  ? "danger"
                                  : "warning"
                              }
                            >
                              {product.sync_status}
                            </Badge>
                            {product.external_lider_id && (
                              <span className="font-mono text-[11px] text-slate-500">
                                {product.external_lider_id}
                              </span>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}

      {/* Dark-Mode Create Product Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-neutral-800 bg-neutral-900 p-5 text-slate-100 shadow-2xl sm:p-6">
            <div className="mb-5 flex items-center justify-between border-b border-neutral-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/20 text-orange-400">
                  <PackagePlus className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">
                    Yangi mahsulot qo&apos;shish
                  </h3>
                  <p className="text-xs text-neutral-400">
                    Mahsulot ma&apos;lumotlari, narx va SKU variantlarini
                    kiriting
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white"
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
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                    Mahsulot nomi *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Masalan: Smartfon Samsung Galaxy A55"
                    className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-slate-100 placeholder:text-neutral-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-medium text-neutral-300">
                      MXIK kodi (17 xonali raqam) *
                    </label>
                    <span className="font-mono text-[11px] text-neutral-400">
                      {mxikCode.length}/17
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={17}
                    value={mxikCode}
                    onChange={(e) =>
                      setMxikCode(
                        e.target.value.replace(/\D/g, "").slice(0, 17)
                      )
                    }
                    placeholder="08517120001000000"
                    className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 font-mono text-sm text-slate-100 placeholder:text-neutral-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                    Kategoriya
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    disabled={categoriesLoading}
                    className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-slate-100 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  >
                    <option value="">
                      {categoriesLoading
                        ? "Kategoriyalar yuklanmoqda..."
                        : "Kategoriyani tanlang"}
                    </option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} ({cat.default_commission_rate}%)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                    Tan narxi (cost_price, UZS) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="any"
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    placeholder="250000"
                    className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-slate-100 placeholder:text-neutral-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                    Sotuv / Offer narxi (offer_price, UZS) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="any"
                    value={offerPrice}
                    onChange={(e) => setOfferPrice(e.target.value)}
                    placeholder="35000"
                    className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-slate-100 placeholder:text-neutral-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>
              </div>

              {/* SKU Variants Section */}
              <div className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-300">
                      SKU Variantlari (kamida 1 ta) *
                    </h4>
                    <p className="text-[11px] text-neutral-500">
                      SKU kodi, rangi va razmeri/o&apos;lchamini kiriting
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddVariantRow}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-1.5 text-xs font-medium text-orange-400 transition hover:bg-neutral-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Variant qo&apos;shish
                  </button>
                </div>

                <div className="space-y-3">
                  {variants.map((variant, index) => (
                    <div
                      key={index}
                      className="grid gap-2.5 rounded-xl border border-neutral-800/90 bg-neutral-900/80 p-3 sm:grid-cols-12"
                    >
                      <div className="sm:col-span-5">
                        <label className="mb-1 block text-[11px] font-medium text-neutral-400">
                          SKU kodi *
                        </label>
                        <input
                          type="text"
                          required
                          value={variant.sku_code}
                          onChange={(e) =>
                            handleVariantChange(
                              index,
                              "sku_code",
                              e.target.value
                            )
                          }
                          placeholder="Masalan: BM-A55-BLK-128"
                          className="h-9 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 font-mono text-xs text-slate-100 placeholder:text-neutral-500 focus:border-orange-500 focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[11px] font-medium text-neutral-400">
                          Rangi *
                        </label>
                        <input
                          type="text"
                          required
                          value={variant.color || ""}
                          onChange={(e) =>
                            handleVariantChange(index, "color", e.target.value)
                          }
                          placeholder="Qora"
                          className="h-9 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 text-xs text-slate-100 placeholder:text-neutral-500 focus:border-orange-500 focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[11px] font-medium text-neutral-400">
                          Razmeri / O&apos;lchami *
                        </label>
                        <input
                          type="text"
                          required
                          value={variant.size || ""}
                          onChange={(e) =>
                            handleVariantChange(index, "size", e.target.value)
                          }
                          placeholder="XL / 128GB"
                          className="h-9 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 text-xs text-slate-100 placeholder:text-neutral-500 focus:border-orange-500 focus:outline-none"
                        />
                      </div>

                      <div className="flex items-end justify-end sm:col-span-1">
                        <button
                          type="button"
                          disabled={variants.length <= 1}
                          onClick={() => handleRemoveVariantRow(index)}
                          title="Variantni o'chirish"
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-800 text-neutral-400 transition hover:border-rose-500/40 hover:bg-rose-950/50 hover:text-rose-400 disabled:opacity-30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-neutral-800 pt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="h-10 rounded-xl border border-neutral-700 bg-neutral-800 px-4 text-sm font-medium text-neutral-300 transition hover:bg-neutral-700"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  disabled={createProductMutation.isPending}
                  className="h-10 rounded-xl bg-orange-500 px-5 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 transition hover:bg-orange-600 disabled:opacity-50"
                >
                  {createProductMutation.isPending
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
