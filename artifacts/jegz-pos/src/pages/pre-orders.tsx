import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  useListPreOrders,
  useUpdatePreOrder,
  useSetPreOrderStatus,
  useDeletePreOrder,
  type PreOrder,
  type PreOrderStatus,
} from "@/lib/offline-api";
import { formatCurrency, cn } from "@/lib/utils";
import { PageHeader, StatGroup, Stat, EmptyState, SearchInput, ListSkeleton, ConfirmDialog } from "@/components/page";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  PRE_ORDER_STATUS_META as statusMeta,
  PreOrderStatusBadge,
} from "@/components/status-badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  Package,
  CalendarDays,
  Truck,
  XCircle,
  Pencil,
  Trash2,
  Eye,
  Wallet,
  CreditCard,
} from "lucide-react";

/** Handoff key read by the POS page to load a pre-order into checkout. */
const CHECKOUT_PREORDER_KEY = "jegz_checkout_preorder";

type StatusFilter = "all" | PreOrderStatus;

function formatExpectedDate(value?: string) {
  if (!value) return "No target date";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function PreOrdersPage() {
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const { data: preOrders = [], isLoading } = useListPreOrders();
  const updatePreOrder = useUpdatePreOrder();
  const setStatus = useSetPreOrderStatus();
  const deletePreOrder = useDeletePreOrder();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [detailId, setDetailId] = useState<number | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [editDeposit, setEditDeposit] = useState("");
  const [editExpectedDate, setEditExpectedDate] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PreOrder | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return preOrders.filter((order) => {
      if (statusFilter !== "all" && order.status !== statusFilter) return false;
      if (!term) return true;
      return (
        String(order.preOrderNumber || "").toLowerCase().includes(term) ||
        String(order.customerName || "").toLowerCase().includes(term) ||
        String(order.customerPhone || "").toLowerCase().includes(term) ||
        (order.items || []).some((item) => String(item.name || "").toLowerCase().includes(term))
      );
    });
  }, [preOrders, search, statusFilter]);

  const stats = useMemo(() => {
    const active = preOrders.filter((order) => order.status !== "completed" && order.status !== "cancelled");
    return {
      count: preOrders.length,
      active: active.length,
      value: preOrders.reduce((sum, order) => sum + Number(order.total || 0), 0),
      deposits: preOrders.reduce((sum, order) => sum + Number(order.deposit || 0), 0),
      balance: active.reduce((sum, order) => sum + Number(order.balance || 0), 0),
    };
  }, [preOrders]);

  const detail = preOrders.find((order) => order.id === detailId);
  const editing = preOrders.find((order) => order.id === editId);

  const openEdit = (order: PreOrder) => {
    setDetailId(null);
    setEditId(order.id);
    setEditDeposit(String(order.deposit || 0));
    setEditExpectedDate(order.expectedDate || "");
    setEditNotes(order.notes || "");
  };

  const runStatusChange = async (order: PreOrder, status: PreOrderStatus) => {
    setIsBusy(true);
    try {
      await setStatus.mutateAsync({ id: order.id, status });
      toast({ title: `Pre-order marked ${statusMeta[status].label.toLowerCase()}` });
      setDetailId(null);
    } catch (error) {
      toast({
        title: "Could not update pre-order",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleCheckout = (order: PreOrder) => {
    if (order.status !== "ready_for_pickup" || order.transactionId) {
      toast({
        title: "Checkout unavailable",
        description: order.transactionId
          ? "This pre-order already has a linked sale."
          : "Only arrived pre-orders can be checked out.",
        variant: "destructive",
      });
      return;
    }
    try {
      sessionStorage.setItem(CHECKOUT_PREORDER_KEY, String(order.id));
    } catch {
      toast({ title: "Could not open checkout", description: "Browser storage is unavailable.", variant: "destructive" });
      return;
    }
    navigate("/pos");
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    setIsBusy(true);
    try {
      await updatePreOrder.mutateAsync({
        id: editing.id,
        data: {
          deposit: Math.max(0, Number(editDeposit) || 0),
          expectedDate: editExpectedDate || undefined,
          notes: editNotes.trim() || undefined,
        },
      });
      toast({ title: "Pre-order updated" });
      setEditId(null);
    } catch (error) {
      toast({
        title: "Could not update pre-order",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = (order: PreOrder) => {
    setDeleteTarget(order);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setIsBusy(true);
    try {
      await deletePreOrder.mutateAsync({ id: deleteTarget.id });
      toast({ title: "Pre-order deleted" });
      setDeleteTarget(null);
      setDetailId(null);
      setEditId(null);
    } catch (error) {
      toast({
        title: "Could not delete pre-order",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pre-Orders"
        description="Orders recorded for later fulfillment. These are not sales and do not affect stock."
        actions={
          <Button asChild>
            <Link href="/pos">Open POS</Link>
          </Button>
        }
      />

      <StatGroup columns={4}>
        <Stat label="All pre-orders" value={stats.count} hint={`${stats.active} still active`} icon={Package} />
        <Stat label="Total value" value={formatCurrency(stats.value)} tone="accent" icon={Wallet} />
        <Stat label="Deposits recorded" value={formatCurrency(stats.deposits)} tone="info" icon={Wallet} />
        <Stat label="Outstanding balance" value={formatCurrency(stats.balance)} tone="warning" icon={Wallet} />
      </StatGroup>

      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-border/60 pb-4 sm:flex-row sm:items-center sm:justify-between sm:space-y-0">
          <CardTitle className="text-base">
            Pre-order records
            <span className="ml-2 text-sm font-normal text-muted-foreground">{filtered.length}</span>
          </CardTitle>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput
              value={search}
              onValueChange={setSearch}
              placeholder="Search pre-orders..."
              containerClassName="sm:w-64"
            />
            <Tabs value={statusFilter} onValueChange={(value) => setStatusFilter(value as StatusFilter)}>
              <TabsList>
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="pre_ordered">Pre-ordered</TabsTrigger>
                <TabsTrigger value="ready_for_pickup">Ready</TabsTrigger>
                <TabsTrigger value="completed">Done</TabsTrigger>
                <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <ListSkeleton rows={5} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Package}
              title={search || statusFilter !== "all" ? "No matching pre-orders" : "No pre-orders yet"}
              description={
                search || statusFilter !== "all"
                  ? "Try a different search or status filter."
                  : "Record a pre-order from the Point of Sale to see it here."
              }
              action={
                <Button variant="outline" asChild>
                  <Link href="/pos">Go to POS</Link>
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-border/60">
              {filtered.map((order) => {
                const canArrive = order.status === "pre_ordered";
                const canCheckout = order.status === "ready_for_pickup" && !order.transactionId;
                const isClosed = order.status === "completed" || order.status === "cancelled";
                return (
                  <div
                    key={order.id}
                    className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-muted/25 lg:flex-row lg:items-start lg:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <PreOrderStatusBadge status={order.status} />
                        <span className="font-mono text-sm font-medium text-foreground">
                          {order.preOrderNumber || `PO-#${order.id}`}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          · {order.customerName || "Walk-in"}
                        </span>
                        {order.customerPhone && (
                          <span className="text-xs text-muted-foreground">{order.customerPhone}</span>
                        )}
                      </div>
                      <p className="mt-1 truncate text-sm text-foreground">
                        {(order.items || []).map((item) => `${item.quantity}× ${item.name}`).join(", ") || "No items"}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <CalendarDays className="h-3 w-3" />
                          {formatExpectedDate(order.expectedDate)}
                        </span>
                        <span>Total {formatCurrency(order.total)}</span>
                        <span>Deposit {formatCurrency(order.deposit)}</span>
                        <span className="font-medium text-foreground">
                          Balance {formatCurrency(order.balance)}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Button variant="ghost" size="icon" title="View details" onClick={() => setDetailId(order.id)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" title="Edit details" onClick={() => openEdit(order)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      {canArrive && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-1.5"
                          disabled={isBusy}
                          onClick={() => void runStatusChange(order, "ready_for_pickup")}
                        >
                          <Truck className="h-3.5 w-3.5" /> Mark arrived
                        </Button>
                      )}
                      {canCheckout && (
                        <Button
                          size="sm"
                          className="gap-1.5"
                          disabled={isBusy}
                          onClick={() => handleCheckout(order)}
                        >
                          <CreditCard className="h-3.5 w-3.5" /> Checkout
                        </Button>
                      )}
                      {!isClosed && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1.5 text-muted-foreground hover:text-destructive"
                          disabled={isBusy}
                          onClick={() => void runStatusChange(order, "cancelled")}
                        >
                          <XCircle className="h-3.5 w-3.5" /> Cancel
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* DETAIL DIALOG */}
      <Dialog open={!!detail} onOpenChange={(open) => !open && setDetailId(null)}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detail?.preOrderNumber || "Pre-order details"}</DialogTitle>
            <DialogDescription>
              {detail?.customerName || "Walk-in"} · {formatExpectedDate(detail?.expectedDate)}
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <PreOrderStatusBadge status={detail.status} />
                {detail.customerPhone && (
                  <span className="text-sm text-muted-foreground">{detail.customerPhone}</span>
                )}
              </div>

              <div className="divide-y divide-border/60 rounded-lg border border-border/60">
                {detail.items.map((item, index) => (
                  <div key={`${item.name}-${index}`} className="flex justify-between gap-3 p-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.quantity} × {formatCurrency(item.basePrice)} ·{" "}
                        {Number(item.markupPercentage || 0) > 0 ? `${item.markupPercentage}% markup` : "no markup"}
                      </p>
                    </div>
                    <span className="shrink-0 font-medium tabular-nums">{formatCurrency(item.subtotal)}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total</span>
                  <span className="font-semibold">{formatCurrency(detail.total)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Deposit</span>
                  <span>{formatCurrency(detail.deposit)}</span>
                </div>
                <div className="flex justify-between text-base font-semibold">
                  <span>Balance</span>
                  <span className="text-primary">{formatCurrency(detail.balance)}</span>
                </div>
              </div>

              {detail.notes && (
                <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-sm">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Notes</p>
                  <p className="mt-1 whitespace-pre-wrap">{detail.notes}</p>
                </div>
              )}

              {detail.status === "ready_for_pickup" && !detail.transactionId && (
                <Button className="w-full gap-2" onClick={() => handleCheckout(detail)}>
                  <CreditCard className="h-4 w-4" /> Checkout this pre-order
                </Button>
              )}

              <div className="grid gap-2 sm:grid-cols-2">
                <Button variant="outline" className="gap-2" onClick={() => openEdit(detail)}>
                  <Pencil className="h-4 w-4" /> Edit details
                </Button>
                <Button
                  variant="outline"
                  className="gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  disabled={isBusy}
                  onClick={() => void handleDelete(detail)}
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* EDIT DIALOG */}
      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditId(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit pre-order</DialogTitle>
            <DialogDescription>Update deposit, target date, or notes.</DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Expected arrival date</Label>
                  <Input type="date" value={editExpectedDate} onChange={(event) => setEditExpectedDate(event.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Deposit</Label>
                  <Input type="number" min={0} value={editDeposit} onChange={(event) => setEditDeposit(event.target.value)} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Notes</Label>
                <Textarea rows={3} value={editNotes} onChange={(event) => setEditNotes(event.target.value)} />
              </div>
              <p className="text-sm text-muted-foreground">
                Balance will be recalculated from the recorded total.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <Button variant="outline" onClick={() => setEditId(null)} disabled={isBusy}>
                  Cancel
                </Button>
                <Button onClick={() => void handleSaveEdit()} disabled={isBusy}>
                  {isBusy ? "Saving..." : "Save changes"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        variant="destructive"
        loading={isBusy}
        title={`Delete ${deleteTarget?.preOrderNumber || "this pre-order"}?`}
        description="This permanently removes the pre-order record. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  );
}
