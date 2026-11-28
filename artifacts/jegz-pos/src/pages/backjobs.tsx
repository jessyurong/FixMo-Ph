import { useState } from "react";
import { 
  useListBackjobs, 
  useCreateBackjob, 
  useUpdateBackjobStatus,
  useDeleteBackjob,
  useListTechnicians,
  getListBackjobsQueryKey,
  type BackjobStatus,
} from "@/lib/offline-api";
import { formatDate } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, ListSkeleton, EmptyState, ConfirmDialog } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, ArrowRight, ShieldAlert, Wrench } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { addDays, isBefore, parseISO } from "date-fns";

type StatusFilter = 'all' | BackjobStatus;

export default function BackjobsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  
  // Create API param properly - don't send 'all' to the API
  const apiParams = statusFilter === 'all' ? {} : { status: statusFilter };
  const { data: backjobs = [], isLoading } = useListBackjobs(apiParams);
  const { data: technicians = [] } = useListTechnicians();
  
  const createBackjob = useCreateBackjob();
  const updateBackjob = useUpdateBackjobStatus();
  const deleteBackjob = useDeleteBackjob();

  const [modalOpen, setModalOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  
  const [formData, setFormData] = useState({
    customer: "",
    unit: "",
    technicianId: null as number | null,
    issue: "",
    originalRepairDate: new Date().toISOString().split('T')[0],
    cause: "warranty" as "warranty" | "human_error"
  });

  const isWithinWarranty = (dateStr: string) => {
    if (!dateStr) return false;
    const repairDate = parseISO(dateStr);
    const warrantyEnd = addDays(repairDate, 7);
    return isBefore(new Date(), warrantyEnd);
  };

  const handleSave = () => {
    if (!formData.customer || !formData.unit || !formData.technicianId || !formData.issue) {
      toast({ title: "Please fill all required fields", variant: "destructive" });
      return;
    }

    createBackjob.mutate({ data: {
      customer: formData.customer,
      unit: formData.unit,
      technicianId: formData.technicianId,
      issue: formData.issue,
      originalRepairDate: formData.originalRepairDate,
      cause: formData.cause
    }}, { 
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListBackjobsQueryKey() });
        setModalOpen(false);
        setFormData({
          customer: "",
          unit: "",
          technicianId: null,
          issue: "",
          originalRepairDate: new Date().toISOString().split('T')[0],
          cause: "warranty"
        });
        toast({ title: "Backjob logged successfully" });
      }
    });
  };

  const handleStatusAdvance = (id: number, currentStatus: string) => {
    let nextStatus: BackjobStatus;
    if (currentStatus === 'pending') nextStatus = 'in_progress';
    else if (currentStatus === 'in_progress' || currentStatus === 'in-progress') nextStatus = 'done';
    else return;

    updateBackjob.mutate({ id, data: { status: nextStatus } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListBackjobsQueryKey() });
        toast({ title: "Status updated" });
      }
    });
  };

  const confirmDelete = () => {
    if (!deleteId) return;
    deleteBackjob.mutate({ id: deleteId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListBackjobsQueryKey() });
        setDeleteId(null);
        toast({ title: "Deleted successfully" });
      }
    });
  };

  const statusVariant = (status: string) =>
    status === "done" || status === "completed"
      ? "success"
      : status === "in_progress" || status === "in-progress"
        ? "info"
        : "warning";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Backjob Tracker"
        description="Returning repairs under warranty, with the original technician and cause."
        actions={
          <>
            <Tabs value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
              <TabsList>
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="pending">Pending</TabsTrigger>
                <TabsTrigger value="in_progress">In Progress</TabsTrigger>
                <TabsTrigger value="done">Done</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button onClick={() => setModalOpen(true)} className="gap-2">
              <ShieldAlert className="h-4 w-4" /> Log Backjob
            </Button>
          </>
        }
      />

      <Card>
        <CardHeader className="border-b border-border/60 pb-4">
          <CardTitle className="text-base">
            {statusFilter === "all" ? "All backjobs" : `${statusFilter.replace("_", " ")} backjobs`}
            <span className="ml-2 text-sm font-normal text-muted-foreground">{backjobs.length}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <ListSkeleton rows={5} />
          ) : backjobs.length === 0 ? (
            <EmptyState
              icon={ShieldAlert}
              title="No backjobs found"
              description={statusFilter === "all" ? "Warranty return repairs will appear here once logged." : "No backjobs match the selected status."}
            />
          ) : (
            <div className="divide-y divide-border/60">
              {backjobs.map((job) => (
                <div key={job.id} className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-muted/25 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={statusVariant(job.status)} className="capitalize">
                        {job.status.replace("_", " ")}
                      </Badge>
                      <span className="text-sm font-medium text-foreground">{job.customer}</span>
                      <span className="text-sm text-muted-foreground">· {job.unit}</span>
                    </div>
                    <p className="mt-1 text-sm text-foreground">{String(job.issue || "")}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Wrench className="h-3 w-3" />
                        {String(job.technicianName || "No technician")}
                      </span>
                      <span>Original: {formatDate(String(job.originalRepairDate || "")).split(",")[0]}</span>
                      <Badge variant={job.withinWarranty ? "success" : "destructive"}>
                        {job.withinWarranty ? "Within warranty" : "Out of warranty"}
                      </Badge>
                      <Badge variant="outline">
                        {job.cause === "human_error" ? "Human error" : "Warranty / defect"}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {job.status !== "done" && job.status !== "completed" && (
                      <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => job.id && handleStatusAdvance(job.id, job.status)}>
                        {job.status === "pending" ? "Start Repair" : "Mark Done"} <ArrowRight className="h-3 w-3" />
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => job.id && setDeleteId(job.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log Backjob</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Customer Name</Label>
                <Input value={formData.customer} onChange={e => setFormData({...formData, customer: e.target.value})} />
              </div>
              <div className="space-y-2">
                <Label>Device / Unit</Label>
                <Input value={formData.unit} onChange={e => setFormData({...formData, unit: e.target.value})} />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label>Issue Description</Label>
              <Input value={formData.issue} onChange={e => setFormData({...formData, issue: e.target.value})} placeholder="What is wrong with the device?" />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Original Technician</Label>
                <Select value={formData.technicianId?.toString() || ""} onValueChange={v => setFormData({...formData, technicianId: parseInt(v)})}>
                  <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                  <SelectContent>
                    {technicians.map(t => t.id ? (
                      <SelectItem key={t.id} value={t.id.toString()}>{t.name}</SelectItem>
                    ) : null)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Original Repair Date</Label>
                <Input type="date" value={formData.originalRepairDate} onChange={e => setFormData({...formData, originalRepairDate: e.target.value})} />
                <div className="text-xs mt-1">
                  {formData.originalRepairDate && (
                    isWithinWarranty(formData.originalRepairDate) 
                      ? <span className="font-medium text-success">✓ Within 7-day warranty</span>
                      : <span className="text-destructive font-medium">✗ Out of warranty</span>
                  )}
                </div>
              </div>
            </div>
            
            <div className="space-y-2 pt-2 border-t">
              <Label>Cause</Label>
              <div className="flex gap-2">
                <Button 
                  variant={formData.cause === 'warranty' ? 'default' : 'outline'} 
                  className="flex-1"
                  onClick={() => setFormData({...formData, cause: 'warranty'})}
                >
                  Warranty / Part Defect
                </Button>
                <Button 
                  variant={formData.cause === 'human_error' ? 'destructive' : 'outline'} 
                  className="flex-1"
                  onClick={() => setFormData({...formData, cause: 'human_error'})}
                >
                  Human Error
                </Button>
              </div>
            </div>

          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={createBackjob.isPending}>
              Save Backjob
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteId)}
        onOpenChange={(open) => { if (!open) setDeleteId(null); }}
        variant="destructive"
        loading={deleteBackjob.isPending}
        title="Delete this backjob entry?"
        description="This removes the backjob record permanently."
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  );
}