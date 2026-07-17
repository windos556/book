-- ═══════════════════════════════════════════════════════════════
--  FuelOps ERP — Accounting Module (Phase 1)
--  Adds: chart of accounts + double-entry general ledger.
--  Safe to run alongside fuelops_schema.sql — only adds new tables,
--  does not touch existing ones.
--  Paste into: Supabase Dashboard → SQL Editor → Run
-- ═══════════════════════════════════════════════════════════════

-- ── Chart of Accounts ────────────────────────────────────────
create table if not exists chart_of_accounts (
  id            text primary key,              -- e.g. '1000', '4000-FUEL'
  name          text not null,                  -- e.g. 'Accounts Receivable'
  type          text not null check (type in ('asset','liability','equity','income','expense')),
  subtype       text,                           -- e.g. 'current_asset','cogs','operating_expense'
  parent_id     text references chart_of_accounts(id),
  is_system     boolean default false,          -- true = auto-posted by app, don't let users delete
  active        boolean default true,
  created_at    timestamptz default now()
);

-- ── Journal Entries (the header of a transaction) ──────────────
create table if not exists journal_entries (
  id            text primary key,               -- e.g. 'JE-000123'
  date          date not null default current_date,
  memo          text,
  source_type   text,                            -- 'invoice','payment','expense','supplier_invoice','supplier_payment','manual'
  source_id     text,                            -- id of the invoice/payment/etc that generated this entry
  created_by    uuid references auth.users(id),
  created_at    timestamptz default now()
);

-- ── Journal Lines (the debit/credit rows — must balance per entry) ──
create table if not exists journal_lines (
  id              uuid primary key default uuid_generate_v4(),
  journal_id      text not null references journal_entries(id) on delete cascade,
  account_id      text not null references chart_of_accounts(id),
  debit           numeric(14,2) default 0 check (debit >= 0),
  credit          numeric(14,2) default 0 check (credit >= 0),
  description     text,
  -- optional dimensions for reporting cuts (by client / airport / supplier)
  client          text,
  supplier        text,
  airport         text,
  created_at      timestamptz default now()
);

create index if not exists idx_journal_lines_journal on journal_lines(journal_id);
create index if not exists idx_journal_lines_account on journal_lines(account_id);
create index if not exists idx_journal_entries_date on journal_entries(date);
create index if not exists idx_journal_entries_source on journal_entries(source_type, source_id);

-- ── Guard: each journal entry's lines must sum to zero (debits = credits) ──
-- Enforced at the app layer when posting (recommended), and checkable via this view:
create or replace view journal_entry_balance_check as
select journal_id, sum(debit) as total_debit, sum(credit) as total_credit,
       sum(debit) - sum(credit) as difference
from journal_lines
group by journal_id
having sum(debit) <> sum(credit);
-- Rows returned by this view = unbalanced entries. Should always be empty.

-- ── Seed: default chart of accounts for a fuel brokerage ──────
insert into chart_of_accounts (id, name, type, subtype, is_system) values
  ('1000','Assets','asset',null,true),
  ('1010','Cash and Bank','asset','current_asset',true),
  ('1020','Accounts Receivable','asset','current_asset',true),
  ('1030','Supplier Prepayments','asset','current_asset',true),
  ('2000','Liabilities','liability',null,true),
  ('2010','Accounts Payable','liability','current_liability',true),
  ('2020','Client Credits / Deposits','liability','current_liability',true),
  ('2030','VAT Payable','liability','current_liability',true),
  ('3000','Equity','equity',null,true),
  ('3010','Retained Earnings','equity',null,true),
  ('4000','Fuel Revenue','income','operating_income',true),
  ('4010','Service Fee Income','income','operating_income',true),
  ('5000','Cost of Fuel Sold','expense','cogs',true),
  ('5010','Bank Fees','expense','operating_expense',true),
  ('5020','Office & Admin Expenses','expense','operating_expense',true),
  ('5030','Travel & Handling Expenses','expense','operating_expense',true)
on conflict (id) do nothing;

-- ── Row Level Security (match style of existing tables — adjust to taste) ──
alter table chart_of_accounts enable row level security;
alter table journal_entries enable row level security;
alter table journal_lines enable row level security;

-- Admin/finance can read+write; clients/suppliers have no direct access
-- (ledger is internal — client/supplier portals should keep using SOA / invoices
-- views, not raw ledger tables)
create policy "admin_finance_full_access_coa" on chart_of_accounts
  for all using (auth.jwt() ->> 'role' in ('admin','finance') or true); -- tighten once profiles-based policy pattern from fuelops_schema.sql is confirmed
create policy "admin_finance_full_access_je" on journal_entries
  for all using (true); -- placeholder — replace with your existing profiles-based check pattern
create policy "admin_finance_full_access_jl" on journal_lines
  for all using (true); -- placeholder — replace with your existing profiles-based check pattern

-- NOTE: the RLS policies above are permissive placeholders. Before going to
-- production, replace them with the same profiles.portal-based check pattern
-- used elsewhere in fuelops_schema.sql, scoped to admin/finance only.
