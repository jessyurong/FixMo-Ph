import { useMemo, useState } from "react";
import {
  useListServices,
  useCreateService,
  useUpdateService,
  useDeleteService,
  serviceService,
  getListServicesQueryKey,
  SERVICE_CATEGORIES,
} from "@/lib/offline-api";
import { formatCurrency, cn, rankFirst } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, SearchInput, TableSkeletonRows, EmptyState, ConfirmDialog } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ActiveStatusBadge } from "@/components/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Edit, Trash2, Wrench, ImagePlus, X } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { fileToResizedImageDataUrl, ITEM_IMAGE_ACCEPT_ATTR } from "@/lib/image-utils";
import { ItemThumb } from "@/components/item-image";

type ServiceForm = {
  name: string;
  category: string;
  price: string;
  cost: string;
  active: boolean;
  image: string;
};

const EMPTY_FORM: ServiceForm = {
  name: "",
  category: "General",
  price: "",
  cost: "",
  active: true,
  image: "",
};

function typeFromCategory(category: string): string {
  const slug = category.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug || "general";
}

export default function ServicesPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: services = [], isLoading } = useListServices();

  const createService = useCreateService();
  const updateService = useUpdateService();
  const deleteService = useDeleteService();

  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [formData, setFormData] = useState<ServiceForm>(EMPTY_FORM);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  const knownCategories = useMemo(() => {
    const set = new Set<string>();
    for (const s of services) {
      const c = s.category && String(s.category).trim();
      if (c) set.add(c);
    }
    for (const c of SERVICE_CATEGORIES) set.add(c);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [services]);

  const filtered = useMemo(() => {
    // Category/status dropdowns still filter strictly; free text is rank-first
    // (matches float to the top, the rest stay below).
    const narrowed = services.filter((s) => {
      if (categoryFilter !== "all" && String(s.category ?? "") !== categoryFilter) return false;
      const active = s.active !== false;
      if (statusFilter === "active" && !active) return false;
      if (statusFilter === "inactive" && active) return false;
      return true;
    });
    return rankFirst(narrowed, search, (s) => ({ name: String(s.name ?? ""), extra: [s.category] }));
  }, [services, search, categoryFilter, statusFilter]);

  const activeCount = services.filter((s) => s.active !== false).length;

  const openAdd = () => {
    setEditingId(null);
    setFormData({ ...EMPTY_FORM, category: knownCategories[0] || "General" });
    setModalOpen(true);
  };

  const openEdit = (service: { id: number; name: string; category?: string; type?: string; price: number; cost?: number; active?: boolean; image?: string }) => {
    setEditingId(service.id);
    setFormData({
      name: service.name,
      category: service.category && String(service.category).trim() ? service.category : "General",
      price: String(service.price ?? ""),
      cost: typeof service.cost === "number" ? String(service.cost) : "",
      active: service.active !== false,
      image: service.image || "",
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
    const name = formData.name.trim();
    if (!name) {
      toast({ title: "Service name is required", variant: "destructive" });
      return;
    }
    const price = Number(formData.price);
    if (!Number.isFinite(price) || price < 0) {
      toast({ title: "Enter a valid price", variant: "destructive" });
      return;
    }
    const cost = formData.cost.trim() === "" ? 0 : Number(formData.cost);
    if (!Number.isFinite(cost) || cost < 0) {
      toast({ title: "Enter a valid direct cost", variant: "destructive" });
      return;
    }
    const category = formData.category.trim() || "General";
    const data = {
      name,
      category,
      price,
      cost,
      active: formData.active,
      type: typeFromCategory(category),
      image: formData.image,
    };

    const onSuccess = () => {
      queryClient.invalidateQueries({ queryKey: getListServicesQueryKey() });
      setModalOpen(false);
      toast({ title: editingId ? "Service updated" : "Service added" });
    };

    if (editingId) {
      updateService.mutate({ id: editingId, data }, { onSuccess });
    } else {
      createService.mutate({ data }, { onSuccess });
    }
  };

  const handleToggleActive = (id: number, active: boolean) => {
    updateService.mutate(
      { id, data: { active } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListServicesQueryKey() });
          toast({ title: active ? "Service activated" : "Service deactivated" });
        },
      },
    );
  };

  const handleDelete = async (service: { id: number; name: string; active?: boolean }) => {
    const references = await serviceService.countReferences(service.id);
    if (references > 0) {
      toast({
        title: "Cannot delete this service",
        description: `It is referenced by ${references} historical transaction item${references === 1 ? "" : "s"}. Deactivate it instead — historical jobs stay unchanged.`,
        variant: "destructive",
      });
      return;
    }
    setDeleteTarget({ id: service.id, name: service.name });
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    deleteService.mutate(
      { id: deleteTarget.id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListServicesQueryKey() });
          setDeleteTarget(null);
          toast({ title: "Service deleted" });
        },
      },
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Labor Services"
        eyebrow="Service catalog"
        icon={Wrench}
        description={`The single source of truth for services used by POS, reports, and profit. ${activeCount} of ${services.length} services are active.`}
        actions={
          <Button onClick={openAdd} className="gap-2">
            <Plus className="h-4 w-4" /> Add Service
          </Button>
        }
      />

      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-border/60 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Wrench className="h-4 w-4 text-muted-foreground" />
              Available services
            </CardTitle>
            <span className="text-xs text-muted-foreground">
              {activeCount} active · {services.length} total
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <SearchInput
              value={search}
              onValueChange={setSearch}
              placeholder="Search services..."
            />
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="All categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {knownCategories.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as "all" | "active" | "inactive")}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {/* Mobile card list */}
          {isLoading ? (
            <div className="divide-y divide-border/60 sm:hidden">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="space-y-3 p-4">
                  <div className="flex gap-3">
                    <Skeleton className="h-12 w-12 rounded-lg" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="h-3 w-1/3" />
                    </div>
                  </div>
                  <Skeleton className="h-12 w-full rounded-lg" />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="sm:hidden">
              <EmptyState
                icon={Wrench}
                title="No services match your filters"
                description="Try clearing your search or changing the category/status filter."
                action={search ? <Button variant="outline" size="sm" onClick={() => setSearch("")}>Clear search</Button> : undefined}
              />
            </div>
          ) : (
            <div className="divide-y divide-border/60 sm:hidden">
              {filtered.map((service) => {
                const active = service.active !== false;
                const cost = typeof service.cost === "number" ? service.cost : 0;
                const profit = Math.max(0, (service.price || 0) - cost);
                return (
                  <div key={service.id} className={cn("p-4", !active && "opacity-55")}>
                    <div className="flex items-start gap-3">
                      <ItemThumb src={service.image} kind="service" alt={service.name} className="h-12 w-12" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{service.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{service.category || "Uncategorized"}</p>
                        <div className="mt-1.5">
                          <ActiveStatusBadge active={active} />
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center">
                        <Button variant="ghost" size="icon" className="h-10 w-10" aria-label={`Edit ${service.name}`} onClick={() => openEdit(service)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-10 w-10 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" aria-label={`Delete ${service.name}`} onClick={() => handleDelete(service)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-muted/30 px-3 py-2 text-xs">
                      <div>
                        <p className="text-muted-foreground">Labor</p>
                        <p className="mt-0.5 font-semibold tabular-nums">{formatCurrency(service.price || 0)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Cost</p>
                        <p className="mt-0.5 font-medium tabular-nums">{cost > 0 ? formatCurrency(cost) : "—"}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Profit</p>
                        <p className="mt-0.5 font-medium tabular-nums text-success">{formatCurrency(profit)}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Desktop table */}
          <div className="hidden overflow-x-auto sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Service Name</TableHead>
                  <TableHead className="w-[140px]">Category</TableHead>
                  <TableHead className="text-right">Labor Price</TableHead>
                  <TableHead className="text-right">Direct Cost</TableHead>
                  <TableHead className="text-right">Profit</TableHead>
                  <TableHead className="w-[100px]">Status</TableHead>
                  <TableHead className="w-[120px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableSkeletonRows columns={7} rows={6} />
                ) : filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="p-0">
                      <EmptyState
                        icon={Wrench}
                        title="No services match your filters"
                        description="Try clearing your search or changing the category/status filter."
                        action={search ? <Button variant="outline" size="sm" onClick={() => setSearch("")}>Clear search</Button> : undefined}
                      />
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((service) => {
                    const active = service.active !== false;
                    const cost = typeof service.cost === "number" ? service.cost : 0;
                    const profit = Math.max(0, (service.price || 0) - cost);
                    return (
                      <TableRow key={service.id} className={cn(!active && "opacity-55")}>
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-3">
                            <ItemThumb src={service.image} kind="service" alt={service.name} />
                            <span>{service.name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{service.category || "—"}</TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-foreground">{formatCurrency(service.price || 0)}</TableCell>
                        <TableCell className="text-right tabular-nums text-muted-foreground">{cost > 0 ? formatCurrency(cost) : "—"}</TableCell>
                        <TableCell className="text-right tabular-nums text-success">{formatCurrency(profit)}</TableCell>
                        <TableCell>
                          <ActiveStatusBadge active={active} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(service)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => handleDelete(service)}>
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
          </div>
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={(open) => { if (!createService.isPending && !updateService.isPending) setModalOpen(open); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Service" : "Add New Service"}</DialogTitle>
            <DialogDescription>
              Changes here update the catalog that POS reads when creating new sales. Historical transactions keep the prices they were sold at.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="flex items-center gap-4">
              <ItemThumb src={formData.image} kind="service" alt="Service preview" className="h-16 w-16" />
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="file"
                  accept={ITEM_IMAGE_ACCEPT_ATTR}
                  className="hidden"
                  id="service-image-input"
                  onChange={handleImageChange}
                  disabled={imageUploading}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => document.getElementById("service-image-input")?.click()}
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
              <Label htmlFor="service-name">Service Name</Label>
              <Input id="service-name" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="e.g. Screen Replacement" />
            </div>
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={formData.category} onValueChange={(v) => setFormData({ ...formData, category: v })}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {knownCategories.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="service-price">Labor Price (₱)</Label>
                <Input id="service-price" type="number" min={0} value={formData.price} onChange={(e) => setFormData({ ...formData, price: e.target.value })} placeholder="0" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="service-cost">Direct Cost (₱) — optional</Label>
                <Input id="service-cost" type="number" min={0} value={formData.cost} onChange={(e) => setFormData({ ...formData, cost: e.target.value })} placeholder="0 for pure labor" />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Active</p>
                <p className="text-xs text-muted-foreground">Inactive services are hidden from new POS sales.</p>
              </div>
              <Switch checked={formData.active} onCheckedChange={(checked) => setFormData({ ...formData, active: checked })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={createService.isPending || updateService.isPending || imageUploading}>
              {editingId ? "Save Changes" : "Add Service"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        variant="destructive"
        loading={deleteService.isPending}
        title={`Delete "${deleteTarget?.name || "service"}"?`}
        description="This permanently removes the service from your catalog."
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  );
}