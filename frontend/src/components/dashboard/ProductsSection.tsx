import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Calculator, Tag } from "lucide-react";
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
import { formatUZS } from "@/lib/utils";
import { catalogApi, type ProductDTO } from "@/lib/api";

interface ProductsSectionProps {
  products: ProductDTO[];
  isLoading?: boolean;
}

export const ProductsSection: React.FC<ProductsSectionProps> = ({
  products,
  isLoading = false,
}) => {
  const [basePriceInput, setBasePriceInput] = useState<string>("0");
  const [offerPriceInput, setOfferPriceInput] = useState<string>("0");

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

  return (
    <div className="space-y-6">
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
              description="Bazadan hech qanday mahsulot topilmadi."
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
                      </TableCell>
                      <TableCell>
                        <div className="font-mono text-xs font-medium text-slate-800">
                          {variant ? variant.sku_code : "SKU yo'q"}
                        </div>
                        {variant && (
                          <div className="text-xs text-slate-500">
                            {variant.color || "-"} / {variant.size || "-"}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {variant ? (
                          <div className="flex items-center gap-1.5 text-xs">
                            <Badge variant="success">
                              {variant.in_stock} in
                            </Badge>
                            <Badge variant="warning">
                              {variant.in_transit} tr
                            </Badge>
                            <Badge variant="secondary">
                              {variant.reserved} res
                            </Badge>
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
                          {product.platform_commission_rate}% fee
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
    </div>
  );
};
