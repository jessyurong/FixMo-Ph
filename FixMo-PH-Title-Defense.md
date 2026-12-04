# FixMo PH

## An Offline-First Point-of-Sale and Repair Management System with QR-Based Live Job Status Tracking for Mobile Phone Repair Shops

**Capstone Title Defense Document**

| | |
|---|---|
| **Proponents** | [Name 1], [Name 2], [Name 3] |
| **Program / Course** | [Program] |
| **Adviser** | [Adviser Name] |
| **Institution** | [School Name] |
| **Date** | [Date] |

---

## 1. Proposed Title

> **FixMo PH: An Offline-First Point-of-Sale and Repair Management System with QR-Based Live Job Status Tracking for Mobile Phone Repair Shops**

**Title breakdown**

| Element | Meaning |
|---|---|
| **FixMo PH** | The system name; localized for Philippine mobile repair shops |
| **Offline-First** | The shop can operate without internet; data is stored locally first |
| **Point-of-Sale and Repair Management System** | Covers sales, inventory, services, technicians, customers, payments, and repair jobs |
| **QR-Based Live Job Status Tracking** | The core innovation: customers scan a QR code and view the real-time repair status |
| **for Mobile Phone Repair Shops** | Defines the target users and business domain |

---

## 2. Rationale

In a typical mobile phone repair shop, the customer leaves the device and is told to "come back later" or "we will message you." From that point on, the shop has no simple, self-service way to show progress. The result is a predictable and expensive loop:

- The customer calls, texts, or returns to the shop to ask, *"Ayos na ba ang phone ko?"*
- The technician stops working, wipes hands, checks the ticket, and answers the same question again.
- The customer leaves still unsure, then comes back again the next day.
- The shop loses productive repair time, and the customer loses trust and time.

This is not a small inconvenience. In a small shop, the technician is often also the owner, the cashier, and the front desk. Every interruption directly reduces the number of devices repaired in a day. A single unclear status can trigger three or four follow-ups for one job.

Existing solutions do not fit the reality of a Philippine repair shop. Cloud-only POS systems stop working when the internet drops. Generic messaging apps are manual, easy to forget, and expose the technician to constant chat interruptions. Paper job slips cannot be updated. None of them give the customer a simple, trustworthy answer without consuming staff time.

**FixMo PH** addresses this by combining two things that repair shops actually need:

1. A dependable **offline-first POS and repair management system** that keeps the shop running even without internet, and
2. A **QR-based live job status tracking page** that lets the customer scan the QR code on the job slip or receipt and see the current status of their device — without calling, messaging, or returning to the shop just to ask.

The customer gets transparency. The technician gets uninterrupted time. The shop gets a more professional, organized operation.

---

## 3. Statement of the Problem

Mobile phone repair shops rely on manual follow-ups and verbal status updates. Customers repeatedly call, message, or walk back to the store just to ask whether their device is already repaired, while technicians are forced to stop working to answer the same question multiple times. There is no simple, self-service, customer-facing way to see the real status of a repair.

Specifically, this study addresses the following:

1. **Repetitive status inquiries** — customers have no direct way to check repair progress, so they keep asking the technician.
2. **Unnecessary store visits** — customers return physically only to ask for an update, not to claim a finished device.
3. **Lost productive time** — every interruption reduces the technician's actual repair output.
4. **Lack of a reliable record** — paper-based job tracking makes status updates inconsistent and hard to verify.
5. **Connectivity dependence** — existing digital POS solutions often fail when the shop's internet is unstable.

---

## 4. General Objective

> **To design and develop FixMo PH, an offline-first point-of-sale and repair management system with QR-based live job status tracking, that enables customers to scan the QR code on their job slip or receipt and view the current status of their repair without calling or returning to the store, thereby reducing repetitive status inquiries and unnecessary walk-ins and allowing technicians to spend more uninterrupted time on actual repair work.**

This is deliberately **one objective** because the study has **one central problem and one central innovation**. The POS, inventory, payments, and reporting modules are the **supporting backbone** that makes the tracking feature possible and credible — they are means to the objective, not separate objectives. This keeps the study focused, measurable, and defensible.

