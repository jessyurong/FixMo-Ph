import { useState, useEffect } from "react";
import bcrypt from "bcryptjs";
import { useAuth, ALL_PERMISSIONS, type Permission } from "@/lib/auth-context";
import { localDb } from "@/lib/local-db";
import { activityService } from "@/lib/offline-api";
import { deleteLocalAndQueue, queueSyncRecord } from "@/lib/sync-engine";
import { newSyncId } from "@/lib/sync-id";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, TableSkeletonRows, ConfirmDialog } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Edit, Trash2, Shield, ShieldCheck, ShieldOff } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";

type AppUser = {
  id: number;
  username: string;
  role: "admin" | "staff";
  permissions: string[];
  isActive: boolean;
  createdAt: string;
  syncId?: string;
};

const PERMISSION_LABELS: Record<Permission, string> = {
  pos: "Point of Sale",
  inventory: "Inventory",
  services: "Labor Services",
  technicians: "Technicians",
  transactions: "Transactions",
  cash_drawer: "Cash Drawer",
  gcash_drawer: "GCash Drawer",
  defective_items: "Defective Items",
  backjobs: "Backjobs",
};

export default function UsersPage() {
  const { user: me } = useAuth();
  const { toast } = useToast();
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<AppUser | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [form, setForm] = useState({
    username: "",
    password: "",
    role: "staff" as "admin" | "staff",
    permissions: [] as string[],
    isActive: true,
  });

  const loadUsers = async () => {
    setLoading(true);
    try {
      const all = await localDb.users.toArray();
      const mapped: AppUser[] = all.map((u: any) => ({
        id: u.id,
        username: u.username,
        role: u.role || "staff",
        permissions: u.permissions || [],
        isActive: u.isActive !== false,
        createdAt: u.createdAt || "",
        syncId: u.syncId,
      }));
      setUsers(mapped);
    } catch (e) {
      console.error("Failed to load users:", e);
    }
    setLoading(false);
  };

  useEffect(() => { loadUsers(); }, []);

  const openAdd = () => {
    setEditingUser(null);
    setForm({ username: "", password: "", role: "staff", permissions: [], isActive: true });
    setModalOpen(true);
  };

  const openEdit = (u: AppUser) => {
    setEditingUser(u);
    setForm({ username: u.username, password: "", role: u.role, permissions: [...u.permissions], isActive: u.isActive });
    setModalOpen(true);
  };

  const togglePermission = (perm: string) => {
    setForm(f => ({
      ...f,
      permissions: f.permissions.includes(perm)
        ? f.permissions.filter(p => p !== perm)
        : [...f.permissions, perm],
    }));
  };

  const handleSave = async () => {
    if (!editingUser && (!form.username || !form.password)) {
      toast({ title: "Username and password are required", variant: "destructive" });
      return;
    }
    if (!editingUser && form.password.length < 6) {
      toast({ title: "Password must be at least 6 characters", variant: "destructive" });
      return;
    }

    try {
      if (!editingUser) {
        const existing = await localDb.users.where("username").equalsIgnoreCase(form.username).first();
        if (existing) {
          toast({ title: "Username already exists", variant: "destructive" });
          return;
        }
        const passwordHash = await bcrypt.hash(form.password, 10);
        const id = await localDb.users.add({
          username: form.username,
          passwordHash,
          role: form.role,
          permissions: form.role === "admin" ? ["*"] : form.permissions,
          isActive: form.isActive,
          syncId: newSyncId(),
          createdAt: new Date().toISOString(),
        } as any);
        await queueSyncRecord("users", id);
        toast({ title: "User created" });
        void activityService.log("user.create", `Created user "${form.username}" (${form.role})`, {
          entityType: "user", entityId: form.username,
        });
      } else {
        const updateFields: any = {
          role: form.role,
          permissions: form.role === "admin" ? ["*"] : form.permissions,
          isActive: form.isActive,
        };
        if (form.password) {
          updateFields.passwordHash = await bcrypt.hash(form.password, 10);
        }
        await localDb.users.update(editingUser.id, updateFields);
        await queueSyncRecord("users", editingUser.id);
        toast({ title: "User updated" });
        void activityService.log("user.update", `Updated user "${editingUser.username}"`, {
          entityType: "user", entityId: editingUser.id,
        });
      }
      setModalOpen(false);
      loadUsers();
    } catch (e) {
      console.error("Failed to save user:", e);
      toast({ title: "Failed to save user", variant: "destructive" });
    }
  };

  const handleDelete = (u: AppUser) => {
    if (u.id === me?.id) { toast({ title: "Cannot delete your own account", variant: "destructive" }); return; }
    setDeleteTarget(u);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const u = deleteTarget;
    try {
      await deleteLocalAndQueue("users", u.id);
      toast({ title: "User deleted" });
      void activityService.log("user.delete", `Deleted user "${u.username}"`, {
        entityType: "user", entityId: u.id,
      });
      setDeleteTarget(null);
      loadUsers();
    } catch (e) {
      console.error("Failed to delete user:", e);
      toast({ title: "Failed to delete user", variant: "destructive" });
    }
  };

  const toggleActive = async (u: AppUser) => {
    if (u.id === me?.id) { toast({ title: "Cannot deactivate your own account", variant: "destructive" }); return; }
    try {
      await localDb.users.update(u.id, { isActive: !u.isActive });
      await queueSyncRecord("users", u.id);
      toast({ title: u.isActive ? "User deactivated" : "User activated" });
      void activityService.log("user.status", `${u.isActive ? "Deactivated" : "Activated"} user "${u.username}"`, {
        entityType: "user", entityId: u.id,
      });
      loadUsers();
    } catch (e) {
      console.error("Failed to toggle user:", e);
    }
  };

  if (me?.role !== "admin") {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          Only the owner/admin can manage user accounts and workspaces.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="User Management"
        description="Accounts, roles, and page-level access for this device."
        actions={
          <Button onClick={openAdd} className="gap-2">
            <Plus className="h-4 w-4" /> Add User
          </Button>
        }
      />

      <Card>
        <CardHeader className="border-b border-border/60 pb-4">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            {users.length} user{users.length !== 1 ? "s" : ""} in the system
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {/* Mobile card list */}
          <div className="divide-y divide-border/60 sm:hidden">
            {loading
              ? Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="space-y-3 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-6 w-16 rounded-full" />
                    </div>
                    <Skeleton className="h-3 w-40" />
                  </div>
                ))
              : users.map((u) => (
                  <div key={u.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-semibold">{u.username}</p>
                          {u.id === me?.id && <Badge variant="outline" className="text-xs">You</Badge>}
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {u.role === "admin" ? "All records" : "Own records only"}
                        </p>
                      </div>
                      {u.role === "admin"
                        ? <Badge className="shrink-0 gap-1"><ShieldCheck className="h-3 w-3" />Admin</Badge>
                        : <Badge variant="secondary" className="shrink-0 gap-1"><Shield className="h-3 w-3" />Staff</Badge>
                      }
                    </div>
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">Access</p>
                      {u.role === "admin" ? (
                        <p className="mt-1 text-sm text-muted-foreground">Full access</p>
                      ) : u.permissions.length === 0 ? (
                        <p className="mt-1 text-sm text-destructive">No access assigned</p>
                      ) : (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {u.permissions.map((p) => (
                            <Badge key={p} variant="outline" className="text-xs">
                              {PERMISSION_LABELS[p as Permission] || p}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between border-t border-border/60 pt-3">
                      <label className="flex items-center gap-2 text-sm">
                        <Switch
                          checked={u.isActive}
                          onCheckedChange={() => toggleActive(u)}
                          disabled={u.id === me?.id}
                        />
                        <span className="text-muted-foreground">{u.isActive ? "Active" : "Inactive"}</span>
                      </label>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" className="h-10 w-10" aria-label={`Edit ${u.username}`} onClick={() => openEdit(u)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost" size="icon"
                          className="h-10 w-10 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          aria-label={`Delete ${u.username}`}
                          onClick={() => handleDelete(u)}
                          disabled={u.id === me?.id}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
          </div>

          {/* Desktop table */}
          <div className="hidden sm:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Username</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Workspace</TableHead>
                <TableHead>Access</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableSkeletonRows columns={6} rows={4} />
              ) : users.map(u => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">
                    {u.username}
                    {u.id === me?.id && <Badge variant="outline" className="ml-2 text-xs">You</Badge>}
                  </TableCell>
                  <TableCell>
                    {u.role === "admin"
                      ? <Badge className="gap-1"><ShieldCheck className="h-3 w-3" />Admin</Badge>
                      : <Badge variant="secondary" className="gap-1"><Shield className="h-3 w-3" />Staff</Badge>
                    }
                  </TableCell>
                  <TableCell>
                    <span className="text-sm text-muted-foreground">
                      {u.role === "admin" ? "All records" : "Own records only"}
                    </span>
                  </TableCell>
                  <TableCell className="max-w-[300px]">
                    {u.role === "admin"
                      ? <span className="text-sm text-muted-foreground">Full access</span>
                      : u.permissions.length === 0
                        ? <span className="text-sm text-destructive">No access assigned</span>
                        : <div className="flex flex-wrap gap-1">
                            {u.permissions.map(p => (
                              <Badge key={p} variant="outline" className="text-xs">{PERMISSION_LABELS[p as Permission] || p}</Badge>
                            ))}
                          </div>
                    }
                  </TableCell>
                  <TableCell className="text-center">
                    <Switch
                      checked={u.isActive}
                      onCheckedChange={() => toggleActive(u)}
                      disabled={u.id === me?.id}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(u)}>
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost" size="icon"
                        className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => handleDelete(u)}
                        disabled={u.id === me?.id}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingUser ? `Edit: ${editingUser.username}` : "Add New User"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {!editingUser && (
              <div className="space-y-2">
                <Label>Username</Label>
                <Input
                  value={form.username}
                  onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                  placeholder="e.g. juana"
                  autoFocus
                />
              </div>
            )}
            <div className="space-y-2">
              <Label>{editingUser ? "New Password (leave blank to keep current)" : "Password"}</Label>
              <Input
                type="password"
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                placeholder="Min. 6 characters"
              />
            </div>
            <div className="space-y-2">
              <Label>Role</Label>
              <Select value={form.role} onValueChange={v => setForm(f => ({ ...f, role: v as any }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="staff"><Shield className="h-3 w-3 inline mr-1" />Staff</SelectItem>
                  <SelectItem value="admin"><ShieldCheck className="h-3 w-3 inline mr-1" />Admin (full access)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {form.role === "staff" && (
              <div className="space-y-3">
                <Label className="text-sm font-semibold">Page Access</Label>
                <div className="grid grid-cols-2 gap-2 p-3 bg-muted/30 rounded-lg border">
                  {ALL_PERMISSIONS.map(perm => (
                    <label key={perm} className="flex items-center gap-2 cursor-pointer text-sm py-1">
                      <Switch
                        checked={form.permissions.includes(perm)}
                        onCheckedChange={() => togglePermission(perm)}
                      />
                      <span>{PERMISSION_LABELS[perm]}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {editingUser && (
              <div className="flex items-center gap-3 pt-2 border-t">
                <Switch
                  checked={form.isActive}
                  onCheckedChange={v => setForm(f => ({ ...f, isActive: v }))}
                  disabled={editingUser.id === me?.id}
                />
                <Label className={!form.isActive ? "text-destructive" : ""}>
                  Account {form.isActive ? "Active" : "Disabled"}
                </Label>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSave}>Save User</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        variant="destructive"
        title={`Delete user "${deleteTarget?.username || ""}"?`}
        description="This removes their access permanently. This cannot be undone."
        confirmLabel="Delete User"
        onConfirm={confirmDelete}
      />
    </div>
  );
}
