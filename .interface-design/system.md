# FixMo PH Design System

Scope: product UI in `artifacts/jegz-pos/src`. This covers POS, Inventory, Services, Transactions, Pre-orders, Drawer, Customers, Dashboard, Settings, and User Management. It does not cover a public marketing site.

## Direction

**Personality:** Utility & function, with just enough data analysis to make the workbench legible.

**Foundation:** Dark-first neutral, switchable to tinted light themes. The accent follows the selected theme token, never a hardcoded brand color.

**Depth:** Borders and quiet tonal surfaces. No decorative shadows, gradients, or elevated card stacks.

**Intent:** The person is a shop owner or staff member at a counter or bench, often offline, trying to move a repair, sale, or pre-order forward quickly. The interface should feel like a compact, dependable workbench. Speed and clarity beat visual ceremony.

## Domain

**Concepts:** repair job, estimate, device model, customer claim, spare part, pre-order, deposit, pickup, drawer, sync queue, workspace, status.

**Color world:** graphite/navy counter, warm amber service tag, paper-white card surface, cool diagnostic blue, completed green, pending amber, alert red.

**Signature:** the shared status-pill system in `src/components/status-badge.tsx`: one icon-plus-label pattern with semantic tones across jobs, repairs, pre-orders, and payments. It makes the repair lifecycle readable at a glance.

**Defaults rejected:** generic violet SaaS gradients → theme-owned accent; large hero metrics → compact `StatGroup` cells; one-size shadowed cards → bordered tonal surfaces; hand-rolled dropdowns/buttons → existing shadcn/Radix primitives.

## Tokens

### Spacing

Base: 4px. Scale: 4, 8, 12, 16, 20, 24, 32, 48.

- Page sections: `space-y-5` (20px)
- Component groups: `gap-2` / `gap-3` (8 / 12px)
- Card padding: `p-4` on small screens, `p-5` on larger screens
- Control height: 36px default (`h-9`), 32px compact (`h-8`), 40px large (`h-10`)

### Colors

Defined in `src/index.css`, exposed through `hsl(var(--token))` and `@theme inline`:

```
--background / --foreground
--card / --card-foreground / --card-border
--popover / --popover-foreground / --popover-border
--primary / --primary-foreground / --primary-border
--secondary / --secondary-foreground / --secondary-border
--muted / --muted-foreground / --muted-border
--accent / --accent-foreground / --accent-border
--destructive / --destructive-foreground / --destructive-border
--success / --success-foreground
--warning / --warning-foreground
--info / --info-foreground
--input / --ring / --overlay
--switch-thumb / --qr-surface
--swatch-dark / --swatch-white / --swatch-warm / --swatch-sky / --swatch-violet (+ matching -ring tokens)
--sidebar / --sidebar-foreground / --sidebar-border / --sidebar-accent
```

Themes: `dark` (default), `theme-white`, `theme-warm`, `theme-skyblue`, `theme-violet`. `src/lib/theme-context.tsx` applies the class to `document.documentElement`. Do not add UI colors outside these tokens. `--overlay`, `--switch-thumb`, and `--qr-surface` are fixed-purpose surfaces that deliberately do not follow the theme. Theme swatches are picker previews only. Print popups use the grayscale variables in `src/lib/print-theme.ts`; canvas flattening uses one documented pixel constant in `src/lib/image-utils.ts`.

Status tones use semantic variants from `src/components/ui/badge.tsx`: `default`, `secondary`, `destructive`, `outline`, `success`, `warning`, `info`.

### Radius

`--radius: 0.625rem` (10px). Derived scale: `sm` 6px, `md` 8px, `lg` 10px, `xl` 14px, `2xl` 18px.

- Buttons and inputs: `rounded-lg` (10px); compact buttons: `rounded-md`
- Cards: `rounded-xl` (14px)
- Badges: `rounded-md` (8px)

### Typography

- Font: IBM Plex Sans Variable and IBM Plex Mono self-hosted through `@fontsource` files referenced from `src/index.css`; no `fonts.googleapis.com` request, so identity survives offline use. Only Latin subsets and mono weights 400/500/600 are bundled.
- Scale: 12 / 14 / 16 / 20 / 24 / 32px. Nothing visible below 12px; chart ticks may use 12px only.
- Body: 14px / 400. Metadata: 12px / 400–500 in solid `muted-foreground`.
- Never dim an already-muted token with `/70` or `/80`; use the token directly.
- Page title: 20px / 600 / `tracking-tight`; 24px at `sm` and above.
- Stat value: 20px / 600 / `tracking-tight` / `tabular-nums`; 24px at `sm`.
- Card title: 14px / 600 or 500 depending on whether it labels or summarizes.
- Dynamic numbers (money, counts, dates in tables) get `tabular-nums`.
- Root already applies `font-sans antialiased` and `text-rendering: optimizeLegibility`.

