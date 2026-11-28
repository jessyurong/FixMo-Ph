import { useMemo, useState } from "react";
import {
  useListProducts,
  useCreateProduct,
  useUpdateProduct,
  useDeleteProduct,
  getListProductsQueryKey,
  DEFAULT_REORDER_POINT,
} from "@/lib/offline-api";
import { formatCurrency, rankFirst } from "@/lib/utils";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { PageHeader, SearchInput, TableSkeletonRows, EmptyState, ConfirmDialog } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Edit, Trash2, ImagePlus, X, Package } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { fileToResizedImageDataUrl, ITEM_IMAGE_ACCEPT_ATTR } from "@/lib/image-utils";
import { ItemThumb } from "@/components/item-image";

type DeviceTab = "all" | "android" | "iphone";

export default function InventoryPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [deviceTab, setDeviceTab] = useState<DeviceTab>("all");

  const { data: allProducts = [], isLoading } = useListProducts({
    deviceType: deviceTab === "all" ? undefined : deviceTab,
  });

  // Rank-first search: matches float to the top, non-matches stay below.
  const products = useMemo(
    () => rankFirst(allProducts, search, (p) => ({ name: String(p.name ?? ""), extra: [p.category] })),
    [allProducts, search],
  );

  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const deleteProduct = useDeleteProduct();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  const [formData, setFormData] = useState({
    name: "",
    category: "",
    deviceType: "both" as "android" | "iphone" | "both",
    cost: 0,
    sellingPrice: 0,
    stock: 0,
    reorderPoint: DEFAULT_REORDER_POINT,
    image: "",
  });

  const openAdd = () => {
    setEditingId(null);
    setFormData({ name: "", category: "", deviceType: "both", cost: 0, sellingPrice: 0, stock: 0, reorderPoint: DEFAULT_REORDER_POINT, image: "" });
    setModalOpen(true);
  };

  const openEdit = (product: any) => {
    setEditingId(product.id);
    setFormData({
      name: product.name,
      category: product.category || "",
      deviceType: product.deviceType || "both",
      cost: product.cost,
      sellingPrice: product.sellingPrice,
      stock: product.stock,
      reorderPoint: product.reorderPoint ?? DEFAULT_REORDER_POINT,
      image: product.image || "",
    });
    setModalOpen(true);
  };

  const handleImageChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setImageUploading(true);
    try {
      const dataUrl = await fileToResizedImageDataUrl(file);
      setFormData((current) => ({ ...current, image: dataUrl }));
    } catch (error) {
      toast({
        title: "Could not add image",
        description: error instanceof Error ? error.message : "Please try another file.",
        variant: "destructive",
      });
    } finally {
      setImageUploading(false);
    }
  };

  const handleSave = () => {
    if (!formData.name) {
      toast({ title: "Name is required", variant: "destructive" });
      return;
    }

    const onSuccess = () => {
      queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
      setModalOpen(false);
      toast({ title: "Saved successfully" });
    };

    if (editingId) {
      updateProduct.mutate({ id: editingId, data: formData }, { onSuccess });
    } else {
      createProduct.mutate({ data: formData }, { onSuccess });
    }
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    deleteProduct.mutate({ id: deleteTarget.id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
        setDeleteTarget(null);
        toast({ title: "Deleted successfully" });
      },
    });
  };

  const deviceTypeBadge = (dt: string) => {
    if (dt === "android") return <Badge variant="success" className="text-[10px]">Android</Badge>;
    if (dt === "iphone") return <Badge variant="secondary" className="text-[10px]">iPhone</Badge>;
    return <Badge variant="outline" className="text-[10px]">Both</Badge>;
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inventory"
        description="Parts and products, stock levels, and pricing in one place."
        actions={
          <Button onClick={openAdd} className="gap-2">
            <Plus className="h-4 w-4" /> Add Product
          </Button>
        }
      />

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0 border-b border-border/60 pb-4">
          <Tabs value={deviceTab} onValueChange={(v) => setDeviceTab(v as DeviceTab)}>
            <TabsList>
              <TabsTrigger value="all">All Parts</TabsTrigger>
              <TabsTrigger value="android">Android</TabsTrigger>
              <TabsTrigger value="iphone">iPhone</TabsTrigger>
            </TabsList>
          </Tabs>
          <SearchInput
            placeholder="Search products by name or category..."
            containerClassName="w-full sm:w-72"
            value={search}
            onValueChange={setSearch}
          />
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Device</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead className="text-right">Selling Price</TableHead>
                <TableHead className="text-right">Profit</TableHead>
                <TableHead className="text-center">Stock</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableSkeletonRows columns={8} rows={6} />
              ) : products.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="p-0">
                    <EmptyState
                      icon={Package}
                      title={search ? "No matching products" : "No products yet"}
                      description={search ? "Try another keyword or device tab." : "Add parts and accessories to track stock and pricing."}
                      action={search ? <Button variant="outline" size="sm" onClick={() => setSearch("")}>Clear search</Button> : undefined}
                    />
                  </TableCell>
                </TableRow>
              ) : (
                products.map((product) => {
                  const reorderPoint = (product as any).reorderPoint ?? DEFAULT_REORDER_POINT;
                  const reserved = (product as any).reservedStock ?? 0;
                  const available = Math.max(0, (product.stock ?? 0) - reserved);
                  const outOfStock = available === 0;
                  const lowStock = !outOfStock && available <= reorderPoint;
                  const cost = product.cost ?? 0;
                  const sellingPrice = (product as any).sellingPrice ?? product.price ?? 0;
                  return (
                    <TableRow key={product.id}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-3">
                          <ItemThumb src={product.image} kind="product" alt={product.name} />
                          <span>{product.name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{product.category}</TableCell>
                      <TableCell>{deviceTypeBadge(product.deviceType || "both")}</TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">{formatCurrency(cost)}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-foreground">{formatCurrency(sellingPrice)}</TableCell>
                      <TableCell className="text-right tabular-nums text-success">{formatCurrency(sellingPrice - cost)}</TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <Badge
                            variant={outOfStock ? "destructive" : lowStock ? "warning" : "secondary"}
                          >
                            {outOfStock ? "0 · OUT" : lowStock ? `${available} · LOW` : available}
                          </Badge>
                          {reserved > 0 && (
                            <span className="text-[10px] text-muted-foreground">({reserved} res.)</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(product)}>
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => product.id && setDeleteTarget({ id: product.id, name: product.name })}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Product" : "Add New Product"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="flex items-center gap-4">
              <ItemThumb src={formData.image} kind="product" alt="Product preview" className="h-16 w-16" />
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="file"
                  accept={ITEM_IMAGE_ACCEPT_ATTR}
                  className="hidden"
                  id="product-image-input"
                  onChange={handleImageChange}
                  disabled={imageUploading}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => document.getElementById("product-image-input")?.click()}
                  disabled={imageUploading}
                  className="gap-2"
                >
                  <ImagePlus className="h-4 w-4" />
                  {imageUploading ? "Processing..." : formData.image ? "Change Image" : "Add Image"}
                </Button>
                {formData.image && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setFormData({ ...formData, image: "" })}
                    disabled={imageUploading}
                    className="gap-1 text-destructive hover:text-destructive"
                  >
                    <X className="h-4 w-4" /> Remove
                  </Button>
                )}
                <p className="w-full text-xs text-muted-foreground">
                  PNG, JPG, or WEBP (max 5 MB). Resized automatically for fast offline loading.
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Product Name</Label>
              <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="e.g. LCD Screen iPhone 13" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Category</Label>
                <Input value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })} placeholder="e.g. Screens, Batteries" />
              </div>
              <div className="space-y-2">
                <Label>Device Type</Label>
                <Select value={formData.deviceType} onValueChange={(v) => setFormData({ ...formData, deviceType: v as any })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="both">Both</SelectItem>
                    <SelectItem value="android">Android</SelectItem>
                    <SelectItem value="iphone">iPhone</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Cost (₱)</Label>
                <Input type="number" value={formData.cost || ""} onChange={(e) => setFormData({ ...formData, cost: parseFloat(e.target.value) || 0 })} />
              </div>
              <div className="space-y-2">
                <Label>Selling Price (₱)</Label>
                <Input type="number" value={formData.sellingPrice || ""} onChange={(e) => setFormData({ ...formData, sellingPrice: parseFloat(e.target.value) || 0 })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Stock Quantity</Label>
                <Input type="number" value={formData.stock || ""} onChange={(e) => setFormData({ ...formData, stock: parseInt(e.target.value) || 0 })} />
              </div>
              <div className="space-y-2">
                <Label>Low Stock Threshold</Label>
                <Input type="number" value={formData.reorderPoint || ""} onChange={(e) => setFormData({ ...formData, reorderPoint: parseInt(e.target.value) || 1 })} placeholder={`${DEFAULT_REORDER_POINT}`} />
                <p className="text-xs text-muted-foreground">Alert when stock is at or below this level</p>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={createProduct.isPending || updateProduct.isPending || imageUploading}>Save Product</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        variant="destructive"
        loading={deleteProduct.isPending}
        title={`Delete "${deleteTarget?.name || "product"}"?`}
        description="This removes the product from your inventory catalog."
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  );
}
