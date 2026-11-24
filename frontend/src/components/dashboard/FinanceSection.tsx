import React, { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowRight,
  CheckCircle2,
  Hourglass,
  Receipt,
  Timer,
  Wallet,
  X,
} from "lucide-react";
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
import { cn, formatNumberSpaces, formatSom, formatUZS } from "@/lib/utils";
import {
  extractApiErrorMessage,
  financeApi,
  type BalanceTransactionDTO,
  type PayoutRequestDTO,
  type SellerBalanceDTO,
} from "@/lib/api";

interface FinanceSectionProps {
  balance?: SellerBalanceDTO;
  transactions: BalanceTransactionDTO[];
  payouts: PayoutRequestDTO[];
  isLoading?: boolean;
}

type FinanceTabKey = "hisob" | "sotuvlar" | "sorovlar" | "tranzaksiya";

function formatSlashDate(iso?: string | null): string {
  if (!iso) return "-";
  const d = iso.slice(0, 10);
  const parts = d.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return d;
}

function getPayoutStatusLabel(status: PayoutRequestDTO["status"]): string {
  switch (status) {
    case "PAID":
      return "Bajarildi";
    case "PROCESSING":
      return "Jarayonda";
    case "REJECTED":
      return "Rad etildi";
    default:
      return "Kutilmoqda";
  }
}