### Why the objective is strong (SMART)

| Criterion | How the objective satisfies it |
|---|---|
| **Specific** | It names the exact feature: QR-based live job status tracking on the job slip or receipt |
| **Measurable** | Success is measured through reduced status inquiries, reduced status-check walk-ins, and user acceptance scores |
| **Attainable** | The mechanism already exists in the system: unique tracking token, QR on printouts, public `/track/:token` page, status timeline |
| **Relevant** | It solves the daily, real pain of technicians and shop owners, not a hypothetical problem |
| **Time-bound** | It can be developed and evaluated within the capstone timeline through user testing |

---

## 5. Scope and Delimitation

### Included in the study

- Web-based **Progressive Web App (PWA)** for mobile phone repair shops.
- **Offline-first operation** using IndexedDB; the POS continues working without internet.
- **POS and repair job management**: cart, services and parts, discounts, checkout, payments, job status.
- **Inventory, services, technicians, customers, pre-orders, cash and GCash drawers, defective items, backjobs**.
- **QR-based live job status tracking** through a public, tokenized `/track/:token` page.
- **Near-real-time status updates** from the shop to the customer page.
- **Role-based access** for admin and staff.
- **Reports and analytics** on sales, profit, payment mix, and technician performance.
- **Optional cloud synchronization** with Supabase for multi-device use.

### Delimited / not included

| Delimited item | Reason |
|---|---|
| **GPS or device-location tracking** | "Live tracking" means **repair status**, not physical location |
| **Native Android/iOS app** | The system is a web-based PWA |
| **Multi-branch consolidation** | The study covers a single shop deployment |
| **Payment gateway integration** | Payments are recorded, not processed online |
| **Two-way chat** | The tracking page is informational, not a messaging platform |
| **Direct thermal-printer SDK** | Printing uses the browser's print function |
| **SMS and email push notifications** | Declared as **future enhancement**, not part of the current scope |
| **Customer account creation** | Customers open tracking through a tokenized link; no login required |

---

## 6. Significance of the Study

**To the customers.** They gain transparency and convenience. Instead of calling or returning to the shop, they scan the QR code and immediately see whether the device is received, being diagnosed, waiting for parts, in repair, under quality check, ready for pickup, or completed.

**To the technicians.** They regain uninterrupted working time. The system answers the repetitive *"Ayos na ba?"* question for them, so they can focus on actual repairs instead of entertaining status inquiries.

**To the shop owners and staff.** They get a more organized workflow, fewer walk-in interruptions, a consistent status record, and a more professional customer experience that can build trust and repeat business.

**To the community and local economy.** Small repair businesses often cannot afford enterprise systems. FixMo PH provides a low-cost, offline-capable, easy-to-deploy solution designed for their actual conditions.

**To future researchers.** The study provides a reference model for combining offline-first architecture, QR-based public tracking, and near-real-time synchronization in a small-business context.

**To IT students.** It demonstrates a practical integration of PWA, IndexedDB, optional cloud sync, access control, and privacy-aware public data exposure.

---

## 7. Conceptual Framework

The study follows the **Input–Process–Output (IPO)** model.

```
INPUT
├─ Customer and device details
├─ Repair job details and status updates
├─ Sales, inventory, and payment records
└─ Shop settings and user accounts

PROCESS
├─ Local-first recording in IndexedDB
├─ Job status lifecycle management
├─ QR code and tracking token generation
├─ Near-real-time mirroring to the public tracking page
└─ Optional cloud synchronization

OUTPUT
├─ Customer scans QR → sees live repair status
├─ Fewer status inquiries and walk-ins
├─ More uninterrupted technician time
└─ Organized records and reports
```

**Core feedback loop:** every status update made by the technician is reflected on the customer's tracking page, which reduces the need for the customer to ask.

---

## 8. System Overview