## Patterns

### Page structure

Use the shared helpers in `src/components/page.tsx`:

- `PageHeader` — title, optional eyebrow/description, actions aligned right on desktop. It automatically renders a workspace scope badge: `All records` for admin, `Own records only` for staff.
- `StatGroup` + `Stat` — compact metric strip with `gap-px`, bordered cells, muted label, dominant value.
- `SearchInput` — leading search icon and clear button.
- `TableSkeletonRows` — loading rows.
- `EmptyState` — icon in muted circle, short title, one-line description, optional action. Use it for every no-data, no-selection, and empty-cart state; keep compact spacing overrides such as `py-4`, `py-8`, `py-10`, and `p-0` inside table cells or side panels. Loading states use `TableSkeletonRows` / `ListSkeleton`, not `EmptyState`.

Typical page rhythm: `PageHeader`, then filter/toolbar row, then one or more `Card`s with tables or grids. Keep related controls close; put real space between sections.

### Button

From `src/components/ui/button.tsx`:

- Base: `rounded-lg text-sm font-medium`, `gap-2`, focus ring, disabled opacity.
- Variants: `default`, `destructive`, `outline`, `secondary`, `ghost`, `link`.
- Sizes: `default` 36px, `sm` 32px, `lg` 40px, `icon` 36×36.
- Use `size="sm"` for table row actions; use `h-8 w-8` icon overrides only when the row is dense.

### Card

From `src/components/ui/card.tsx`:

- `rounded-xl border border-border bg-card text-card-foreground`.
- `CardHeader`: `p-5 pb-3`, `gap-1.5`.
- `CardTitle`: `font-semibold leading-tight tracking-tight`.
- For table cards, use `CardHeader className="border-b border-border/60 pb-4"` and `CardContent className="p-0"`.

### Card section header

Dashboard-local `CardSectionHeader`: eyebrow 12px uppercase muted, title 14px / 600, optional 12px description, optional right-side action. Uses `border-b border-border/60`, stacks on mobile, rows at `sm`. Reuse for chart, table, and inventory panels instead of repeating custom `CardHeader` layouts.

### Mini metric

Dashboard-local `MiniMetric`: 12px uppercase label, 18px / 600 / `tabular-nums` value, 12px muted hint. Rendered in a 4-up strip with `divide-y` on mobile and `divide-x` at `sm+`. Use a native `<button>` when the block navigates; otherwise a `<div>`.

### Chart empty

Dashboard-local `ChartEmpty`: compact `EmptyState` with `py-10` and a domain icon. Use for chart panels with no data; never leave a blank box or raw centered sentence.

### Status badge

Use `JobStatusBadge`, `RepairStatusBadge`, `PreOrderStatusBadge`, `PaymentStatusBadge`, `BackjobStatusBadge`, `ActiveStatusBadge`, `PermissionBadge`, `WarrantyBadge`, or `StockStatusBadge` from `src/components/status-badge.tsx`. Do not render raw status strings or invent one-off color classes. Badge base: `gap-1.5`, icon `h-3.5 w-3.5`, label 12px / 600 / `leading-5`. Stock badges keep dense numeric labels in tables and natural labels in alert lists. Audit event types, user roles, payment methods, counts, and the public tracker's live-ping badge are metadata/special cases, not lifecycle statuses.

### Input and badge

- `Input`: `h-9 rounded-lg border-input bg-background/60 px-3 text-sm`, focus border + ring.
- `Badge`: `rounded-md border px-2 py-0.5 text-xs font-semibold leading-5`.

### Sidebar and shell

From `src/components/layout.tsx`:

- App shell: `flex h-[100dvh] overflow-hidden bg-background`.
- Sidebar: 240px expanded, 68px collapsed, `border-r border-sidebar-border bg-sidebar`.
- Brand row: 56px (`h-14`) with 32px logo tile.
- Nav groups: 12px uppercase label; active item uses `bg-sidebar-accent`, a 2px primary rail, and primary icon.
- Mobile uses a fixed drawer with backdrop; desktop keeps the sidebar static.

### Public repair tracker

