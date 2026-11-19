import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Calculator,
  CheckCircle2,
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
import { Button } from "@/components/ui/button";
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
import { formatUZS } from "@/lib/utils";
import {
  catalogApi,
  extractApiErrorMessage,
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

  // Pricing calculator state
  const [basePriceInput, setBasePriceInput] = useState<string>("0");
  const [offerPriceInput, setOfferPriceInput] = useState<string>("0");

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
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Mahsulotlar va SKU Variantlar Boshqaruvi
          </h2>
          <p className="text-xs text-slate-500">
            Yangi mahsulot, 17 xonali MXIK kodi, narxlar va SKU variantlarini
            to'g'ridan-to'g'ri bazaga qo'shing
          </p>
        </div>
        <Button
          onClick={() => {
            setFormError(null);
            setIsModalOpen(true);
          }}
          className="bg-blue-600 text-white hover:bg-blue-500"
        >
          <Plus className="h-4 w-4" />
          + Yangi mahsulot qo'shish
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

      {/* Backend-driven Pricing & Offer Calculator */}
      <Card className="border-blue-200/80 bg-gradient-to-br from-white to-blue-50/40">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-blue-600" />
            <CardTitle>Pricing & CPA Offer Calculator</CardTitle>
          </div>
          <CardDescription>
            Hisob-kitob to'g'ridan-to'g'ri Django API (`/catalog/calculate-price/`)
            orqali bajariladi: 150,000 so'mgacha 14%, 500,000 gacha 12%, undan
            yuqori 10%.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-5">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600">
                  Base Seller Price (UZS)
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
                <label className="mb-1.5 block text-xs font-medium text-slate-600">
                  Offer Price / CPA Commission (UZS)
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

            <div className="grid gap-3 sm:grid-cols-4 lg:col-span-7">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="text-xs text-slate-500">Platform Rate</p>
                <p className="mt-1 text-lg font-bold text-slate-900">
                  {isCalculating
                    ? "..."
                    : pricingPreview
                    ? `${pricingPreview.platform_commission_rate}%`
                    : "-"}
                </p>
                <p className="text-[11px] text-slate-400">
                  {pricingPreview
                    ? `-${formatUZS(pricingPreview.platform_commission_amount)}`
                    : "API kutilmoqda"}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <p className="text-xs text-emerald-700">Net Seller Payout</p>
                <p className="mt-1 text-lg font-bold text-emerald-900">
                  {isCalculating
                    ? "..."
                    : pricingPreview
                    ? formatUZS(pricingPreview.net_seller_payout)
                    : "-"}
                </p>
                <p className="text-[11px] text-emerald-700/80">
                  Sotuvchiga sof tushum
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
                <p className="text-xs text-amber-700">CPA / Targetolog Fee</p>
                <p className="mt-1 text-lg font-bold text-amber-900">
                  {isCalculating
                    ? "..."
                    : pricingPreview
                    ? formatUZS(pricingPreview.offer_price)
                    : "-"}
                </p>
                <p className="text-[11px] text-amber-700/80">
                  Mijoz narxiga qo'shiladi
                </p>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-600 p-3.5 text-white">
                <p className="text-xs text-blue-100">Final Customer Price</p>
                <p className="mt-1 text-lg font-bold">
                  {isCalculating
                    ? "..."
                    : pricingPreview
                    ? formatUZS(pricingPreview.final_customer_price)
                    : "-"}
                </p>
                <p className="text-[11px] text-blue-100">
                  Base + CPA offer fee
                </p>
              </div>
            </div>
          </div>
          {calcError && (
            <p className="mt-3 text-xs text-rose-600">
              Narx kalkulyatori API bilan bog'lanishda xatolik yuz berdi.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Product & Variant SKU Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Tag className="h-5 w-5 text-slate-600" />
              Products & Variant SKUs
            </CardTitle>
            <CardDescription>
              17 xonali MXIK kodlar, ombor qoldiqlari va Lider_crm sinxronizatsiyasi
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Yuklanmoqda...
            </p>
          ) : products.length === 0 ? (
            <EmptyState
              title="Ma'lumot topilmadi"
              description="Bazadan hech qanday mahsulot topilmadi. Yuqoridagi '+ Yangi mahsulot qo'shish' tugmasi orqali qo'shing."
            />
          ) : (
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
                          <div className="mt-0.5 text-[11px] text-blue-600">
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
                            SKU yo'q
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
                                <Badge variant="success">{v.in_stock} in</Badge>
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
          )}
        </CardContent>
      </Card>

      {/* Dark-Mode Create Product Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl">
            <div className="mb-5 flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400">
                  <PackagePlus className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">
                    Yangi mahsulot qo'shish
                  </h3>
                  <p className="text-xs text-slate-400">
                    Mahsulot ma'lumotlari, narx va SKU variantlarini kiriting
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
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Mahsulot nomi *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Masalan: Smartfon Samsung Galaxy A55"
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-300">
                      MXIK kodi (17 xonali raqam) *
                    </label>
                    <span className="font-mono text-[11px] text-slate-400">
                      {mxikCode.length}/17
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={17}
                    value={mxikCode}
                    onChange={(e) =>
                      setMxikCode(e.target.value.replace(/\D/g, "").slice(0, 17))
                    }
                    placeholder="08517120001000000"
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Kategoriya
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    disabled={categoriesLoading}
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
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
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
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
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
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
                    className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* SKU Variants Section */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                      SKU Variantlari (kamida 1 ta) *
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      SKU kodi, rangi va razmeri/o'lchamini kiriting
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddVariantRow}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-blue-400 transition hover:bg-slate-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Variant qo'shish
                  </button>
                </div>

                <div className="space-y-3">
                  {variants.map((variant, index) => (
                    <div
                      key={index}
                      className="grid gap-2.5 rounded-xl border border-slate-800/90 bg-slate-900/80 p-3 sm:grid-cols-12"
                    >
                      <div className="sm:col-span-5">
                        <label className="mb-1 block text-[11px] font-medium text-slate-400">
                          SKU kodi *
                        </label>
                        <input
                          type="text"
                          required
                          value={variant.sku_code}
                          onChange={(e) =>
                            handleVariantChange(index, "sku_code", e.target.value)
                          }
                          placeholder="Masalan: BM-A55-BLK-128"
                          className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[11px] font-medium text-slate-400">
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
                          className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[11px] font-medium text-slate-400">
                          Razmeri / O'lchami *
                        </label>
                        <input
                          type="text"
                          required
                          value={variant.size || ""}
                          onChange={(e) =>
                            handleVariantChange(index, "size", e.target.value)
                          }
                          placeholder="XL / 128GB"
                          className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                        />
                      </div>

                      <div className="flex items-end justify-end sm:col-span-1">
                        <button
                          type="button"
                          disabled={variants.length <= 1}
                          onClick={() => handleRemoveVariantRow(index)}
                          title="Variantni o'chirish"
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-950/50 hover:text-rose-400 disabled:opacity-30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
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
                  disabled={createProductMutation.isPending}
                  className="h-10 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-500 disabled:opacity-50"
                >
                  {createProductMutation.isPending ? "Saqlanmoqda..." : "Saqlash"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
