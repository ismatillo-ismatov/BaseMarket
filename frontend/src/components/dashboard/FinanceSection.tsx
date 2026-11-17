import React from "react";
import { ArrowDownLeft, Banknote, Lock, Receipt, TrendingUp } from "lucide-react";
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
import { formatUZS } from "@/lib/utils";
import type {
  BalanceTransactionDTO,
  PayoutRequestDTO,
  SellerBalanceDTO,
} from "@/lib/api";

interface FinanceSectionProps {
  balance?: SellerBalanceDTO;
  transactions: BalanceTransactionDTO[];
  payouts: PayoutRequestDTO[];
  isLoading?: boolean;
}

export const FinanceSection: React.FC<FinanceSectionProps> = ({
  balance,
  transactions,
  payouts,
  isLoading = false,
}) => {
  const available = balance ? Number(balance.available_balance) : 0;
  const hold = balance ? Number(balance.hold_balance) : 0;
  const totalEarned = balance ? Number(balance.total_earned) : 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="text-emerald-800">
              Available Balance
            </CardDescription>
            <Banknote className="h-5 w-5 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-950">
              {isLoading ? "..." : formatUZS(available)}
            </div>
            <p className="mt-2 text-xs text-emerald-800/80">
              Yechib olish mumkin bo'lgan joriy balans
            </p>
          </CardContent>
        </Card>

        <Card className="border-amber-200 bg-amber-50/40">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="text-amber-800">
              Hold Balance (In Transit)
            </CardDescription>
            <Lock className="h-5 w-5 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-950">
              {isLoading ? "..." : formatUZS(hold)}
            </div>
            <p className="mt-2 text-xs text-amber-800/80">
              Yetkazib berish tasdiqlanganda Available balansga o'tadi
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Cumulative Net Earned</CardDescription>
            <TrendingUp className="h-5 w-5 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">
              {isLoading ? "..." : formatUZS(totalEarned)}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              BaseMarket komissiyasidan keyingi sof tushum
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Ledger */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ArrowDownLeft className="h-5 w-5 text-slate-600" />
            Balance Transaction Ledger
          </CardTitle>
          <CardDescription>
            Available va Hold balanslari bo'yicha barcha moliyaviy tranzaksiyalar
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Yuklanmoqda...
            </p>
          ) : transactions.length === 0 ? (
            <EmptyState
              title="Ma'lumot topilmadi"
              description="Moliyaviy tranzaksiyalar tarixi bo'sh."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Type</TableHead>
                  <TableHead>Bucket</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((tx) => {
                  const amountNum = Number(tx.amount);
                  return (
                    <TableRow key={tx.id}>
                      <TableCell className="font-mono text-xs font-medium">
                        {tx.transaction_type}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            tx.bucket === "AVAILABLE" ? "success" : "warning"
                          }
                        >
                          {tx.bucket}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-slate-600">
                        {tx.reference_order_id || "-"}
                      </TableCell>
                      <TableCell className="text-slate-600">
                        {tx.description}
                      </TableCell>
                      <TableCell
                        className={`text-right font-semibold ${
                          amountNum >= 0 ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {amountNum >= 0 ? "+" : ""}
                        {formatUZS(amountNum)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Payout Requests */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-slate-600" />
            Pul yechish so'rovlari (Payout Requests)
          </CardTitle>
          <CardDescription>
            Sotuvchi tomonidan yuborilgan pul chiqarish arizalari
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Yuklanmoqda...
            </p>
          ) : payouts.length === 0 ? (
            <EmptyState
              title="Ma'lumot topilmadi"
              description="Pul yechish so'rovlari hali yaratilmagan."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Qabul qiluvchi</TableHead>
                  <TableHead>Karta / IBAN</TableHead>
                  <TableHead>Summa</TableHead>
                  <TableHead>Holat</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payouts.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">#{p.id}</TableCell>
                    <TableCell>{p.recipient_name}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {p.destination_card_or_iban}
                    </TableCell>
                    <TableCell className="font-semibold">
                      {formatUZS(p.amount)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          p.status === "PAID"
                            ? "success"
                            : p.status === "REJECTED"
                            ? "danger"
                            : "warning"
                        }
                      >
                        {p.status}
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