export const FinanceSection: React.FC<FinanceSectionProps> = ({
  balance,
  transactions,
  payouts,
  isLoading = false,
}) => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<FinanceTabKey>("hisob");

  // Payout Request Modal state
  const [isPayoutModalOpen, setIsPayoutModalOpen] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState("");
  const [destinationCard, setDestinationCard] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const available = balance ? Number(balance.available_balance) : 0;
  const hold = balance ? Number(balance.hold_balance) : 0;
  const totalEarned = balance ? Number(balance.total_earned) : 0;
  const totalWithdrawn = balance ? Number(balance.total_withdrawn) : 0;

  const latestPayout = payouts.length > 0 ? payouts[0] : null;

  const salesTransactions = useMemo(
    () =>
      transactions.filter(
        (tx) =>
          tx.transaction_type.includes("ORDER") ||
          tx.transaction_type.includes("SALE") ||
          Number(tx.amount) > 0
      ),
    [transactions]
  );

  const createPayoutMutation = useMutation({
    mutationFn: financeApi.createPayout,
    onSuccess: async (created) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["balance"] }),
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
        queryClient.invalidateQueries({ queryKey: ["payouts"] }),
      ]);
      setSuccessMessage(
        `#${created.id} raqamli pul yechish so'rovi (${formatSom(
          created.amount
        )}) muvaffaqiyatli yuborildi.`
      );
      setPayoutAmount("");
      setDestinationCard("");
      setRecipientName("");
      setFormError(null);
      setIsPayoutModalOpen(false);
    },
    onError: (err) => {
      setFormError(
        extractApiErrorMessage(
          err,
          "Pul yechish so'rovini yuborishda xatolik yuz berdi. Balans va kiritilgan ma'lumotlarni tekshiring."
        )
      );
    },
  });

  const handleOpenPayoutModal = () => {
    setFormError(null);
    setPayoutAmount(available > 0 ? String(Math.floor(available)) : "");
    setIsPayoutModalOpen(true);
  };

  const handlePayoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedAmount = Number(payoutAmount);
    if (!payoutAmount.trim() || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setFormError("Yechib olinadigan summani to'g'ri kiriting.");
      return;
    }

    if (parsedAmount > available) {
      setFormError(
        `So'ralgan summa mavjud balansdan (${formatSom(available)}) oshib ketdi.`
      );
      return;
    }

    if (!destinationCard.trim()) {
      setFormError("Karta raqami yoki hisob raqamni (IBAN) kiriting.");
      return;
    }

    if (!recipientName.trim()) {
      setFormError("Qabul qiluvchi F.I.Sh. yoki korxona nomini kiriting.");
      return;
    }

    createPayoutMutation.mutate({
      amount: parsedAmount,
      destination_card_or_iban: destinationCard.trim(),
      recipient_name: recipientName.trim(),
    });
  };

  const renderPayoutRequestsCard = () => (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900/90 sm:p-5">
      <div className="mb-3.5 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-neutral-800">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          So&apos;nggi so&apos;rovlar
        </h3>
        {activeTab !== "sorovlar" && (
          <button
            type="button"
            onClick={() => setActiveTab("sorovlar")}
            className="inline-flex items-center gap-1 text-xs font-semibold text-orange-500 transition hover:text-orange-400"
          >
            <span>Barchasi</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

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
        <>
          {/* Mobile & Tablet List View (Matches Screenshot 3) */}
          <div className="divide-y divide-slate-200 dark:divide-neutral-800 md:hidden">
            {payouts.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    Hisob raqamga pul o&apos;tkazish
                  </p>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-neutral-400">
                    #{p.id} &nbsp;·&nbsp; {formatSlashDate(p.created_at)}
                    {p.recipient_name ? ` · ${p.recipient_name}` : ""}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {formatNumberSpaces(p.amount)}{" "}
                    <span className="text-xs font-normal text-slate-500 dark:text-neutral-400">
                      so&apos;m
                    </span>
                  </p>
                  <span
                    className={cn(
                      "mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium",
                      p.status === "PAID"
                        ? "text-emerald-500"
                        : p.status === "REJECTED"
                        ? "text-rose-500"
                        : "text-amber-500"
                    )}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        p.status === "PAID"
                          ? "bg-emerald-500"
                          : p.status === "REJECTED"
                          ? "bg-rose-500"
                          : "bg-amber-500"
                      )}
                    />
                    {getPayoutStatusLabel(p.status)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID / Sana</TableHead>
                  <TableHead>Qabul qiluvchi</TableHead>
                  <TableHead>Karta / IBAN</TableHead>
                  <TableHead>Summa</TableHead>
                  <TableHead>Holat</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payouts.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">
                      #{p.id} · {formatSlashDate(p.created_at)}
                    </TableCell>
                    <TableCell>{p.recipient_name}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {p.destination_card_or_iban}
                    </TableCell>
                    <TableCell className="font-semibold">
                      {formatSom(p.amount)}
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
                        {getPayoutStatusLabel(p.status)} ({p.status})
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );

  const renderTransactionsCard = (
    list: BalanceTransactionDTO[],
    title: string,
    subtitle: string
  ) => (
    <Card className="border-slate-200 dark:border-neutral-800 dark:bg-neutral-900/90">
      <CardHeader className="p-4 sm:p-6">
        <CardTitle className="flex items-center gap-2 text-base">
          <Receipt className="h-5 w-5 text-orange-500" />
          {title}
        </CardTitle>
        <CardDescription className="text-xs">{subtitle}</CardDescription>
      </CardHeader>
      <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
        {isLoading ? (
          <p className="py-6 text-center text-sm text-slate-500">
            Yuklanmoqda...
          </p>
        ) : list.length === 0 ? (
          <EmptyState
            title="Ma'lumot topilmadi"
            description="Moliyaviy tranzaksiyalar tarixi bo'sh."
          />
        ) : (
          <>
            {/* Mobile List View */}
            <div className="divide-y divide-slate-200 dark:divide-neutral-800 md:hidden">
              {list.map((tx) => {
                const amountNum = Number(tx.amount);
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            tx.bucket === "AVAILABLE" ? "success" : "warning"
                          }
                          className="px-2 py-0 text-[10px]"
                        >
                          {tx.bucket}
                        </Badge>
                        <span className="font-mono text-[11px] text-slate-400 dark:text-neutral-500">
                          {tx.reference_order_id || `#${tx.id}`}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {tx.description || tx.transaction_type}
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-neutral-500">
                        {formatSlashDate(tx.created_at)} · {tx.transaction_type}
                      </p>
                    </div>
                    <div
                      className={cn(
                        "shrink-0 text-right text-sm font-bold",
                        amountNum >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      )}
                    >
                      {amountNum >= 0 ? "+" : ""}
                      {formatSom(amountNum)}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block">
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
                  {list.map((tx) => {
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
                            amountNum >= 0
                              ? "text-emerald-700"
                              : "text-rose-700"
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
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Page Title */}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Mablag&apos;lar
        </h2>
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

      {/* Top Hero Card: "YECHIB OLISH MUMKIN" (Exact layout of Screenshot 2) */}
      <div className="rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-950/95 via-neutral-900 to-neutral-900 p-4 text-white shadow-lg sm:p-5">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
            <Wallet className="h-6 w-6" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-300">
              YECHIB OLISH MUMKIN
            </p>
            <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {isLoading ? "..." : formatNumberSpaces(available)}{" "}
              <span className="text-sm font-normal text-neutral-300">
                so&apos;m
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenPayoutModal}
          className="mt-4 w-full rounded-xl bg-orange-500 py-3 text-sm font-bold text-white shadow-md shadow-orange-500/25 transition hover:bg-orange-600 active:scale-[0.99]"
        >
          Yechib olish
        </button>
      </div>

      {/* Segmented Tabs Bar (Matches Screenshot 2: "Hisob | Sotuvlar | So'rovlar | Tranzaksiya") */}
      <div className="grid grid-cols-4 gap-1 rounded-2xl border border-slate-200 bg-slate-100 p-1 text-xs font-semibold dark:border-neutral-800 dark:bg-neutral-900/90">
        <button
          type="button"
          onClick={() => setActiveTab("hisob")}
          className={cn(
            "rounded-xl py-2 text-center transition",
            activeTab === "hisob"
              ? "bg-white text-slate-900 shadow-sm dark:bg-neutral-950 dark:text-white"
              : "text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white"
          )}
        >
          Hisob
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("sotuvlar")}
          className={cn(
            "rounded-xl py-2 text-center transition",
            activeTab === "sotuvlar"
              ? "bg-white text-slate-900 shadow-sm dark:bg-neutral-950 dark:text-white"
              : "text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white"
          )}
        >
          Sotuvlar
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("sorovlar")}
          className={cn(
            "rounded-xl py-2 text-center transition",
            activeTab === "sorovlar"
              ? "bg-white text-slate-900 shadow-sm dark:bg-neutral-950 dark:text-white"
              : "text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white"
          )}
        >
          So&apos;rovlar
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("tranzaksiya")}
          className={cn(
            "rounded-xl py-2 text-center transition",
            activeTab === "tranzaksiya"
              ? "bg-white text-slate-900 shadow-sm dark:bg-neutral-950 dark:text-white"
              : "text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white"
          )}
        >
          Tranzaksiya
        </button>
      </div>

      {activeTab === "hisob" && (
        <>
          {/* 3 Metric Cards (Matches Screenshot 2 & Screenshot 3) */}
          <div className="grid gap-3.5 md:grid-cols-3">
            {/* Card 1: Jarayonda (Hold Balance) */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900/90 sm:p-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-orange-500/25 bg-orange-500/10 text-orange-500">
                  <Hourglass className="h-4 w-4" />
                </div>
                <span className="text-sm font-medium text-slate-600 dark:text-neutral-300">
                  Jarayonda
                </span>
              </div>
              <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {isLoading ? "..." : formatNumberSpaces(hold)}{" "}
                <span className="text-sm font-normal text-slate-500 dark:text-neutral-400">
                  so&apos;m
                </span>
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-neutral-400">
                Hali yakunlanmagan buyurtmalar (yangi, yo&apos;lda, yetkazilgan)
              </p>
            </div>

            {/* Card 2: Yetkazilgan (Cumulative Net Earned) */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900/90 sm:p-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/10 text-blue-500">
                  <Timer className="h-4 w-4" />
                </div>
                <span className="text-sm font-medium text-slate-600 dark:text-neutral-300">
                  Yetkazilgan
                </span>
              </div>
              <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {isLoading ? "..." : formatNumberSpaces(totalEarned)}{" "}
                <span className="text-sm font-normal text-slate-500 dark:text-neutral-400">
                  so&apos;m
                </span>
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-neutral-400">
                Platforma komissiyasidan keyingi hisoblangan jami sof tushum
              </p>
            </div>

            {/* Card 3: Oxirgi so'rov (Matches Screenshot 3 top card) */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900/90 sm:p-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-orange-500/25 bg-orange-500/10 text-orange-500">
                  <ArrowDownLeft className="h-4 w-4" />
                </div>
                <span className="text-sm font-medium text-slate-600 dark:text-neutral-300">
                  Oxirgi so&apos;rov
                </span>
              </div>
              <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {isLoading
                  ? "..."
                  : formatNumberSpaces(
                      latestPayout ? latestPayout.amount : totalWithdrawn
                    )}{" "}
                <span className="text-sm font-normal text-slate-500 dark:text-neutral-400">
                  so&apos;m
                </span>
              </p>
              {latestPayout ? (
                <p
                  className={cn(
                    "mt-2 flex items-center gap-1.5 text-xs font-medium",
                    latestPayout.status === "PAID"
                      ? "text-emerald-500"
                      : latestPayout.status === "REJECTED"
                      ? "text-rose-500"
                      : "text-amber-500"
                  )}
                >
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      latestPayout.status === "PAID"
                        ? "bg-emerald-500"
                        : latestPayout.status === "REJECTED"
                        ? "bg-rose-500"
                        : "bg-amber-500"
                    )}
                  />
                  <span>
                    #{latestPayout.id} ·{" "}
                    {getPayoutStatusLabel(latestPayout.status)}
                  </span>
                </p>
              ) : (
                <p className="mt-2 text-xs text-slate-500 dark:text-neutral-400">
                  Hali pul yechish so&apos;rovi yuborilmagan
                </p>
              )}
            </div>
          </div>

          {/* So'nggi so'rovlar card (Matches Screenshot 3) */}
          {renderPayoutRequestsCard()}

          {/* Balance Transaction Ledger */}
          {renderTransactionsCard(
            transactions,
            "Moliyaviy tranzaksiyalar tarixi",
            "Available va Hold balanslari bo'yicha barcha moliyaviy harakatlar"
          )}
        </>
      )}

      {activeTab === "sotuvlar" &&
        renderTransactionsCard(
          salesTransactions,
          "Sotuvlar va buyurtma tushumlari",
          "Buyurtmalar bo'yicha hisoblangan Hold va Available tushumlar"
        )}

      {activeTab === "sorovlar" && renderPayoutRequestsCard()}

      {activeTab === "tranzaksiya" &&
        renderTransactionsCard(
          transactions,
          "Balance Transaction Ledger",
          "Available va Hold balanslari bo'yicha barcha moliyaviy tranzaksiyalar"
        )}

      {/* Payout Request Modal (Connected to POST /api/finance/payouts/) */}
      {isPayoutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-neutral-800 bg-neutral-900 p-5 text-slate-100 shadow-2xl sm:p-6">
            <div className="mb-4 flex items-center justify-between border-b border-neutral-800 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/20 text-orange-400">
                  <Wallet className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    Mablag&apos;ni yechib olish
                  </h3>
                  <p className="text-xs text-neutral-400">
                    Mavjud balans: {formatSom(available)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPayoutModalOpen(false)}
                className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/60 p-3 text-xs text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handlePayoutSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  Yechib olish summasi (so&apos;m) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  step="any"
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  placeholder="Masalan: 500000"
                  className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white placeholder:text-neutral-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  Karta raqami yoki Hisob raqam (IBAN) *
                </label>
                <input
                  type="text"
                  required
                  value={destinationCard}
                  onChange={(e) => setDestinationCard(e.target.value)}
                  placeholder="8600 **** **** **** yoki 20208000..."
                  className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 font-mono text-sm text-white placeholder:text-neutral-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  Qabul qiluvchi (F.I.Sh. yoki MChJ nomi) *
                </label>
                <input
                  type="text"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Masalan: Aliyev Vali / Techno Trade MChJ"
                  className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 text-sm text-white placeholder:text-neutral-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-neutral-800 pt-4">
                <button
                  type="button"
                  onClick={() => setIsPayoutModalOpen(false)}
                  className="h-10 rounded-xl border border-neutral-700 bg-neutral-800 px-4 text-xs font-semibold text-neutral-300 transition hover:bg-neutral-700"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  disabled={createPayoutMutation.isPending}
                  className="h-10 rounded-xl bg-orange-500 px-5 text-xs font-bold text-white shadow-lg shadow-orange-500/25 transition hover:bg-orange-600 disabled:opacity-50"
                >
                  {createPayoutMutation.isPending
                    ? "Yuborilmoqda..."
                    : "So'rov yuborish"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
