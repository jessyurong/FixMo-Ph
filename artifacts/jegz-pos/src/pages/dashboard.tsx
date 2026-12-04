import { useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import {
  useGetDashboard,
  DEFAULT_REORDER_POINT,
} from "@/lib/offline-api";
import { cn, formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  JobStatusBadge,
  PaymentStatusBadge,
  StockStatusBadge,
} from "@/components/status-badge";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { EmptyState, PageHeader, StatGroup, Stat } from "@/components/page";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Package,
  Receipt,
  TrendingUp,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import {
  Area,
  BarChart,
  Bar,
  ComposedChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

type Period = "today" | "week" | "month" | "year";

const ACCENT = "hsl(var(--primary))";
const PROFIT = "hsl(var(--muted-foreground))";
const GRID = "hsl(var(--border))";
const MUTED = "hsl(var(--muted-foreground))";
const UP = "hsl(var(--success))";
const DOWN = "hsl(var(--destructive))";
const CASH = "hsl(var(--warning))";
const GCASH = "hsl(var(--info))";

const PIE_COLORS = [CASH, GCASH];

const AXIS_TICK = { fill: MUTED, fontSize: 11 };
const COMPACT_TICK = { fill: MUTED, fontSize: 11 };
const TH_CLASS = "text-xs font-medium text-muted-foreground";
const STAT_CELL_CLASS = "p-4 sm:p-5";

const metricTones = {
  default: "text-foreground",
  accent: "text-primary",
  primary: "text-primary",
  success: "text-success",
  warning: "text-warning",
  danger: "text-destructive",
  info: "text-info",
} as const;

function CardSectionHeader({
  title,
  description,
  action,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <CardHeader className="flex flex-col gap-3 border-b border-border/60 pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <CardTitle className="text-sm font-semibold tracking-tight">
          {title}
        </CardTitle>
        {description && (
          <div className="text-xs text-muted-foreground">{description}</div>
        )}
      </div>
      {action && (
        <div className="flex shrink-0 items-center gap-2">{action}</div>
      )}
    </CardHeader>
  );
}

function MiniMetric({
  label,
  value,
  hint,
  tone = "default",
  onClick,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  tone?: keyof typeof metricTones;
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "div";

  return (
    <Tag
      {...(onClick ? { type: "button" as const, onClick } : {})}
      className={cn(
        "flex min-w-0 flex-col gap-1 px-4 py-3.5 text-left",
        onClick &&
          "transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
      )}
    >
      <div className="truncate text-xs font-medium text-muted-foreground">
        {label}
      </div>
      <div
        className={cn(
          "truncate text-lg font-semibold tracking-tight tabular-nums",
          metricTones[tone],
        )}
      >
        {value}
      </div>
      <div className="truncate text-xs text-muted-foreground">{hint}</div>
    </Tag>
  );
}

function LegendLine({ label, swatch }: { label: string; swatch: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-0.5 w-4 rounded-full", swatch)} />
      {label}
    </span>
  );
}

function LegendBlock({ label, swatch }: { label: string; swatch: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-2 w-2 rounded-[2px]", swatch)} />
      {label}
    </span>
  );
}

function TrendKey({ view }: { view: TrendView }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {view === "original" ? (
        <>
          <LegendLine label="Sales" swatch="bg-primary" />
          <LegendLine label="Profit" swatch="bg-muted-foreground/60" />
        </>
      ) : (
        <>
          <LegendBlock label="Up vs previous day" swatch="bg-success" />
          <LegendBlock label="Down vs previous day" swatch="bg-destructive" />
          <LegendLine label="Profit" swatch="bg-muted-foreground/60" />
        </>
      )}
    </div>
  );
}

function ChartEmpty({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <EmptyState
      icon={Icon}
      title={title}
      description={description}
      className="py-10"
    />
  );
}

function ChartTooltip({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: Array<{
    name: string;
    value: number;
    color: string;
  }>;
  label?: string;
  currency?: boolean;
}) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground">
      {label && (
        <p className="mb-1 font-semibold text-foreground">
          {label}
        </p>
      )}

      {payload.map((p, i) => (
        <p key={i} className="tabular-nums" style={{ color: p.color }}>
          {p.name}: {currency ? formatCurrency(p.value) : p.value}
        </p>
      ))}
    </div>
  );
}

