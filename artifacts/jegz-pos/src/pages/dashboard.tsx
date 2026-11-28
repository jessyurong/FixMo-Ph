import { useState, type ComponentType, type ReactNode } from "react";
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
import { JobStatusBadge, PaymentStatusBadge } from "@/components/status-badge";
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
  Banknote,
  CheckCircle2,
  Clock,
  LayoutDashboard,
  Package,
  Receipt,
  TrendingUp,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import {
  AreaChart,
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
  Legend,
  ResponsiveContainer,
} from "recharts";

type Period = "today" | "week" | "month" | "year";

const AMBER = "hsl(var(--primary))";
const GREEN = "hsl(var(--success))";
const BLUE = "hsl(var(--info))";
const SLATE = "hsl(var(--border))";
const MUTED = "hsl(var(--muted-foreground))";

const PIE_COLORS = [AMBER, BLUE];

const AXIS_TICK = { fill: MUTED, fontSize: 12 };
const COMPACT_TICK = { fill: MUTED, fontSize: 12 };
const TH_CLASS =
  "text-xs font-semibold uppercase tracking-wider text-muted-foreground";
const EYEBROW_CLASS = TH_CLASS;

const metricTones = {
  default: "text-foreground",
  primary: "text-primary",
  success: "text-success",
  warning: "text-warning",
  danger: "text-destructive",
  info: "text-info",
} as const;

function CardSectionHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <CardHeader className="flex flex-col gap-3 border-b border-border/60 pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        {eyebrow && (
          <p className={EYEBROW_CLASS}>{eyebrow}</p>
        )}
        <CardTitle className="text-sm font-semibold tracking-tight">
          {title}
        </CardTitle>
        {description && (
          <p className="text-xs text-muted-foreground">{description}</p>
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
  icon: Icon,
  tone = "default",
  onClick,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  icon?: ComponentType<{ className?: string }>;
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
      <div className={cn(EYEBROW_CLASS, "flex min-w-0 items-center gap-1.5")}>
        {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
        <span className="truncate">{label}</span>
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

type CandlePoint = TrendPoint & {
  open: number;
  close: number;
  high: number;
  low: number;
  wick: [number, number];
};

function toCandles(rows: TrendPoint[]): CandlePoint[] {
  return rows.map((point, index) => {
    const sales = Number(point.sales) || 0;
    const profit = Number(point.profit) || 0;
    const open = index > 0 ? Number(rows[index - 1].sales) || 0 : sales;
    return {
      date: point.date,
      sales,
      profit,
      transactions: Number(point.transactions) || 0,
      open,
      close: sales,
      high: Math.max(open, sales),
      low: Math.min(open, sales),
      wick: [Math.min(open, sales), Math.max(open, sales)],
    };
  });
}

function candleDomain(rows: CandlePoint[]): [number, number] {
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

function CandleShape(props: {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  payload?: CandlePoint;
}) {
  const { x = 0, y = 0, width = 0, height = 0, payload } = props;
  if (!payload) return null;
  const up = payload.close >= payload.open;
  const color = up ? "hsl(var(--success))" : "hsl(var(--destructive))";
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
  const openY = yFor(payload.open);
  const closeY = yFor(payload.close);
  const bodyTop = Math.min(openY, closeY);
  const bodyHeight = Math.max(Math.abs(closeY - openY), 1.5);

  return (
    <g>
      <line x1={center} x2={center} y1={y} y2={y + height} stroke={color} strokeWidth={1.25} />
      <rect x={bodyX} y={bodyTop} width={bodyWidth} height={bodyHeight} fill={color} rx={1} />
    </g>
  );
}

function TradingTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ payload?: CandlePoint }>;
  label?: string;
}) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const change = row.close - row.open;
  const up = change >= 0;

  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 font-mono text-xs leading-5 tabular-nums text-popover-foreground">
      <p className="mb-1 text-muted-foreground">{label}</p>
      <p>O {formatCurrency(row.open)}</p>
      <p>H {formatCurrency(row.high)}</p>
      <p>L {formatCurrency(row.low)}</p>
      <p>C {formatCurrency(row.close)}</p>
      <p style={{ color: up ? "hsl(var(--success))" : "hsl(var(--destructive))" }}>
        {up ? "+" : "−"}
        {formatCurrency(Math.abs(change))}
      </p>
      <p className="text-primary">Profit {formatCurrency(row.profit)}</p>
    </div>
  );
}

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const [period, setPeriod] = useState<Period>("today");
  const [trendView, setTrendView] = useState<"original" | "trading">("original");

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
    period === "month"
      ? "Daily Trend"
      : period === "year"
        ? "Monthly Trend"
        : "7-Day Trend";

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Workspace overview"
        icon={LayoutDashboard}
        title="Dashboard"
        description="Cash flow, repair queue, and stock signals for the selected period."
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
          label={`${dashboard.periodLabel} Sales`}
          value={formatCurrency(dashboard.periodSales)}
          hint={`${dashboard.periodTransactions} job${dashboard.periodTransactions !== 1 ? "s" : ""} booked`}
          icon={Banknote}
          tone="accent"
        />
        <Stat
          label={`${dashboard.periodLabel} Profit`}
          value={formatCurrency(dashboard.periodProfit)}
          hint={
            dashboard.periodSales > 0
              ? `${((dashboard.periodProfit / dashboard.periodSales) * 100).toFixed(1)}% margin`
              : "No sales yet"
          }
          icon={TrendingUp}
          tone="success"
        />
        <Stat
          label="Jobs in Queue"
          value={dashboard.openJobs}
          hint="pending / in repair"
          icon={Clock}
          tone="warning"
          onClick={() => setLocation("/transactions")}
        />
        <Stat
          label="To Collect"
          value={formatCurrency(dashboard.outstandingTotal)}
          hint="on open jobs"
          icon={Wallet}
          tone="danger"
          onClick={() => setLocation("/transactions")}
        />
      </StatGroup>

      {/* COUNTER SNAPSHOT */}
      <Card>
        <CardSectionHeader
          eyebrow="Counter snapshot"
          title="Money and queue"
          description="What still needs attention outside the headline totals."
        />
        <CardContent className="p-0">
          {dashboard.pendingCount > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-border/60 bg-warning/5 px-4 py-2.5">
              <Clock className="h-4 w-4 shrink-0 text-warning" />
              <p className="text-sm text-foreground">
                <span className="font-semibold tabular-nums">
                  {dashboard.pendingCount}
                </span>{" "}
                active job{dashboard.pendingCount !== 1 ? "s" : ""} in queue
                <span className="text-muted-foreground">
                  {" "}
                  · pending + in repair
                </span>
              </p>
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-7 gap-1 text-xs"
                onClick={() => setLocation("/transactions")}
              >
                Open queue
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}

          <div className="grid divide-y divide-border/60 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
            <MiniMetric
              label="Payment mix"
              value={
                dashboard.cashCount + dashboard.gcashCount > 0
                  ? `${dashboard.cashCount} / ${dashboard.gcashCount}`
                  : "—"
              }
              hint="cash / GCash jobs"
              icon={Wallet}
            />
            <MiniMetric
              label="Deposits held"
              value={formatCurrency(dashboard.depositTotal)}
              hint="partial payments on open jobs"
              icon={Banknote}
              tone="info"
              onClick={() => setLocation("/transactions")}
            />
            <MiniMetric
              label="Pre-order sales"
              value={formatCurrency(dashboard.preOrderSales)}
              hint={`${dashboard.preOrderCount} pre-order job${dashboard.preOrderCount !== 1 ? "s" : ""}`}
              icon={Package}
              tone="info"
              onClick={() => setLocation("/pre-orders")}
            />
            <MiniMetric
              label="Reorder alerts"
              value={dashboard.lowStockCount}
              hint={
                dashboard.lowStockCount === 0
                  ? "All stock levels OK"
                  : "items need restocking"
              }
              icon={AlertTriangle}
              tone={dashboard.lowStockCount > 0 ? "danger" : "success"}
              onClick={() => setLocation("/inventory")}
            />
          </div>
        </CardContent>
      </Card>

      {/* SALES TREND */}
      <Card>
        <CardSectionHeader
          eyebrow="Performance"
          title={trendLabel}
          description="Sales and profit across the selected period"
          action={
            <Tabs
              value={trendView}
              onValueChange={(value) =>
                setTrendView(value as "original" | "trading")
              }
            >
              <TabsList>
                <TabsTrigger value="original">Chart</TabsTrigger>
                <TabsTrigger value="trading">Candles</TabsTrigger>
              </TabsList>
            </Tabs>
          }
        />

        <CardContent>
          {trendView === "trading" ? (
            <div className="rounded-lg bg-muted/10 px-2 py-3">
              <ResponsiveContainer width="100%" height={260}>
                <ComposedChart
                  data={toCandles(dashboard.salesTrend)}
                  margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
                >
                  <CartesianGrid stroke={SLATE} vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={AXIS_TICK}
                    axisLine={{ stroke: SLATE }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={candleDomain(toCandles(dashboard.salesTrend))}
                    tick={AXIS_TICK}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                    tickFormatter={(v) =>
                      `₱${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`
                    }
                  />
                  <Tooltip
                    content={<TradingTooltip />}
                    cursor={{ stroke: MUTED, strokeDasharray: "3 3" }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
                    formatter={(value) => (
                      <span style={{ color: MUTED }}>{value}</span>
                    )}
                  />
                  <Bar
                    dataKey="wick"
                    name="Sales"
                    fill={GREEN}
                    maxBarSize={18}
                    isAnimationActive={false}
                    shape={<CandleShape />}
                  />
                  <Line
                    type="monotone"
                    dataKey="profit"
                    name="Profit"
                    stroke={AMBER}
                    strokeWidth={1.5}
                    dot={false}
                    activeDot={{ r: 3, fill: AMBER }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart
              data={dashboard.salesTrend}
              margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={SLATE} />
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
              <Tooltip content={<ChartTooltip currency />} />
              <Legend
                wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
                formatter={(value) => (
                  <span style={{ color: MUTED }}>{value}</span>
                )}
              />
              <Area
                type="monotone"
                dataKey="sales"
                name="Sales"
                stroke={AMBER}
                strokeWidth={2}
                fill={AMBER}
                fillOpacity={0.12}
                dot={false}
                activeDot={{ r: 3, fill: AMBER }}
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="profit"
                name="Profit"
                stroke={GREEN}
                strokeWidth={2}
                fill={GREEN}
                fillOpacity={0.12}
                dot={false}
                activeDot={{ r: 3, fill: GREEN }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* CHARTS ROW */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* TRANSACTION COUNT */}
        <Card className="lg:col-span-4">
          <CardSectionHeader
            eyebrow="Volume"
            title="Transaction Count"
            description="Jobs booked per day"
          />
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart
                data={dashboard.salesTrend}
                margin={{ top: 4, right: 8, left: -20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={SLATE} />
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
                <Tooltip content={<ChartTooltip />} />
                <Bar
                  dataKey="transactions"
                  name="Jobs"
                  fill={AMBER}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* TOP SERVICES */}
        <Card className="lg:col-span-5">
          <CardSectionHeader
            eyebrow="Service mix"
            title="Top Services"
            description="Most booked services this period"
          />
          <CardContent>
            {dashboard.topServices.length === 0 ? (
              <ChartEmpty
                icon={Wrench}
                title="No services booked"
                description="Booked services will appear here."
              />
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart
                  data={dashboard.topServices}
                  layout="vertical"
                  margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={SLATE}
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    tick={COMPACT_TICK}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <YAxis
                    dataKey="name"
                    type="category"
                    tick={COMPACT_TICK}
                    axisLine={false}
                    tickLine={false}
                    width={110}
                    tickFormatter={(v) => {
                      const text = String(v ?? "");
                      return text.length > 14
                        ? `${text.slice(0, 14)}…`
                        : text;
                    }}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar
                    dataKey="count"
                    name="Jobs"
                    fill={BLUE}
                    radius={[0, 4, 4, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* PAYMENT METHODS */}
        <Card className="lg:col-span-3">
          <CardSectionHeader
            eyebrow="Settlement"
            title="Payment Methods"
            description="Cash vs GCash jobs"
          />
          <CardContent>
            {dashboard.cashCount + dashboard.gcashCount === 0 ? (
              <ChartEmpty
                icon={BarChart3}
                title="No payments recorded"
                description="Settlements will appear here."
              />
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={paymentData}
                    cx="50%"
                    cy="45%"
                    innerRadius={48}
                    outerRadius={72}
                    paddingAngle={3}
                    dataKey="value"
                    isAnimationActive={false}
                  >
                    {paymentData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i] ?? AMBER} />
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

                  <Legend
                    wrapperStyle={{ fontSize: 12, paddingTop: 4 }}
                    formatter={(value, entry) => (
                      <span
                        style={{
                          color:
                            (entry as { color?: string })?.color ?? MUTED,
                        }}
                      >
                        {value}
                      </span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* BOTTOM ROW */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* TOP PRODUCTS */}
        <Card className="lg:col-span-4">
          <CardSectionHeader
            eyebrow="Retail"
            title="Top Products Sold"
            description="Fastest-moving items this period"
          />
          <CardContent>
            {dashboard.topProducts.length === 0 ? (
              <ChartEmpty
                icon={Package}
                title="No product sales"
                description="Sold items will rank here."
              />
            ) : (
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
            )}
          </CardContent>
        </Card>

        {/* RECENT TRANSACTIONS */}
        <Card className="lg:col-span-8">
          <CardSectionHeader
            eyebrow="Latest activity"
            title="Recent Transactions"
            description="Newest jobs across this workspace"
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
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className={TH_CLASS}>Customer</TableHead>
                  <TableHead className={TH_CLASS}>Device</TableHead>
                  <TableHead className={TH_CLASS}>Job #</TableHead>
                  <TableHead className={TH_CLASS}>Time</TableHead>
                  <TableHead className={TH_CLASS}>Payment</TableHead>
                  <TableHead className={TH_CLASS}>Status</TableHead>
                  <TableHead className={cn(TH_CLASS, "text-right")}>
                    Total
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {dashboard.recentTransactions.map((tx) => (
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
                      {tx.customerName || tx.customer || "Walk-in"}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {tx.customerPhone || tx.phoneModel || tx.unit || "—"}
                    </TableCell>
                    <TableCell>
                      <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                        {tx.jobNumber || `#${tx.id}`}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {tx.createdAt
                          ? new Date(tx.createdAt).toLocaleTimeString("en-PH", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "—"}
                      </div>
                    </TableCell>
                    <TableCell>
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
                    <TableCell>
                      <JobStatusBadge status={tx.status} />
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-foreground">
                      {formatCurrency(tx.total ?? tx.totalAmount ?? 0)}
                    </TableCell>
                  </TableRow>
                ))}

                {dashboard.recentTransactions.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7}>
                      <EmptyState
                        icon={Receipt}
                        title="No transactions yet"
                        description="New jobs will appear here as they are created."
                        className="py-4"
                      />
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* LOW STOCK ALERTS */}
      <Card>
        <CardSectionHeader
          eyebrow="Inventory risk"
          title="Low Stock Alerts"
          description="Items at or below their reorder point"
          action={
            dashboard.lowStockProducts.length > 0 ? (
              <Badge variant="warning" className="tabular-nums">
                {dashboard.lowStockProducts.length} item
                {dashboard.lowStockProducts.length !== 1 ? "s" : ""}
              </Badge>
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

              <div className="divide-y divide-border/60 rounded-lg border border-border/60">
                {dashboard.lowStockProducts.map((product) => {
                  const available = Math.max(
                    0,
                    (product.stock ?? 0) - (product.reservedStock ?? 0),
                  );
                  const threshold =
                    product.reorderPoint ?? DEFAULT_REORDER_POINT;
                  const outOfStock = available === 0;

                  return (
                    <div
                      key={product.id}
                      className="flex items-center justify-between gap-3 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {product.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {product.category}
                          {product.category ? " · " : ""}
                          Threshold {threshold}
                        </p>
                      </div>

                      <Badge
                        variant={outOfStock ? "destructive" : "warning"}
                        className="shrink-0 tabular-nums"
                      >
                        {outOfStock ? "Out of stock" : `${available} left`}
                      </Badge>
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