import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useGetDashboard, useShopProfile } from "@/lib/offline-api";
import {
  LayoutDashboard,
  ShoppingCart,
  ShoppingBag,
  Package,
  Wrench,
  Users,
  Receipt,
  Wallet,
  AlertTriangle,
  RotateCcw,
  Menu,
  Clock,
  Palette,
  Clock3,
  UserCog,
  LogOut,
  Shield,
  BarChart2,
  Contact,
  Settings,
  ClipboardList,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useTheme, type Theme } from "@/lib/theme-context";
import { useAuth, hasPermission, type Permission } from "@/lib/auth-context";

type NavItem = {
  href: string;
  label: string;
  icon: React.ElementType;
  permission?: Permission;
  adminOnly?: boolean;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

const navGroups: NavGroup[] = [
  {
    label: "Main",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/pos", label: "Point of Sale", icon: ShoppingCart, permission: "pos" },
    ],
  },
  {
    label: "Catalog",
    items: [
      { href: "/inventory", label: "Inventory", icon: Package, permission: "inventory" },
      { href: "/services", label: "Labor Services", icon: Wrench, permission: "services" },
      { href: "/technicians", label: "Technicians", icon: Users, permission: "technicians" },
    ],
  },
  {
    label: "Records",
    items: [
      { href: "/transactions", label: "Transactions", icon: Receipt, permission: "transactions" },
      { href: "/pre-orders", label: "Pre-Orders", icon: ShoppingBag, permission: "transactions" },
      { href: "/customers", label: "Customers", icon: Contact, permission: "transactions" },
      { href: "/reports", label: "Reports", icon: BarChart2, permission: "transactions" },
      { href: "/drawer", label: "Drawer", icon: Wallet, permission: "cash_drawer" },
      { href: "/defective", label: "Defective Items", icon: AlertTriangle, permission: "defective_items" },
      { href: "/backjobs", label: "Backjobs", icon: RotateCcw, permission: "backjobs" },
    ],
  },
  {
    label: "Admin",
    items: [
      { href: "/users", label: "User Management", icon: UserCog, adminOnly: true },
      { href: "/activity", label: "Activity Log", icon: ClipboardList, adminOnly: true },
      // Backup & Restore is intentionally hidden from the sidebar (direct URL /backup only,
      // admin + password re-auth required) so staff can't discover or open it.
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

type ThemeOption = { id: Theme; label: string; dot: string };

const THEMES: ThemeOption[] = [
  { id: "dark", label: "Dark", dot: "bg-slate-800 ring-1 ring-white/20" },
  { id: "white", label: "White", dot: "bg-white ring-1 ring-slate-300" },
  { id: "warm", label: "Warm", dot: "bg-amber-200 ring-1 ring-orange-400" },
  { id: "skyblue", label: "Sky Blue", dot: "bg-sky-200 ring-1 ring-sky-400" },
  { id: "violet", label: "Light Violet", dot: "bg-violet-200 ring-1 ring-violet-400" },
];

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [themePickerOpen, setThemePickerOpen] = useState(false);
  const { data: dashboard } = useGetDashboard();
  const { theme, setTheme } = useTheme();
  const { user, logout } = useAuth();
  const shopProfile = useShopProfile();

  const [time, setTime] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location]);

  const timeString = new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(time);

  const currentTheme = THEMES.find((t) => t.id === theme)!;
  const lowStockCount = dashboard?.lowStockCount || 0;
  const pendingCount = dashboard?.pendingCount || 0;

  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (item.adminOnly) return user?.role === "admin";
        if (!item.permission) return true;
        return hasPermission(user, item.permission);
      }),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <div className="flex h-[100dvh] min-h-0 overflow-hidden bg-background">
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width,transform] duration-300 lg:static lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
          collapsed ? "lg:w-[68px]" : "lg:w-60",
        )}
      >
        {/* Brand */}
        <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-sidebar-border px-3">
          <button
            type="button"
            onClick={() => collapsed && setCollapsed(false)}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-2.5 text-left",
              collapsed && "cursor-pointer",
            )}
            title={collapsed ? "Expand sidebar" : undefined}
            disabled={!collapsed}
          >
            {shopProfile.logo ? (
              <img
                src={shopProfile.logo}
                alt={shopProfile.name}
                className="h-8 w-8 shrink-0 rounded-lg object-contain"
              />
            ) : (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Wrench className="h-4 w-4" />
              </div>
            )}
            {!collapsed && (
              <span className="truncate text-sm font-semibold text-foreground">
                {shopProfile.name}
              </span>
            )}
          </button>
          {!collapsed && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setCollapsed(true)}
              className="hidden h-8 w-8 shrink-0 text-muted-foreground lg:inline-flex"
              title="Collapse sidebar"
            >
              <Menu className="h-4 w-4" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(false)}
            className="h-8 w-8 shrink-0 text-muted-foreground lg:hidden"
            title="Close menu"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Nav */}
        <nav className="flex-1 space-y-4 overflow-y-auto px-2 py-3">
          {visibleGroups.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <p className="mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                  {group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive = location === item.href;
                  const isInventory = item.href === "/inventory";
                  const isTransactions = item.href === "/transactions";

                  return (
                    <Link key={item.href} href={item.href}>
                      <div
                        className={cn(
                          "group relative flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                          isActive
                            ? "bg-sidebar-accent text-sidebar-accent-foreground"
                            : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                        )}
                        title={collapsed ? item.label : undefined}
                      >
                        {isActive && (
                          <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-primary" />
                        )}
                        <item.icon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            isActive ? "text-primary" : "text-muted-foreground/80",
                          )}
                        />
                        {!collapsed && (
                          <>
                            <span className="min-w-0 flex-1 truncate">{item.label}</span>
                            {isInventory && lowStockCount > 0 && (
                              <span className="rounded-full bg-destructive/15 px-1.5 py-0.5 text-[10px] font-semibold text-destructive">
                                {lowStockCount}
                              </span>
                            )}
                            {isTransactions && pendingCount > 0 && (
                              <span className="flex items-center gap-0.5 rounded-full bg-warning/15 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                                <Clock3 className="h-3 w-3" />
                                {pendingCount}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Theme Picker */}
        <div className="relative shrink-0 px-2 pb-1">
          <button
            onClick={() => setThemePickerOpen((open) => !open)}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
              "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
              collapsed && "justify-center",
            )}
            title="Change theme"
          >
            <Palette className="h-4 w-4 shrink-0" />
            {!collapsed && (
              <span className="flex-1 text-left text-sm">
                Theme:{" "}
                <span className="font-semibold text-foreground">
                  {currentTheme.label}
                </span>
              </span>
            )}
          </button>

          {themePickerOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setThemePickerOpen(false)}
                aria-hidden="true"
              />
              <div
                className={cn(
                  "absolute z-50 w-52 rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-xl",
                  collapsed ? "bottom-0 left-14" : "bottom-full left-2 mb-2",
                )}
              >
                <p className="px-2 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Appearance
                </p>
                <div className="space-y-0.5">
                  {THEMES.map((option) => (
                    <button
                      key={option.id}
                      onClick={() => {
                        setTheme(option.id);
                        setThemePickerOpen(false);
                      }}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors",
                        theme === option.id
                          ? "bg-muted font-semibold text-foreground"
                          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                      )}
                    >
                      <span
                        className={cn(
                          "h-4 w-4 shrink-0 rounded-full",
                          option.dot,
                        )}
                      />
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* User + Clock */}
        <div className="shrink-0 border-t border-sidebar-border p-2">
          <div
            className={cn(
              "flex items-center gap-2 rounded-lg px-1.5 py-1.5",
              collapsed ? "justify-center" : "justify-between",
            )}
          >
            {!collapsed && user && (
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Shield className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium leading-tight">
                    {user.username}
                  </p>
                  <p className="truncate text-[11px] capitalize leading-tight text-muted-foreground">
                    {user.role}
                  </p>
                </div>
              </div>
            )}
            <Button
              variant="ghost"
              size="icon"
              title="Logout"
              onClick={logout}
              className="h-8 w-8 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
          {!collapsed && (
            <div className="flex items-center justify-center gap-1.5 px-2 pb-1 pt-1 text-[11px] tabular-nums text-muted-foreground">
              <Clock className="h-3 w-3 shrink-0" />
              <span>{timeString}</span>
            </div>
          )}
        </div>
      </aside>

      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile top bar */}
        <div className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background/90 px-3 backdrop-blur lg:hidden">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(true)}
            className="h-9 w-9"
            title="Open menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {shopProfile.logo ? (
              <img
                src={shopProfile.logo}
                alt={shopProfile.name}
                className="h-7 w-7 shrink-0 rounded-md object-contain"
              />
            ) : (
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary">
                <Wrench className="h-3.5 w-3.5" />
              </div>
            )}
            <span className="truncate text-sm font-semibold">
              {shopProfile.name}
            </span>
          </div>
        </div>

        <div
          className={cn(
            "min-h-0 flex-1 p-4 sm:p-6 lg:p-7",
            location === "/pos" ? "overflow-hidden" : "overflow-auto",
          )}
        >
          <div className="mx-auto h-full w-full max-w-[1500px]">{children}</div>
        </div>
      </main>
    </div>
  );
}
