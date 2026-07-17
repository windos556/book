# FuelOps → "Zoho Books"-grade Accounting: Roadmap

## Why this is a real project, not a feature add

FuelOps today tracks invoices, payments, and expenses as independent records with
status fields (`Paid`, `Overdue`, etc). That's an operations view. Real accounting
software works differently: **every transaction posts a balanced journal entry**
(debits = credits) against a **chart of accounts**, and every report (P&L, Balance
Sheet, Cash Flow, Aged Receivables) is just a query over that ledger. Get the ledger
right once, and every report becomes trustworthy and free. Skip it, and you'll be
hand-patching reports forever as edge cases pile up (partial payments, credit notes,
refunds, write-offs, multi-currency).

## Phase 1 — Foundation (do this first, nothing else works without it)
- `chart_of_accounts` table: Assets, Liabilities, Equity, Income, Expenses, with
  parent/child hierarchy (e.g. Assets → Current Assets → Accounts Receivable)
- `journal_entries` + `journal_lines` tables: every financial event = one journal
  entry with ≥2 balanced lines
- Seed a sensible default chart of accounts for a fuel brokerage (AR, AP, Cash/Bank,
  Client Credits, Supplier Prepayments, Fuel Revenue, Cost of Fuel Sold, Agent
  Margin/Commission Income, Bank Fees, etc.)
- Ledger posting engine (server-side function or app-layer service) that takes an
  invoice/payment/expense and generates the correct journal entry automatically —
  this is the piece that makes the rest of the app "just work" without your team
  manually doing bookkeeping

## Phase 2 — Auto-posting from existing modules
Wire your current flows to post journal entries instead of just updating a status
field:
- Invoice issued → Dr Accounts Receivable / Cr Fuel Revenue (+ Cr Tax Payable if VAT)
- Payment received → Dr Cash/Bank / Cr Accounts Receivable
- Supplier invoice → Dr Cost of Fuel Sold / Cr Accounts Payable
- Supplier payment → Dr Accounts Payable / Cr Cash/Bank
- Expense recorded → Dr relevant Expense account / Cr Cash/Bank or AP
This phase is mostly making your existing `Invoices`, `Payments`, `SupplierLedger`,
and `Expenses` components call a new `postJournalEntry()` helper at the point they
already write to Supabase — additive, not a rewrite of those screens.

## Phase 3 — Reports (this is the payoff)
- Trial Balance
- Profit & Loss (by date range, by client, by airport)
- Balance Sheet
- Cash Flow Statement
- Aged Receivables / Aged Payables (you're close to this already via `SOAPage` and
  `SupplierLedger` — this generalizes it)

## Phase 4 — Zoho-parity features
- Chart of Accounts management UI (add/edit accounts)
- Manual journal entries (for adjustments, write-offs, depreciation)
- Bank accounts + reconciliation screen (match GL cash transactions to a bank
  statement import)
- Credit notes / refunds
- Recurring invoices
- Tax (VAT) configuration and reporting

## Phase 5 — Visual redesign
Once the accounting core is real, restyle the shell (light Zoho-style sidebar,
consistent design tokens, breadcrumbs) — worth doing last so we're not re-skinning
screens that are about to change shape anyway (e.g. Expenses will grow a
"Category → Account" mapping field).

## Suggested order of attack
1. Phase 1 SQL (attached: `accounting_schema.sql`) — run in Supabase
2. Posting engine + wire into Invoices/Payments/Expenses/SupplierLedger
3. Reports pages
4. Chart of Accounts UI + manual journal entries
5. Bank reconciliation, credit notes, recurring invoices, tax
6. Visual redesign

This is a multi-week build even moving fast. I'd strongly suggest doing the actual
implementation in **Claude Code** against your repo — it can run the dev server,
verify each posting rule against real Supabase writes, and catch breakage before
it hits your live portals. I can keep producing specs/SQL/schema design here as we
go, and you (or Claude Code) can implement against them.
