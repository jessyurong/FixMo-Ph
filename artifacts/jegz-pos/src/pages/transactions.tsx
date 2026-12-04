import { useMemo, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import {
  useListTransactions,
  useGetTransactionStats,
  useDeleteTransaction,
  useUpdateTransactionStatus,
  useUpdateRepairStatus,
  useCompleteTransaction,
  useRecordDeposit,
  useCancelTransaction,
  repairStatusFor,
  REPAIR_STATUSES,
  type EnrichedTransaction,
  type TransactionStatus,
  type RepairStatus,
} from "@/lib/offline-api";
import { useQueryClient } from "@tanstack/react-query";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { printJobSlip, printReceipt, type PrintSource } from "@/lib/printing";
import {
  isSupabaseConfigured,
  legacyTrackingPageUrl,
  trackingPageUrl,
} from "@/lib/tracking-config";
import { useShopProfile, useGetSettings } from "@/lib/offline-api";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { PageHeader, StatGroup, Stat, SearchInput, ListSkeleton, EmptyState, ConfirmDialog } from "@/components/page";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  JOB_STATUS_META,
  REPAIR_STATUS_META,
  JobStatusBadge,
  PaymentStatusBadge,
} from "@/components/status-badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useToast } from "@/hooks/use-toast";
import {
  Trash2,
  CreditCard,
  Banknote,
  Clock,
  Smartphone,
  Wrench,
  CheckCircle2,
  Clock3,
  Bell,
  PencilLine,
  HandCoins,
  XCircle,
  Printer,
  ExternalLink,
  Receipt,
  MoreHorizontal,
  Copy,
  Check,
  Package,
  type LucideIcon,
} from "lucide-react";

type Period = "today" | "week" | "month" | "all";
type StatusFilter = "all" | "open" | "pending" | "in_progress" | "waiting_for_parts" | "pre_ordered" | "ready_for_pickup" | "completed" | "cancelled";

const OPEN_JOB_KEY = "jegz_open_job";
const isOpenTxn = (tx: EnrichedTransaction) => !["completed", "cancelled"].includes(tx.status);
const isCompletedTxn = (tx: EnrichedTransaction) => tx.status === "completed";
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

type RowAction = {
  label: string;
  icon: LucideIcon;
  variant: "default" | "outline";
  onClick: () => void;
  disabled?: boolean;
};

function FilterCount({ value }: { value: number }) {
  return (
    <span className="ml-1.5 hidden tabular-nums opacity-60 sm:inline" aria-hidden="true">
      {value}
    </span>
  );
}

function DetailFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="truncate text-sm text-foreground">{children}</p>
    </div>
  );
}

