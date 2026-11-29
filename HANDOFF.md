# Handoff — QSA Industries ERP (local MySQL build)

## Status
Migrated from Supabase/PostgreSQL to XAMPP/MySQL. App runs locally, login works, build passes.
All data is local MySQL. No Supabase references remain in the codebase.

## How to run

### Prerequisites
- XAMPP installed at `C:\xampp` (MariaDB + Apache + phpMyAdmin).
- Node.js v26+.
- Project at `D:\PROJECTS+\QSAINDUSTRIES\QSAINDUSTRIES`.

### Start services
```powershell
Start-Process -FilePath "C:\xampp\mysql\bin\mysqld.exe" -ArgumentList "--defaults-file=C:\xampp\mysql\bin\my.ini" -WindowStyle Hidden
Start-Process -FilePath "C:\xampp\apache\bin\httpd.exe" -WindowStyle Hidden
```

### Start app
```powershell
cd D:\PROJECTS+\QSAINDUSTRIES\QSAINDUSTRIES\web
npm install   # if node_modules missing
npm run dev
```
App: http://localhost:3000 (login: http://localhost:3000/login)
phpMyAdmin: http://localhost/phpmyadmin

## Credentials
- App login password (all demo accounts): `Qsa@Demo2026`
- Demo accounts: admin@qsa-demo.in, finance@qsa-demo.in, logistics@qsa-demo.in, qc@qsa-demo.in,
  dealer@qsa-demo.in, operations.production@qsa-demo.in, operations.inventory@qsa-demo.in,
  nadia.kapoor@qsa-demo.in, meera.nair@qsa-demo.in, ravi.menon@qsa-demo.in, plus 19 added staff.
- MySQL: host localhost:3306, database `qsa_erp`, user `qsa_user` / `Qsa@Demo2026` (root has no password).

## Architecture (local mode)
- `web/src/lib/db.ts` — mysql2 pool (env MYSQL_*/DB_*). `dateStrings: true`. connectionLimit 5.
- `web/src/lib/auth.ts` — cookie session (`qsa_session`, HMAC-signed), `getProfile()` reads `users` table.
- `web/src/app/api/auth/login|logout` — bcrypt verify + cookie set/clear; rate-limited (5 attempts/15 min per IP).
- `web/src/lib/supabase/server.ts` & `client.ts` — shims returning chainable builders resolving to `{data:[], error:null}`.
- `web/src/proxy.ts` — CSRF Origin check + global rate limit (500 req/min/IP).
- Each module has dedicated routes under `web/src/app/api/...`.

## Database
- MySQL database `qsa_erp` with 145+ tables: core + extended modules (HR, CRM, finance, procurement, logistics, production, quality, inventory, platform).
- `users.password_hash` holds bcrypt hashes (cost 10, password `Qsa@Demo2026`).
- `users.reports_to_id`, `designation_id`, `sort_order` columns present.
- `invoices.order_id` nullable (for manual invoices).
- `stock_levels`/`stock_movements` have `warehouse_id`.
- `production_batches` has lot_number, supplier_name, receipt_date, po_line_id, warehouse_id.

## Key pages
- Login: http://localhost:3000/login (portals: internal / sales / dealer)
- Internal home: http://localhost:3000/internal
- Purchasing (PO with line items): http://localhost:3000/internal/purchasing
- Printable PO document: http://localhost:3000/internal/purchasing/[id] (QSA header + line items + Print/PDF)
- Modules hub: http://localhost:3000/internal/modules
- Search: http://localhost:3000/search

## Recent fixes
- Reverted from Supabase/Postgres to MySQL (XAMPP) build.
- Reset demo user password hashes to bcrypt cost-10 hash for `Qsa@Demo2026`.
- Upgraded Next.js 16.4.1 → 16.4.6 (security patch); set `experimental.agentUpgrade: "security"`.
- Fixed runtime TypeError "Cannot read properties of null (reading 'reset')" in
  `quick-create-form.tsx`, `ticket-create-form.tsx`, `employee-onboarding-form.tsx`
  by capturing the form element before the await.
- Removed stale Supabase credentials from root `.env`.

## Build
- `npm run build` passes ("✓ Compiled successfully").
- `npm run typecheck` available.
- MySQL must be running before `npm run dev`.

## Remaining gaps
- Some Postgres view/RPC reads still use the Supabase shim and return empty lists
  (non-crashing): sales daily split, regional reporting views, onboarding board,
  credit exposure full, delivery board view, sales rep coverage, sales rep dealers.
- Postgres SECURITY DEFINER functions were simplified in API routes; re-add
  validations for production parity.

## Notes
- `web/.env.local` holds MYSQL_*/DB_* vars and (optional) Vercel OIDC token.
- If "Too many connections": MySQL max_connections raised to 500; pool connectionLimit 5.
- If dev server shows "Objects are not valid as a React child (Date)", ensure
  `dateStrings: true` in db.ts.
- If MySQL user `qsa_user` access is denied, recreate via `mysql -u root < user2.sql`.