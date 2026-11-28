import { useState } from "react";
import { useLocation } from "wouter";
import {
  useGetDashboard,
  DEFAULT_REORDER_POINT,
} from "@/lib/offline-api";
import { formatCurrency } from "@/lib/utils";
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
import { PageHeader, StatGroup, Stat } from "@/components/page";
import {
  AlertTriangle,
  Banknote,
  Clock,
  TrendingUp,
  Wallet,
  CheckCircle2,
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
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-lg">
      {label && (
        <p className="mb-1 font-semibold text-foreground">
          {label}
        </p>
      )}

      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color }}>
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
    <div className="rounded-lg border border-border bg-popover px-3 py-2 font-mono text-[11px] leading-5 text-popover-foreground shadow-xl">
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
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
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
        <Skeleton className="h-[300px] w-full rounded-xl bg-muted/70" />
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="p-8 text-destructive">
        Failed to load dashboard data
      </div>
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
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Sales, repairs, and cash flow at a glance."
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
          hint={`${dashboard.periodTransactions} job${dashboard.periodTransactions !== 1 ? "s" : ""}`}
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
          label="Open Jobs"
          value={dashboard.openJobs}
          hint="pending / in repair queue"
          icon={Clock}
          tone="warning"
          onClick={() => setLocation("/transactions")}
        />
        <Stat
          label="Outstanding Balance"
          value={formatCurrency(dashboard.outstandingTotal)}
          hint="still to collect on open jobs"
          icon={Wallet}
          tone="danger"
          onClick={() => setLocation("/transactions")}
        />
      </StatGroup>

      {/* SECONDARY KPIS */}
      <StatGroup columns={4}>
        <Stat
          label="Payment Split"
          value={
            dashboard.cashCount + dashboard.gcashCount > 0
              ? `${dashboard.cashCount} / ${dashboard.gcashCount}`
              : "—"
          }
          hint="cash / GCash transactions"
          icon={Wallet}
        />
        <Stat
          label="Deposits Held"
          value={formatCurrency(dashboard.depositTotal)}
          hint="partial payments on open jobs"
          icon={Banknote}
          tone="info"
          onClick={() => setLocation("/transactions")}
        />
        <Stat
          label="Pre-Order Sales"
          value={formatCurrency(dashboard.preOrderSales)}
          hint={`${dashboard.preOrderCount} pre-order job${dashboard.preOrderCount !== 1 ? "s" : ""}`}
          icon={CheckCircle2}
          tone="info"
          onClick={() => setLocation("/pre-orders")}
        />
        <Stat
          label="Reorder Alerts"
          value={dashboard.lowStockCount}
          hint={dashboard.lowStockCount === 0 ? "All stock levels OK" : "items need restocking"}
          icon={AlertTriangle}
          tone={dashboard.lowStockCount > 0 ? "danger" : "muted"}
          onClick={() => setLocation("/inventory")}
        />
      </StatGroup>

      {/* PENDING JOBS */}
      {dashboard.pendingCount > 0 && (
        <div className="flex items-center gap-2.5 rounded-lg border border-warning/25 bg-warning/10 px-3.5 py-2.5 text-sm">
          <Clock className="h-4 w-4 shrink-0 text-warning" />
          <span className="text-foreground">
            <strong className="font-semibold">{dashboard.pendingCount}</strong>{" "}
            active job{dashboard.pendingCount !== 1 ? "s" : ""} in queue
            <span className="text-muted-foreground"> (pending + in repair)</span>
          </span>
        </div>
      )}

      {/* SALES TREND */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0 pb-4">
          <div>
            <CardTitle className="text-base">{trendLabel}</CardTitle>
            <p className="text-xs text-muted-foreground">Sales and profit over the selected period</p>
          </div>
          <Tabs
            value={trendView}
            onValueChange={(value) => setTrendView(value as "original" | "trading")}
          >
            <TabsList>
              <TabsTrigger value="original">Chart</TabsTrigger>
              <TabsTrigger value="trading">Candles</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>

        <CardContent>
          {trendView === "trading" ? (
            <div className="rounded-lg border border-border/60 bg-muted/20 px-2 py-3">
              <ResponsiveContainer width="100%" height={260}>
                <ComposedChart
                  data={toCandles(dashboard.salesTrend)}
                  margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
                >
                  <CartesianGrid stroke={SLATE} vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: MUTED, fontSize: 11 }}
                    axisLine={{ stroke: SLATE }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={candleDomain(toCandles(dashboard.salesTrend))}
                    tick={{ fill: MUTED, fontSize: 11 }}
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
          <ResponsiveContainer
            width="100%"
            height={240}
          >
            <AreaChart
              data={dashboard.salesTrend}
              margin={{
                top: 5,
                right: 10,
                left: 10,
                bottom: 0,
              }}
            >
              <defs>
                <linearGradient
                  id="salesGrad"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="5%"
                    stopColor={AMBER}
                    stopOpacity={0.3}
                  />

                  <stop
                    offset="95%"
                    stopColor={AMBER}
                    stopOpacity={0}
                  />
                </linearGradient>

                <linearGradient
                  id="profitGrad"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="5%"
                    stopColor={GREEN}
                    stopOpacity={0.3}
                  />

                  <stop
                    offset="95%"
                    stopColor={GREEN}
                    stopOpacity={0}
                  />
                </linearGradient>
              </defs>

              <CartesianGrid
                strokeDasharray="3 3"
                stroke={SLATE}
              />

              <XAxis
                dataKey="date"
                tick={{
                  fill: MUTED,
                  fontSize: 11,
                }}
                axisLine={false}
                tickLine={false}
              />

              <YAxis
                tick={{
                  fill: MUTED,
                  fontSize: 11,
                }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) =>
                  `₱${v >= 1000
                    ? `${(
                      v / 1000
                    ).toFixed(1)}k`
                    : v
                  }`
                }
              />

              <Tooltip
                content={
                  <ChartTooltip currency />
                }
              />

              <Legend
                wrapperStyle={{
                  fontSize: 12,
                  paddingTop: 8,
                }}
                formatter={(value) => (
                  <span
                    style={{
                      color: MUTED,
                    }}
                  >
                    {value}
                  </span>
                )}
              />

              <Area
                type="monotone"
                dataKey="sales"
                name="Sales"
                stroke={AMBER}
                strokeWidth={2}
                fill="url(#salesGrad)"
                dot={{
                  fill: AMBER,
                  r: 3,
                }}
              />

              <Area
                type="monotone"
                dataKey="profit"
                name="Profit"
                stroke={GREEN}
                strokeWidth={2}
                fill="url(#profitGrad)"
                dot={{
                  fill: GREEN,
                  r: 3,
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* CHARTS ROW */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* TRANSACTION COUNT */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Transaction Count
            </CardTitle>
          </CardHeader>

          <CardContent>
            <ResponsiveContainer
              width="100%"
              height={200}
            >
              <BarChart
                data={dashboard.salesTrend}
                margin={{
                  top: 4,
                  right: 8,
                  left: -20,
                  bottom: 0,
                }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={SLATE}
                />

                <XAxis
                  dataKey="date"
                  tick={{
                    fill: MUTED,
                    fontSize: 10,
                  }}
                  axisLine={false}
                  tickLine={false}
                />

                <YAxis
                  tick={{
                    fill: MUTED,
                    fontSize: 10,
                  }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />

                <Tooltip
                  content={<ChartTooltip />}
                />

                <Bar
                  dataKey="transactions"
                  name="Jobs"
                  fill={AMBER}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* TOP SERVICES */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Top Services
            </CardTitle>
          </CardHeader>

          <CardContent>
            {dashboard.topServices.length ===
              0 ? (
              <div className="flex items-center justify-center h-[200px] text-sm text-muted-foreground">
                No data for period
              </div>
            ) : (
              <ResponsiveContainer
                width="100%"
                height={200}
              >
                <BarChart
                  data={dashboard.topServices}
                  layout="vertical"
                  margin={{
                    top: 0,
                    right: 16,
                    left: 0,
                    bottom: 0,
                  }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={SLATE}
                    horizontal={false}
                  />

                  <XAxis
                    type="number"
                    tick={{
                      fill: MUTED,
                      fontSize: 10,
                    }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />

                  <YAxis
                    dataKey="name"
                    type="category"
                    tick={{
                      fill: MUTED,
                      fontSize: 10,
                    }}
                    axisLine={false}
                    tickLine={false}
                    width={110}
                    tickFormatter={(v) => {
                      const text = String(v ?? "");

                      return text.length > 16
                        ? text.slice(0, 16) +
                        "…"
                        : text;
                    }}
                  />

                  <Tooltip
                    content={<ChartTooltip />}
                  />

                  <Bar
                    dataKey="count"
                    name="Jobs"
                    fill={BLUE}
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* PAYMENT METHODS */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Payment Methods
            </CardTitle>
          </CardHeader>

          <CardContent>
            {dashboard.cashCount +
              dashboard.gcashCount ===
              0 ? (
              <div className="flex items-center justify-center h-[200px] text-sm text-muted-foreground">
                No transactions
              </div>
            ) : (
              <ResponsiveContainer
                width="100%"
                height={200}
              >
                <PieChart>
                  <Pie
                    data={paymentData}
                    cx="50%"
                    cy="45%"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {paymentData.map(
                      (_, i) => (
                        <Cell
                          key={i}
                          fill={
                            PIE_COLORS[i] ??
                            AMBER
                          }
                        />
                      ),
                    )}
                  </Pie>

                  <Tooltip
                    content={({
                      active,
                      payload,
                    }) => {
                      if (
                        !active ||
                        !payload?.length
                      ) {
                        return null;
                      }

                      const p = payload[0];

                      if (!p) {
                        return null;
                      }

                      const total =
                        dashboard.cashCount +
                        dashboard.gcashCount;

                      const pct = total
                        ? (
                          ((p.value as number) /
                            total) *
                          100
                        ).toFixed(1)
                        : 0;

                      return (
                        <div className="rounded-lg border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-lg">
                          <p
                            style={{
                              color:
                                p.payload?.fill ??
                                "inherit",
                            }}
                          >
                            {p.name}: {p.value} (
                            {pct}%)
                          </p>
                        </div>
                      );
                    }}
                  />

                  <Legend
                    wrapperStyle={{
                      fontSize: 12,
                      paddingTop: 4,
                    }}
                    formatter={(
                      value,
                      entry,
                    ) => (
                      <span
                        style={{
                          color:
                            (entry as any)
                              ?.color ?? MUTED,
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
      <div className="grid gap-4 lg:grid-cols-3">
        {/* TOP PRODUCTS */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Top Products Sold
            </CardTitle>
          </CardHeader>

          <CardContent>
            {dashboard.topProducts.length ===
              0 ? (
              <div className="flex items-center justify-center h-[180px] text-sm text-muted-foreground">
                No data for period
              </div>
            ) : (
              <div className="space-y-3">
                {dashboard.topProducts.map(
                  (item, i) => {
                    const max =
                      dashboard.topProducts[0]
                        ?.count ?? 1;

                    const percentage =
                      max > 0
                        ? (item.count / max) *
                        100
                        : 0;

                    return (
                      <div
                        key={i}
                        className="space-y-1"
                      >
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium truncate max-w-[70%]">
                            {item.name}
                          </span>

                          <span className="text-muted-foreground text-xs">
                            {item.count} sold
                          </span>
                        </div>

                        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${percentage}%`,
                              background: AMBER,
                            }}
                          />
                        </div>
                      </div>
                    );
                  },
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* RECENT TRANSACTIONS */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
              Recent Transactions
            </CardTitle>
          </CardHeader>

          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Phone / Device</TableHead>
                  <TableHead>Job #</TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {dashboard.recentTransactions.map(
                  (tx) => (
                    <TableRow
                      key={tx.id}
                      onClick={() => setLocation("/transactions")}
                      className="cursor-pointer transition-colors hover:bg-muted/40"
                    >
                      <TableCell className="font-medium">
                        {tx.customerName || tx.customer || "Walk-in"}
                      </TableCell>

                      <TableCell className="text-muted-foreground text-sm">
                        {tx.customerPhone || tx.phoneModel || tx.unit || "—"}
                      </TableCell>

                      <TableCell className="text-xs">
                        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-muted-foreground">
                          {tx.jobNumber || `#${tx.id}`}
                        </span>
                      </TableCell>

                      <TableCell>
                        <div className="flex items-center text-muted-foreground text-xs gap-1">
                          <Clock className="h-3 w-3" />

                          {tx.createdAt
                            ? new Date(
                              tx.createdAt,
                            ).toLocaleTimeString(
                              "en-PH",
                              {
                                hour: "2-digit",
                                minute:
                                  "2-digit",
                              },
                            )
                            : "—"}
                        </div>
                      </TableCell>

                      <TableCell>
                        {tx.paymentMethod ? (
                          <PaymentStatusBadge
                            status={tx.paymentStatus === "partial" ? "partial" : "paid"}
                            method={tx.paymentMethod}
                          />
                        ) : tx.paymentStatus === "partial" ? (
                          <PaymentStatusBadge status="partial" />
                        ) : (
                          <span className="text-xs italic text-muted-foreground">
                            On pickup
                          </span>
                        )}
                      </TableCell>

                      <TableCell>
                        <JobStatusBadge status={tx.status} />
                      </TableCell>

                      <TableCell className="text-right font-semibold tabular-nums text-foreground">
                        {formatCurrency(tx.total ?? tx.totalAmount ?? 0)}
                      </TableCell>
                    </TableRow>
                  ),
                )}

                {dashboard
                  .recentTransactions.length ===
                  0 && (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="text-center py-6 text-muted-foreground text-sm"
                      >
                        No transactions yet
                      </TableCell>
                    </TableRow>
                  )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* LOW STOCK ALERTS */}
      <Card
        className={
          dashboard.lowStockProducts.length > 0
            ? "border-destructive/25 bg-destructive/5"
            : ""
        }
      >
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
            Low Stock Alerts
          </CardTitle>
        </CardHeader>

        <CardContent>
          {dashboard.lowStockProducts.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              All stock levels OK
            </p>
          ) : (
            <>
              <p className="mb-3 text-xs text-muted-foreground">
                {dashboard.lowStockProducts.length} product
                {dashboard.lowStockProducts.length !== 1 ? "s" : ""} at or
                below reorder point
              </p>

              <div className="divide-y divide-border/60 rounded-lg border border-border/60 bg-background/40">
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