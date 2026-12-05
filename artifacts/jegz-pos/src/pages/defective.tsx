import { useState } from "react";
import {
  useListDefectiveItems,
  useCreateDefectiveItem,
  useListProducts,
  getListDefectiveItemsQueryKey,
  getListProductsQueryKey
} from "@/lib/offline-api";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, StatGroup, Stat, TableSkeletonRows, EmptyState } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertTriangle, Plus } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

export default function DefectiveItemsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: defectiveItems = [], isLoading } = useListDefectiveItems();
  const { data: products = [] } = useListProducts();

  const createDefectiveItem = useCreateDefectiveItem();

  const [modalOpen, setModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    productId: null as number | null,
    quantity: 1,
    reason: ""
  });

  const totalLoss = defectiveItems.reduce((sum, item) => sum + Number(item.totalLoss || 0), 0);

  const handleSave = () => {
    if (!formData.productId) {
      toast({ title: "Please select a product", variant: "destructive" });
      return;
    }
    if (!formData.reason) {
      toast({ title: "Reason is required", variant: "destructive" });
      return;
    }
    if (formData.quantity < 1) {
      toast({ title: "Quantity must be at least 1", variant: "destructive" });
      return;
    }

    const product = products.find(p => p.id === formData.productId);
    if (product && product.stock < formData.quantity) {
      toast({ title: `Not enough stock (Current: ${product.stock})`, variant: "destructive" });
      return;
    }

    createDefectiveItem.mutate({
      data: {
        productId: formData.productId,
        quantity: formData.quantity,
        reason: formData.reason
      }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListDefectiveItemsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
        setModalOpen(false);
        setFormData({ productId: null, quantity: 1, reason: "" });
        toast({ title: "Defective item logged successfully" });
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Defective Items"
        description="Track damaged stock and the cost it removes from inventory."
        actions={
          <Button onClick={() => setModalOpen(true)} variant="destructive" className="gap-2">
            <Plus className="h-4 w-4" /> Log Defective Item
          </Button>
        }
      />

      <StatGroup columns={2}>
        <Stat label="Total inventory loss" value={formatCurrency(totalLoss)} tone="danger" icon={AlertTriangle} />
        <Stat label="Items logged" value={String(defectiveItems.length)} hint="damaged or unusable stock" icon={AlertTriangle} />
      </StatGroup>

      <Card>
        <CardHeader className="border-b border-border/60 pb-4">
          <CardTitle className="text-base">Defective items log</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {/* Mobile card list */}
          <div className="divide-y divide-border/60 sm:hidden">
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="space-y-2 p-4">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              ))
            ) : defectiveItems.length === 0 ? (
              <EmptyState
                icon={AlertTriangle}
                title="No defective items logged"
                description="Damaged or unusable stock logged here automatically deducts from inventory."
              />
            ) : (
              defectiveItems.map((item) => (
                <div key={item.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{item.productName}</p>
                      <p className="text-xs text-muted-foreground">{formatDate(String(item.createdAt || ''))}</p>
                    </div>
                    <span className="shrink-0 rounded-md bg-destructive/10 px-2 py-0.5 text-xs font-semibold tabular-nums text-destructive">
                      −{item.quantity}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg bg-muted/30 px-3 py-2 text-xs">
                    <div>
                      <p className="text-muted-foreground">Cost / unit</p>
                      <p className="mt-0.5 font-medium tabular-nums">{formatCurrency(Number(item.costPerUnit || 0))}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Total loss</p>
                      <p className="mt-0.5 font-medium tabular-nums text-destructive">{formatCurrency(Number(item.totalLoss || 0))}</p>
                    </div>
                  </div>
                  {item.reason && <p className="mt-2 text-xs text-muted-foreground">Reason: {item.reason}</p>}
                </div>
              ))
            )}
          </div>

          {/* Desktop table */}
          <div className="hidden sm:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Item</TableHead>
                <TableHead className="text-center">Qty</TableHead>
                <TableHead className="text-right">Cost/Unit</TableHead>
                <TableHead className="text-right">Total Loss</TableHead>
                <TableHead>Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableSkeletonRows columns={6} rows={4} />
              ) : defectiveItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="p-0">
                    <EmptyState
                      icon={AlertTriangle}
                      title="No defective items logged"
                      description="Damaged or unusable stock logged here automatically deducts from inventory."
                    />
                  </TableCell>
                </TableRow>
              ) : (
                defectiveItems.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-muted-foreground">{formatDate(String(item.createdAt || ''))}</TableCell>
                    <TableCell className="font-medium">{item.productName}</TableCell>
                    <TableCell className="text-center font-medium tabular-nums text-destructive">{item.quantity}</TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">{formatCurrency(Number(item.costPerUnit || 0))}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums text-destructive">{formatCurrency(Number(item.totalLoss || 0))}</TableCell>
                    <TableCell className="text-muted-foreground">{item.reason}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log Defective Item</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="mb-4 rounded-lg border border-warning/20 bg-warning/10 p-3 text-sm text-warning">
              Logging a defective item will automatically deduct the quantity from inventory stock.
            </div>
            <div className="space-y-2">
              <Label>Product / Part</Label>
              <Select value={formData.productId?.toString() || ""} onValueChange={v => setFormData({ ...formData, productId: parseInt(v) })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select product" />
                </SelectTrigger>
                <SelectContent>
                  {products.map(p => p.id ? (
                    <SelectItem key={p.id} value={p.id.toString()}>
                      {p.name} (Stock: {p.stock})
                    </SelectItem>
                  ) : null)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Quantity</Label>
              <Input
                type="number"
                value={formData.quantity || ""}
                onChange={e => setFormData({ ...formData, quantity: parseInt(e.target.value) || 0 })}
              />
            </div>
            <div className="space-y-2">
              <Label>Reason</Label>
              <Input
                value={formData.reason}
                onChange={e => setFormData({ ...formData, reason: e.target.value })}
                placeholder="e.g. Broken screen out of the box"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={createDefectiveItem.isPending} variant="destructive">
              Log as Defective
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}