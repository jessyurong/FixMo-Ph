import { useState } from "react";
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
import { formatCurrency, formatDate } from "@/lib/utils";
import { printJobSlip, printReceipt, type PrintSource } from "@/lib/printing";
import {
  isSupabaseConfigured,
  legacyTrackingPageUrl,
  trackingPageUrl,
} from "@/lib/tracking-config";
import { useShopProfile, useGetSettings } from "@/lib/offline-api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  JOB_STATUS_META,
  REPAIR_STATUS_META,
  JobStatusBadge,
  RepairStatusBadge,
  PaymentStatusBadge,
} from "@/components/status-badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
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
  Eye,
  PencilLine,
  HandCoins,
  XCircle,
  User2,
  Printer,
  ExternalLink,
  Receipt,
  MoreHorizontal,
  Copy,
} from "lucide-react";

type Period = "today" | "week" | "month" | "all";
type StatusFilter = "all" | "open" | "pending" | "in_progress" | "waiting_for_parts" | "pre_ordered" | "ready_for_pickup" | "completed" | "cancelled";

const OPEN_JOB_KEY = "jegz_open_job";
const isOpenTxn = (tx: EnrichedTransaction) => !["completed", "cancelled"].includes(tx.status);
const isCompletedTxn = (tx: EnrichedTransaction) => tx.status === "completed";
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function TransactionsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const shopProfile = useShopProfile();
  const { data: settings } = useGetSettings();

  const [period, setPeriod] = useState<Period>("today");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const { data: transactions = [], isLoading: isLoadingTx, refetch: refetchTx } = useListTransactions({
    period,
    search,
    status: statusFilter === "all" || statusFilter === "open" ? undefined : statusFilter,
  });
  const { data: stats, refetch: refetchStats } = useGetTransactionStats({ period });

  const deleteTransaction = useDeleteTransaction();
  const updateStatus = useUpdateTransactionStatus();
  const updateRepairStatus = useUpdateRepairStatus();
  const completeJob = useCompleteTransaction();
  const recordDeposit = useRecordDeposit();
  const cancelJob = useCancelTransaction();

  const filtered = statusFilter === "open" ? transactions.filter(isOpenTxn) : transactions;

  // Complete dialog state
  const [completeTx, setCompleteTx] = useState<EnrichedTransaction | null>(null);
  const [completePayMethod, setCompletePayMethod] = useState<"cash" | "gcash">("cash");
  const [completeCashReceived, setCompleteCashReceived] = useState<number>(0);

  // Deposit dialog state
  const [depositTx, setDepositTx] = useState<EnrichedTransaction | null>(null);
  const [depositAmount, setDepositAmount] = useState("");
  const [depositNote, setDepositNote] = useState("");
  const [depositMethod, setDepositMethod] = useState<"cash" | "gcash">("cash");

  // Details dialog
  const [detailsTx, setDetailsTx] = useState<EnrichedTransaction | null>(null);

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
const displayData = filtered || [];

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

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100dvh-7.5rem)]">
      <PageHeader
        title="Transaction History"
        description="Every job, payment, and repair status in one place."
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

      <div className="flex min-h-0 flex-1 gap-4">
        <Card className="flex h-[65vh] flex-col overflow-hidden lg:h-auto lg:min-h-0 lg:flex-1">
          <CardHeader className="flex shrink-0 flex-row flex-wrap items-center gap-2 space-y-0 border-b border-border/60 py-3">
            <SearchInput
              placeholder="Search by customer, phone, model, or job #..."
              containerClassName="min-w-[200px] flex-1 sm:max-w-md"
              value={search}
              onValueChange={setSearch}
            />
            <div className="w-full overflow-x-auto sm:w-auto">
              <Tabs value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
                <TabsList>
                  <TabsTrigger value="all">All</TabsTrigger>
                  <TabsTrigger value="open">Open</TabsTrigger>
                  <TabsTrigger value="pending">Pending</TabsTrigger>
                  <TabsTrigger value="ready_for_pickup">Ready</TabsTrigger>
                  <TabsTrigger value="completed">Completed</TabsTrigger>
                  <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </CardHeader>
          <CardContent className="min-h-0 flex-1 p-0">
            <ScrollArea className="h-full">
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
                    const repairStatus = repairStatusFor(tx);
                    return (
                      <div key={tx.id} className="px-4 py-3.5 transition-colors hover:bg-muted/25">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <p className="text-sm font-semibold text-foreground">
                              {tx.customerName || tx.customer || "Walk-in"}
                            </p>
                            {(tx.customerPhone || tx.unit) && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                                <Smartphone className="h-3 w-3" />{tx.customerPhone || tx.unit}
                              </span>
                            )}
                            {tx.phoneModel && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                                <Smartphone className="h-3 w-3" />{tx.phoneModel}
                              </span>
                            )}
                            <JobStatusBadge status={tx.status} />
                            <RepairStatusBadge status={repairStatus} />
                            <PaymentStatusBadge status={tx.paymentStatus} method={tx.paymentMethod} />
                            {tx.hasPreOrder && <Badge variant="outline">Pre-order</Badge>}
                          </div>
                          <div className="text-right">
                            <p className="text-base font-semibold tabular-nums text-foreground">
                              {formatCurrency(tx.total || 0)}
                            </p>
                            {isCompletedTxn(tx) && (
                              <p className="mt-0.5 text-xs text-success">
                                Profit {formatCurrency(tx.profit || 0)}
                              </p>
                            )}
                            {tx.paymentStatus === "partial" && tx.remainingBalance !== undefined && (
                              <p className="mt-0.5 text-xs text-destructive">
                                Bal {formatCurrency(tx.remainingBalance)}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{formatDate(tx.createdAt ?? "")}</span>
                          <span className="flex items-center gap-1"><Wrench className="h-3 w-3" />{tx.technicianName || "No technician"}</span>
                          {tx.jobNumber && (
                            <button
                              type="button"
                              onClick={() => void copyJobNumber(tx.jobNumber!)}
                              title="Copy job number"
                              className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
                            >
                              {tx.jobNumber}
                              <Copy className="h-2.5 w-2.5 opacity-60" />
                            </button>
                          )}
                          {tx.paymentStatus === "partial" && (
                            <span className="flex items-center gap-1 text-info">
                              <HandCoins className="h-3 w-3" />Paid {formatCurrency(tx.amountPaid || 0)}
                            </span>
                          )}
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-muted/20 px-2.5 py-1.5">
                          <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                            <Wrench className="h-3.5 w-3.5" />
                            Repair progress
                          </span>
                          <Select
                            value={repairStatus}
                            onValueChange={(value) => changeRepairStatus(tx, value as RepairStatus)}
                            disabled={updateRepairStatus.isPending}
                          >
                            <SelectTrigger
                              className="h-7 w-full max-w-[200px] text-xs"
                              title="Update the technician repair progress"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {REPAIR_STATUSES.map((status) => (
                                <SelectItem key={status} value={status} className="text-xs">
                                  {REPAIR_STATUS_META[status].label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <span className="text-xs text-muted-foreground">
                            Tracked separately from job status
                          </span>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                          <p className="min-w-[160px] flex-1 truncate text-xs text-muted-foreground">
                            {tx.items.map((i) => `${i.quantity}x ${i.name}${i.isPreOrder ? " (PO)" : ""}`).join(", ") || "No items"}
                          </p>
                          <div className="flex flex-wrap items-center gap-1">
                            {tx.status === "pending" && (
                              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => advanceStatus(tx, "in_progress")} disabled={updateStatus.isPending}>
                                <Clock3 className="h-3 w-3 mr-1" /> Start Job
                              </Button>
                            )}
                            {tx.status === "in_progress" && (
                              <>
                                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => advanceStatus(tx, "waiting_for_parts")} disabled={updateStatus.isPending}>
                                  Waiting parts
                                </Button>
                                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => advanceStatus(tx, "ready_for_pickup")} disabled={updateStatus.isPending}>
                                  <Bell className="h-3 w-3 mr-1" /> Ready
                                </Button>
                              </>
                            )}
                            {tx.status === "waiting_for_parts" && (
                              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => advanceStatus(tx, "ready_for_pickup")} disabled={updateStatus.isPending}>
                                <Bell className="h-3 w-3 mr-1" /> Mark Ready
                              </Button>
                            )}
                            {tx.status === "pre_ordered" && (
                              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => advanceStatus(tx, "ready_for_pickup")} disabled={updateStatus.isPending}>
                                <Bell className="h-3 w-3 mr-1" /> Mark Ready
                              </Button>
                            )}
                            {tx.status === "ready_for_pickup" && (
                              <Button size="sm" className="h-7 text-xs" onClick={() => openCompleteDialog(tx)} disabled={completeJob.isPending}>
                                <CheckCircle2 className="h-3 w-3 mr-1" /> Complete
                              </Button>
                            )}
                            {isOpenTxn(tx) && (
                              <>
                                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => openInPos(tx.id)}>
                                  <PencilLine className="h-3 w-3 mr-1" /> Open in POS
                                </Button>
                                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setDepositTx(tx)}>
                                  <HandCoins className="h-3 w-3 mr-1" /> Deposit
                                </Button>
                              </>
                            )}
                            <Button size="sm" variant="ghost" className="h-7 text-xs text-muted-foreground" onClick={() => setDetailsTx(tx)}>
                              <Eye className="h-3.5 w-3.5 mr-1" /> Details
                            </Button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground" aria-label="More actions">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem onClick={() => handlePrint(tx)}>
                                  <Printer className="mr-2 h-4 w-4" />
                                  {isCompletedTxn(tx) ? "Print Receipt" : "Print Job Slip"}
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => void handleShareTrackingLink(tx)}>
                                  <ExternalLink className="mr-2 h-4 w-4" />
                                  Copy Tracking Link
                                </DropdownMenuItem>
                                {isOpenTxn(tx) && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onClick={() => handleCancel(tx)} className="text-warning focus:text-warning">
                                      <XCircle className="mr-2 h-4 w-4" />
                                      Cancel Job
                                    </DropdownMenuItem>
                                  </>
                                )}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => handleDelete(tx)} className="text-destructive focus:text-destructive">
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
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

        {stats && (
          <Card className="hidden w-64 shrink-0 self-start xl:block">
            <CardHeader className="border-b border-border/60 py-3">
              <CardTitle className="text-sm">Period highlights</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {[
                { title: "Top Models", data: stats.topModels },
                { title: "Top Services", data: stats.topServices },
                { title: "Top Products", data: stats.topProducts },
              ].map((section, index) => (
                <div key={section.title} className={index > 0 ? "border-t border-border/60" : ""}>
                  <p className="px-4 pb-1 pt-3 text-xs font-medium text-muted-foreground">
                    {section.title}
                  </p>
                  <ul className="divide-y divide-border/50 pb-2">
                    {(section.data || []).map((m, i) => (
                      <li key={i} className="flex items-center justify-between gap-2 px-4 py-1.5 text-sm">
                        <span className="truncate text-muted-foreground">{m.name}</span>
                        <span className="shrink-0 font-medium tabular-nums text-foreground">{m.count}</span>
                      </li>
                    ))}
                    {(section.data || []).length === 0 && (
                      <li>
                        <EmptyState title="No data" className="py-2 text-xs" />
                      </li>
                    )}
                  </ul>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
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
                <div className="font-bold text-base">{completeTx.customerName}</div>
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
                  <span className="font-bold">Balance due</span>
                  <span className="font-bold text-primary">{formatCurrency(Math.max(0, (completeTx.total || 0) - (completeTx.amountPaid || 0)))}</span>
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
                    className="text-lg font-bold"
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
                <div className="font-bold">{depositTx.customerName}</div>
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

      {/* Details Dialog */}
      <Dialog open={Boolean(detailsTx)} onOpenChange={(open) => !open && setDetailsTx(null)}>
        <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Eye className="h-5 w-5 text-primary" />
              Job Details
            </DialogTitle>
          </DialogHeader>
          {detailsTx && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {detailsTx.jobNumber && <span className="font-mono text-primary font-semibold">{detailsTx.jobNumber}</span>}
              </div>
              <div className="grid gap-3 rounded-lg border border-border/60 bg-muted/20 p-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Job status</p>
                  <JobStatusBadge status={detailsTx.status} />
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Repair progress</p>
                  <RepairStatusBadge status={repairStatusFor(detailsTx)} />
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Payment</p>
                  <PaymentStatusBadge status={detailsTx.paymentStatus} method={detailsTx.paymentMethod} />
                </div>
              </div>
              <div className="grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs uppercase text-muted-foreground font-medium">Customer</p>
                  <p className="flex items-center gap-1"><User2 className="h-3 w-3" />{detailsTx.customerName}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground font-medium">Phone</p>
                  <p>{detailsTx.customerPhone || "—"}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground font-medium">Device</p>
                  <p>{detailsTx.phoneModel || detailsTx.phoneBrand || "—"}</p>
                </div>
                {(detailsTx as any).devicePasscode && (
                  <div>
                    <p className="text-xs uppercase text-muted-foreground font-medium">Passcode</p>
                    <p className="font-mono">{(detailsTx as any).devicePasscode}</p>
                  </div>
                )}
                <div>
                  <p className="text-xs uppercase text-muted-foreground font-medium">Technician</p>
                  <p>{detailsTx.technicianName || "None"}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground font-medium">Created</p>
                  <p>{formatDate(detailsTx.createdAt ?? "")}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground font-medium">Finished</p>
                  <p>{detailsTx.completedAt ? formatDate(detailsTx.completedAt) : "—"}</p>
                </div>
              </div>

              <div>
                <p className="text-xs uppercase text-muted-foreground font-medium mb-1">Items</p>
                <div className="space-y-1 text-sm">
                  {detailsTx.items.map((item, i) => (
                    <div key={i} className="flex justify-between gap-2">
                      <span className="truncate">
                        {item.quantity}x {item.name}
                        {item.isPreOrder ? " [PRE-ORDER]" : ""}
                        {item.isCustom ? " [CUSTOM]" : ""}
                      </span>
                      <span className="font-medium shrink-0">{formatCurrency((item.price || 0) * (item.quantity || 1))}</span>
                    </div>
                  ))}
                </div>
              </div>

              <Separator />
              <div className="grid gap-1 text-sm">
                <div className="flex justify-between"><span>Total</span><span className="font-bold">{formatCurrency(detailsTx.total || 0)}</span></div>
                <div className="flex justify-between"><span>Amount paid</span><span>{formatCurrency(detailsTx.amountPaid || 0)}</span></div>
                <div className="flex justify-between"><span>Remaining</span><span className={detailsTx.remainingBalance && detailsTx.remainingBalance > 0 ? "text-destructive font-medium" : ""}>{formatCurrency(detailsTx.remainingBalance ?? 0)}</span></div>
                {isCompletedTxn(detailsTx) && (
                  <div className="flex justify-between"><span>Profit</span><span className="font-medium text-success">{formatCurrency(detailsTx.profit || 0)}</span></div>
                )}
              </div>

              {(detailsTx.customerComplaint || detailsTx.diagnosis || detailsTx.technicianNotes || detailsTx.notes) && (
                <>
                  <Separator />
                  <div className="space-y-2 text-sm">
                    {detailsTx.customerComplaint && (
                      <div>
                        <p className="text-xs uppercase text-muted-foreground font-medium">Customer complaint</p>
                        <p>{detailsTx.customerComplaint}</p>
                      </div>
                    )}
                    {detailsTx.diagnosis && (
                      <div>
                        <p className="text-xs uppercase text-muted-foreground font-medium">Diagnosis</p>
                        <p>{detailsTx.diagnosis}</p>
                      </div>
                    )}
                    {detailsTx.technicianNotes && (
                      <div>
                        <p className="text-xs uppercase text-muted-foreground font-medium">Technician notes</p>
                        <p>{detailsTx.technicianNotes}</p>
                      </div>
                    )}
                    {detailsTx.notes && (
                      <div>
                        <p className="text-xs uppercase text-muted-foreground font-medium">Notes</p>
                        <p>{detailsTx.notes}</p>
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => handlePrint(detailsTx)}>
                  <Printer className="mr-2 h-4 w-4" />
                  {isCompletedTxn(detailsTx) ? "Print Receipt" : "Print Job Slip"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setDetailsTx(null)}>Close</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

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
