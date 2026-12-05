import { useState } from "react";
import {
  useListTechnicians,
  useCreateTechnician,
  useDeleteTechnician,
  getListTechniciansQueryKey
} from "@/lib/offline-api";
import { formatCurrency } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, TableSkeletonRows, EmptyState, ConfirmDialog } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus, Trash2, UserCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

export default function TechniciansPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: technicians = [], isLoading } = useListTechnicians();

  const createTechnician = useCreateTechnician();
  const deleteTechnician = useDeleteTechnician();

  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    role: "Senior Technician"
  });

  const handleSave = () => {
    if (!formData.name) { toast({ title: "Name is required", variant: "destructive" }); return; }

    createTechnician.mutate({ data: formData }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListTechniciansQueryKey() });
        setModalOpen(false);
        setFormData({ name: "", role: "Senior Technician" });
        toast({ title: "Technician added successfully" });
      }
    });
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    deleteTechnician.mutate({ id: deleteTarget.id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListTechniciansQueryKey() });
        setDeleteTarget(null);
        toast({ title: "Technician removed" });
      }
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Technicians"
        description="Team roster and repair performance."
        actions={
          <Button onClick={() => setModalOpen(true)} className="gap-2">
            <Plus className="h-4 w-4" /> Add Technician
          </Button>
        }
      />

      <Card>
        <CardHeader className="border-b border-border/60 pb-4">
          <CardTitle className="text-base">Team Roster</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {/* Mobile card list */}
          <div className="divide-y divide-border/60 sm:hidden">
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 p-4">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                </div>
              ))
            ) : technicians.length === 0 ? (
              <EmptyState
                icon={UserCircle}
                title="No technicians yet"
                description="Add technicians to assign repairs and track completed jobs."
              />
            ) : (
              technicians.map((tech) => (
                <div key={tech.id} className="flex items-center gap-3 p-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <UserCircle className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{tech.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{tech.role || "No specialty set"}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {tech.jobsDone} jobs · {formatCurrency(tech.totalSales ?? 0)} sales
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-10 w-10 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    aria-label={`Remove ${tech.name}`}
                    onClick={() => setDeleteTarget({ id: tech.id, name: tech.name })}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))
            )}
          </div>

          {/* Desktop table */}
          <div className="hidden sm:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[60px]"></TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Role/Specialty</TableHead>
                <TableHead className="text-center">Jobs Done</TableHead>
                <TableHead className="text-right">Total Sales Generated</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableSkeletonRows columns={6} rows={4} />
              ) : technicians.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="p-0">
                    <EmptyState
                      icon={UserCircle}
                      title="No technicians yet"
                      description="Add technicians to assign repairs and track completed jobs."
                    />
                  </TableCell>
                </TableRow>
              ) : (
                technicians.map((tech) => (
                  <TableRow key={tech.id}>
                    <TableCell>
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground">
                        <UserCircle className="h-5 w-5" />
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">{tech.name}</TableCell>
                    <TableCell className="text-muted-foreground">{tech.role}</TableCell>
                    <TableCell className="text-center font-medium tabular-nums">{tech.jobsDone}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-foreground">{formatCurrency(tech.totalSales ?? 0)}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => setDeleteTarget({ id: tech.id, name: tech.name })}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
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
            <DialogTitle>Add New Technician</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Full Name</Label>
              <Input value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} placeholder="e.g. John Doe" />
            </div>
            <div className="space-y-2">
              <Label>Role / Specialty</Label>
              <Input value={formData.role} onChange={e => setFormData({ ...formData, role: e.target.value })} placeholder="e.g. iPhone Specialist" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={createTechnician.isPending}>
              Add Technician
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        variant="destructive"
        loading={deleteTechnician.isPending}
        title={`Remove "${deleteTarget?.name || "technician"}"?`}
        description="This removes the technician from your active roster. Historical jobs stay intact."
        confirmLabel="Remove"
        onConfirm={confirmDelete}
      />
    </div>
  );
}