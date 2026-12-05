import { useState } from "react";
import { useGetMonthlyReport, useGetTechnicianReport, useShopProfile } from "@/lib/offline-api";
import { formatCurrency } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, PageHeader, StatGroup, Stat } from "@/components/page";
import { PRINT_THEME_CSS } from "@/lib/print-theme";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, AreaChart, Area,
} from "recharts";
import { Printer, TrendingUp, Banknote, Wrench, Star, Trophy } from "lucide-react";

type Period = "today" | "week" | "month" | "year";

const AMBER = "hsl(var(--primary))";
const GREEN = "hsl(var(--success))";
const BLUE = "hsl(var(--info))";
const SLATE = "hsl(var(--border))";
const MUTED = "hsl(var(--muted-foreground))";

function getMonthOptions() {
  const options = [];
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleString("en-PH", { month: "long", year: "numeric" });
    options.push({ value, label });
  }
  return options;
}

function escHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => {
    const map: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[c];
  });
}

export default function ReportsPage() {
  const monthOptions = getMonthOptions();
  const [selectedMonth, setSelectedMonth] = useState(monthOptions[0].value);
  const [techPeriod, setTechPeriod] = useState<Period>("month");
  const shopProfile = useShopProfile();

  const { data: monthly, isLoading: monthlyLoading } = useGetMonthlyReport({ month: selectedMonth });
  const { data: techReport = [], isLoading: techLoading } = useGetTechnicianReport({ period: techPeriod });

  const handlePrintMonthly = () => {
    const win = window.open("", "_blank");
    if (!win || !monthly) return;

    const rows = monthly.days
      .filter(d => d.transactions > 0)
      .map(d => `
        <tr>
          <td>${new Date(d.date).toLocaleDateString("en-PH", { month: "short", day: "numeric" })}</td>
          <td align="right">${d.transactions}</td>
          <td align="right">${formatCurrency(d.sales)}</td>
          <td align="right">${formatCurrency(d.cashSales)}</td>
          <td align="right">${formatCurrency(d.gcashSales)}</td>
          <td align="right">${formatCurrency(d.profit)}</td>
        </tr>
      `).join("");

    const techRows = (monthly.technicianBreakdown || []).map(t => `
      <tr>
        <td>${t.name}</td>
        <td align="right">${t.jobs}</td>
        <td align="right">${formatCurrency(t.sales)}</td>
        <td align="right">${formatCurrency(t.profit)}</td>
        <td align="right">${t.cashJobs}</td>
        <td align="right">${t.gcashJobs}</td>
      </tr>
    `).join("");

    const productRows = (monthly.topProducts || []).map(p => `<tr><td>${escHtml(p.name)}</td><td align="right">${p.count}</td></tr>`).join("");
    const serviceRows = (monthly.topServices || []).map(s => `<tr><td>${escHtml(s.name)}</td><td align="right">${s.count}</td></tr>`).join("");

    const brandName = escHtml(shopProfile.name);
    const brandLine = [shopProfile.address, shopProfile.contactNumber, shopProfile.email]
      .filter(Boolean)
      .map(v => escHtml(v))
      .join(" &nbsp;|&nbsp; ");
    const logoHtml = shopProfile.logo
      ? `<img src="${shopProfile.logo}" alt="${brandName}" style="height:48px;width:auto;max-width:120px;object-fit:contain;"/>`
      : "";

    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>${brandName} — Monthly Report</title>
        <style>
          ${PRINT_THEME_CSS}
          body { font-family: Arial, sans-serif; font-size: 12px; color: var(--print-fg); margin: 24px; }
          h1 { font-size: 18px; margin-bottom: 4px; }
          h2 { font-size: 14px; margin: 16px 0 6px; border-bottom: 1px solid var(--print-border-strong); padding-bottom: 4px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
          th { background: var(--print-surface); text-align: left; padding: 5px 8px; border: 1px solid var(--print-border-strong); font-size: 11px; }
          td { padding: 4px 8px; border: 1px solid var(--print-border); }
          .summary { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 16px; }
          .summary-card { border: 1px solid var(--print-border-strong); border-radius: 6px; padding: 8px 12px; }
          .summary-card .label { font-size: 10px; color: var(--print-muted); text-transform: uppercase; }
          .summary-card .value { font-size: 18px; font-weight: bold; }
          .footer { margin-top: 24px; font-size: 10px; color: var(--print-faint); text-align: center; }
          @media print { body { margin: 12px; } }
        </style>
      </head>
      <body>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px;">
          ${logoHtml}
          <div>
            <h1 style="font-size:18px;margin-bottom:4px;">${brandName}</h1>
            ${brandLine ? `<p style="font-size:11px;color:var(--print-muted);margin:0;">${brandLine}</p>` : ""}
          </div>
        </div>
        <p>Monthly Report — <strong>${escHtml(monthly.monthLabel)}</strong> &nbsp;|&nbsp; Generated: ${new Date().toLocaleString("en-PH")}</p>
        <div class="summary">
          <div class="summary-card"><div class="label">Total Sales</div><div class="value">${formatCurrency(monthly.totalSales)}</div></div>
          <div class="summary-card"><div class="label">Total Profit</div><div class="value">${formatCurrency(monthly.totalProfit)}</div></div>
          <div class="summary-card"><div class="label">Jobs Completed</div><div class="value">${monthly.totalTransactions}</div></div>
          <div class="summary-card"><div class="label">Cash Collection</div><div class="value">${formatCurrency(monthly.cashTotal)}</div></div>
          <div class="summary-card"><div class="label">GCash Collection</div><div class="value">${formatCurrency(monthly.gcashTotal)}</div></div>
          <div class="summary-card"><div class="label">Avg Sales/Day</div><div class="value">${formatCurrency(monthly.avgPerDay)}</div></div>
        </div>
        <h2>Daily Breakdown (Active Days Only)</h2>
        <table>
          <thead><tr><th>Date</th><th>Jobs</th><th>Total Sales</th><th>Cash</th><th>GCash</th><th>Profit</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <h2>Technician Performance</h2>
        <table>
          <thead><tr><th>Technician</th><th>Jobs</th><th>Sales</th><th>Profit</th><th>Cash Jobs</th><th>GCash Jobs</th></tr></thead>
          <tbody>${techRows || "<tr><td colspan='6'>No data</td></tr>"}</tbody>
        </table>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div>
            <h2>Top Products</h2>
            <table><thead><tr><th>Product</th><th>Qty Sold</th></tr></thead><tbody>${productRows || "<tr><td colspan='2'>None</td></tr>"}</tbody></table>
          </div>
          <div>
            <h2>Top Services</h2>
            <table><thead><tr><th>Service</th><th>Count</th></tr></thead><tbody>${serviceRows || "<tr><td colspan='2'>None</td></tr>"}</tbody></table>
          </div>
        </div>
        <div class="footer">${escHtml(shopProfile.description || shopProfile.name)} — Confidential Business Report</div>
        <script>window.onload = function() { window.print(); }</script>
      </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports"
        description="Monthly sales, profit, and technician performance."
        actions={
          <>
            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
              <SelectTrigger className="w-[190px]">
                <SelectValue placeholder="Select month" />
              </SelectTrigger>
              <SelectContent>
                {monthOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={handlePrintMonthly} disabled={!monthly} className="gap-2">
              <Printer className="h-4 w-4" /> Print / PDF
            </Button>
          </>
        }
      />

      {monthlyLoading ? (
        <div className="py-12 text-center text-sm text-muted-foreground">Loading report...</div>
      ) : !monthly ? (
        <EmptyState icon={Banknote} title="No data available" className="py-12" />
      ) : (
        <>
          <div className="flex items-center gap-2">
            <Banknote className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-sm font-medium text-muted-foreground">{monthly.monthLabel} summary</h2>
          </div>
          <StatGroup columns={6}>
            <Stat label="Total Sales" value={formatCurrency(monthly.totalSales)} tone="accent" />
            <Stat label="Total Profit" value={formatCurrency(monthly.totalProfit)} tone="success" />
            <Stat label="Jobs Done" value={String(monthly.totalTransactions)} />
            <Stat label="Cash In" value={formatCurrency(monthly.cashTotal)} tone="warning" />
            <Stat label="GCash In" value={formatCurrency(monthly.gcashTotal)} tone="info" />
            <Stat label="Avg / Day" value={formatCurrency(monthly.avgPerDay)} tone="muted" />
          </StatGroup>
        </>
      )}

      {/* ── Technician Performance ─────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Wrench className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-base font-semibold">Technician Performance</h2>
        </div>
        <Tabs value={techPeriod} onValueChange={(v) => setTechPeriod(v as Period)}>
          <TabsList>
            <TabsTrigger value="today">Today</TabsTrigger>
            <TabsTrigger value="week">Week</TabsTrigger>
            <TabsTrigger value="month">Month</TabsTrigger>
            <TabsTrigger value="year">Year</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {techLoading ? (
        <div className="py-8 text-center text-sm text-muted-foreground">Loading...</div>
      ) : techReport.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="No completed jobs in this period"
          className="rounded-xl border border-border bg-card py-10"
        />
      ) : (
        <>
          <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {techReport.map((tech, i) => (
              <div key={tech.technicianId} className="bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                      {i === 0 && <Trophy className="h-3.5 w-3.5 shrink-0 text-primary" />}
                      {tech.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{tech.role}</p>
                  </div>
                  <Badge variant="secondary">{tech.jobs} jobs</Badge>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-xs text-muted-foreground">Sales</p>
                    <p className="text-sm font-semibold tabular-nums text-foreground">{formatCurrency(tech.sales)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Profit</p>
                    <p className="text-sm font-semibold tabular-nums text-success">{formatCurrency(tech.profit)}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded-md bg-warning/10 px-1.5 py-0.5 text-warning">Cash {tech.cashJobs}</span>
                  <span className="rounded-md bg-info/10 px-1.5 py-0.5 text-info">GCash {tech.gcashJobs}</span>
                </div>
              </div>
            ))}
          </div>

          {techReport.length > 1 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Jobs vs profit</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={techReport} margin={{ top: 4, right: 8, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={SLATE} vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: MUTED, fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: MUTED, fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip
                      cursor={{ fill: SLATE, opacity: 0.35 }}
                      content={({ active, payload, label }) => {
                        if (!active || !payload?.length) return null;
                        return (
                          <div className="rounded-lg border border-border bg-popover px-3 py-2 text-sm text-popover-foreground">
                            <p className="mb-1 font-semibold">{label}</p>
                            {payload.map((p: any, i: number) => (
                              <p key={i} style={{ color: p.color }}>{p.name}: {typeof p.value === "number" && p.name !== "Jobs" ? formatCurrency(p.value) : p.value}</p>
                            ))}
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="jobs" name="Jobs" fill={AMBER} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="profit" name="Profit" fill={GREEN} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Monthly technician breakdown inside monthly report */}
      {monthly && (monthly.technicianBreakdown ?? []).length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-base font-semibold">Technician breakdown — {monthly.monthLabel}</h2>
          </div>
          <Card>
            <CardContent className="p-0">
              {/* Mobile card list */}
              <div className="divide-y divide-border/60 sm:hidden">
                {(monthly.technicianBreakdown ?? []).map((tech) => (
                  <div key={tech.technicianId} className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold">{tech.name}</p>
                      <Badge variant="secondary" className="shrink-0">{tech.jobs} jobs</Badge>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg bg-muted/30 px-3 py-2 text-xs">
                      <div>
                        <p className="text-muted-foreground">Sales</p>
                        <p className="mt-0.5 font-semibold tabular-nums">{formatCurrency(tech.sales)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Profit</p>
                        <p className="mt-0.5 font-semibold tabular-nums text-success">{formatCurrency(tech.profit)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Cash</p>
                        <p className="mt-0.5 font-medium tabular-nums text-warning">{tech.cashJobs}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">GCash</p>
                        <p className="mt-0.5 font-medium tabular-nums text-info">{tech.gcashJobs}</p>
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
                    <TableHead>Technician</TableHead>
                    <TableHead className="text-center">Jobs</TableHead>
                    <TableHead className="text-right">Sales</TableHead>
                    <TableHead className="text-right">Profit</TableHead>
                    <TableHead className="text-center">Cash</TableHead>
                    <TableHead className="text-center">GCash</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(monthly.technicianBreakdown ?? []).map((tech) => (
                    <TableRow key={tech.technicianId}>
                      <TableCell className="font-medium">{tech.name}</TableCell>
                      <TableCell className="text-center"><Badge variant="secondary">{tech.jobs}</Badge></TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(tech.sales)}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-success">{formatCurrency(tech.profit)}</TableCell>
                      <TableCell className="text-center text-warning">{tech.cashJobs}</TableCell>
                      <TableCell className="text-center text-info">{tech.gcashJobs}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
