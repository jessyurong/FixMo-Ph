# FixMo PH

Offline-first point-of-sale and repair-shop management system for phone repair businesses in the Philippines. Built as a React PWA, it keeps working without internet and can optionally sync every record to Supabase for multi-device use.

- **App:** `artifacts/jegz-pos` (`@workspace/jegz-pos`)
- **Currency / locale:** Philippine Peso (₱), Asia/Manila
- **Mode:** local-first (IndexedDB) with optional cloud sync

---

## Features

| Area | What it does |
| --- | --- |
| Point of Sale | Cart, services/parts, discounts, checkout, receipt printing, stock deduction |
| Inventory | Products, stock levels, reorder points, low-stock alerts |
| Labor Services | Service catalog with pricing and device types |
| Technicians | Staff assignment and repair workload |
| Transactions | Job lifecycle, payments, partial balances, repair status |
| Pre-Orders | Reserve items with deposits and outstanding balances |
| Customers | Repair history derived from job records, outstanding balances |
| Drawers | Cash and GCash deposit/withdraw tracking with running balance |
| Defective Items | Damaged/returned stock logging |
| Backjobs | Warranty and return-repair tracking |
| Reports | Sales, profit, cash/GCash, technician performance, monthly summaries |
| Activity Log | Local audit trail of logins, transactions, and record changes |
| Backup & Restore | JSON export/import (merge or replace), admin-password protected |
| Public Tracking | Customer-safe `/track/:token` page with QR codes |
| Users & Roles | Admin/staff roles with per-module permissions |
| Themes | Dark, white, warm, sky blue, violet |

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| UI | React 19, TypeScript, Tailwind CSS v4, shadcn/ui + Radix primitives |
| Build | Vite 7, `vite-plugin-pwa` (Workbox) |
| Routing | Wouter |
| Data / async | TanStack Query, Dexie (IndexedDB) |
| Charts | Recharts |
| Auth | Local bcrypt-hashed users, session stored in `localStorage` |
| Cloud sync | Supabase (optional), last-write-wins |
| Monorepo | pnpm workspaces |

---

## How it works

1. **Local-first.** All reads and writes go to IndexedDB through Dexie. The POS keeps working when the network drops.
2. **Optional sync.** When Supabase is configured, every create/update/delete is queued and uploaded. Other devices pull changes on reconnect, focus, login, and every 60 seconds.
3. **Conflict handling.** Records resolve by `updatedAt` (last-write-wins). Deletes are soft-deleted in the cloud so other devices can remove tombstones.
4. **PWA.** The app shell and assets are precached, the service worker auto-updates, and it is installable on desktop and mobile.
5. **Public tracking.** A small customer-safe copy of each ticket is mirrored to Supabase and exposed at `/track/:token`; it never exposes internal notes or full shop data.

---

## Repository structure

```
.
├─ artifacts/jegz-pos/          # The application
│  ├─ src/
│  │  ├─ components/            # Shared components + shadcn/ui primitives
│  │  ├─ hooks/                 # App hooks
│  │  ├─ lib/                   # Local DB, sync, auth, printing, tracking
│  │  ├─ pages/                 # Screens / routes
│  │  ├─ App.tsx
│  │  └─ index.css              # Tailwind + theme tokens
│  ├─ public/                   # PWA icons and static assets
│  ├─ scripts/generate-icons.cjs
│  ├─ supabase/                 # tracking.sql, full_sync.sql
│  ├─ SUPABASE_FULL_SYNC.md
│  └─ SUPABASE_TRACKING.md
├─ .interface-design/system.md  # UI/design decisions
├─ JEGZ-POS-SYSTEM-DOCS.md      # Detailed feature reference
├─ MIGRATION_REPORT.md          # Offline-first migration notes
├─ OFFLINE-PWA-MIGRATION-README.md
├─ package.json
├─ pnpm-workspace.yaml
├─ vercel.json
└─ tsconfig*.json
```

---

## Getting started

### Prerequisites

- Node.js 20 or newer (tested on Node 24)
- pnpm 9 or newer (lockfile v9)

### Install and run

```bash
pnpm install
pnpm dev
```

Open <http://localhost:5173>.

### Build and preview

```bash
pnpm build
pnpm --filter @workspace/jegz-pos serve
```

The production build is written to `artifacts/jegz-pos/dist/public`.

### Typecheck

```bash
pnpm typecheck
```

### Regenerate PWA icons

```bash
node artifacts/jegz-pos/scripts/generate-icons.cjs
```

---

## First login

The app seeds a default admin on first run:

| Field | Value |
| --- | --- |
| Username | `admin` |
| Password | `jegz2024` |

