import { useState } from "react";
import {
  useGetCashDrawer,
  useCashDeposit,
  useCashWithdraw,
  getGetCashDrawerQueryKey,
  useGetGcashDrawer,
  useGcashDeposit,
  useGcashWithdraw,
  getGetGcashDrawerQueryKey,
} from "@/lib/offline-api";
import { formatCurrency, formatDate, cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, TableSkeletonRows } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ArrowDownToLine, ArrowUpFromLine, Wallet, Smartphone } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

type DrawerModalType = "deposit" | "withdraw" | null;

function DrawerTable({ entries, isLoading }: {
  entries: any[];
  isLoading: boolean;
}) {
  return (
    <>
      {/* Mobile card list */}
      <div className="h-full divide-y divide-border/60 overflow-y-auto sm:hidden">
        {isLoading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="space-y-2 p-4">
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="h-4 w-24" />
              </div>
              <Skeleton className="h-3 w-32" />
            </div>
          ))
        ) : !entries?.length ? (
          <EmptyState icon={Wallet} title="No activity found" className="py-10" />
        ) : (
          entries.map((entry: any) => {
            const isWithdraw = entry.type === "withdraw";
            return (
              <div key={entry.id} className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <Badge
                    variant={
                      entry.type === "sale"
                        ? "success"
                        : entry.type === "deposit"
                          ? "info"
                          : "destructive"
                    }
                  >
                    {entry.type.toUpperCase()}
                  </Badge>
                  <span
                    className={cn(
                      "text-sm font-semibold tabular-nums",
                      isWithdraw ? "text-destructive" : "text-success",
                    )}
                  >
                    {isWithdraw ? "−" : "+"}{formatCurrency(entry.amount)}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">{formatDate(entry.createdAt)}</p>
                {entry.note && <p className="mt-1 text-sm text-foreground">{entry.note}</p>}
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Running balance</span>
                  <span className="font-medium tabular-nums text-foreground">
                    {formatCurrency(entry.runningBalance)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop table */}
      <ScrollArea className="hidden h-full sm:block">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-card">
            <TableRow>
              <TableHead>Date & Time</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Note</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right">Running Balance</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableSkeletonRows columns={5} rows={5} />
            ) : !entries?.length ? (
              <TableRow>
                <TableCell colSpan={5} className="p-0">
                  <EmptyState icon={Wallet} title="No activity found" className="py-10" />
                </TableCell>
              </TableRow>
            ) : (
              entries.map((entry: any) => (
                <TableRow key={entry.id}>
                  <TableCell className="text-muted-foreground">{formatDate(entry.createdAt)}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        entry.type === "sale"
                          ? "success"
                          : entry.type === "deposit"
                            ? "info"
                            : "destructive"
                      }
                    >
                      {entry.type.toUpperCase()}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{entry.note || "—"}</TableCell>
                  <TableCell className={`text-right font-medium tabular-nums ${entry.type === "withdraw" ? "text-destructive" : "text-success"}`}>
                    {entry.type === "withdraw" ? "−" : "+"}{formatCurrency(entry.amount)}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatCurrency(entry.runningBalance)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </ScrollArea>
    </>
  );
}

export default function DrawerPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: cashDrawer, isLoading: cashLoading } = useGetCashDrawer();
  const { data: gcashDrawer, isLoading: gcashLoading } = useGetGcashDrawer();

  const cashDeposit = useCashDeposit();
  const cashWithdraw = useCashWithdraw();
  const gcashDeposit = useGcashDeposit();
  const gcashWithdraw = useGcashWithdraw();

  const [activeTab, setActiveTab] = useState("cash");
  const [modalType, setModalType] = useState<DrawerModalType>(null);
  const [modalDrawer, setModalDrawer] = useState<"cash" | "gcash">("cash");
  const [amount, setAmount] = useState<number | "">("");
  const [note, setNote] = useState("");

  const openModal = (drawer: "cash" | "gcash", type: DrawerModalType) => {
    setModalDrawer(drawer);
    setModalType(type);
    setAmount("");
    setNote("");
  };

  const currentBalance = modalDrawer === "cash" ? (cashDrawer?.balance || 0) : (gcashDrawer?.balance || 0);

  const handleAction = () => {
    if (!amount || amount <= 0) {
      toast({ title: "Enter a valid amount", variant: "destructive" });
      return;
    }
    if (modalType === "withdraw" && amount > currentBalance) {
      toast({ title: `Insufficient ${modalDrawer === "gcash" ? "GCash" : "cash"} balance`, variant: "destructive" });
      return;
    }

    let mutation: any;
    if (modalDrawer === "cash") {
      mutation = modalType === "deposit" ? cashDeposit : cashWithdraw;
    } else {
      mutation = modalType === "deposit" ? gcashDeposit : gcashWithdraw;
    }

    mutation.mutate(
      { data: { amount: amount as number, note } },
      {
        onSuccess: () => {
          toast({ title: `${modalType === "deposit" ? "Deposit" : "Withdrawal"} successful` });
          queryClient.invalidateQueries({ queryKey: getGetCashDrawerQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetGcashDrawerQueryKey() });
          setModalType(null);
          setAmount("");
          setNote("");
        },
      }
    );
  };

  const isPending = cashDeposit.isPending || cashWithdraw.isPending || gcashDeposit.isPending || gcashWithdraw.isPending;

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100dvh-7.5rem)]">
      <PageHeader
        title="Drawer"
        description="Track cash and GCash balances with a running log of deposits and withdrawals."
      />

      {/* Balance panel */}
      <div className="grid shrink-0 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2">
        <div className="bg-card p-5">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-muted-foreground" />
            <p className="text-xs font-medium text-muted-foreground">Cash balance</p>
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-foreground">
            {cashLoading ? "…" : formatCurrency(cashDrawer?.balance || 0)}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" className="gap-1.5" onClick={() => openModal("cash", "deposit")}>
              <ArrowDownToLine className="h-3.5 w-3.5" /> Deposit
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => openModal("cash", "withdraw")}>
              <ArrowUpFromLine className="h-3.5 w-3.5" /> Withdraw
            </Button>
          </div>
        </div>

        <div className="bg-card p-5">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-muted-foreground" />
            <p className="text-xs font-medium text-muted-foreground">GCash balance</p>
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-foreground">
            {gcashLoading ? "…" : formatCurrency(gcashDrawer?.balance || 0)}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" className="gap-1.5" onClick={() => openModal("gcash", "deposit")}>
              <ArrowDownToLine className="h-3.5 w-3.5" /> Deposit
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => openModal("gcash", "withdraw")}>
              <ArrowUpFromLine className="h-3.5 w-3.5" /> Withdraw
            </Button>
          </div>
        </div>
      </div>

      {/* Transaction logs */}
      <Card className="flex h-[55vh] flex-col overflow-hidden lg:h-auto lg:min-h-0 lg:flex-1">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex min-h-0 flex-1 flex-col">
          <CardHeader className="shrink-0 flex-row items-center justify-between space-y-0 border-b border-border/60 py-3">
            <CardTitle className="text-sm">Movement log</CardTitle>
            <TabsList>
              <TabsTrigger value="cash" className="gap-1.5">
                <Wallet className="h-3.5 w-3.5" /> Cash
              </TabsTrigger>
              <TabsTrigger value="gcash" className="gap-1.5">
                <Smartphone className="h-3.5 w-3.5" /> GCash
              </TabsTrigger>
            </TabsList>
          </CardHeader>

          <TabsContent value="cash" className="m-0 min-h-0 flex-1 overflow-hidden">
            <DrawerTable entries={cashDrawer?.entries || []} isLoading={cashLoading} />
          </TabsContent>

          <TabsContent value="gcash" className="m-0 min-h-0 flex-1 overflow-hidden">
            <DrawerTable entries={gcashDrawer?.entries || []} isLoading={gcashLoading} />
          </TabsContent>
        </Tabs>
      </Card>

      {/* Deposit / Withdraw Dialog */}
      <Dialog open={modalType !== null} onOpenChange={(open) => !open && setModalType(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {modalDrawer === "gcash" ? "GCash" : "Cash"} {modalType === "deposit" ? "Deposit" : "Withdrawal"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Amount (₱)</Label>
              <Input
                type="number"
                value={amount}
                onChange={(e) => setAmount(parseFloat(e.target.value) || "")}
                className="text-lg font-semibold tabular-nums"
                placeholder="0.00"
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label>Note / Reason (Optional)</Label>
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={modalType === "deposit" ? "e.g. Starting float, received payment" : "e.g. Paid for supplies"}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalType(null)}>Cancel</Button>
            <Button
              onClick={handleAction}
              disabled={isPending}
              variant={modalType === "deposit" ? "default" : "destructive"}
              
            >
              Confirm {modalType === "deposit" ? "Deposit" : "Withdrawal"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
