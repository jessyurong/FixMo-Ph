import { useState } from "react";
import {
  useListCustomers,
  useGetCustomerHistory,
  useShopProfile,
  useGetSettings,
  type CustomerSummary,
  type EnrichedTransaction,
} from "@/lib/offline-api";
import { formatCurrency, formatDate, cn } from "@/lib/utils";
import { printJobSlip, printReceipt, type PrintSource } from "@/lib/printing";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, SearchInput, ListSkeleton, EmptyState } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { JobStatusBadge, PaymentStatusBadge } from "@/components/status-badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ClipboardList,
  Users,
  Smartphone,
  Wrench,
  Clock,
  Eye,
  Printer,
  User2,
  ArrowLeft,
} from "lucide-react";

const isCompletedTxn = (tx: EnrichedTransaction) => tx.status === "completed";

export default function CustomersPage() {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<CustomerSummary | null>(null);
  const [detailsTx, setDetailsTx] = useState<EnrichedTransaction | null>(null);

  const { data: customers = [], isLoading: isLoadingCustomers } = useListCustomers({ search });
  const { data: history = [], isLoading: isLoadingHistory } = useGetCustomerHistory(selected?.key ?? null);
  const shopProfile = useShopProfile();
  const { data: settings } = useGetSettings();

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

  const devicesOf = (c: CustomerSummary) => c.devices;

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100dvh-7.5rem)]">
      <PageHeader
        title="Customers"
        description="Repair history derived from job records. Search by name, phone, unit model, or job number."
        actions={
          <SearchInput
            placeholder="Search customers..."
            containerClassName="w-full sm:w-80"
            value={search}
            onValueChange={setSearch}
          />
        }
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
        {/* Customer results */}
        <Card className={cn("w-full shrink-0 flex-col overflow-hidden lg:flex lg:h-auto lg:min-h-0 lg:w-[340px]", selected ? "hidden" : "flex h-[60vh]")}>
          <CardHeader className="flex shrink-0 flex-row items-center justify-between space-y-0 border-b border-border/60 py-3">
            <CardTitle className="text-sm">{search ? "Search results" : "All customers"}</CardTitle>
            <span className="text-xs text-muted-foreground">{customers.length}</span>
          </CardHeader>
          <CardContent className="min-h-0 flex-1 p-0">
            <ScrollArea className="h-full">
              {isLoadingCustomers ? (
                <ListSkeleton rows={5} />
              ) : customers.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title={search ? "No customers match that search" : "No customer records yet"}
                  description="Customers appear after jobs are saved."
                  action={search ? <Button variant="outline" size="sm" onClick={() => setSearch("")}>Clear search</Button> : undefined}
                />
              ) : (
                <div className="divide-y divide-border/60">
                  {customers.map((c) => (
                    <button
                      key={c.key}
                      onClick={() => setSelected(c)}
                      className={`w-full px-4 py-3 text-left transition-colors ${
                        selected?.key === c.key
                          ? "bg-primary/5 shadow-[inset_2px_0_0_hsl(var(--primary))]"
                          : "hover:bg-muted/40"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">{c.name}</p>
                          {c.phone ? (
                            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                              <Smartphone className="h-3 w-3 shrink-0" /> {c.phone}
                            </p>
                          ) : (
                            <p className="mt-0.5 text-xs italic text-muted-foreground">No phone recorded</p>
                          )}
                          {devicesOf(c).length > 0 && (
                            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                              <Wrench className="h-3 w-3 shrink-0" />
                              <span className="truncate">{devicesOf(c).join(" · ")}</span>
                            </p>
                          )}
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock className="h-3 w-3 shrink-0" />
                            {c.lastVisit ? formatDate(c.lastVisit) : "No visits yet"}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <Badge variant="secondary">{c.jobCount} jobs</Badge>
                          {c.outstanding > 0 && (
                            <p className="mt-1 text-xs font-medium text-destructive">
                              Owes {formatCurrency(c.outstanding)}
                            </p>
                          )}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Selected customer history */}
        <Card className={cn("flex-1 flex-col overflow-hidden lg:flex lg:h-auto lg:min-h-0", selected ? "flex h-[60vh]" : "hidden")}>
          <CardHeader className="shrink-0 border-b border-border/60 py-3">
            {selected ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  className="-ml-2 h-9 w-9 shrink-0 lg:hidden"
                  onClick={() => setSelected(null)}
                  aria-label="Back to customers"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <CardTitle className="text-base">{selected.name}</CardTitle>
                {selected.phone && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                    <Smartphone className="h-3 w-3" />{selected.phone}
                  </span>
                )}
                {devicesOf(selected).map((d) => (
                  <span key={d} className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                    <Wrench className="h-3 w-3" />{d}
                  </span>
                ))}
                <span className="ml-auto text-xs text-muted-foreground">
                  {selected.jobCount} jobs · {selected.completedCount} completed
                </span>
              </div>
            ) : (
              <CardTitle className="text-sm">Customer history</CardTitle>
            )}
          </CardHeader>
          <CardContent className="min-h-0 flex-1 p-0">
            <ScrollArea className="h-full">
              {!selected ? (
                <EmptyState
                  icon={Users}
                  title="No customer selected"
                  description="Pick a customer from the list to see their repair history."
                  className="py-16"
                />
              ) : isLoadingHistory ? (
                <ListSkeleton rows={4} />
              ) : history.length === 0 ? (
                <EmptyState
                  icon={ClipboardList}
                  title="No jobs found for this customer."
                  className="py-10"
                />
              ) : (
                <div className="divide-y divide-border/60">
                  {history.map((tx) => (
                    <div key={tx.id} className="px-4 py-3.5 transition-colors hover:bg-muted/25">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {tx.jobNumber && (
                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                            {tx.jobNumber}
                          </span>
                        )}
                        <JobStatusBadge status={tx.status} />
                        <PaymentStatusBadge status={tx.paymentStatus} method={tx.paymentMethod} />
                        <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
                          <Clock className="h-3 w-3" />{formatDate(tx.createdAt ?? "")}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm text-foreground">
                            {tx.items.map((i) => `${i.quantity}x ${i.name}${i.isPreOrder ? " (PO)" : ""}`).join(", ") || "No items"}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {tx.technicianName ? `Technician: ${tx.technicianName}` : "No technician assigned"}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="text-right">
                            <p className="text-sm font-semibold tabular-nums">{formatCurrency(tx.total || 0)}</p>
                            {tx.paymentStatus === "partial" && tx.remainingBalance !== undefined && (
                              <p className="text-xs font-medium text-destructive">
                                Bal {formatCurrency(tx.remainingBalance)}
                              </p>
                            )}
                          </div>
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground" onClick={() => setDetailsTx(tx)} title="View job details">
                            <Eye className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </CardContent>
        </Card>
      </div>

      {/* Job details dialog */}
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
                <JobStatusBadge status={detailsTx.status} />
                <PaymentStatusBadge status={detailsTx.paymentStatus} method={detailsTx.paymentMethod} />
              </div>
              <div className="grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs uppercase text-muted-foreground font-medium">Customer</p>
                  <p className="flex items-center gap-1"><User2 className="h-3 w-3" />{detailsTx.customerName || "Walk-in"}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground font-medium">Phone</p>
                  <p>{detailsTx.customerPhone || "—"}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground font-medium">Device</p>
                  <p>{[detailsTx.phoneBrand, detailsTx.phoneModel].filter(Boolean).join(" ") || detailsTx.phoneModel || "—"}</p>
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
                <p className="text-xs uppercase text-muted-foreground font-medium mb-1">Services & Products</p>
                <div className="space-y-1 text-sm">
                  {detailsTx.items.length === 0 && <p className="text-muted-foreground">—</p>}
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
                <div className="flex justify-between"><span>Total</span><span className="font-semibold">{formatCurrency(detailsTx.total || 0)}</span></div>
                <div className="flex justify-between"><span>Amount paid</span><span>{formatCurrency(detailsTx.amountPaid || 0)}</span></div>
                <div className="flex justify-between"><span>Remaining</span><span className={detailsTx.remainingBalance && detailsTx.remainingBalance > 0 ? "text-destructive font-medium" : ""}>{formatCurrency(detailsTx.remainingBalance ?? 0)}</span></div>
                {isCompletedTxn(detailsTx) && (
                  <div className="flex justify-between"><span>Profit</span><span className="text-success font-medium">{formatCurrency(detailsTx.profit || 0)}</span></div>
                )}
              </div>

              {(detailsTx.customerComplaint || detailsTx.diagnosis || detailsTx.technicianNotes || detailsTx.notes) && (
                <Separator />
              )}

              <div className="flex justify-end gap-2 pt-1">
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
    </div>
  );
}