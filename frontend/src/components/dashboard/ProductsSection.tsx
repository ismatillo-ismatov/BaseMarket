import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  CloudDownload,
  Edit3,
  History,
  Info,
  Layers,
  Package,
  PackagePlus,
  Plus,
  Send,
  Sparkles,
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
  warehouseApi,
  type CategoryDTO,
  type CreateProductVariantInputDTO,
  type PriceBreakdownDTO,
  type ProductDTO,
} from "@/lib/api";

interface ProductsSectionProps {
  products: ProductDTO[];
  isLoading?: boolean;
  onRefetch?: () => void;
}

type DetailTab = "main" | "variants" | "warehouse";

interface LiveOfferMetrics {
  basePrice: number;
  affiliateFee: number;
  commissionRate: number;
  commissionAmount: number;
  netSellerPayout: number;
  netSellerPercentage: number;
  directCustomerPrice: number;
  targetCustomerPrice: number;
}

function computeFallbackMetrics(
  basePrice: number,
  affiliateFee: number,
  selectedCategory?: CategoryDTO | null,
  explicitRate?: number | null
): LiveOfferMetrics {
  const safeBase = Math.max(0, Number(basePrice) || 0);
  const safeAffiliate = Math.max(0, Number(affiliateFee) || 0);

  let rate = 14;
  if (explicitRate !== undefined && explicitRate !== null && !Number.isNaN(explicitRate)) {
    rate = explicitRate;
  } else if (selectedCategory && selectedCategory.default_commission_rate) {
    rate = Number(selectedCategory.default_commission_rate) || 14;
  } else if (safeBase >= 500000) {
    rate = 10;
  } else if (safeBase >= 150000) {
    rate = 12;
  }

  const commissionAmount = Math.round((safeBase * rate) / 100);
  const netSellerPayout = Math.max(0, safeBase - commissionAmount);
  const netSellerPercentage = Math.max(0, Number((100 - rate).toFixed(2)));
  const directCustomerPrice = safeBase;
  const targetCustomerPrice = safeBase + safeAffiliate;

  return {
    basePrice: safeBase,
    affiliateFee: safeAffiliate,
    commissionRate: rate,
    commissionAmount,
    netSellerPayout,
    netSellerPercentage,
    directCustomerPrice,
    targetCustomerPrice,
  };
}

function mergeMetricsWithApi(
  fallback: LiveOfferMetrics,
  apiData?: PriceBreakdownDTO
): LiveOfferMetrics {
  if (!apiData) return fallback;
  const basePrice = Number(apiData.base_seller_price ?? fallback.basePrice) || 0;
  const affiliateFee =
    Number(apiData.affiliate_fee ?? apiData.offer_price ?? fallback.affiliateFee) || 0;
  const commissionRate =
    Number(apiData.platform_commission_rate ?? fallback.commissionRate) || 0;
  const commissionAmount =
    Number(apiData.platform_commission_amount ?? fallback.commissionAmount) || 0;
  const netSellerPayout =
    Number(apiData.net_seller_payout ?? fallback.netSellerPayout) || 0;
  const netSellerPercentage =
    apiData.net_seller_percentage !== undefined
      ? Number(apiData.net_seller_percentage)
      : Number((100 - commissionRate).toFixed(2));
  const directCustomerPrice =
    apiData.direct_customer_price !== undefined
      ? Number(apiData.direct_customer_price)
      : basePrice;
  const targetCustomerPrice =
    Number(apiData.final_customer_price ?? basePrice + affiliateFee) || 0;

  return {
    basePrice,
    affiliateFee,
    commissionRate,
    commissionAmount,
    netSellerPayout,
    netSellerPercentage,
    directCustomerPrice,
    targetCustomerPrice,
  };
}

interface OfferCalculatorSummaryProps {
  metrics: LiveOfferMetrics;
  isCalculating?: boolean;
  categoryName?: string;
  compact?: boolean;
}

const OfferCalculatorSummary: React.FC<OfferCalculatorSummaryProps> = ({
  metrics,
  isCalculating = false,
  categoryName,
  compact = false,
}) => {
  return (
    <div className="rounded-2xl border border-orange-500/30 bg-gradient-to-br from-neutral-900 via-neutral-900 to-neutral-950 p-3.5 text-slate-100 shadow-inner sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-500/20 text-orange-400">
            <Calculator className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-white">
              Narx va Offer Kalkulyatori
            </p>
            <p className="text-[11px] text-neutral-400">
              {categoryName
                ? `Kategoriya: ${categoryName} (${metrics.commissionRate}%)`
                : `Platforma komissiyasi: ${metrics.commissionRate}%`}
            </p>
          </div>
        </div>
        {isCalculating && (
          <span className="rounded-full bg-orange-500/15 px-2.5 py-0.5 text-[10px] font-medium text-orange-400">
            Hisoblanmoqda...
          </span>
        )}
      </div>

      {/* 4 Cards Grid: Platform Commission, Seller Net Payout, Direct Price, Target/Referral Price */}
      <div
        className={cn(
          "grid gap-2.5",
          compact ? "grid-cols-2" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
        )}
      >
        {/* 1. Platforma komissiyasi (UZS va %) */}
        <div className="rounded-xl border border-neutral-800 bg-neutral-950/90 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-400">
              Platforma komissiyasi
            </span>
            <span className="rounded-md bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-400">
              {metrics.commissionRate}%
            </span>
          </div>
          <p className="mt-1.5 text-sm font-extrabold text-rose-400 sm:text-base">
            -{formatSom(metrics.commissionAmount)}
          </p>
          <p className="mt-0.5 text-[10px] text-neutral-500">
            Asosiy narxdan ushlanadi
          </p>
        </div>

        {/* 2. Sotuvchining sof daromadi (Sizga qoladigan ulush, UZS va %) */}
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-emerald-300">
              Sizga qoladigan ulush
            </span>
            <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
              {metrics.netSellerPercentage}%
            </span>
          </div>
          <p className="mt-1.5 text-sm font-extrabold text-emerald-400 sm:text-base">
            {formatSom(metrics.netSellerPayout)}
          </p>
          <p className="mt-0.5 text-[10px] text-emerald-400/70">
            Sotuvchining sof daromadi
          </p>
        </div>

        {/* 3. Mijozga ko'rinadigan: To'g'ridan-to'g'ri narx */}
        <div className="rounded-xl border border-sky-500/30 bg-sky-950/25 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-sky-300">
              To&apos;g&apos;ridan-to&apos;g&apos;ri narx
            </span>
            <span className="rounded-md bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
              Targetsiz
            </span>
          </div>
          <p className="mt-1.5 text-sm font-extrabold text-white sm:text-base">
            {formatSom(metrics.directCustomerPrice)}
          </p>
          <p className="mt-0.5 text-[10px] text-sky-300/70">
            Organik mijoz uchun narx
          </p>
        </div>

        {/* 4. Mijozga ko'rinadigan: Reklama / Target orqali narx */}
        <div className="rounded-xl border border-orange-500/40 bg-orange-500/15 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-orange-300">
              Reklama / Target narxi
            </span>
            <span className="rounded-md bg-orange-500/25 px-1.5 py-0.5 font-mono text-[10px] font-bold text-orange-300">
              +{formatNumberSpaces(metrics.affiliateFee)}
            </span>
          </div>
          <p className="mt-1.5 text-sm font-extrabold text-orange-400 sm:text-base">
            {formatSom(metrics.targetCustomerPrice)}
          </p>
          <p className="mt-0.5 text-[10px] text-orange-300/80">
            Asosiy narx + Targetolog haqi
          </p>
        </div>
      </div>
    </div>
  );
};