| Module | Purpose |
|---|---|
| **Point of Sale** | Cart, services and parts, discounts, checkout, receipt printing, stock deduction |
| **Transactions / Job Orders** | Job lifecycle, payments, partial balances, repair status |
| **QR Live Tracking** | **Core feature** — customer-facing status page per job |
| **Inventory** | Products, stock levels, reorder points, low-stock alerts |
| **Labor Services** | Service catalog and pricing |
| **Technicians** | Assignment and repair workload |
| **Customers** | Repair history and outstanding balances |
| **Pre-Orders** | Deposits and outstanding balances |
| **Cash / GCash Drawers** | Deposit and withdrawal tracking with running balance |
| **Defective Items** | Damaged or returned stock logging |
| **Backjobs** | Warranty and return-repair tracking |
| **Reports** | Sales, profit, payment mix, technician performance |
| **Activity Log** | Audit trail of key actions |
| **Backup & Restore** | JSON export and import |
| **Users & Roles** | Admin and staff access control |

The POS and management modules exist to make the tracking feature **trustworthy**: the status the customer sees is backed by an actual recorded job, not a manual guess.

---

## 9. The Highlight Feature — QR-Based Live Job Status Tracking

### 9.1 How the customer uses it

1. The customer leaves the device and receives a **printed job slip or receipt**.
2. The slip contains a **QR code** linked to that specific job.
3. The customer scans the QR code with any phone camera.
4. A **public tracking page** opens — no account, no app installation, no login.
5. The page shows the **job reference, device, current status, progress timeline, and pickup readiness**.
6. When the status changes, the customer can simply refresh or reopen the page to see the update.

### 9.2 How the shop updates it

1. Staff create the repair job in the POS.
2. The system generates a **unique, unguessable tracking token** for that job.
3. The QR code on the printed slip encodes the public tracking URL.
4. As the technician progresses, staff update the repair status.
5. The update is mirrored to the public tracking page.
6. The customer sees the new status.

### 9.3 Repair status lifecycle

| Stage | Customer-facing label | Meaning |
|---|---|---|
| 1 | **Received** | Device checked in at the shop |
| 2 | **Diagnosing** | The issue is being inspected |
| 3 | **Waiting for parts** | Needed components are being sourced |
| 4 | **In repair** | A technician is working on the device |
| 5 | **Quality check** | Final testing before release |
| 6 | **Ready for pickup** | The device can be claimed |
| 7 | **Completed** | Job finished |

A progress bar and a status timeline make the current stage immediately understandable, even to a non-technical customer.

### 9.4 What the customer sees vs. what stays private

| Customer sees | Stays internal |
|---|---|
| Job number | Customer phone number and email |
| Device brand and model | Device passcode or PIN |
| Current repair status | Serial numbers |
| Status history and timeline | Internal technician notes |
| First name | Prices, payments, and balances |
| Pickup readiness | Cost and profit data |
| Shop contact details (optional) | Other customers' records |

The public tracking record is intentionally limited to **customer-safe fields**. The customer-facing page does not expose internal notes, financial data, or device credentials.

### 9.5 Before and after

| Situation | Before | With FixMo PH |
|---|---|---|
| Customer wants an update | Calls, texts, or returns to the shop | Scans the QR code |
| Technician's time | Interrupted repeatedly | Protected for actual repair |
| Status accuracy | Verbal and easy to forget | Recorded and visible |
| Customer confidence | Uncertain | Transparent timeline |
| After-hours questions | Wait for the shop to open | Check the page anytime |

---

## 10. Technical Architecture

| Layer | Technology |
|---|---|
| **Frontend** | React, TypeScript, Vite |
| **UI** | Tailwind CSS, shadcn/ui, Radix primitives |
| **Routing** | Wouter |
| **Local database** | IndexedDB via Dexie |
| **Async data** | TanStack Query |
| **Charts** | Recharts |
| **Offline capability** | PWA with service worker (Workbox) |
| **Optional cloud sync** | Supabase (PostgreSQL, Realtime, Row Level Security) |
| **Authentication** | Local bcrypt-hashed accounts with role-based access |
| **Printing** | Browser print with QR code generation |

**Offline-first behavior**

- All operational data is written to **IndexedDB first**.
- The POS keeps working when the internet is unavailable.
- Changes are queued and synced when connectivity returns.
- The shop side remains fully usable offline.
- The **customer tracking page requires internet**, because the customer opens it remotely.

**Near-real-time tracking**