type TrendPoint = { date: string; sales: number; profit: number; transactions: number };

type TrendView = "original" | "day-over-day";

type DayChangePoint = TrendPoint & {
  previous: number;
  current: number;
  high: number;
  low: number;
  wick: [number, number];
};

function toDayChanges(rows: TrendPoint[]): DayChangePoint[] {
  return rows.map((point, index) => {
    const current = Number(point.sales) || 0;
    const previous = index > 0 ? Number(rows[index - 1].sales) || 0 : current;
    return {
      date: point.date,
      sales: current,
      profit: Number(point.profit) || 0,
      transactions: Number(point.transactions) || 0,
      previous,
      current,
      high: Math.max(previous, current),
      low: Math.min(previous, current),
      wick: [Math.min(previous, current), Math.max(previous, current)],
    };
  });
}

function dayChangeDomain(rows: DayChangePoint[]): [number, number] {
  if (!rows.length) return [0, 1];
  const values = rows.flatMap((row) => [row.low, row.high, row.profit]);
  let min = Math.min(0, ...values);
  let max = Math.max(0, ...values);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const pad = (max - min) * 0.12;
  return [min === 0 ? 0 : min - pad, max + pad];
}

function DayChangeShape(props: {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  payload?: DayChangePoint;
}) {
  const { x = 0, y = 0, width = 0, height = 0, payload } = props;
  if (!payload) return null;
  const up = payload.current >= payload.previous;
  const color = up ? UP : DOWN;
  const bodyWidth = Math.max(width - 4, 4);
  const bodyX = x + (width - bodyWidth) / 2;
  const center = x + width / 2;

  if (height < 1) {
    return (
      <line
        x1={bodyX}
        x2={bodyX + bodyWidth}
        y1={y}
        y2={y}
        stroke={color}
        strokeWidth={2}
      />
    );
  }

  const span = payload.high - payload.low || 1;
  const yFor = (value: number) => y + ((payload.high - value) / span) * height;
  const previousY = yFor(payload.previous);
  const currentY = yFor(payload.current);
  const bodyTop = Math.min(previousY, currentY);
  const bodyHeight = Math.max(Math.abs(currentY - previousY), 1.5);

  return (
    <g>
      <line x1={center} x2={center} y1={y} y2={y + height} stroke={color} strokeWidth={1.25} />
      <rect x={bodyX} y={bodyTop} width={bodyWidth} height={bodyHeight} fill={color} rx={1} />
    </g>
  );
}

function DayChangeTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ payload?: DayChangePoint }>;
  label?: string;
}) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const change = row.current - row.previous;
  const up = change >= 0;

  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 font-mono text-xs leading-5 tabular-nums text-popover-foreground">
      <p className="mb-1 text-muted-foreground">{label}</p>
      <p>Previous {formatCurrency(row.previous)}</p>
      <p>Sales {formatCurrency(row.current)}</p>
      <p style={{ color: up ? "hsl(var(--success))" : "hsl(var(--destructive))" }}>
        Change {up ? "+" : "−"}
        {formatCurrency(Math.abs(change))}
      </p>
      <p className="text-primary">Profit {formatCurrency(row.profit)}</p>
    </div>
  );
}

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const [period, setPeriod] = useState<Period>("today");
  const [trendView, setTrendView] = useState<TrendView>("original");

  const {
    data: rawDashboard,
    isLoading,
  } = useGetDashboard({ period });

  /*
   * SAFE DEFAULTS
   *
   * Prevents errors such as:
   * Cannot read properties of undefined (reading 'length')
   *
   * If the backend/API returns incomplete data,
   * arrays become [] and numeric values become 0.
   */
  const dashboard = rawDashboard
    ? {
      ...rawDashboard,

      salesTrend: Array.isArray(rawDashboard.salesTrend)
        ? rawDashboard.salesTrend
        : [],

      topServices: Array.isArray(rawDashboard.topServices)
        ? rawDashboard.topServices
        : [],

      topProducts: Array.isArray(rawDashboard.topProducts)
        ? rawDashboard.topProducts
        : [],

      recentTransactions: Array.isArray(
        rawDashboard.recentTransactions,
      )
        ? rawDashboard.recentTransactions
        : [],

      lowStockProducts: Array.isArray(
        rawDashboard.lowStockProducts,
      )
        ? rawDashboard.lowStockProducts
        : [],

      cashCount: rawDashboard.cashCount ?? 0,
      gcashCount: rawDashboard.gcashCount ?? 0,
      lowStockCount: rawDashboard.lowStockCount ?? 0,
      pendingCount: rawDashboard.pendingCount ?? 0,
      openJobs: rawDashboard.openJobs ?? 0,
      depositTotal: rawDashboard.depositTotal ?? 0,
      outstandingTotal: rawDashboard.outstandingTotal ?? 0,
      preOrderSales: rawDashboard.preOrderSales ?? 0,
      preOrderCount: rawDashboard.preOrderCount ?? 0,
      periodSales: rawDashboard.periodSales ?? 0,
      periodProfit: rawDashboard.periodProfit ?? 0,
      periodTransactions:
        rawDashboard.periodTransactions ?? 0,

      periodLabel:
        rawDashboard.periodLabel ??
        period.charAt(0).toUpperCase() +
        period.slice(1),
    }
    : null;

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-3 w-28 bg-muted/60" />
            <Skeleton className="h-7 w-40 bg-muted/80" />
            <Skeleton className="h-4 w-64 bg-muted/60" />
          </div>
          <Skeleton className="h-9 w-64 bg-muted/80" />
        </div>
        <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-3 bg-card p-5">
              <Skeleton className="h-3.5 w-24 bg-muted/70" />
              <Skeleton className="h-7 w-32 bg-muted/80" />
              <Skeleton className="h-3 w-20 bg-muted/60" />
            </div>
          ))}
        </div>
        <Skeleton className="h-28 w-full rounded-xl bg-muted/70" />
        <Skeleton className="h-[300px] w-full rounded-xl bg-muted/70" />
      </div>
    );
  }

  if (!dashboard) {
    return (
      <Card>
        <EmptyState
          icon={AlertTriangle}
          title="Dashboard unavailable"
          description="Could not load the workspace summary."
        />
      </Card>
    );
  }

  const paymentData = [
    {
      name: "Cash",
      value: dashboard.cashCount,
    },
    {
      name: "GCash",
      value: dashboard.gcashCount,
    },
  ];

  const trendLabel =
    period === "today"
      ? "Hourly trend"
      : period === "month"
        ? "Daily trend"
        : period === "year"
          ? "Monthly trend"
          : "7-day trend";

  const volumeLabel =
    period === "today"
      ? "Transactions per hour"
      : period === "year"
        ? "Transactions per month"
        : "Transactions per day";

  const hasTrendData = dashboard.salesTrend.some(
    (point) => point.sales > 0 || point.transactions > 0,
  );

  const periodPhrase =
    period === "today"
      ? "today"
      : period === "week"
        ? "this week"
        : period === "month"
          ? "this month"
          : "this year";

  const recentTransactions = dashboard.recentTransactions.slice(0, 5);

  const topProductUnits = dashboard.topProducts.reduce(
    (sum, item) => sum + item.count,
    0,
  );

  const topServiceRevenue = dashboard.topServices.reduce(
    (sum, item) => sum + item.revenue,
    0,
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dashboard"
        showScope={false}
        actions={
          <Tabs value={period} onValueChange={(v) => setPeriod(v as Period)}>
            <TabsList>
              <TabsTrigger value="today">Today</TabsTrigger>
              <TabsTrigger value="week">Week</TabsTrigger>
              <TabsTrigger value="month">Month</TabsTrigger>
              <TabsTrigger value="year">Year</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />

      {/* PRIMARY KPIS */}
      <StatGroup columns={4}>
        <Stat
          label={`Sales ${periodPhrase}`}
          value={formatCurrency(dashboard.periodSales)}
          hint={`${dashboard.periodTransactions} job${dashboard.periodTransactions !== 1 ? "s" : ""} booked`}
          tone="accent"
          className={STAT_CELL_CLASS}
        />
        <Stat
          label={`Profit ${periodPhrase}`}
          value={formatCurrency(dashboard.periodProfit)}
          hint={
            dashboard.periodSales > 0
              ? `${((dashboard.periodProfit / dashboard.periodSales) * 100).toFixed(1)}% margin`
              : "No sales yet"
          }
          tone="success"
          className={STAT_CELL_CLASS}
        />
        <Stat
          label="Jobs in queue"
          value={dashboard.openJobs}
          hint="pending / in repair"
          tone="warning"
          className={STAT_CELL_CLASS}
          onClick={() => setLocation("/transactions")}
        />
        <Stat
          label="To collect"
          value={formatCurrency(dashboard.outstandingTotal)}
          hint="on open jobs"
          tone="danger"
          className={STAT_CELL_CLASS}
          onClick={() => setLocation("/transactions")}
        />
      </StatGroup>

      {/* COUNTER SNAPSHOT */}
      <Card>
        <CardSectionHeader title="Counter snapshot" />
        <CardContent className="p-0">
          <div className="grid divide-y divide-border/60 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
            <MiniMetric
              label="Payment mix"
              value={
                dashboard.cashCount + dashboard.gcashCount > 0 ? (
                  <span className="flex items-baseline gap-1.5">
                    <span className="text-warning">{dashboard.cashCount}</span>
                    <span className="text-xs font-medium text-muted-foreground">
                      cash
                    </span>
                    <span className="text-muted-foreground">·</span>
                    <span className="text-info">{dashboard.gcashCount}</span>
                    <span className="text-xs font-medium text-muted-foreground">
                      GCash
                    </span>
                  </span>
                ) : (
                  "—"
                )
              }
              hint="completed jobs by method"
              onClick={() => setLocation("/transactions")}
            />
            <MiniMetric
              label="Deposits held"
              value={formatCurrency(dashboard.depositTotal)}
              hint="partial payments on open jobs"
              tone="info"
              onClick={() => setLocation("/transactions")}
            />
            <MiniMetric
              label="Pre-order sales"
              value={formatCurrency(dashboard.preOrderSales)}
              hint={`${dashboard.preOrderCount} pre-order job${dashboard.preOrderCount !== 1 ? "s" : ""}`}
              tone="accent"
              onClick={() => setLocation("/pre-orders")}
            />
            <MiniMetric
              label="Reorder alerts"
              value={dashboard.lowStockCount}
              hint={
                dashboard.lowStockCount === 0
                  ? "all stock levels OK"
                  : "items need restocking"
              }
              tone={dashboard.lowStockCount > 0 ? "danger" : "default"}
              onClick={() => setLocation("/inventory")}
            />
          </div>
        </CardContent>
      </Card>

      {/* SALES TREND */}
      <Card>
        <CardSectionHeader
          title={trendLabel}
          description={hasTrendData ? <TrendKey view={trendView} /> : undefined}
          action={
            hasTrendData ? (
              <Tabs
                value={trendView}
                onValueChange={(value) => setTrendView(value as TrendView)}
              >
                <TabsList>
                  <TabsTrigger value="original">Chart</TabsTrigger>
                  <TabsTrigger value="day-over-day">Day-over-day</TabsTrigger>
                </TabsList>
              </Tabs>
            ) : undefined
          }
        />

        <CardContent>
          {!hasTrendData ? (
            <ChartEmpty
              icon={TrendingUp}
              title={`No sales ${periodPhrase}`}
              description="Completed jobs will appear here."
            />
          ) : trendView === "day-over-day" ? (
            <div className="rounded-lg bg-muted/10 px-2 py-3">
              <ResponsiveContainer width="100%" height={260}>
                <ComposedChart
                  data={toDayChanges(dashboard.salesTrend)}
                  margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke={GRID}
                    strokeOpacity={0.55}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tick={AXIS_TICK}
                    axisLine={{ stroke: GRID }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={dayChangeDomain(toDayChanges(dashboard.salesTrend))}
                    tick={AXIS_TICK}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                    tickFormatter={(v) =>
                      `₱${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`
                    }
                  />
                  <Tooltip
                    content={<DayChangeTooltip />}
                    cursor={{ stroke: MUTED, strokeDasharray: "3 3" }}
                  />
                  <Bar
                    dataKey="wick"
                    name="Sales"
                    fill={UP}
                    maxBarSize={18}
                    isAnimationActive={false}
                    shape={<DayChangeShape />}
                  />
                  <Line
                    type="monotone"
                    dataKey="profit"
                    name="Profit"
                    stroke={PROFIT}
                    strokeWidth={1.5}
                    dot={false}
                    activeDot={{ r: 3, fill: PROFIT }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <ComposedChart
                data={dashboard.salesTrend}
                margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
              >
                <CartesianGrid
                  stroke={GRID}
                  strokeOpacity={0.55}
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  tick={AXIS_TICK}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={AXIS_TICK}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                  tickFormatter={(v) =>
                    `₱${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`
                  }
                />
                <Tooltip
                  content={<ChartTooltip currency />}
                  cursor={{ stroke: MUTED, strokeDasharray: "3 3" }}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  name="Sales"
                  stroke={ACCENT}
                  strokeWidth={2}
                  fill="none"
                  dot={false}
                  activeDot={{ r: 3, fill: ACCENT }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="profit"
                  name="Profit"
                  stroke={PROFIT}
                  strokeWidth={1.5}
                  dot={false}
                  activeDot={{ r: 3, fill: PROFIT }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* CHARTS ROW */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* TRANSACTION COUNT */}
        <Card className="lg:col-span-4">
          <CardSectionHeader title={volumeLabel} />
          <CardContent>
            {!hasTrendData ? (
              <ChartEmpty
                icon={Receipt}
                title="No jobs yet"
                description="Completed jobs will be counted here."
              />
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart
                  data={dashboard.salesTrend}
                  margin={{ top: 4, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke={GRID}
                    strokeOpacity={0.55}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tick={COMPACT_TICK}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={COMPACT_TICK}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                    width={36}
                  />
                  <Tooltip
                    content={<ChartTooltip />}
                    cursor={{ fill: "hsl(var(--muted) / 0.35)" }}
                  />
                  <Bar
                    dataKey="transactions"
                    name="Jobs"
                    fill={ACCENT}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={22}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* TOP SERVICES */}
        <Card className="flex flex-col lg:col-span-5">
          <CardSectionHeader title="Top services" />
          <CardContent className="flex flex-1 flex-col">
            {dashboard.topServices.length === 0 ? (
              <ChartEmpty
                icon={Wrench}
                title="No services booked"
                description="Booked services will appear here."
              />
            ) : (
              <>
                <div className="space-y-3">
                  {dashboard.topServices.map((item, i) => {
                    const max = dashboard.topServices[0]?.revenue ?? 1;
                    const percentage =
                      max > 0 ? (item.revenue / max) * 100 : 0;

                    return (
                      <div key={i} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="truncate font-medium">{item.name}</span>
                          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                            {item.count} job{item.count !== 1 ? "s" : ""} ·{" "}
                            {formatCurrency(item.revenue)}
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-auto flex items-center justify-between border-t border-border/60 pt-3 text-xs text-muted-foreground">
                  <span>Ranked by revenue</span>
                  <span className="tabular-nums">
                    {formatCurrency(topServiceRevenue)}
                  </span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* PAYMENT METHODS */}
        <Card className="lg:col-span-3">
          <CardSectionHeader
            title="Payment methods"
            description={
              dashboard.cashCount + dashboard.gcashCount > 0 ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <LegendBlock label="Cash" swatch="bg-warning" />
                  <LegendBlock label="GCash" swatch="bg-info" />
                </div>
              ) : undefined
            }
          />
          <CardContent>
            {dashboard.cashCount + dashboard.gcashCount === 0 ? (
              <ChartEmpty
                icon={BarChart3}
                title="No payments recorded"
                description="Settlements will appear here."
              />
            ) : (
              <div className="relative">
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie
                      data={paymentData}
                      cx="50%"
                      cy="45%"
                      innerRadius={50}
                      outerRadius={72}
                      paddingAngle={2}
                      dataKey="value"
                      isAnimationActive={false}
                    >
                      {paymentData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i] ?? ACCENT} />
                      ))}
                    </Pie>

                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;

                        const p = payload[0];
                        if (!p) return null;

                        const total =
                          dashboard.cashCount + dashboard.gcashCount;
                        const pct = total
                          ? (((p.value as number) / total) * 100).toFixed(1)
                          : "0.0";

                        return (
                          <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs tabular-nums text-popover-foreground">
                            <p
                              className="font-medium"
                              style={{ color: p.payload?.fill ?? "inherit" }}
                            >
                              {p.name}: {p.value} ({pct}%)
                            </p>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>

                <div className="pointer-events-none absolute inset-x-0 top-[90px] -translate-y-1/2 text-center">
                  <p className="text-xl font-semibold tabular-nums">
                    {dashboard.cashCount + dashboard.gcashCount}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    paid jobs
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* BOTTOM ROW */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* TOP PRODUCTS */}
        <Card className="flex flex-col lg:col-span-4">
          <CardSectionHeader title="Top products sold" />
          <CardContent className="flex flex-1 flex-col">
            {dashboard.topProducts.length === 0 ? (
              <ChartEmpty
                icon={Package}
                title="No product sales"
                description="Sold items will rank here."
              />
            ) : (
              <>
                <div className="space-y-3">
                  {dashboard.topProducts.map((item, i) => {
                    const max = dashboard.topProducts[0]?.count ?? 1;
                    const percentage = max > 0 ? (item.count / max) * 100 : 0;

                    return (
                      <div key={i} className="space-y-1">
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="truncate font-medium">{item.name}</span>
                          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                            {item.count} sold
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-auto flex items-center justify-between border-t border-border/60 pt-3 text-xs text-muted-foreground">
                  <span>Ranked by units sold</span>
                  <span className="tabular-nums">{topProductUnits} units</span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* RECENT TRANSACTIONS */}
        <Card className="lg:col-span-8">
          <CardSectionHeader
            title="Recent transactions"
            action={
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1 text-xs"
                onClick={() => setLocation("/transactions")}
              >
                View all
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            }
          />

          <CardContent>
            {recentTransactions.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title="No transactions yet"
                description="New jobs will appear here as they are created."
                className="py-8"
              />
            ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className={TH_CLASS}>Customer</TableHead>
                  <TableHead className={cn(TH_CLASS, "hidden md:table-cell")}>
                    Contact
                  </TableHead>
                  <TableHead className={TH_CLASS}>Job #</TableHead>
                  <TableHead className={cn(TH_CLASS, "hidden md:table-cell")}>
                    Time
                  </TableHead>
                  <TableHead className={cn(TH_CLASS, "hidden md:table-cell")}>
                    Payment
                  </TableHead>
                  <TableHead className={cn(TH_CLASS, "hidden md:table-cell")}>
                    Status
                  </TableHead>
                  <TableHead className={cn(TH_CLASS, "text-right")}>
                    Total
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {recentTransactions.map((tx) => (
                  <TableRow
                    key={tx.id}
                    tabIndex={0}
                    onClick={() => setLocation("/transactions")}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setLocation("/transactions");
                      }
                    }}
                    className="cursor-pointer transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <TableCell className="font-medium">
                      <span className="block">
                        {tx.customerName || tx.customer || "Walk-in"}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] tabular-nums text-muted-foreground md:hidden">
                        {tx.paymentMethod
                          ? `${tx.paymentStatus === "partial" ? "Partial" : "Paid"} · ${
                              tx.paymentMethod === "gcash"
                                ? "GCash"
                                : tx.paymentMethod === "cash"
                                  ? "Cash"
                                  : tx.paymentMethod
                            }`
                          : tx.paymentStatus === "partial"
                            ? "Partial"
                            : "On pickup"}
                        {" · "}
                        {tx.createdAt
                          ? new Date(tx.createdAt).toLocaleTimeString("en-PH", {
                              hour: "2-digit",
                              minute: "2-digit",
                              hour12: false,
                            })
                          : "—"}
                      </span>
                    </TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                      {tx.customerPhone || tx.phoneModel || tx.unit || "—"}
                    </TableCell>
                    <TableCell>
                      <span
                        title={tx.jobNumber}
                        className="whitespace-nowrap rounded bg-muted px-1.5 py-0.5 font-mono text-xs tabular-nums text-muted-foreground"
                      >
                        #{tx.jobNumber ? tx.jobNumber.split("-").pop() : tx.id}
                      </span>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <div className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                        {tx.createdAt
                          ? new Date(tx.createdAt).toLocaleTimeString("en-PH", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "—"}
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {tx.paymentMethod ? (
                        <PaymentStatusBadge
                          status={
                            tx.paymentStatus === "partial" ? "partial" : "paid"
                          }
                          method={tx.paymentMethod}
                        />
                      ) : tx.paymentStatus === "partial" ? (
                        <PaymentStatusBadge status="partial" />
                      ) : (
                        <Badge variant="outline">On pickup</Badge>
                      )}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <JobStatusBadge status={tx.status} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right font-medium tabular-nums text-foreground">
                      {formatCurrency(tx.total ?? tx.totalAmount ?? 0)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* LOW STOCK ALERTS */}
      <Card>
        <CardSectionHeader
          title="Low stock alerts"
          action={
            dashboard.lowStockProducts.length > 0 ? (
              <div className="flex items-center gap-2">
                <Badge variant="warning" className="tabular-nums">
                  {dashboard.lowStockProducts.length} item
                  {dashboard.lowStockProducts.length !== 1 ? "s" : ""}
                </Badge>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 text-xs"
                  onClick={() => setLocation("/inventory")}
                >
                  View inventory
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : undefined
          }
        />

        <CardContent>
          {dashboard.lowStockProducts.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="All stock levels OK"
              description="Nothing needs restocking right now."
              className="py-6"
            />
          ) : (
            <>
              <p className="mb-3 text-xs text-muted-foreground">
                Review and restock before these block a sale or repair.
              </p>

              <div className="grid gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 sm:grid-cols-2 xl:grid-cols-3">
                {dashboard.lowStockProducts.map((product) => {
                  const available = Math.max(
                    0,
                    (product.stock ?? 0) - (product.reservedStock ?? 0),
                  );
                  const threshold =
                    product.reorderPoint ?? DEFAULT_REORDER_POINT;

                  return (
                    <div
                      key={product.id}
                      className="flex items-center justify-between gap-3 bg-card px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {product.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {product.category}
                          {product.category ? " · " : ""}
                          threshold {threshold}
                        </p>
                      </div>

                      <StockStatusBadge
                        available={available}
                        reorderPoint={threshold}
                        className="shrink-0"
                      />
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}