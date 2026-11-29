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
  Power,
  PowerOff,
  ShieldCheck,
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

const BACKJOB_STATUS_META: Record<string, StatusMeta> = {
  pending: { label: "Pending", tone: "warning", icon: Clock3 },
  in_progress: { label: "In Progress", tone: "info", icon: Wrench },
  "in-progress": { label: "In Progress", tone: "info", icon: Wrench },
  done: { label: "Done", tone: "success", icon: CheckCircle2 },
  completed: { label: "Done", tone: "success", icon: CheckCircle2 },
};

/** Warranty-return repair status; preserves the backjob vocabulary. */
export function BackjobStatusBadge({
  status,
  className,
}: {
  status?: string;
  className?: string;
}) {
  const meta = BACKJOB_STATUS_META[normalizeStatus(status)] ?? BACKJOB_STATUS_META.pending;
  return <StatusPill meta={meta} className={className} />;
}

/** Service/catalog availability. */
export function ActiveStatusBadge({
  active,
  className,
}: {
  active?: boolean;
  className?: string;
}) {
  return (
    <StatusPill
      meta={
        active === false
          ? { label: "Inactive", tone: "secondary", icon: PowerOff }
          : { label: "Active", tone: "success", icon: Power }
      }
      className={className}
    />
  );
}

/** Storage folder permission state. */
export function PermissionBadge({
  permission,
  className,
}: {
  permission: "granted" | "prompt" | "denied";
  className?: string;
}) {
  const meta: StatusMeta =
    permission === "granted"
      ? { label: "Read/Write access granted", tone: "success", icon: BadgeCheck }
      : permission === "denied"
        ? { label: "Access denied", tone: "destructive", icon: XCircle }
        : { label: "Access needs approval", tone: "warning", icon: Clock3 };
  return <StatusPill meta={meta} className={className} />;
}

/** Warranty coverage state. */
export function WarrantyBadge({
  withinWarranty,
  className,
}: {
  withinWarranty?: boolean;
  className?: string;
}) {
  return (
    <Badge
      variant={withinWarranty ? "success" : "destructive"}
      className={cn("gap-1.5", className)}
    >
      {withinWarranty && <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />}
      <span>{withinWarranty ? "Within warranty" : "Out of warranty"}</span>
    </Badge>
  );
}

/**
 * Stock status for tables and compact alert lists. `compact` keeps the dense
 * numeric labels used in the inventory table; the default reads naturally in
 * dashboard alert rows.
 */
export function StockStatusBadge({
  available,
  reorderPoint,
  compact = false,
  className,
}: {
  available: number;
  reorderPoint: number;
  compact?: boolean;
  className?: string;
}) {
  const units = Math.max(0, available);
  const outOfStock = units === 0;
  const lowStock = !outOfStock && units <= reorderPoint;
  const variant: Tone = outOfStock ? "destructive" : lowStock ? "warning" : "secondary";
  const label = compact
    ? outOfStock
      ? "0 · OUT"
      : lowStock
        ? `${units} · LOW`
        : String(units)
    : outOfStock
      ? "Out of stock"
      : `${units} left`;

  return (
    <Badge variant={variant} className={cn("tabular-nums", className)}>
      {label}
    </Badge>
  );
}