> Change the password after your first login. The admin account is created automatically only when the local user table is empty.

---

## Configuration

Copy the example env file:

```bash
cp artifacts/jegz-pos/.env.example artifacts/jegz-pos/.env
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | For sync | Supabase project URL (public) |
| `VITE_SUPABASE_ANON_KEY` | For sync | Supabase anon/public key (public) |
| `VITE_SUPABASE_SHOP_ID` | No | Shared shop scope (default `fixmo-ph`) |
| `VITE_PUBLIC_URL` | No | Public origin used in printed QR codes |
| `VITE_PUBLIC_SHOP_CONTACT` | No | Contact shown on the tracking page |
| `VITE_PUBLIC_SHOP_ADDRESS` | No | Address shown on the tracking page |

Server-only variables (no `VITE_` prefix — these stay on the server and are used by `/api/shop-session`):

| Variable | Required | Purpose |
| --- | --- | --- |
| `SUPABASE_URL` | For sync | Supabase project URL |
| `SUPABASE_ANON_KEY` | For sync | Supabase anon key |
| `SUPABASE_SHOP_EMAIL` | For sync | Dedicated shop auth user |
| `SUPABASE_SHOP_PASSWORD` | For sync | Shop auth user password |
| `SYNC_KEY` | For sync | Long random key an admin pastes once per device in Settings → Cloud sync |

Without Supabase variables the app still runs fully offline; only cross-device sync and public tracking are disabled.

> Vite embeds `VITE_*` values at build time. After changing env vars in your host, redeploy the app. Never put the shop password in a `VITE_*` variable: the browser bundle is public. The shop password is exchanged for a short-lived session by the serverless `/api/shop-session` broker, gated by `SYNC_KEY`.

### Supabase setup

1. Run `artifacts/jegz-pos/supabase/tracking.sql` in the Supabase SQL editor.
2. Run `artifacts/jegz-pos/supabase/full_sync.sql`.
3. Create a shop auth user with **Auto Confirm User** enabled.
4. Disable public sign-ups (Authentication → Sign In / Providers → Email) and scope RLS to that shop user.
5. Set the public `VITE_*` vars plus the server-only vars above, then redeploy.
6. In the app, sign in as admin → **Settings → Cloud sync** → paste `SYNC_KEY` on each device.

Full instructions: [`SUPABASE_FULL_SYNC.md`](./artifacts/jegz-pos/SUPABASE_FULL_SYNC.md) and [`SUPABASE_TRACKING.md`](./artifacts/jegz-pos/SUPABASE_TRACKING.md).

---

## Data and backups

- All operational data lives in the browser's IndexedDB on each device.
- Use **Backup & Restore** in the app to export a JSON snapshot or restore one (merge or replace).
- Restoring requires the admin password.
- Clear site data only after exporting a backup; clearing browser storage deletes the local database.

---

## Deployment

The repo is configured for Vercel via [`vercel.json`](./vercel.json):

| Setting | Value |
| --- | --- |
| Framework | Vite |
| Install | `pnpm install` |
| Build | `pnpm -w run build:web` |
| Output | `artifacts/jegz-pos/dist/public` |
| SPA rewrites | All routes → `/index.html` |

Set the Supabase env vars in the hosting dashboard, then redeploy.

---

## Documentation

| Document | Contents |
| --- | --- |
| [`JEGZ-POS-SYSTEM-DOCS.md`](./JEGZ-POS-SYSTEM-DOCS.md) | Full feature and workflow reference |
| [`MIGRATION_REPORT.md`](./MIGRATION_REPORT.md) | Offline-first PWA migration report |
| [`OFFLINE-PWA-MIGRATION-README.md`](./OFFLINE-PWA-MIGRATION-README.md) | Migration package notes |
| [`artifacts/jegz-pos/SUPABASE_FULL_SYNC.md`](./artifacts/jegz-pos/SUPABASE_FULL_SYNC.md) | Supabase sync setup and behavior |
| [`artifacts/jegz-pos/SUPABASE_TRACKING.md`](./artifacts/jegz-pos/SUPABASE_TRACKING.md) | Public tracking setup |
| [`.interface-design/system.md`](./.interface-design/system.md) | Design system and UI conventions |

---

## Notes

- The app is installable; use the browser's **Install app** action for a standalone window and offline start.
- Printing uses `window.print()` with a dedicated print stylesheet, so a desktop browser or kiosk setup is recommended for receipts.
- Some sections of `JEGZ-POS-SYSTEM-DOCS.md` describe the earlier server/PostgreSQL backend. The current app runs on IndexedDB plus optional Supabase.
