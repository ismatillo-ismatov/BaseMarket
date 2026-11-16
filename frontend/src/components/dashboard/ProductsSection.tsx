import React, { useMemo, useState } from "react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatUZS } from "@/lib/utils";
import type { ProductDTO } from "@/lib/api";

interface ProductsSectionProps {
  products: ProductDTO[];
}

const SAMPLE_PRODUCTS: ProductDTO[] = [
  {
    id: 1,
    title: "Thermal Insulated Flask 1L",
    category_name: "Home & Kitchen",
    mxik_code: "07323001001000001",
    external_lider_id: "LDR-4821",
    base_seller_price: "120000",
    platform_commission_rate: "14.00",
    offer_price: "25000",
    net_seller_payout: "103200",
    final_customer_price: "145000",
    sync_status: "SYNCED",
    last_synced_at: new Date().toISOString(),
    variants: [
      {
        id: 11,
        product: 1,
        sku_code: "BM-P1-MATB-1L-A9F21C",
        color: "Matte Black",
        size: "1L",
        barcode: "4780012345671",
        in_stock: 140,
        in_transit: 18,
        reserved: 12,
        sellable_stock: 128,
        external_lider_sku_id: "LDR-SKU-901",
      },
    ],
  },
  {
    id: 2,
    title: "Wireless Barcode Scanner 2D",
    category_name: "B2B Electronics",
    mxik_code: "08471900002000014",
    external_lider_id: "LDR-4899",
    base_seller_price: "340000",
    platform_commission_rate: "12.00",
    offer_price: "40000",
    net_seller_payout: "299200",
    final_customer_price: "380000",
    sync_status: "PENDING",
    last_synced_at: null,
    variants: [
      {
        id: 21,
        product: 2,
        sku_code: "BM-P2-DARK-PRO-C31E02",
        color: "Dark Gray",
        size: "Pro",
        barcode: "4780012349998",
        in_stock: 32,
        in_transit: 7,
        reserved: 4,
        sellable_stock: 28,
        external_lider_sku_id: null,
      },
    ],
  },
];

export const ProductsSection: React.FC<ProductsSectionProps> = ({ products }) => {
  const [basePriceInput, setBasePriceInput] = useState<string>("120000");
  const [offerPriceInput, setOfferPriceInput] = useState<string>("25000");

  const pricingPreview = useMemo(() => {
    const base = Math.max(0, Number(basePriceInput) || 0);
    const offer = Math.max(0, Number(offerPriceInput) || 0);

    let commissionRate = 10;
    if (base < 150000) {
      commissionRate = 14;
    } else if (base < 500000) {
      commissionRate = 12;
    }

    const commissionAmount = Math.round((base * commissionRate) / 100);
    const netSellerPayout = base - commissionAmount;
    const finalCustomerPrice = base + offer;

    return {
      base,
      offer,
      commissionRate,
      commissionAmount,
      netSellerPayout,
      finalCustomerPrice,
    };
  }, [basePriceInput, offerPriceInput]);

  const displayProducts = products.length > 0 ? products : SAMPLE_PRODUCTS;

  return (
    <div className="space-y-6">
      {/* Interactive Pricing & Offer Calculator */}
      <Card className="border-blue-200/80 bg-gradient-to-br from-white to-blue-50/40">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-blue-600" />
            <CardTitle>Pricing & CPA Offer Calculator</CardTitle>
          </div>
          <CardDescription>
            Platform commission tiers automatically: 14% under 150,000 UZS, 12%
            up to 499,999 UZS, 10% at 500,000+ UZS. CPA/targetolog offer fee
            adds onto the final customer price.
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
                  {pricingPreview.commissionRate}%
                </p>
                <p className="text-[11px] text-slate-400">
                  -{formatUZS(pricingPreview.commissionAmount)}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <p className="text-xs text-emerald-700">Net Seller Payout</p>
                <p className="mt-1 text-lg font-bold text-emerald-900">
                  {formatUZS(pricingPreview.netSellerPayout)}
                </p>
                <p className="text-[11px] text-emerald-700/80">
                  Base minus commission
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
                <p className="text-xs text-amber-700">CPA / Targetolog Fee</p>
                <p className="mt-1 text-lg font-bold text-amber-900">
                  {formatUZS(pricingPreview.offer)}
                </p>
                <p className="text-[11px] text-amber-700/80">
                  Added to showcase
                </p>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-600 p-3.5 text-white">
                <p className="text-xs text-blue-100">Final Customer Price</p>
                <p className="mt-1 text-lg font-bold">
                  {formatUZS(pricingPreview.finalCustomerPrice)}
                </p>
                <p className="text-[11px] text-blue-100">
                  Base + CPA offer fee
                </p>
              </div>
            </div>
          </div>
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
              17-digit MXIK codes, warehouse stock buckets, and Lider_crm sync IDs
            </CardDescription>
          </div>
          {products.length === 0 && (
            <Badge variant="outline">Preview Data (Sign in for live DB)</Badge>
          )}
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
              {displayProducts.map((product) => {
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
                        {variant ? variant.sku_code : "No SKU"}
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
                          <Badge variant="success">{variant.in_stock} in</Badge>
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
        </CardContent>
      </Card>
    </div>
  );
};
