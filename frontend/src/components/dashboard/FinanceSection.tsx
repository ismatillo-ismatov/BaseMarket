import React from "react";
import { ArrowDownLeft, Banknote, Lock, TrendingUp } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatUZS } from "@/lib/utils";
import type { BalanceTransactionDTO, SellerBalanceDTO } from "@/lib/api";

interface FinanceSectionProps {
  balance?: SellerBalanceDTO;
  transactions: BalanceTransactionDTO[];
}

const SAMPLE_TRANSACTIONS: BalanceTransactionDTO[] = [
  {
    id: 1,
    transaction_type: "ORDER_DELIVERED_RELEASE",
    bucket: "AVAILABLE",
    amount: "1032000",
    reference_order_id: "ORD-90412",
    description: "10 units Thermal Flask delivered — payout released from hold",
    created_at: "2026-11-16T11:10:00Z",
  },
  {
    id: 2,
    transaction_type: "ORDER_TRANSIT_HOLD",
    bucket: "HOLD",
    amount: "598400",
    reference_order_id: "ORD-90488",
    description: "2 units Barcode Scanner 2D shipped — held until delivery",
    created_at: "2026-11-16T09:30:00Z",
  },
  {
    id: 3,
    transaction_type: "PAYOUT_COMPLETED",
    bucket: "AVAILABLE",
    amount: "-5000000",
    reference_order_id: "PAYOUT-14",
    description: "Bank transfer settled to seller corporate account",
    created_at: "2026-11-14T16:00:00Z",
  },
];

export const FinanceSection: React.FC<FinanceSectionProps> = ({
  balance,
  transactions,
}) => {
  const available = balance ? Number(balance.available_balance) : 18450000;
  const hold = balance ? Number(balance.hold_balance) : 6320000;
  const totalEarned = balance ? Number(balance.total_earned) : 74200000;
  const displayTx =
    transactions.length > 0 ? transactions : SAMPLE_TRANSACTIONS;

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
              {formatUZS(available)}
            </div>
            <div className="mt-3">
              <Button size="sm" variant="default">
                Request Payout
              </Button>
            </div>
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
              {formatUZS(hold)}
            </div>
            <p className="mt-2 text-xs text-amber-800/80">
              Automatically moves to Available upon delivery confirmation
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
              {formatUZS(totalEarned)}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Net after BaseMarket platform commission
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Ledger */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ArrowDownLeft className="h-5 w-5 text-slate-600" />
              Balance Transaction Ledger
            </CardTitle>
            <CardDescription>
              Audit history across Available and In-Transit Hold balance buckets
            </CardDescription>
          </div>
          {transactions.length === 0 && (
            <Badge variant="outline">Preview Data</Badge>
          )}
        </CardHeader>
        <CardContent>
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
              {displayTx.map((tx) => {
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
        </CardContent>
      </Card>
    </div>
  );
};