function TransactionMenu({
  tx,
  onPrint,
  onCopyTracking,
  onCopyJobNumber,
  onWaitingForParts,
  onCancel,
  onDelete,
  className,
}: {
  tx: EnrichedTransaction;
  onPrint: () => void;
  onCopyTracking: () => void;
  onCopyJobNumber: () => void;
  onWaitingForParts: () => void;
  onCancel: () => void;
  onDelete: () => void;
  className?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className={cn("h-8 w-8 shrink-0 text-muted-foreground", className)}
          aria-label="More actions"
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={onPrint}>
          <Printer className="mr-2 h-4 w-4" />
          {isCompletedTxn(tx) ? "Print Receipt" : "Print Job Slip"}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onCopyTracking}>
          <ExternalLink className="mr-2 h-4 w-4" />
          Copy Tracking Link
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onCopyJobNumber}>
          <Copy className="mr-2 h-4 w-4" />
          Copy Job Number
        </DropdownMenuItem>
        {isOpenTxn(tx) && (
          <>
            <DropdownMenuSeparator />
            {tx.status === "in_progress" && (
              <DropdownMenuItem onClick={onWaitingForParts}>
                <Package className="mr-2 h-4 w-4" />
                Waiting for Parts
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onClick={onCancel}
              className="text-warning focus:text-warning"
            >
              <XCircle className="mr-2 h-4 w-4" />
              Cancel Job
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={onDelete}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 className="mr-2 h-4 w-4" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function TransactionsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const shopProfile = useShopProfile();
  const { data: settings } = useGetSettings();

  const [period, setPeriod] = useState<Period>("today");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [detailsId, setDetailsId] = useState<number | null>(null);

  // Fetch every status for the period so the filter tabs can show live counts,
  // then narrow locally. The list is already fully loaded from IndexedDB.
  const { data: transactions = [], isLoading: isLoadingTx, refetch: refetchTx } = useListTransactions({
    period,
    search,
  });
  const { data: stats, refetch: refetchStats } = useGetTransactionStats({ period });

  const deleteTransaction = useDeleteTransaction();
  const updateStatus = useUpdateTransactionStatus();
  const updateRepairStatus = useUpdateRepairStatus();
  const completeJob = useCompleteTransaction();
  const recordDeposit = useRecordDeposit();
  const cancelJob = useCancelTransaction();

  const displayData = useMemo(() => {
    if (statusFilter === "all") return transactions;
    if (statusFilter === "open") return transactions.filter(isOpenTxn);
    return transactions.filter((tx) => tx.status === statusFilter);
  }, [transactions, statusFilter]);

  const counts = useMemo(
    () => ({
      all: transactions.length,
      open: transactions.filter(isOpenTxn).length,
      pending: transactions.filter((tx) => tx.status === "pending").length,
      ready: transactions.filter((tx) => tx.status === "ready_for_pickup").length,
      completed: transactions.filter((tx) => tx.status === "completed").length,
      cancelled: transactions.filter((tx) => tx.status === "cancelled").length,
    }),
    [transactions],
  );

  // Complete dialog state
  const [completeTx, setCompleteTx] = useState<EnrichedTransaction | null>(null);
  const [completePayMethod, setCompletePayMethod] = useState<"cash" | "gcash">("cash");
  const [completeCashReceived, setCompleteCashReceived] = useState<number>(0);

  // Deposit dialog state
  const [depositTx, setDepositTx] = useState<EnrichedTransaction | null>(null);
  const [depositAmount, setDepositAmount] = useState("");
  const [depositNote, setDepositNote] = useState("");
  const [depositMethod, setDepositMethod] = useState<"cash" | "gcash">("cash");

  // Details drawer — keep the id so the open sheet stays in sync after a refetch.
  const detailsTx = detailsId != null ? transactions.find((tx) => tx.id === detailsId) ?? null : null;

  // Confirm delete / cancel dialog
  const [confirmAction, setConfirmAction] = useState<{
    type: "delete" | "cancel";
    tx: EnrichedTransaction;
  } | null>(null);

  const refresh = () => {
    refetchTx();
    refetchStats();
  };
  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ["transactions"] });
    queryClient.invalidateQueries({ queryKey: ["transactionStats"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["cashDrawer"] });
    queryClient.invalidateQueries({ queryKey: ["gcashDrawer"] });
    refresh();
  };

  const handleDelete = (tx: EnrichedTransaction) => {
    setConfirmAction({ type: "delete", tx });
  };

  const handleConfirmAction = () => {
    if (!confirmAction) return;
    const { type, tx } = confirmAction;
    if (type === "delete") {
      deleteTransaction.mutate(
        { id: tx.id },
        {
          onSuccess: () => {
            toast({ title: "Transaction deleted" });
            if (detailsId === tx.id) setDetailsId(null);
            setConfirmAction(null);
            refreshAll();
          },
          onError: (error) => {
            toast({ title: "Delete failed", description: errMsg(error), variant: "destructive" });
          },
        },
      );
      return;
    }
    cancelJob.mutate(
      { id: tx.id },
      {
        onSuccess: () => {
          toast({ title: "Job cancelled" });
          setConfirmAction(null);
          refreshAll();
        },
        onError: (error) => {
          toast({ title: "Cancel failed", description: errMsg(error), variant: "destructive" });
        },
      },
    );
  };

  const copyJobNumber = async (jobNumber: string) => {
    try {
      await navigator.clipboard.writeText(jobNumber);
      toast({ title: `Copied ${jobNumber}` });
    } catch {
      toast({ title: "Could not copy job number", variant: "destructive" });
    }
  };

  const advanceStatus = (tx: EnrichedTransaction, status: TransactionStatus) => {
    updateStatus.mutate(
      { id: tx.id, status },
      {
        onSuccess: () => {
          toast({ title: `Job marked as ${JOB_STATUS_META[status]?.label || status}` });
          refreshAll();
        },
        onError: (error) => {
          toast({ title: "Update failed", description: errMsg(error), variant: "destructive" });
        },
      },
    );
  };

  const changeRepairStatus = (tx: EnrichedTransaction, repairStatus: RepairStatus) => {
    updateRepairStatus.mutate(
      { id: tx.id, repairStatus },
      {
        onSuccess: () => {
          toast({
            title: "Repair status updated",
            description: `${tx.jobNumber || `Job #${tx.id}`} → ${REPAIR_STATUS_META[repairStatus].label}`,
          });
          refreshAll();
        },
        onError: (error) => {
          toast({ title: "Update failed", description: errMsg(error), variant: "destructive" });
        },
      },
    );
  };

  const openInPos = (id: number) => {
    sessionStorage.setItem(OPEN_JOB_KEY, String(id));
    setLocation("/pos");
  };

  const openCompleteDialog = (tx: EnrichedTransaction) => {
    setCompleteTx(tx);
    setCompletePayMethod("cash");
    setCompleteCashReceived(0);
  };

  /** One forward action per job state — everything else lives in the drawer. */
  const actionFor = (tx: EnrichedTransaction): RowAction | null => {
    if (tx.status === "pending") {
      return {
        label: "Start",
        icon: Clock3,
        variant: "outline",
        onClick: () => advanceStatus(tx, "in_progress"),
        disabled: updateStatus.isPending,
      };
    }
    if (["in_progress", "waiting_for_parts", "pre_ordered"].includes(tx.status)) {
      return {
        label: "Mark ready",
        icon: Bell,
        variant: "outline",
        onClick: () => advanceStatus(tx, "ready_for_pickup"),
        disabled: updateStatus.isPending,
      };
    }
    if (tx.status === "ready_for_pickup") {
      return {
        label: "Complete",
        icon: CheckCircle2,
        variant: "default",
        onClick: () => openCompleteDialog(tx),
        disabled: completeJob.isPending,
      };
    }
    return null;
  };

  const handleConfirmComplete = () => {
    if (!completeTx) return;
    const remaining = Math.max(0, (completeTx.total || 0) - (completeTx.amountPaid || 0));
    completeJob.mutate(
      {
        id: completeTx.id,
        data: { items: [], total: completeTx.total || 0 },
        paymentMethod: completePayMethod,
        cashReceived: completePayMethod === "cash" ? (completeCashReceived > 0 ? completeCashReceived : remaining) : undefined,
      },
      {
        onSuccess: () => {
          toast({ title: "Job complete — payment recorded in drawer!" });
          setCompleteTx(null);
          refreshAll();
        },
        onError: (error) => {
          toast({ title: "Could not complete job", description: errMsg(error), variant: "destructive" });
        },
      },
    );
  };

  const submitDeposit = () => {
    if (!depositTx) return;
    const amount = Math.round(Number(depositAmount) * 100) / 100;
    if (!amount || amount <= 0) {
      toast({ title: "Enter a valid deposit amount", variant: "destructive" });
      return;
    }
    recordDeposit.mutate(
      { id: depositTx.id, data: { amount, method: depositMethod, note: depositNote || undefined } },
      {
        onSuccess: () => {
          toast({ title: "Deposit recorded", description: `${formatCurrency(amount)} added to the job.` });
          setDepositTx(null);
          setDepositAmount("");
          setDepositNote("");
          refreshAll();
        },
        onError: (error) => {
          toast({ title: "Deposit failed", description: errMsg(error), variant: "destructive" });
        },
      },
    );
  };

  const handleCancel = (tx: EnrichedTransaction) => {
    setConfirmAction({ type: "cancel", tx });
  };
  const changeAmount = completeTx && completePayMethod === "cash"
    ? Math.max(0, completeCashReceived - Math.max(0, (completeTx.total || 0) - (completeTx.amountPaid || 0)))
    : 0;

  const txToPrintSource = (tx: EnrichedTransaction): PrintSource => ({
    id: tx.id,
    jobNumber: tx.jobNumber,
    trackingToken: tx.trackingToken,
    status: tx.status,
    customerName: tx.customerName,
    customerPhone: tx.customerPhone,
    phoneBrand: tx.phoneBrand,
    phoneModel: tx.phoneModel,
    devicePasscode: (tx as any).devicePasscode,
    technicianName: tx.technicianName,
    createdAt: tx.createdAt,
    completedAt: tx.completedAt,
    items: (tx.items || []).map((i) => ({
      type: i.type,
      name: i.name,
      quantity: i.quantity,
      price: i.price,
      isPreOrder: i.isPreOrder,
      isCustom: i.isCustom,
    })),
    total: tx.total,
    amountPaid: tx.amountPaid,
    remainingBalance: tx.remainingBalance,
    paymentMethod: tx.paymentMethod,
    paymentStatus: tx.paymentStatus,
    hasPreOrder: tx.hasPreOrder,
  });

  const handlePrint = (tx: EnrichedTransaction) => {
    const source = txToPrintSource(tx);
    if (isCompletedTxn(tx)) printReceipt(shopProfile, settings, source);
    else printJobSlip(shopProfile, settings, source);
  };

  const handleShareTrackingLink = async (tx: EnrichedTransaction) => {
    const liveTokenUrl = trackingPageUrl(tx.trackingToken);
    const trackingUrl = liveTokenUrl || legacyTrackingPageUrl(tx.jobNumber || tx.id);
    try {
      await navigator.clipboard.writeText(trackingUrl);
      toast({
        title: "Tracking link copied!",
        description:
          liveTokenUrl && isSupabaseConfigured()
            ? "This link updates live from any device."
            : "Local link copied. Configure Supabase for cross-device tracking.",
      });
    } catch {
      toast({ title: "Could not copy tracking link", description: trackingUrl, variant: "destructive" });
    }
  };

  const detailsRemaining = detailsTx
    ? Math.max(0, detailsTx.remainingBalance ?? (detailsTx.total || 0) - (detailsTx.amountPaid || 0))
    : 0;
  const detailsRepairStatus = detailsTx ? repairStatusFor(detailsTx) : null;
  const detailsCanDeposit = Boolean(detailsTx && isOpenTxn(detailsTx) && detailsRemaining > 0);
  const detailsAction = detailsTx ? actionFor(detailsTx) : null;
  const DetailsActionIcon = detailsAction?.icon;

  return (
    <div className="flex flex-col gap-4 lg:h-full lg:min-h-0">
      <PageHeader
        title="Transaction History"
        description="Every job, payment, and repair status in one place."
        className="shrink-0"
        actions={
          <Tabs value={period} onValueChange={(v) => setPeriod(v as Period)}>
            <TabsList className="grid w-full grid-cols-4 sm:w-[340px]">
              <TabsTrigger value="today">Today</TabsTrigger>
              <TabsTrigger value="week">Week</TabsTrigger>
              <TabsTrigger value="month">Month</TabsTrigger>
              <TabsTrigger value="all">All</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />

      {stats && (
        <StatGroup columns={6} className="shrink-0">
          <Stat label="Total Sales" value={formatCurrency(stats.totalSales)} tone="accent" />
          <Stat label="Total Profit" value={formatCurrency(stats.totalProfit)} tone="success" />
          <Stat label="Jobs Done" value={String(stats.count)} />
          <Stat label="Open Jobs" value={String(stats.pendingJobs ?? stats.pending ?? 0)} tone="warning" />
          <Stat label="Deposits Held" value={formatCurrency(stats.depositTotal ?? 0)} tone="info" />
          <Stat label="Outstanding" value={formatCurrency(stats.outstandingTotal ?? 0)} tone="danger" />
        </StatGroup>
      )}

      <div className="flex min-h-0 lg:flex-1">
        <Card className="flex flex-col overflow-hidden lg:min-h-0 lg:flex-1">
          <CardHeader className="flex shrink-0 flex-row flex-wrap items-center gap-2 space-y-0 border-b border-border/60 py-3">
            <SearchInput
              placeholder="Search by customer, phone, model, or job #..."
              containerClassName="min-w-[200px] flex-1 sm:max-w-md"
              value={search}
              onValueChange={setSearch}
            />
            <div className="w-full sm:w-auto">
              <Tabs value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
                <TabsList className="h-auto w-full flex-wrap justify-start sm:h-9 sm:w-auto sm:flex-nowrap sm:justify-center">
                  <TabsTrigger value="all">
                    All<FilterCount value={counts.all} />
                  </TabsTrigger>
                  <TabsTrigger value="open">
                    Open<FilterCount value={counts.open} />
                  </TabsTrigger>
                  <TabsTrigger value="pending">
                    Pending<FilterCount value={counts.pending} />
                  </TabsTrigger>
                  <TabsTrigger value="ready_for_pickup">
                    Ready<FilterCount value={counts.ready} />
                  </TabsTrigger>
                  <TabsTrigger value="completed">
                    Completed<FilterCount value={counts.completed} />
                  </TabsTrigger>
                  <TabsTrigger value="cancelled">
                    Cancelled<FilterCount value={counts.cancelled} />
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </CardHeader>
          <CardContent className="p-0 lg:min-h-0 lg:flex-1">
            <ScrollArea className="lg:h-full">
              {isLoadingTx ? (
                <ListSkeleton rows={6} />
              ) : displayData.length === 0 ? (
                <EmptyState
                  icon={Receipt}
                  title="No transactions found"
                  description={
                    search || statusFilter !== "all"
                      ? "Try a different search, period, or status filter."
                      : "New POS sales and pending jobs will appear here."
                  }
                  action={
                    search ? (
                      <Button variant="outline" size="sm" onClick={() => setSearch("")}>
                        Clear search
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="divide-y divide-border/60">
                  {displayData.map((tx) => {
                    const remaining = Math.max(
                      0,
                      tx.remainingBalance ?? (tx.total || 0) - (tx.amountPaid || 0),
                    );
                    const jobLabel = tx.jobNumber || `Job #${tx.id}`;
                    const action = actionFor(tx);
                    const ActionIcon = action?.icon;

                    return (
                      <div
                        key={tx.id}
                        className="group relative flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-muted/25 sm:flex-row sm:items-center"
                      >
                        {/* Whole-row target kept as a real button for keyboard + screen readers. */}
                        <button
                          type="button"
                          onClick={() => setDetailsId(tx.id)}
                          className="absolute inset-0 z-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                          aria-label={`View ${jobLabel} for ${tx.customerName || tx.customer || "Walk-in"}`}
                        />

                        <div className="pointer-events-none relative z-10 flex min-w-0 flex-1 items-center gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <p className="truncate text-sm font-semibold text-foreground">
                                {tx.customerName || tx.customer || "Walk-in"}
                              </p>
                              <JobStatusBadge status={tx.status} />
                              {tx.hasPreOrder && <Badge variant="outline">Pre-order</Badge>}
                            </div>

                            <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                              <span className="flex min-w-0 items-center gap-1">
                                <Smartphone className="h-3 w-3 shrink-0" />
                                <span className="truncate">{tx.displayModel || "Device not set"}</span>
                              </span>
                              <span className="flex items-center gap-1">
                                <Wrench className="h-3 w-3 shrink-0" />
                                {tx.technicianName || "No technician"}
                              </span>
                              <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3 shrink-0" />
                                {formatDate(tx.createdAt ?? "")}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                                {jobLabel}
                              </span>
                            </div>

                          </div>

                          <div className="hidden shrink-0 text-right sm:block">
                            <p className="text-base font-semibold tabular-nums text-foreground">
                              {formatCurrency(tx.total || 0)}
                            </p>
                            <div className="mt-0.5 flex items-center justify-end gap-2">
                              <PaymentStatusBadge status={tx.paymentStatus} method={tx.paymentMethod} />
                              {tx.paymentStatus === "partial" && remaining > 0 && (
                                <span className="text-xs font-medium tabular-nums text-destructive">
                                  Bal {formatCurrency(remaining)}
                                </span>
                              )}
                            </div>
                            {isCompletedTxn(tx) && (
                              <p className="mt-0.5 text-xs tabular-nums text-success">
                                Profit {formatCurrency(tx.profit || 0)}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="relative z-10 flex w-full items-center justify-between gap-2 sm:w-auto sm:shrink-0 sm:justify-end">
                          <div className="flex flex-wrap items-center gap-2 sm:hidden">
                            <span className="text-sm font-semibold tabular-nums text-foreground">
                              {formatCurrency(tx.total || 0)}
                            </span>
                            <PaymentStatusBadge status={tx.paymentStatus} method={tx.paymentMethod} />
                            {tx.paymentStatus === "partial" && remaining > 0 && (
                              <span className="text-xs font-medium tabular-nums text-destructive">
                                Bal {formatCurrency(remaining)}
                              </span>
                            )}
                            {isCompletedTxn(tx) && (
                              <span className="text-xs tabular-nums text-success">
                                Profit {formatCurrency(tx.profit || 0)}
                              </span>
                            )}
                          </div>
                          <div className="ml-auto flex items-center gap-1">
                            {action && ActionIcon && (
                              <Button
                                type="button"
                                size="sm"
                                variant={action.variant}
                                className="h-8 gap-1.5 text-xs"
                                onClick={action.onClick}
                                disabled={action.disabled}
                              >
                                <ActionIcon className="h-3.5 w-3.5" />
                                {action.label}
                              </Button>
                            )}
                            <TransactionMenu
                              tx={tx}
                              onPrint={() => handlePrint(tx)}
                              onCopyTracking={() => void handleShareTrackingLink(tx)}
                              onCopyJobNumber={() => void copyJobNumber(jobLabel)}
                              onWaitingForParts={() => advanceStatus(tx, "waiting_for_parts")}
                              onCancel={() => handleCancel(tx)}
                              onDelete={() => handleDelete(tx)}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </ScrollArea>
          </CardContent>
        </Card>
      </div>

      {/* Complete Dialog */}
      <Dialog open={Boolean(completeTx)} onOpenChange={(open) => !open && setCompleteTx(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-success" />
              Complete Job — Collect Payment
            </DialogTitle>
          </DialogHeader>
          {completeTx && (
            <div className="space-y-4 py-2">
              <div className="bg-muted/40 rounded-lg p-3 text-sm space-y-1">
                <div className="font-semibold text-base">{completeTx.customerName}</div>
                <div className="text-muted-foreground">
                  {completeTx.jobNumber} · {completeTx.customerPhone || ""} {completeTx.phoneModel || ""} · Tech: {completeTx.technicianName || "None"}
                </div>
                <div className="flex justify-between">
                  <span>Total</span>
                  <span className="font-semibold">{formatCurrency(completeTx.total || 0)}</span>
                </div>
                {completeTx.amountPaid ? (
                  <div className="flex justify-between">
                    <span>Already paid (deposits)</span>
                    <span className="font-semibold text-info">{formatCurrency(completeTx.amountPaid)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between border-t border-dashed pt-1">
                  <span className="font-semibold">Balance due</span>
                  <span className="font-semibold text-primary">{formatCurrency(Math.max(0, (completeTx.total || 0) - (completeTx.amountPaid || 0)))}</span>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Payment Method</Label>
                <div className="flex gap-2">
                  <Button variant={completePayMethod === "cash" ? "default" : "outline"} className="flex-1" onClick={() => setCompletePayMethod("cash")}>
                    <Banknote className="mr-2 h-4 w-4" />CASH
                  </Button>
                  <Button variant={completePayMethod === "gcash" ? "default" : "outline"} className="flex-1" onClick={() => setCompletePayMethod("gcash")}>
                    <CreditCard className="mr-2 h-4 w-4" />GCASH
                  </Button>
                </div>
              </div>

              {completePayMethod === "cash" && (
                <div className="space-y-2">
                  <Label>Cash Received (₱)</Label>
                  <Input
                    type="number"
                    value={completeCashReceived || ""}
                    onChange={(e) => setCompleteCashReceived(parseFloat(e.target.value) || 0)}
                    placeholder={String(Math.max(0, (completeTx.total || 0) - (completeTx.amountPaid || 0)))}
                    className="text-lg font-semibold"
                    autoFocus
                  />
                  {completeCashReceived > 0 && (
                    <div className={`text-sm font-semibold ${changeAmount >= 0 ? "text-success" : "text-destructive"}`}>
                      {changeAmount >= 0 ? `Change: ${formatCurrency(changeAmount)}` : `Short by: ${formatCurrency(Math.abs(changeAmount))}`}
                    </div>
                  )}
                </div>
              )}

              <p className="text-xs text-muted-foreground">
                Payment will be recorded in the <strong>{completePayMethod === "gcash" ? "GCash" : "Cash"} Drawer</strong>.
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCompleteTx(null)}>Cancel</Button>
            <Button
              className="gap-2"
              onClick={handleConfirmComplete}
              disabled={completeJob.isPending}
            >
              <CheckCircle2 className="h-4 w-4" />
              {completeJob.isPending ? "Saving..." : "Confirm Complete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Deposit Dialog */}
      <Dialog open={Boolean(depositTx)} onOpenChange={(open) => !open && setDepositTx(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HandCoins className="h-5 w-5 text-info" />
              Record Deposit
            </DialogTitle>
          </DialogHeader>
          {depositTx && (
            <div className="space-y-4 py-2">
              <div className="bg-muted/40 rounded-lg p-3 text-sm space-y-1">
                <div className="font-semibold">{depositTx.customerName}</div>
                <div className="flex justify-between">
                  <span>Total</span><span className="font-semibold">{formatCurrency(depositTx.total || 0)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Paid so far</span><span className="font-semibold text-info">{formatCurrency(depositTx.amountPaid || 0)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Remaining</span><span className="font-semibold text-destructive">{formatCurrency(depositTx.remainingBalance ?? 0)}</span>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Deposit amount (₱)</Label>
                <Input type="number" min={0} value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} placeholder="0.00" autoFocus />
              </div>
              <div className="space-y-2">
                <Label>Method</Label>
                <div className="flex gap-2">
                  <Button variant={depositMethod === "cash" ? "default" : "outline"} className="flex-1" onClick={() => setDepositMethod("cash")}>
                    <Banknote className="mr-2 h-4 w-4" />Cash
                  </Button>
                  <Button variant={depositMethod === "gcash" ? "default" : "outline"} className="flex-1" onClick={() => setDepositMethod("gcash")}>
                    <CreditCard className="mr-2 h-4 w-4" />GCash
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Note (optional)</Label>
                <Textarea rows={2} value={depositNote} onChange={(e) => setDepositNote(e.target.value)} />
              </div>
              <Button className="w-full" onClick={submitDeposit} disabled={recordDeposit.isPending}>
                {recordDeposit.isPending ? "Recording..." : "Record deposit"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Job details drawer */}
      <Sheet open={Boolean(detailsTx)} onOpenChange={(open) => !open && setDetailsId(null)}>
        <SheetContent
          side="center"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-[480px]"
        >
          {detailsTx && (
            <>
              <SheetHeader className="items-start space-y-1.5 border-b border-border/60 py-4 pl-5 pr-14 text-left">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="font-mono">{detailsTx.jobNumber || `Job #${detailsTx.id}`}</span>
                  <button
                    type="button"
                    onClick={() => void copyJobNumber(detailsTx.jobNumber || `Job #${detailsTx.id}`)}
                    title="Copy job number"
                    className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                </div>
                <SheetTitle className="text-left text-xl">
                  {detailsTx.customerName || detailsTx.customer || "Walk-in"}
                </SheetTitle>
                <SheetDescription className="text-left">
                  {[detailsTx.displayModel, detailsTx.displayPhone].filter(Boolean).join(" · ") ||
                    "Walk-in job"}
                </SheetDescription>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <JobStatusBadge status={detailsTx.status} />
                  <PaymentStatusBadge
                    status={detailsTx.paymentStatus}
                    method={detailsTx.paymentMethod}
                  />
                  {detailsTx.hasPreOrder && <Badge variant="outline">Pre-order</Badge>}
                </div>
              </SheetHeader>

              <ScrollArea className="min-h-0 flex-1">
                <div className="space-y-5 px-5 py-4">
                  <section className="grid grid-cols-2 gap-3 rounded-lg border border-border/60 bg-muted/20 p-3">
                    <DetailFact label="Technician">
                      {detailsTx.technicianName || "None"}
                    </DetailFact>
                    <DetailFact label="Phone">
                      {detailsTx.customerPhone || "—"}
                    </DetailFact>
                    <DetailFact label="Created">
                      {formatDate(detailsTx.createdAt ?? "")}
                    </DetailFact>
                    <DetailFact label="Finished">
                      {detailsTx.completedAt ? formatDate(detailsTx.completedAt) : "—"}
                    </DetailFact>
                    {(detailsTx as any).devicePasscode && (
                      <DetailFact label="Passcode">
                        <span className="font-mono">{(detailsTx as any).devicePasscode}</span>
                      </DetailFact>
                    )}
                  </section>

                  {isOpenTxn(detailsTx) && detailsRepairStatus && (
                    <section>
                      <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <Wrench className="h-3.5 w-3.5" />
                        Repair progress
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        {REPAIR_STATUSES.map((status) => {
                          const active = detailsRepairStatus === status;
                          return (
                            <Button
                              key={status}
                              type="button"
                              size="sm"
                              variant={active ? "secondary" : "outline"}
                              className="h-8 justify-start gap-1.5 px-2 text-xs font-medium"
                              onClick={() => changeRepairStatus(detailsTx, status)}
                              disabled={updateRepairStatus.isPending}
                              aria-pressed={active}
                            >
                              {active ? (
                                <Check className="h-3 w-3 shrink-0 text-primary" />
                              ) : (
                                <span className="h-3 w-3 shrink-0" aria-hidden="true" />
                              )}
                              <span className="truncate">{REPAIR_STATUS_META[status].label}</span>
                            </Button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  <section>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Items
                    </p>
                    <div className="mt-2 divide-y divide-border/60 rounded-lg border border-border/60">
                      {(detailsTx.items ?? []).length === 0 ? (
                        <p className="px-3 py-2 text-sm text-muted-foreground">
                          No items recorded
                        </p>
                      ) : (
                        (detailsTx.items ?? []).map((item, index) => (
                          <div
                            key={`${item.name}-${index}`}
                            className="flex items-start justify-between gap-3 px-3 py-2 text-sm"
                          >
                            <div className="min-w-0">
                              <p className="truncate">{item.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {item.quantity} × {formatCurrency(item.price || 0)}
                                {item.isPreOrder ? " · Pre-order" : ""}
                                {item.isCustom ? " · Custom" : ""}
                              </p>
                            </div>
                            <span className="shrink-0 font-medium tabular-nums">
                              {formatCurrency((item.price || 0) * (item.quantity || 1))}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </section>

                  <section className="space-y-1 rounded-lg border border-border/60 p-3 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Total</span>
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(detailsTx.total || 0)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Paid</span>
                      <span className="tabular-nums">
                        {formatCurrency(detailsTx.amountPaid || 0)}
                      </span>
                    </div>
                    {detailsRemaining > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Balance</span>
                        <span className="font-medium tabular-nums text-destructive">
                          {formatCurrency(detailsRemaining)}
                        </span>
                      </div>
                    )}
                    {isCompletedTxn(detailsTx) && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Profit</span>
                        <span className="font-medium tabular-nums text-success">
                          {formatCurrency(detailsTx.profit || 0)}
                        </span>
                      </div>
                    )}
                  </section>

                  {(detailsTx.customerComplaint ||
                    detailsTx.diagnosis ||
                    detailsTx.technicianNotes ||
                    detailsTx.notes) && (
                    <section className="space-y-3 text-sm">
                      {detailsTx.customerComplaint && (
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            Customer complaint
                          </p>
                          <p className="mt-0.5 whitespace-pre-wrap">{detailsTx.customerComplaint}</p>
                        </div>
                      )}
                      {detailsTx.diagnosis && (
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            Diagnosis
                          </p>
                          <p className="mt-0.5 whitespace-pre-wrap">{detailsTx.diagnosis}</p>
                        </div>
                      )}
                      {detailsTx.technicianNotes && (
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            Technician notes
                          </p>
                          <p className="mt-0.5 whitespace-pre-wrap">{detailsTx.technicianNotes}</p>
                        </div>
                      )}
                      {detailsTx.notes && (
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            Notes
                          </p>
                          <p className="mt-0.5 whitespace-pre-wrap">{detailsTx.notes}</p>
                        </div>
                      )}
                    </section>
                  )}
                </div>
              </ScrollArea>

              <SheetFooter className="flex-col gap-2 border-t border-border/60 px-5 py-4 sm:flex-col sm:space-x-0">
                {detailsAction && DetailsActionIcon ? (
                  <Button
                    type="button"
                    variant={detailsAction.variant}
                    className="w-full"
                    onClick={detailsAction.onClick}
                    disabled={detailsAction.disabled}
                  >
                    <DetailsActionIcon className="h-4 w-4" />
                    {detailsAction.label}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={() => handlePrint(detailsTx)}
                  >
                    <Printer className="h-4 w-4" />
                    {isCompletedTxn(detailsTx) ? "Print Receipt" : "Print Job Slip"}
                  </Button>
                )}

                <div className="flex items-center gap-2">
                  {isOpenTxn(detailsTx) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-9 flex-1 gap-1.5 text-xs"
                      onClick={() => openInPos(detailsTx.id)}
                    >
                      <PencilLine className="h-3.5 w-3.5" />
                      Open in POS
                    </Button>
                  )}
                  {detailsCanDeposit && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-9 flex-1 gap-1.5 text-xs"
                      onClick={() => setDepositTx(detailsTx)}
                    >
                      <HandCoins className="h-3.5 w-3.5" />
                      Deposit
                    </Button>
                  )}
                  <TransactionMenu
                    tx={detailsTx}
                    onPrint={() => handlePrint(detailsTx)}
                    onCopyTracking={() => void handleShareTrackingLink(detailsTx)}
                    onCopyJobNumber={() =>
                      void copyJobNumber(detailsTx.jobNumber || `Job #${detailsTx.id}`)
                    }
                    onWaitingForParts={() =>
                      advanceStatus(detailsTx, "waiting_for_parts")
                    }
                    onCancel={() => handleCancel(detailsTx)}
                    onDelete={() => handleDelete(detailsTx)}
                    className="ml-auto"
                  />
                </div>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>


      <ConfirmDialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => { if (!open) setConfirmAction(null); }}
        variant="destructive"
        loading={deleteTransaction.isPending || cancelJob.isPending}
        title={
          confirmAction?.type === "cancel"
            ? `Cancel ${confirmAction.tx.jobNumber || `job #${confirmAction.tx.id}`}?`
            : `Delete ${confirmAction?.tx.jobNumber || `job #${confirmAction?.tx.id}`}?`
        }
        description={
          confirmAction?.type === "cancel"
            ? "Stock reservations for this job will be released."
            : confirmAction && isOpenTxn(confirmAction.tx)
              ? "Stock reservations for this pending job will be released. This cannot be undone."
              : confirmAction && isCompletedTxn(confirmAction.tx)
                ? "Stock from this completed job will be restored to inventory. This cannot be undone."
                : "This transaction will be permanently removed. This cannot be undone."
        }
        confirmLabel={confirmAction?.type === "cancel" ? "Cancel Job" : "Delete"}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
}