- The shop publishes status updates to a **token-scoped realtime channel**.
- The customer page listens for the change signal and re-fetches the latest record.
- The page also refreshes when the customer returns to the tab.
- This avoids trusting broadcast payloads directly; the page always reads the stored record.

---

## 11. Security and Data Privacy

The tracking feature is designed so that a shared or guessed link does not expose shop data.

| Safeguard | Implementation |
|---|---|
| **Unguessable token** | A random, URL-safe token is generated per job |
| **Token-scoped access** | The public client can only read the row matching the exact token |
| **No public listing** | There is no endpoint that enumerates all jobs |
| **Customer-safe mirror** | Only status-related fields are mirrored publicly |
| **No credentials exposed** | Passcodes, serials, notes, and prices are excluded |
| **Role-based access** | Admin and staff permissions are enforced inside the system |
| **Audit trail** | Key actions are recorded in the activity log |

**Data Privacy Act of 2012 (RA 10173).** The system follows data-minimization: it collects only what is needed, exposes only customer-safe information on the public page, and does not publish contact details or financial records. Customers access tracking through their own tokenized link and do not create accounts.

---

## 12. Future Enhancements

These are intentionally declared as future work so the current study stays focused:

1. **SMS notifications** — send key status updates such as "Ready for pickup" through a Philippine SMS gateway. SMS is the strongest fallback because it needs only cellular signal, not mobile data.
2. **Email notifications** — send status updates to customers who prefer email.
3. **Notification preferences and consent** — allow customers to opt in or out.
4. **Queue and retry for notifications** — if the shop is offline, queue alerts and send them when connectivity returns.
5. **Secure serverless sender** — route SMS and email through a serverless function so API keys are never exposed in the browser.
6. **Multi-branch support** — consolidate records across branches.
7. **Payment gateway integration** — accept online payments.
8. **Advanced analytics** — forecasting, technician productivity trends, and customer retention.

Mentioning these shows the panel that the researchers understand the next steps without weakening the current scope.

---

## 13. Evaluation Plan

| Item | Plan |
|---|---|
| **Respondents** | IT experts and target end-users (shop owners, technicians, customers) |
| **Instrument** | ISO/IEC 25010-based questionnaire |
| **Scale** | 5-point Likert scale |
| **Criteria** | Functional suitability, reliability, usability, performance efficiency, security, maintainability, portability |
| **Treatment** | Weighted mean with interpretation scale |
| **Effectiveness measures** | Pre- and post-implementation count of status inquiries and status-check walk-ins; user testing results |

**Suggested interpretation scale**

| Weighted mean | Interpretation |
|---|---|
| 4.21 – 5.00 | Excellent / Highly Acceptable |
| 3.41 – 4.20 | Very Good / Acceptable |
| 2.61 – 3.40 | Good / Moderately Acceptable |
| 1.81 – 2.60 | Fair / Slightly Acceptable |
| 1.00 – 1.80 | Poor / Not Acceptable |

---

## 14. Definition of Terms

| Term | Definition |
|---|---|
| **Offline-first** | The system stores and processes data locally first, then syncs when internet is available |
| **PWA** | Progressive Web App; a web application that can be installed and can work offline |
| **IndexedDB** | A browser database used for local storage |
| **QR code** | A scannable code that opens the customer tracking page |
| **Tracking token** | A random, unguessable identifier that gives access to one job's public status |
| **Job order** | A recorded repair transaction for a customer's device |
| **Repair status** | The current stage of the repair process |
| **Near-real-time** | Updates appear within seconds of a status change, without a full page reload |
| **Supabase** | An optional cloud backend used for synchronization and realtime updates |
| **Row Level Security (RLS)** | Database rules that restrict which rows a client can read or write |

---

## 15. Expected Outcomes and Success Indicators

| Indicator | How it will be shown |
|---|---|
| **Fewer repetitive status inquiries** | Pre- and post-implementation survey and inquiry count |
| **Fewer status-check walk-ins** | Walk-in count before and after implementation |
| **Faster status checking** | Customer sees the status immediately after scanning |
| **Accurate status display** | Staff updates are reflected on the tracking page |
| **Customer acceptance** | Usability and satisfaction scores |
| **Technician acceptance** | Perceived reduction in interruptions |
| **System quality** | ISO/IEC 25010 evaluation results |