function formatMovementTypeLabel(movementType: string): string {
  switch (movementType) {
    case "INVOICE_IN":
      return "Kirim Nakladnoy (Stock-In)";
    case "ORDER_RESERVED":
      return "Buyurtma band qilindi";
    case "SHIPPED_IN_TRANSIT":
      return "Yo'lga chiqarildi (Tranzit)";
    case "DELIVERED":
      return "Buyurtma yetkazildi";
    case "RETURNED":
      return "Qaytarilgan mahsulot";
    case "MANUAL_ADJUSTMENT":
      return "Qo'lda tuzatish";
    default:
      return movementType;
  }
}

export const ProductsSection: React.FC<ProductsSectionProps> = ({
  products,
  isLoading = false,
  onRefetch,
}) => {
  const queryClient = useQueryClient();

  // Top standalone calculator toggle & state
  const [showCalculator, setShowCalculator] = useState<boolean>(false);
  const [basePriceInput, setBasePriceInput] = useState<string>("250000");
  const [offerPriceInput, setOfferPriceInput] = useState<string>("35000");
  const [calcCategoryId, setCalcCategoryId] = useState<string>("");

  // Import state
  const [importingCrm, setImportingCrm] = useState(false);

  // Modal & Create Product Form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [mxikCode, setMxikCode] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [basePriceForm, setBasePriceForm] = useState<string>("");
  const [affiliateFeeForm, setAffiliateFeeForm] = useState<string>("0");
  const [variants, setVariants] = useState<CreateProductVariantInputDTO[]>([
    { sku_code: "", color: "", size: "" },
  ]);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Product Detail Drawer / Modal State
  const [selectedProductId, setSelectedProductId] = useState<number | null>(
    null
  );
  const [activeTab, setActiveTab] = useState<DetailTab>("main");
  const [isEditingPrice, setIsEditingPrice] = useState<boolean>(false);
  const [editBasePrice, setEditBasePrice] = useState<string>("0");
  const [editAffiliateFee, setEditAffiliateFee] = useState<string>("0");
  const [editCategoryId, setEditCategoryId] = useState<string>("");
  const [editPriceError, setEditPriceError] = useState<string | null>(null);

  // Quick Send to Warehouse (Kirim nakladnoy) inside Product Detail Drawer
  const [isSendingStock, setIsSendingStock] = useState<boolean>(false);
  const [sendVariantId, setSendVariantId] = useState<string>("");
  const [sendQuantity, setSendQuantity] = useState<string>("10");
  const [sendNotes, setSendNotes] = useState<string>("");
  const [sendStockError, setSendStockError] = useState<string | null>(null);

  const { data: categories = [], isLoading: categoriesLoading } = useQuery({
    queryKey: ["categories"],
    queryFn: catalogApi.listCategories,
    retry: false,
  });

  // Resolve currently selected product from live products list
  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId]
  );

  // Sync edit form inputs whenever selectedProduct changes or user opens detail
  useEffect(() => {
    if (selectedProduct) {
      setEditBasePrice(
        String(
          Number(
            selectedProduct.base_seller_price ??
              selectedProduct.base_price ??
              0
          )
        )
      );
      setEditAffiliateFee(
        String(
          Number(
            selectedProduct.affiliate_fee ??
              selectedProduct.targetolog_bonus ??
              selectedProduct.offer_price ??
              0
          )
        )
      );
      setEditCategoryId(
        selectedProduct.category ? String(selectedProduct.category) : ""
      );
      setEditPriceError(null);
      setSendVariantId(
        selectedProduct.variants[0]
          ? String(selectedProduct.variants[0].id)
          : ""
      );
      setSendQuantity("10");
      setSendNotes("");
      setSendStockError(null);
    }
  }, [selectedProduct]);

  // 1) Standalone Top Calculator Query
  const numericTopBase = Math.max(0, Number(basePriceInput) || 0);
  const numericTopAffiliate = Math.max(0, Number(offerPriceInput) || 0);
  const numericTopCatId = calcCategoryId ? Number(calcCategoryId) : null;
  const selectedTopCategory = useMemo(
    () => categories.find((c) => c.id === numericTopCatId) ?? null,
    [categories, numericTopCatId]
  );

  const {
    data: topPricingPreview,
    isFetching: isTopCalculating,
    isError: topCalcError,
  } = useQuery({
    queryKey: [
      "pricing-calculator",
      "top",
      numericTopBase,
      numericTopAffiliate,
      numericTopCatId,
    ],
    queryFn: () =>
      catalogApi.calculatePrice({
        base_seller_price: numericTopBase,
        affiliate_fee: numericTopAffiliate,
        category: numericTopCatId,
      }),
    enabled: showCalculator,
    retry: false,
  });

  const topMetrics = useMemo(
    () =>
      mergeMetricsWithApi(
        computeFallbackMetrics(
          numericTopBase,
          numericTopAffiliate,
          selectedTopCategory
        ),
        topPricingPreview
      ),
    [
      numericTopBase,
      numericTopAffiliate,
      selectedTopCategory,
      topPricingPreview,
    ]
  );

  // 2) Create Modal Real-time Calculator Query
  const numericCreateBase = Math.max(0, Number(basePriceForm) || 0);
  const numericCreateAffiliate = Math.max(0, Number(affiliateFeeForm) || 0);
  const numericCreateCatId = categoryId ? Number(categoryId) : null;
  const selectedCreateCategory = useMemo(
    () => categories.find((c) => c.id === numericCreateCatId) ?? null,
    [categories, numericCreateCatId]
  );

  const { data: createPricingPreview, isFetching: isCreateCalculating } =
    useQuery({
      queryKey: [
        "pricing-calculator",
        "create",
        numericCreateBase,
        numericCreateAffiliate,
        numericCreateCatId,
      ],
      queryFn: () =>
        catalogApi.calculatePrice({
          base_seller_price: numericCreateBase,
          affiliate_fee: numericCreateAffiliate,
          category: numericCreateCatId,
        }),
      enabled: isModalOpen,
      retry: false,
    });

  const createMetrics = useMemo(
    () =>
      mergeMetricsWithApi(
        computeFallbackMetrics(
          numericCreateBase,
          numericCreateAffiliate,
          selectedCreateCategory
        ),
        createPricingPreview
      ),
    [
      numericCreateBase,
      numericCreateAffiliate,
      selectedCreateCategory,
      createPricingPreview,
    ]
  );

  // 3) Detail Drawer / Quick Edit Price Calculator Query
  const numericEditBase = Math.max(0, Number(editBasePrice) || 0);
  const numericEditAffiliate = Math.max(0, Number(editAffiliateFee) || 0);
  const numericEditCatId = editCategoryId ? Number(editCategoryId) : null;
  const selectedEditCategory = useMemo(
    () => categories.find((c) => c.id === numericEditCatId) ?? null,
    [categories, numericEditCatId]
  );

  const { data: editPricingPreview, isFetching: isEditCalculating } = useQuery({
    queryKey: [
      "pricing-calculator",
      "edit",
      numericEditBase,
      numericEditAffiliate,
      numericEditCatId,
    ],
    queryFn: () =>
      catalogApi.calculatePrice({
        base_seller_price: numericEditBase,
        affiliate_fee: numericEditAffiliate,
        category: numericEditCatId,
      }),
    enabled: Boolean(selectedProduct) && isEditingPrice,
    retry: false,
  });

  const detailMetrics = useMemo(() => {
    if (!selectedProduct) {
      return computeFallbackMetrics(0, 0, null);
    }
    if (isEditingPrice) {
      return mergeMetricsWithApi(
        computeFallbackMetrics(
          numericEditBase,
          numericEditAffiliate,
          selectedEditCategory
        ),
        editPricingPreview
      );
    }
    const base = Number(selectedProduct.base_seller_price) || 0;
    const aff =
      Number(
        selectedProduct.affiliate_fee ??
          selectedProduct.targetolog_bonus ??
          selectedProduct.offer_price
      ) || 0;
    const rate = Number(selectedProduct.platform_commission_rate) || 14;
    const prodCat =
      categories.find((c) => c.id === selectedProduct.category) ?? null;
    const fallback = computeFallbackMetrics(base, aff, prodCat, rate);
    return {
      ...fallback,
      commissionAmount:
        selectedProduct.platform_commission_amount !== undefined
          ? Number(selectedProduct.platform_commission_amount)
          : fallback.commissionAmount,
      netSellerPayout:
        Number(selectedProduct.net_seller_payout) || fallback.netSellerPayout,
      netSellerPercentage:
        selectedProduct.net_seller_percentage !== undefined
          ? Number(selectedProduct.net_seller_percentage)
          : fallback.netSellerPercentage,
      directCustomerPrice:
        selectedProduct.direct_customer_price !== undefined
          ? Number(selectedProduct.direct_customer_price)
          : base,
      targetCustomerPrice:
        Number(selectedProduct.final_customer_price) || base + aff,
    };
  }, [
    selectedProduct,
    isEditingPrice,
    numericEditBase,
    numericEditAffiliate,
    selectedEditCategory,
    editPricingPreview,
    categories,
  ]);

  // 4) Warehouse Stock Movements for Selected Product (Tab 3: Ombor)
  const {
    data: productMovements = [],
    isLoading: movementsLoading,
    isError: movementsError,
  } = useQuery({
    queryKey: ["product-stock-movements", selectedProduct?.id],
    queryFn: () => warehouseApi.listProductMovements(selectedProduct!.id),
    enabled: Boolean(selectedProduct?.id),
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
    setBasePriceForm("");
    setAffiliateFeeForm("0");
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

  const updatePriceMutation = useMutation({
    mutationFn: ({
      id,
      base_seller_price,
      affiliate_fee,
      category,
    }: {
      id: number;
      base_seller_price: number;
      affiliate_fee: number;
      category: number | null;
    }) =>
      catalogApi.updateProduct(id, {
        base_seller_price,
        base_price: base_seller_price,
        affiliate_fee,
        targetolog_bonus: affiliate_fee,
        offer_price: affiliate_fee,
        category,
      }),
    onSuccess: async (updated) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["variants"] }),
      ]);
      onRefetch?.();
      setIsEditingPrice(false);
      setEditPriceError(null);
      setSuccessMessage(
        `"${updated.title}" narxi yangilandi: To'g'ridan-to'g'ri ${formatSom(
          updated.direct_customer_price ?? updated.base_seller_price
        )}, Target orqali ${formatSom(updated.final_customer_price)}.`
      );
    },
    onError: (err) => {
      setEditPriceError(
        extractApiErrorMessage(
          err,
          "Narxni yangilashda xatolik yuz berdi. Qaytadan urinib ko'ring."
        )
      );
    },
  });

  const sendToWarehouseMutation = useMutation({
    mutationFn: warehouseApi.createInvoice,
    onSuccess: async (invoice) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["invoices"] }),
        queryClient.invalidateQueries({ queryKey: ["movements"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["variants"] }),
      ]);
      onRefetch?.();
      setIsSendingStock(false);
      setSendStockError(null);
      setSuccessMessage(
        `${invoice.invoice_number} raqamli kirim nakladnoy omborchiga muvaffaqiyatli yuborildi!`
      );
    },
    onError: (err) => {
      setSendStockError(
        extractApiErrorMessage(
          err,
          "Omborga kirim nakladnoy yuborishda xatolik yuz berdi."
        )
      );
    },
  });

  const handleSendToWarehouseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    setSendStockError(null);

    const varId = Number(sendVariantId);
    const qty = Number(sendQuantity);
    if (!sendVariantId || Number.isNaN(varId) || varId <= 0) {
      setSendStockError("SKU variantini tanlang.");
      return;
    }
    if (!sendQuantity || Number.isNaN(qty) || qty < 1) {
      setSendStockError("Miqdor kamida 1 dona bo'lishi shart.");
      return;
    }

    sendToWarehouseMutation.mutate({
      warehouse_location: "Tashkent Main Fulfillment Hub",
      notes: sendNotes.trim(),
      items: [
        {
          variant: varId,
          quantity: Math.floor(qty),
          declared_quantity: Math.floor(qty),
        },
      ],
    });
  };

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

    const parsedBase = Number(basePriceForm);
    if (!basePriceForm.trim() || Number.isNaN(parsedBase) || parsedBase < 0) {
      setFormError("Asosiy sotuv narxi (base_price) to'g'ri kiritilishi shart.");
      return;
    }

    const parsedAffiliate = Number(affiliateFeeForm || "0");
    if (Number.isNaN(parsedAffiliate) || parsedAffiliate < 0) {
      setFormError("Admin/Targetolog haqi manfiy bo'lishi mumkin emas.");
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
      cost_price: parsedBase,
      base_seller_price: parsedBase,
      base_price: parsedBase,
      offer_price: parsedAffiliate,
      affiliate_fee: parsedAffiliate,
      targetolog_bonus: parsedAffiliate,
      variants: preparedVariants,
    });
  };

  const handleOpenProductDetail = (
    product: ProductDTO,
    openInEditPrice = false
  ) => {
    setSelectedProductId(product.id);
    setActiveTab("main");
    setIsEditingPrice(openInEditPrice);
    setEditPriceError(null);
  };

  const handleSaveQuickPrice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    setEditPriceError(null);

    const parsedBase = Number(editBasePrice);
    if (editBasePrice.trim() === "" || Number.isNaN(parsedBase) || parsedBase < 0) {
      setEditPriceError("Asosiy sotuv narxi 0 yoki undan katta son bo'lishi shart.");
      return;
    }

    const parsedAffiliate = Number(editAffiliateFee || "0");
    if (Number.isNaN(parsedAffiliate) || parsedAffiliate < 0) {
      setEditPriceError("Admin / Targetolog haqi manfiy bo'lishi mumkin emas.");
      return;
    }

    updatePriceMutation.mutate({
      id: selectedProduct.id,
      base_seller_price: parsedBase,
      affiliate_fee: parsedAffiliate,
      category: editCategoryId ? Number(editCategoryId) : null,
    });
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Page Title & Top Action Buttons Bar */}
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
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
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

      {/* 3-Column Aggregate Summary Bar ("Buyurtmalar | Omborda | Yo'lda") */}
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
                  Narx va Offer Kalkulyatori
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
              Asosiy sotuv narxi, Admin/Targetolog haqi va Kategoriyani tanlab,
              platforma komissiyasi, sof daromad va 2 xil yakuniy narxni
              hisoblang.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-neutral-300">
                  Asosiy sotuv narxi (base_price, UZS)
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
                  Admin / Targetolog haqi (affiliate_fee, UZS)
                </label>
                <Input
                  type="number"
                  min={0}
                  step={1000}
                  value={offerPriceInput}
                  onChange={(e) => setOfferPriceInput(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-neutral-300">
                  Kategoriya (Komissiya %)
                </label>
                <select
                  value={calcCategoryId}
                  onChange={(e) => setCalcCategoryId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-orange-500 focus:outline-none dark:border-neutral-800 dark:bg-neutral-950 dark:text-slate-100"
                >
                  <option value="">Avtomatik (Narx bo&apos;yicha)</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name} ({cat.default_commission_rate}%)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <OfferCalculatorSummary
              metrics={topMetrics}
              isCalculating={isTopCalculating}
              categoryName={selectedTopCategory?.name}
            />

            {topCalcError && (
              <p className="text-xs text-rose-500">
                Narx kalkulyatori API bilan bog&apos;lanishda xatolik yuz berdi.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Product List (Mobile Cards + Desktop Table) */}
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
          {/* Mobile & Tablet Product Cards */}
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
              const directPrice =
                product.direct_customer_price ?? product.base_seller_price;
              const affiliateFee =
                Number(
                  product.affiliate_fee ??
                    product.targetolog_bonus ??
                    product.offer_price
                ) || 0;

              return (
                <div
                  key={product.id}
                  onClick={() => handleOpenProductDetail(product, false)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleOpenProductDetail(product, false);
                    }
                  }}
                  className="group cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-orange-500/50 active:scale-[0.995] dark:border-neutral-800 dark:bg-neutral-900/90 dark:hover:border-orange-500/50"
                >
                  {/* Top Info Row: Thumbnail + Title + ID/Variants + Price */}
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-gradient-to-br from-slate-100 to-slate-200 text-slate-700 transition group-hover:border-orange-500/40 dark:border-neutral-700 dark:from-neutral-800 dark:to-neutral-900 dark:text-orange-400">
                      <Package className="h-6 w-6" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="line-clamp-2 text-sm font-bold leading-snug text-slate-900 group-hover:text-orange-500 dark:text-white dark:group-hover:text-orange-400">
                          {product.title}
                        </h3>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenProductDetail(product, true);
                          }}
                          className="shrink-0 rounded-lg border border-orange-500/30 bg-orange-500/10 px-2 py-1 text-[11px] font-semibold text-orange-500 hover:bg-orange-500 hover:text-white"
                        >
                          Narx
                        </button>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                        ID {product.id} &nbsp;·&nbsp; {product.variants.length}{" "}
                        ta variant
                        {product.category_name
                          ? ` · ${product.category_name}`
                          : ""}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                        <span className="text-base font-extrabold text-slate-900 dark:text-white">
                          {formatNumberSpaces(directPrice)}{" "}
                          <span className="text-xs font-normal text-slate-500 dark:text-neutral-400">
                            so&apos;m
                          </span>
                        </span>
                        {affiliateFee > 0 && (
                          <span className="rounded-md bg-orange-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-orange-500 dark:text-orange-400">
                            Target: {formatSom(product.final_customer_price)}
                          </span>
                        )}
                        <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          Sof: {formatSom(product.net_seller_payout)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Status Badges Row */}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-500">
                      {product.is_active === false ? "Nofaol" : "Aktiv"}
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

                  {/* Bottom 3-Column Metrics Row ("Buyurtmalar | Omborda | Yo'lda") */}
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-200 pt-3 dark:border-neutral-800">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                        Buyurtmalar (Band)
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
                  Mahsulot ustiga bosib 3 ta tabli ichki sahifa (Asosiy,
                  Variantlar, Ombor) va tezkor narx o&apos;zgartirish oynasini
                  oching
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mahsulot / MXIK</TableHead>
                    <TableHead>SKU Variantlar</TableHead>
                    <TableHead>Ombor (Omborda / Yo&apos;lda / Band)</TableHead>
                    <TableHead>Sizga qoladigan ulush</TableHead>
                    <TableHead>Mijoz narxi (To&apos;g&apos;ri / Target)</TableHead>
                    <TableHead>Holat & Amal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((product) => {
                    const variant = product.variants[0];
                    const affiliateFee =
                      Number(
                        product.affiliate_fee ??
                          product.targetolog_bonus ??
                          product.offer_price
                      ) || 0;
                    const rate = Number(product.platform_commission_rate) || 14;
                    const netPct =
                      product.net_seller_percentage !== undefined
                        ? Number(product.net_seller_percentage)
                        : Number((100 - rate).toFixed(2));

                    return (
                      <TableRow
                        key={product.id}
                        onClick={() => handleOpenProductDetail(product, false)}
                        className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-neutral-800/60"
                      >
                        <TableCell>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {product.title}
                          </div>
                          <div className="font-mono text-xs text-slate-500 dark:text-neutral-400">
                            MXIK: {product.mxik_code}
                          </div>
                          {product.category_name && (
                            <div className="mt-0.5 text-[11px] font-medium text-orange-500">
                              {product.category_name} ({rate}%)
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          {product.variants.length > 0 ? (
                            <div className="space-y-1">
                              {product.variants.map((v) => (
                                <div key={v.id}>
                                  <div className="font-mono text-xs font-medium text-slate-800 dark:text-neutral-200">
                                    {v.sku_code}
                                  </div>
                                  <div className="text-xs text-slate-500 dark:text-neutral-400">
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
                                    {v.in_stock} omborda
                                  </Badge>
                                  <Badge variant="warning">
                                    {v.in_transit} yo&apos;lda
                                  </Badge>
                                  <Badge variant="secondary">
                                    {v.reserved} band
                                  </Badge>
                                </div>
                              ))}
                            </div>
                          ) : (
                            "-"
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="font-bold text-emerald-600 dark:text-emerald-400">
                            {formatUZS(product.net_seller_payout)}{" "}
                            <span className="text-xs font-semibold">
                              ({netPct}%)
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 dark:text-neutral-400">
                            Komissiya: {rate}%
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            To&apos;g&apos;ri:{" "}
                            {formatUZS(
                              product.direct_customer_price ??
                                product.base_seller_price
                            )}
                          </div>
                          <div className="text-xs font-medium text-orange-500">
                            Target: {formatUZS(product.final_customer_price)}{" "}
                            <span className="text-slate-400">
                              (+{formatNumberSpaces(affiliateFee)})
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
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
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenProductDetail(product, true);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-orange-500/30 bg-orange-500/10 px-2.5 py-1 text-xs font-semibold text-orange-500 transition hover:bg-orange-500 hover:text-white"
                            >
                              <Edit3 className="h-3 w-3" />
                              Narx
                            </button>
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

      {/* ===================================================================== */}
      {/* PRODUCT DETAIL DRAWER / MODAL WITH 3 TABS & QUICK PRICE UPDATE        */}
      {/* ===================================================================== */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:justify-end"
          onClick={() => {
            setSelectedProductId(null);
            setIsEditingPrice(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl border border-neutral-800 bg-neutral-900 text-slate-100 shadow-2xl sm:h-full sm:max-h-screen sm:max-w-xl sm:rounded-l-2xl sm:rounded-tr-none"
          >
            {/* Sticky Header */}
            <div className="flex items-start justify-between gap-3 border-b border-neutral-800 bg-neutral-900/95 px-4 py-4 sm:px-6">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-500/20 text-orange-400">
                  <Package className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-neutral-800 px-2 py-0.5 font-mono text-[11px] text-neutral-300">
                      ID #{selectedProduct.id}
                    </span>
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
                      {selectedProduct.is_active === false ? "Nofaol" : "Aktiv"}
                    </span>
                  </div>
                  <h3 className="mt-1 truncate text-base font-extrabold text-white sm:text-lg">
                    {selectedProduct.title}
                  </h3>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditingPrice((prev) => !prev)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition",
                    isEditingPrice
                      ? "bg-neutral-800 text-neutral-200 hover:bg-neutral-700"
                      : "bg-orange-500 text-white shadow-md shadow-orange-500/20 hover:bg-orange-600"
                  )}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>
                    {isEditingPrice ? "Tahrirni yopish" : "Narxni o'zgartirish"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProductId(null);
                    setIsEditingPrice(false);
                  }}
                  className="rounded-xl p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* 3 Tabs Bar: Asosiy | Variantlar (SKUs) | Ombor */}
            <div className="grid grid-cols-3 gap-1 border-b border-neutral-800 bg-neutral-950/60 p-1.5 sm:px-6">
              <button
                type="button"
                onClick={() => setActiveTab("main")}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition",
                  activeTab === "main"
                    ? "bg-orange-500 text-white shadow-sm"
                    : "text-neutral-400 hover:bg-neutral-800/70 hover:text-neutral-200"
                )}
              >
                <Info className="h-3.5 w-3.5" />
                <span>Asosiy</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("variants")}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition",
                  activeTab === "variants"
                    ? "bg-orange-500 text-white shadow-sm"
                    : "text-neutral-400 hover:bg-neutral-800/70 hover:text-neutral-200"
                )}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Variantlar ({selectedProduct.variants.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("warehouse")}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition",
                  activeTab === "warehouse"
                    ? "bg-orange-500 text-white shadow-sm"
                    : "text-neutral-400 hover:bg-neutral-800/70 hover:text-neutral-200"
                )}
              >
                <History className="h-3.5 w-3.5" />
                <span>Ombor</span>
              </button>
            </div>

            {/* Scrollable Body Content */}
            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              {/* Quick Send to Warehouse Form (Visible when isSendingStock is true) */}
              {isSendingStock && selectedProduct.variants.length > 0 && (
                <form
                  onSubmit={handleSendToWarehouseSubmit}
                  className="space-y-3.5 rounded-2xl border border-emerald-500/40 bg-neutral-950 p-4 shadow-lg"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Send className="h-4 w-4 text-emerald-400" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                        Omborga mahsulot jo&apos;natish (Kirim nakladnoy)
                      </h4>
                    </div>
                  </div>

                  {sendStockError && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/60 p-2.5 text-xs text-rose-200">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                      <span>{sendStockError}</span>
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-neutral-300">
                        SKU varianti *
                      </label>
                      <select
                        value={sendVariantId}
                        onChange={(e) => setSendVariantId(e.target.value)}
                        className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white focus:border-emerald-500 focus:outline-none"
                      >
                        {selectedProduct.variants.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.sku_code} ({v.color || "-"} / {v.size || "-"}) —
                            Omborda: {v.in_stock} dona
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-neutral-300">
                        Miqdori (dona) *
                      </label>
                      <input
                        type="number"
                        required
                        min={1}
                        step={1}
                        value={sendQuantity}
                        onChange={(e) => setSendQuantity(e.target.value)}
                        className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-sm font-bold text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="mb-1 block text-xs font-medium text-neutral-300">
                        Omborchiga izoh (ixtiyoriy)
                      </label>
                      <input
                        type="text"
                        value={sendNotes}
                        onChange={(e) => setSendNotes(e.target.value)}
                        placeholder="Masalan: Yangi partiya"
                        className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsSendingStock(false)}
                      className="rounded-xl border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-xs font-semibold text-neutral-300 hover:bg-neutral-700"
                    >
                      Bekor qilish
                    </button>
                    <button
                      type="submit"
                      disabled={sendToWarehouseMutation.isPending}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-500 disabled:opacity-50"
                    >
                      {sendToWarehouseMutation.isPending
                        ? "Yuborilmoqda..."
                        : "Omborchiga yuborish"}
                    </button>
                  </div>
                </form>
              )}

              {/* Quick Price Update Collapsible Form (Visible when isEditingPrice is true) */}
              {isEditingPrice && (
                <form
                  onSubmit={handleSaveQuickPrice}
                  className="space-y-3.5 rounded-2xl border border-orange-500/40 bg-neutral-950 p-4 shadow-lg"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-orange-400" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-orange-400">
                        Tezkor narx va Targetolog haqini yangilash
                      </h4>
                    </div>
                    <span className="font-mono text-[10px] text-neutral-400">
                      PATCH /api/catalog/products/{selectedProduct.id}/
                    </span>
                  </div>

                  {editPriceError && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/60 p-2.5 text-xs text-rose-200">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                      <span>{editPriceError}</span>
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-neutral-300">
                        Asosiy sotuv narxi (base_price, UZS) *
                      </label>
                      <input
                        type="number"
                        required
                        min={0}
                        step="any"
                        value={editBasePrice}
                        onChange={(e) => setEditBasePrice(e.target.value)}
                        className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-sm font-bold text-white focus:border-orange-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-neutral-300">
                        Admin / Targetolog haqi (affiliate_fee, UZS) *
                      </label>
                      <input
                        type="number"
                        required
                        min={0}
                        step="any"
                        value={editAffiliateFee}
                        onChange={(e) => setEditAffiliateFee(e.target.value)}
                        className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-sm font-bold text-white focus:border-orange-500 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-neutral-300">
                        Kategoriya (komissiya % bilan)
                      </label>
                      <select
                        value={editCategoryId}
                        onChange={(e) => setEditCategoryId(e.target.value)}
                        className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-sm text-white focus:border-orange-500 focus:outline-none"
                      >
                        <option value="">
                          Kategoriyasiz (Avto-tarif bo&apos;yicha)
                        </option>
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name} ({cat.default_commission_rate}%)
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsEditingPrice(false)}
                      className="rounded-xl border border-neutral-700 bg-neutral-800 px-3.5 py-2 text-xs font-semibold text-neutral-300 hover:bg-neutral-700"
                    >
                      Bekor qilish
                    </button>
                    <button
                      type="submit"
                      disabled={updatePriceMutation.isPending}
                      className="rounded-xl bg-orange-500 px-4 py-2 text-xs font-bold text-white shadow-md shadow-orange-500/20 hover:bg-orange-600 disabled:opacity-50"
                    >
                      {updatePriceMutation.isPending
                        ? "Saqlanmoqda..."
                        : "Narxni saqlash"}
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 1: ASOSIY */}
              {activeTab === "main" && (
                <div className="space-y-4">
                  {/* Core Metadata Grid */}
                  <div className="grid grid-cols-2 gap-3 rounded-2xl border border-neutral-800 bg-neutral-950/70 p-4">
                    <div className="col-span-2">
                      <p className="text-[11px] font-medium text-neutral-400">
                        Mahsulot nomi
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-white">
                        {selectedProduct.title}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-neutral-400">
                        MXIK kodi (17 xonali)
                      </p>
                      <p className="mt-0.5 font-mono text-xs font-semibold text-orange-400">
                        {selectedProduct.mxik_code}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-neutral-400">
                        Kategoriya
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-white">
                        {selectedProduct.category_name
                          ? `${selectedProduct.category_name} (${detailMetrics.commissionRate}%)`
                          : `Tanlanmagan (${detailMetrics.commissionRate}%)`}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-neutral-400">
                        Status
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
                          {selectedProduct.is_active === false
                            ? "Nofaol"
                            : "Aktiv"}
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold",
                            selectedProduct.sync_status === "SYNCED"
                              ? "bg-emerald-500/15 text-emerald-400"
                              : selectedProduct.sync_status === "FAILED"
                              ? "bg-rose-500/15 text-rose-400"
                              : "bg-amber-500/15 text-amber-400"
                          )}
                        >
                          {selectedProduct.sync_status}
                        </span>
                      </div>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-neutral-400">
                        Admin / Targetolog haqi
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-orange-400">
                        {formatSom(detailMetrics.affiliateFee)}
                      </p>
                    </div>
                  </div>

                  {/* Offer Calculator Breakdown for this Product */}
                  <OfferCalculatorSummary
                    metrics={detailMetrics}
                    isCalculating={isEditCalculating}
                    categoryName={
                      selectedEditCategory?.name ||
                      selectedProduct.category_name
                    }
                    compact
                  />
                </div>
              )}

              {/* TAB 2: VARIANTLAR (SKUs) */}
              {activeTab === "variants" && (
                <div className="space-y-3">
                  {selectedProduct.variants.length === 0 ? (
                    <div className="rounded-2xl border border-neutral-800 bg-neutral-950/60 p-6">
                      <EmptyState
                        title="SKU variantlar mavjud emas"
                        description="Ushbu mahsulot uchun hali SKU variantlari biriktirilmagan."
                      />
                    </div>
                  ) : (
                    selectedProduct.variants.map((variant) => (
                      <div
                        key={variant.id}
                        className="rounded-2xl border border-neutral-800 bg-neutral-950/80 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-mono text-sm font-extrabold text-white">
                              {variant.sku_code}
                            </span>
                            <p className="mt-0.5 text-xs text-neutral-400">
                              Rangi:{" "}
                              <strong className="text-neutral-200">
                                {variant.color || "-"}
                              </strong>{" "}
                              &nbsp;·&nbsp; Razmeri:{" "}
                              <strong className="text-neutral-200">
                                {variant.size || "-"}
                              </strong>
                            </p>
                          </div>
                          <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-400">
                            Sotuvga tayyor: {variant.sellable_stock} dona
                          </span>
                        </div>

                        <div className="mt-3 grid grid-cols-3 gap-2.5 border-t border-neutral-800/80 pt-3">
                          <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-2.5 text-center">
                            <p className="text-[11px] font-medium text-emerald-300">
                              Omborda (in_stock)
                            </p>
                            <p className="mt-1 text-base font-extrabold text-emerald-400">
                              {variant.in_stock}
                            </p>
                          </div>
                          <div className="rounded-xl border border-amber-500/25 bg-amber-950/20 p-2.5 text-center">
                            <p className="text-[11px] font-medium text-amber-300">
                              Band (reserved)
                            </p>
                            <p className="mt-1 text-base font-extrabold text-amber-400">
                              {variant.reserved}
                            </p>
                          </div>
                          <div className="rounded-xl border border-sky-500/25 bg-sky-950/20 p-2.5 text-center">
                            <p className="text-[11px] font-medium text-sky-300">
                              Yo&apos;lda (in_transit)
                            </p>
                            <p className="mt-1 text-base font-extrabold text-sky-400">
                              {variant.in_transit}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 3: OMBOR (StockMovement history) */}
              {activeTab === "warehouse" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                      Kirim-chiqim tarixi (StockMovement)
                    </h4>
                    <span className="text-xs text-neutral-500">
                      {productMovements.length} ta yozuv
                    </span>
                  </div>

                  {movementsLoading ? (
                    <div className="rounded-2xl border border-neutral-800 bg-neutral-950/60 py-8 text-center text-xs text-neutral-400">
                      Ombor tarixi yuklanmoqda...
                    </div>
                  ) : movementsError ? (
                    <div className="rounded-2xl border border-rose-500/30 bg-rose-950/30 p-4 text-xs text-rose-300">
                      Ombor harakatlari tarixini yuklashda xatolik yuz berdi.
                    </div>
                  ) : productMovements.length === 0 ? (
                    <div className="rounded-2xl border border-neutral-800 bg-neutral-950/60 p-6">
                      <EmptyState
                        title="Ombor harakatlari topilmadi"
                        description="Ushbu mahsulot SKU variantlari bo'yicha hali kirim-chiqim (StockMovement) amalga oshirilmagan."
                      />
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {productMovements.map((mv) => {
                        const isPositive = Number(mv.quantity_change) >= 0;
                        return (
                          <div
                            key={mv.id}
                            className="rounded-2xl border border-neutral-800 bg-neutral-950/80 p-3.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5">
                                <div
                                  className={cn(
                                    "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                                    isPositive
                                      ? "bg-emerald-500/15 text-emerald-400"
                                      : "bg-rose-500/15 text-rose-400"
                                  )}
                                >
                                  {isPositive ? (
                                    <ArrowDownLeft className="h-4 w-4" />
                                  ) : (
                                    <ArrowUpRight className="h-4 w-4" />
                                  )}
                                </div>
                                <div>
                                  <p className="text-xs font-bold text-white">
                                    {formatMovementTypeLabel(mv.movement_type)}
                                  </p>
                                  <p className="mt-0.5 font-mono text-[11px] text-orange-400">
                                    SKU: {mv.sku_code}
                                    {mv.reference_id
                                      ? ` · ${mv.reference_id}`
                                      : ""}
                                  </p>
                                  {mv.notes && (
                                    <p className="mt-1 text-[11px] text-neutral-400">
                                      {mv.notes}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="text-right">
                                <span
                                  className={cn(
                                    "inline-block rounded-lg px-2 py-0.5 font-mono text-xs font-extrabold",
                                    isPositive
                                      ? "bg-emerald-500/15 text-emerald-400"
                                      : "bg-rose-500/15 text-rose-400"
                                  )}
                                >
                                  {isPositive
                                    ? `+${mv.quantity_change}`
                                    : mv.quantity_change}
                                </span>
                                <p className="mt-1 text-[10px] text-neutral-400">
                                  {mv.stock_before} → {mv.stock_after} dona
                                </p>
                                <p className="text-[10px] text-neutral-500">
                                  {new Date(mv.created_at).toLocaleString(
                                    "uz-UZ"
                                  )}
                                </p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sticky Footer with "Omborga jo'natish" and "Narxni o'zgartirish" buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-800 bg-neutral-900/95 px-4 py-3.5 sm:px-6">
              <div className="min-w-0">
                <p className="text-[10px] text-neutral-400">
                  To&apos;g&apos;ri / Target narx
                </p>
                <p className="truncate text-xs font-extrabold text-white sm:text-sm">
                  {formatSom(detailMetrics.directCustomerPrice)}{" "}
                  <span className="text-neutral-500">/</span>{" "}
                  <span className="text-orange-400">
                    {formatSom(detailMetrics.targetCustomerPrice)}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                {selectedProduct.variants.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsSendingStock((prev) => !prev);
                      setIsEditingPrice(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-400 transition hover:bg-emerald-500 hover:text-white"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Omborga jo&apos;natish</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingPrice((prev) => !prev);
                    setIsSendingStock(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3.5 py-2 text-xs font-bold text-white shadow-lg shadow-orange-500/25 transition hover:bg-orange-600"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Narxni o&apos;zgartirish</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* CREATE PRODUCT MODAL WITH EMBEDDED LIVE OFFER CALCULATOR              */}
      {/* ===================================================================== */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-neutral-800 bg-neutral-900 p-4 text-slate-100 shadow-2xl sm:p-6">
            <div className="mb-4 flex items-center justify-between border-b border-neutral-800 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/20 text-orange-400">
                  <PackagePlus className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white sm:text-lg">
                    Yangi mahsulot qo&apos;shish
                  </h3>
                  <p className="text-xs text-neutral-400">
                    Mahsulot ma&apos;lumotlari, narx kalkulyatori va SKU
                    variantlari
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
              <div className="grid gap-3.5 sm:grid-cols-2">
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
                    Kategoriya (komissiya foizi bilan)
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
                        : "Kategoriyani tanlang (Avto 14%)"}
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
                    Asosiy sotuv narxi (base_price, UZS) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="any"
                    value={basePriceForm}
                    onChange={(e) => setBasePriceForm(e.target.value)}
                    placeholder="250000"
                    className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-slate-100 placeholder:text-neutral-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                    Admin / Targetolog haqi (affiliate_fee, UZS) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="any"
                    value={affiliateFeeForm}
                    onChange={(e) => setAffiliateFeeForm(e.target.value)}
                    placeholder="35000"
                    className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-slate-100 placeholder:text-neutral-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>
              </div>

              {/* Real-time Price & Offer Calculator inside Modal */}
              <OfferCalculatorSummary
                metrics={createMetrics}
                isCalculating={isCreateCalculating}
                categoryName={selectedCreateCategory?.name}
              />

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
