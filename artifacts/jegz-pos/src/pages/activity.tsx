import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useActivityLogs, activityService } from "@/lib/offline-api";
import { useAuth } from "@/lib/auth-context";
import { formatDate } from "@/lib/utils";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { ClipboardList, Search, Trash2 } from "lucide-react";

type Category = "all" | "auth" | "transaction" | "drawer" | "backup" | "user";

const CATEGORY_OF = (action: string): Exclude<Category, "all"> => {
  if (action === "login" || action === "logout") return "auth";
  if (action.startsWith("transaction.")) return "transaction";
  if (action.startsWith("drawer.")) return "drawer";
  if (action.startsWith("backup.")) return "backup";
  if (action.startsWith("user.")) return "user";
  return "transaction";
};

const ACTION_STYLE: Record<string, string> = {
  "transaction.delete": "border-destructive/20 bg-destructive/10 text-destructive",
  "transaction.cancel": "border-border bg-muted text-muted-foreground",
  "transaction.complete": "border-success/20 bg-success/10 text-success",
  "drawer.withdraw": "border-destructive/20 bg-destructive/10 text-destructive",
  "drawer.deposit": "border-info/20 bg-info/10 text-info",
  "backup.restore": "border-warning/20 bg-warning/10 text-warning",
  "user.delete": "border-destructive/20 bg-destructive/10 text-destructive",
};

export default function ActivityPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: logs = [], isLoading, refetch } = useActivityLogs(300);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<Category>("all");

  const filtered = useMemo(() => {
    const term = search.toLowerCase().trim();
    return logs.filter((log) => {
      if (category !== "all" && CATEGORY_OF(log.action) !== category) return false;
      if (!term) return true;
      return [log.username, log.action, log.summary, log.entityId]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [logs, search, category]);

  if (!user || user.role !== "admin") {
    return (
      <div className="mx-auto max-w-md space-y-4 pt-16 text-center">
        <ClipboardList className="mx-auto h-10 w-10 text-muted-foreground" />
        <h1 className="text-xl font-bold">Restricted area</h1>
        <p className="text-sm text-muted-foreground">
          The activity log is available to administrators only.
        </p>
      </div>
    );
  }

  const handleClear = async () => {
    if (!confirm("Clear all activity logs? This cannot be undone.")) return;
    try {
      await activityService.clear();
      queryClient.invalidateQueries({ queryKey: ["activityLogs"] });
      refetch();
      toast({ title: "Activity log cleared" });
    } catch {
      toast({ title: "Could not clear log", variant: "destructive" });
    }
  };

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100dvh-7.5rem)]">
      <PageHeader
        title="Activity Log"
        description="A local audit trail of logins, transactions, drawer movements, and user changes."
        actions={
          <Button variant="ghost" size="sm" className="gap-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={handleClear}>
            <Trash2 className="h-4 w-4" /> Clear log
          </Button>
        }
      />

      <Card className="flex h-[60vh] flex-col overflow-hidden lg:h-auto lg:min-h-0 lg:flex-1">
        <CardHeader className="flex flex-row flex-wrap items-center gap-2 space-y-0 border-b border-border/60 pb-4">
          <div className="relative min-w-[200px] flex-1 sm:max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by user, action, or summary..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={category} onValueChange={(v) => setCategory(v as Category)}>
            <SelectTrigger className="w-full sm:w-[180px]">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All actions</SelectItem>
              <SelectItem value="auth">Login / Logout</SelectItem>
              <SelectItem value="transaction">Transactions</SelectItem>
              <SelectItem value="drawer">Drawer</SelectItem>
              <SelectItem value="backup">Backup</SelectItem>
              <SelectItem value="user">Users</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent className="min-h-0 flex-1 p-0">
          <ScrollArea className="h-full">
            {isLoading ? (
              <div className="py-12 text-center text-sm text-muted-foreground">Loading...</div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <ClipboardList className="mb-3 h-8 w-8 text-muted-foreground/60" />
                <p className="text-sm font-medium">No activity found</p>
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                  {logs.length === 0
                    ? "Actions taken from now on will appear here."
                    : "No activity matches your filter."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {filtered.map((log) => (
                  <div key={log.id} className="flex gap-3 px-5 py-3.5 transition-colors hover:bg-muted/30">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                      <ClipboardList className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium">{log.username}</span>
                        {log.userRole && (
                          <Badge variant="outline" className="capitalize">
                            {log.userRole}
                          </Badge>
                        )}
                        <Badge className={ACTION_STYLE[log.action] || "border-primary/20 bg-primary/10 text-primary"}>
                          {log.action}
                        </Badge>
                      </div>
                      <p className="mt-1 text-sm text-foreground">{log.summary}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatDate(log.createdAt)}
                        {log.details ? ` · ${log.details}` : ""}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </CardContent>
      </Card>
      <p className="shrink-0 text-xs text-muted-foreground">
        Showing {filtered.length} of {logs.length} latest records · {logs.length >= 300 ? "older entries are trimmed from this view" : "stored on this device only"}
      </p>
    </div>
  );
}