---

## 16. Anticipated Panel Questions and Suggested Answers

**"Bakit QR tracking ang highlight at hindi ang POS?"**
> Because the POS is the backbone, but the tracking is the direct solution to the daily interruption technicians face. The system does not just record the job — it gives the customer visibility, so the technician can keep working.

**"Paano kung walang internet ang customer?"**
> The QR page requires internet because the customer opens it remotely. This is why SMS and email are declared as future enhancements. SMS is the strongest fallback because it needs only cellular signal, not mobile data.

**"Paano kung ma-copy o ma-guess ang QR link?"**
> Each job uses a random, unguessable token. The public client can only read the row matching that exact token, and there is no endpoint that lists jobs. Only customer-safe fields are exposed.

**"Paano mo masasabing nabawasan ang tanong ng customer?"**
> Through pre- and post-implementation measurement: inquiry counts, walk-in counts, staff surveys, and user testing results.

**"Paano kung offline ang shop?"**
> The shop side continues working because all data is stored locally first. Status updates are queued and mirrored when the connection returns. The customer page updates once the shop is back online.

**"Bakit isa lang ang objective?"**
> Because the study has one central problem and one central innovation. A single, focused objective is easier to measure and defend. The POS modules support the tracking feature rather than compete with it.

**"Hindi ba pwedeng Facebook Messenger na lang o text?"**
> Those are manual and still require the technician to reply. They also interrupt work. FixMo PH gives the customer a self-service answer without consuming staff time.

**"Ano ang difference sa ibang POS?"**
> Most POS systems are cloud-only or sales-only. FixMo PH is offline-first and centered on repair-shop workflow, with a customer-facing live status page linked to the printed job slip.

---

## 17. Suggested Defense Presentation Flow (5–7 minutes)

1. **Hook (30s)** — "Every technician knows this line: *'Sir, ayos na ba ang phone ko?'*"
2. **Problem (60s)** — repetitive calls, walk-ins, lost repair time.
3. **Gap (45s)** — paper slips, manual messaging, cloud-only POS.
4. **Solution (60s)** — FixMo PH and the QR live tracking page.
5. **Demo (90s)** — scan the QR, show the status timeline, update the status, show the change.
6. **Objective (30s)** — state the single objective verbatim.
7. **Scope and future work (45s)** — what is included and what is declared as future.
8. **Evaluation (30s)** — ISO/IEC 25010, respondents, success indicators.
9. **Close (20s)** — "The customer stops asking. The technician keeps working."

---

## 18. Closing Statement

> FixMo PH does not just digitize a repair shop. It gives the customer a clear answer and gives the technician back their time. With one scan of a QR code, the customer sees the real status of their device — and the technician no longer has to stop working to say *"hindi pa, bumalik ka na lang."*

---

## 19. Placeholders to Fill Before Printing

- School name, program, adviser, proponents, date
- School-required formatting (font, margins, page size)
- Exact number of respondents and evaluation scale required by your department
- Whether your panel requires a Filipino abstract
- Whether the panel requires a Statement of the Problem in question form

---

## Appendix — Copy-Paste Prompt for Claude AI

> Copy the prompt below together with this document when asking Claude AI to polish it.

```
You are an academic editor helping polish a capstone title defense document
for a Philippine college. The document is written in English with occasional
Filipino phrases used as authentic examples.

Please:
1. Fix grammar, awkward phrasing, and inconsistent terminology.
2. Keep the meaning and all technical claims exactly the same. Do not invent
   features, statistics, respondents, or results.
3. Preserve the single general objective. Do not split it into multiple
   objectives.
4. Keep the structure (sections 1-19) intact unless a small reordering clearly
   improves flow.
5. Make the tone formal, confident, and panel-ready, but still natural.
6. Do not remove the "future enhancement" framing for SMS and email.
7. Return the full polished document in Markdown.

Important context:
- The system is offline-first (IndexedDB) with optional Supabase sync.
- The QR tracking page shows only customer-safe fields.
- "Live tracking" means repair status, not GPS location.
```
