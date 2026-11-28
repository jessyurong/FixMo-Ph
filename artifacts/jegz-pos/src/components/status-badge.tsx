import {
  BadgeCheck,
  CheckCircle2,
  Circle,
  CircleDashed,
  ClipboardCheck,
  Clock3,
  Inbox,
  Package,
  PackageCheck,
  Stethoscope,
  Tag,
  Wrench,
  XCircle,
  type LucideIcon,
} from "lucide-react";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type {
  JobPaymentStatus,
  PreOrderStatus,
  RepairStatus,
  TransactionStatus,
} from "@/lib/db-types";

type Tone = NonNullable<BadgeProps["variant"]>;

export type StatusMeta = {
  label: string;
  tone: Tone;
  icon: LucideIcon;
};

/** Job lifecycle (transaction.status). */
export const JOB_STATUS_META: Record<TransactionStatus, StatusMeta> = {
  pending: { label: "Pending", tone: "warning", icon: Clock3 },
  in_progress: { label: "In Progress", tone: "info", icon: Wrench },
  waiting_for_parts: { label: "Waiting for Parts", tone: "warning", icon: Package },
  pre_ordered: { label: "Pre-ordered", tone: "default", icon: Tag },
  ready_for_pickup: { label: "Ready for Pickup", tone: "success", icon: PackageCheck },
  completed: { label: "Completed", tone: "success", icon: CheckCircle2 },
  cancelled: { label: "Cancelled", tone: "secondary", icon: XCircle },
};

/** Technician repair progress (repair_status). */
export const REPAIR_STATUS_META: Record<RepairStatus, StatusMeta> = {
  received: { label: "Received", tone: "secondary", icon: Inbox },
  diagnosing: { label: "Diagnosing", tone: "info", icon: Stethoscope },
  waiting_for_parts: { label: "Waiting for Parts", tone: "warning", icon: Package },
  in_repair: { label: "In Repair", tone: "warning", icon: Wrench },
  quality_check: { label: "Quality Check", tone: "default", icon: ClipboardCheck },
  ready_for_pickup: { label: "Ready for Pickup", tone: "success", icon: PackageCheck },
};

/** Standalone pre-order lifecycle. */
export const PRE_ORDER_STATUS_META: Record<PreOrderStatus, StatusMeta> = {
  pre_ordered: { label: "Pre-ordered", tone: "warning", icon: Tag },
  ready_for_pickup: { label: "Ready for Pickup", tone: "info", icon: PackageCheck },
  completed: { label: "Completed", tone: "success", icon: CheckCircle2 },
  cancelled: { label: "Cancelled", tone: "secondary", icon: XCircle },
};

/** Legacy/compact status values still stored on some older rows. */
const JOB_STATUS_ALIASES: Record<string, TransactionStatus> = {
  complete: "completed",
  done: "completed",
  ready: "ready_for_pickup",
  waiting: "waiting_for_parts",
};

function normalizeStatus(status?: string): string {
  return (status || "").toString().replace(/-/g, "_").toLowerCase();
}

function StatusPill({ meta, className }: { meta: StatusMeta; className?: string }) {
  const Icon = meta.icon;
  return (
    <Badge variant={meta.tone} className={cn("gap-1.5", className)}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </Badge>
  );
}

export function JobStatusBadge({
  status,
  className,
}: {
  status?: string;
  className?: string;
}) {
  const key = normalizeStatus(status);
  const statusKey = JOB_STATUS_ALIASES[key] || (key as TransactionStatus);
  const meta = JOB_STATUS_META[statusKey] || JOB_STATUS_META.pending;
  return <StatusPill meta={meta} className={className} />;
}

export function RepairStatusBadge({
  status,
  className,
}: {
  status?: string;
  className?: string;
}) {
  const meta = REPAIR_STATUS_META[normalizeStatus(status) as RepairStatus] || REPAIR_STATUS_META.received;
  return <StatusPill meta={meta} className={className} />;
}

export function PreOrderStatusBadge({
  status,
  className,
}: {
  status?: string;
  className?: string;
}) {
  const meta = PRE_ORDER_STATUS_META[normalizeStatus(status) as PreOrderStatus] || PRE_ORDER_STATUS_META.pre_ordered;
  return <StatusPill meta={meta} className={className} />;
}

export function PaymentStatusBadge({
  status,
  method,
  className,
}: {
  status?: JobPaymentStatus;
  method?: string;
  className?: string;
}) {
  if (status === "paid") {
    const methodLabel = method === "gcash" ? "GCash" : method === "cash" ? "Cash" : method;
    const label = methodLabel ? `Paid · ${methodLabel}` : "Paid";
    return <StatusPill meta={{ label, tone: "success", icon: BadgeCheck }} className={className} />;
  }
  if (status === "partial") {
    return (
      <StatusPill
        meta={{ label: "Partial", tone: "warning", icon: CircleDashed }}
        className={className}
      />
    );
  }
  return <StatusPill meta={{ label: "Unpaid", tone: "outline", icon: Circle }} className={className} />;
}
