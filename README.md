# Traack Finance

**Traack Finance** is a production-quality, role-based shared investment pool & portfolio ledger rebuilt from Thunai using **React, TypeScript, Tailwind CSS v4, Recharts, Lucide Icons, jsPDF, Vite PWA, and Firebase**.

## Features

- **Role-Based Auth & Multi-Identifier Sign-In** — Login via email, Login ID, or registered mobile number; initial admin bootstrap; member email invite activation; non-disruptive admin credential provisioning (secondary Firebase Auth app); password reset emails & change password.
- **Executive Dashboard** — Hero KPI summary (pool value, NAV/unit, total P&L, overall return %, contributions, cash balance), active member/investment counters, live NIFTY 50 & SENSEX tracker (never fabricates live prices), allocation donut (Category / Sector / Asset), monthly capital flow chart, member ownership bars, individual brokerage summary, and recent transactions.
- **Member Management & Ownership** — Add/edit/remove members, Login ID & temporary PIN share card, contribution recording (payment method, reference, duplicate guard), withdrawal processing & member withdrawal request queue, and dynamic ownership percentages rounded with the largest-remainder method to sum to **exactly 100.00%**.
- **Investment Ledger, Trades & Transfers** — BUY/SELL/Expense orders across `Stock`, `ETF`, `Gold`, `Silver`, and `Other` categories, Indian stock/ETF autocomplete, equal or custom member splits, paise-exact brokerage splitting, manual price update badges, member-to-member transfers (current market or discounted price) with confirmation modal, search/filter/sort ledger, brokerage summary, and daily percentage distribution matrix.
- **P&L Analytics & Calculators** — Interactive monthly P&L calendar heatmap, closed trade journal with 3-click delete guard, ₹1,25,000 annual LTCG exemption tracker, asset-wise performance chart, and SIP / Step-Up SIP / Lumpsum / Compound Interest calculators.
- **Statements, Notifications, Audit & Backups** — 2-page PDF statements (Weekly/Monthly/Custom, Pool/Member/Transactions/Contributions/P&L, Stocks-only toggle), CSV export, Print & Web Share; in-app notifications & admin announcements + FCM push service worker; immutable admin audit log; cloud snapshots, JSON export, and **Thunai v1 JSON backup import**.
- **PWA & Themes** — Installable Progressive Web App with offline caching, responsive desktop sidebar & mobile bottom navigation, and Light / Dark / System themes.

## Getting Started

1. **Install dependencies**
   ```bash
   npm install
   ```
2. **Configure Firebase (optional for Local Mode, required for Cloud Sync)**
   Copy `.env.example` to `.env.local` and fill in your Firebase project values:
   ```bash
   cp .env.example .env.local
   ```
   > When `.env.local` is not configured, Traack Finance runs honestly in **Local Mode** using browser `localStorage` with zero fabricated cloud data.
3. **Run development server**
   ```bash
   npm run dev
   ```
4. **Build for production**
   ```bash
   npm run build
   ```
5. **Deploy Firebase Hosting, Auth & Firestore Rules**
   ```bash
   npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes,hosting
   ```

## Migrating from Thunai

1. Export a JSON backup from Thunai.
2. Open **Traack Finance → Settings → Backups & Thunai Import** (or footer **Backups & Import**).
3. Click **Import JSON / Thunai Backup** and select your exported file.

## Scripts

- `npm run dev` — Start Vite dev server
- `npm run build` — Type-check (`tsc -b`) and build optimized production bundle
- `npm run lint` — Run Oxlint checks
- `npm run preview` — Preview production build locally