`src/pages/track.tsx` is the customer-facing QR/ticket view. It renders inside a fixed `theme-warm` surface so clients get a warm paper receipt look regardless of the staff member's selected theme. The shell is fluid: `max-w-5xl` on desktop, a centered `max-w-xl` lookup/loading state, and a 7/5 detail grid at `lg` while mobile stays a single stack. Use semantic tokens and shared `Button`, `Input`, and `Badge`; no gradients, decorative shadows, or raw palette colors. Ticket resolution, Supabase mirror lookup, realtime subscription, and the 30-second refresh are business logic — do not change them during visual passes.

### Motion

Existing `repair-track` keyframes in `src/index.css` are for the customer repair tracker only. After the polish pass they are limited to entrance rise, status ping, and timeline line growth. For product UI, animate `transform` and `opacity` under 300ms, use ease-out (`cubic-bezier(0.23, 1, 0.32, 1)`), and honor `prefers-reduced-motion`. Repeated decorative motion is rejected. The global reduced-motion guard disables all animation, including spinners; text and static state must still communicate loading.

## Use what exists

1. Check `src/components/ui/` and `src/components/page.tsx` before creating any control.
2. Prefer native HTML, then existing Radix-based primitives, then hand-rolled only as a last resort.
3. Bind to semantic tokens, not raw hex or one-off Tailwind color scales.
4. Extract a component on the second real reuse of the same class string.
5. Keep status vocabulary and colors centralized in `status-badge.tsx`.
6. Do not mix role/sync/data logic into visual refactors. Shop identity and settings remain global/shared.
7. Keep interactive targets at least 32px. Use invisible `after:` hit areas when the visible control must stay compact.

## Decisions

| Decision | Rationale | Date |
|---|---|---|
| Borders + tonal surfaces, no decorative shadows | Dense workbench UI; shadows add weight without information | 2026-11-28 |
| 4px spacing base, 20px page rhythm | Tight enough for tables, still breathable between sections | 2026-11-28 |
| Self-hosted IBM Plex Sans + Mono | Offline-first app must keep its type identity without Google Fonts | 2026-11-28 |
| Centralized status pills | Same lifecycle appears across POS, transactions, repairs, and pre-orders | 2026-11-28 |
| Theme tokens only | Five selectable themes must stay consistent; raw colors would break them | 2026-11-28 |
| Shared shadcn/Radix primitives | Keyboard, focus, and ARIA behavior already exists | 2026-11-28 |
| One KPI strip + one counter snapshot, not two identical stat walls | Clearer hierarchy: headline money first, queue/stock signals second | 2026-11-28 |
| Flat chart fills and border-only tooltips | Gradients and shadows read as generic SaaS decoration | 2026-11-28 |
| Varied chart columns (4/5/3, 4/8) | Equal-width card grids flatten the page rhythm | 2026-11-28 |
| Workspace scope badge in `PageHeader` | Admin and staff see different record sets; the UI should say which | 2026-11-28 |
| Warning shifted to yellow-amber, primary stays orange/theme accent | CTAs and alerts must not share one semantic hue | 2026-11-28 |
| 12px minimum text, solid muted tokens | Counter and mobile use need legible meta text | 2026-11-28 |
| Public tracker uses fixed warm-paper tokens | QR recipients need a clean shop-branded view, not the staff theme | 2026-11-28 |
| New job IDs use `FIXMO-PH-YYYY-NNNNNN` | Customer-facing IDs must match the FixMo PH identity; legacy JEGZ numbers stay valid for lookup and sequence safety | 2026-11-28 |
| Dashboard section headers have no explanatory subtitles | Operators scan labels and values; repeated prose adds noise without information | 2026-11-28 |
| Dashboard above-the-fold uses one KPI strip and one compact counter snapshot | Headline sales/profit first; queue and stock signals remain visible without competing stat walls | 2026-11-28 |
| Status pills and empty states centralized app-wide | One vocabulary for lifecycle states and no-data states; special metadata stays local | 2026-11-28 |
| Overlay, switch thumb, QR surface, and theme swatches are named tokens | Removes raw palette colors without forcing fixed-purpose surfaces to follow the selected theme | 2026-11-28 |
| Print colors live in `print-theme.ts` | Print popups have no app CSS; grayscale print tokens keep output consistent and centralized | 2026-11-28 |
| Sales trend alternate view is `Day-over-day`, not `Candles` | The chart compares previous and current sales; trading vocabulary mislabeled the data | 2026-11-28 |
| Theme smoke test is static token check + build | No browser tooling in this environment; token completeness and class wiring are checked deterministically | 2026-11-28 |
| 32px minimum hit areas using invisible overlays | Dense tables and sidebars stay compact while icon controls remain usable | 2026-11-28 |
| Reduced motion disables all animation, including spinners | Static text and state remain; no decorative motion should survive the OS preference | 2026-11-28 |
