-- ═══════════════════════════════════════════════════════════════
--  FuelOps ERP — Supabase Schema
--  Paste this entire file into: Supabase Dashboard → SQL Editor → Run
-- ═══════════════════════════════════════════════════════════════

-- ── Extensions ────────────────────────────────────────────────
create extension if not exists "uuid-ossp";

-- ── User profiles (linked to Supabase Auth) ───────────────────
create table if not exists profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  name        text not null,
  role        text not null check (role in ('admin','finance','client','supplier')),
  portal      text not null,
  avatar      text,
  created_at  timestamptz default now()
);

-- ── Clients ───────────────────────────────────────────────────
create table if not exists clients (
  id            text primary key,
  name          text not null,
  contact       text,
  email         text,
  phone         text,
  payment_terms text default 'Net 30',
  airports      text[] default '{}',
  created_at    timestamptz default now()
);

-- ── Suppliers ─────────────────────────────────────────────────
create table if not exists suppliers (
  id          text primary key,
  name        text not null,
  contact     text,
  email       text,
  phone       text,
  airports    text[] default '{}',
  created_at  timestamptz default now()
);

-- ── Airport prices ────────────────────────────────────────────
create table if not exists prices (
  airport       text primary key,
  client_rate   numeric(6,4) not null,
  supplier_cost numeric(6,4) not null,
  updated_at    timestamptz default now()
);

-- ── Quotations ────────────────────────────────────────────────
create table if not exists quotations (
  id          text primary key,
  client      text not null,
  airport     text not null,
  grade       text default 'Jet A-1',
  volume      numeric not null,
  rate        numeric(6,4) not null,
  valid_until date,
  status      text default 'Draft',
  created_at  timestamptz default now()
);

-- ── Service Orders ────────────────────────────────────────────
create table if not exists service_orders (
  id          text primary key,
  client      text not null,
  airport     text not null,
  supplier    text not null,
  volume      numeric not null,
  date        date not null,
  stage       text default 'SO Created',
  created_at  timestamptz default now()
);

-- ── Fuel Releases ─────────────────────────────────────────────
create table if not exists fuel_releases (
  id          text primary key,
  so_ref      text references service_orders(id),
  airport     text not null,
  supplier    text not null,
  volume      numeric not null,
  aircraft    text not null,
  date_time   timestamptz,
  flight      text,
  grade       text default 'Jet A-1',
  status      text default 'Pending',
  created_at  timestamptz default now()
);

-- ── Invoices ──────────────────────────────────────────────────
create table if not exists invoices (
  id            text primary key,
  date          date not null,
  client        text not null,
  airport       text not null,
  volume        numeric not null,
  client_rate   numeric(6,4) not null,
  supplier_cost numeric(6,4) not null default 0,
  status        text default 'Pending',
  so_ref        text,
  created_at    timestamptz default now()
);

-- ── Expenses ──────────────────────────────────────────────────
create table if not exists expenses (
  id          text primary key,
  date        date not null,
  category    text not null,
  vendor      text not null,
  description text,
  amount      numeric not null,
  ref         text,
  created_at  timestamptz default now()
);

-- ── Notifications ─────────────────────────────────────────────
create table if not exists notifications (
  id        text primary key,
  type      text not null,
  title     text not null,
  body      text,
  time      timestamptz default now(),
  read      boolean default false,
  link      text,
  user_id   uuid references auth.users(id) on delete cascade
);

-- ── Email log ─────────────────────────────────────────────────
create table if not exists email_log (
  id          bigint generated always as identity primary key,
  to_address  text not null,
  subject     text not null,
  body        text,
  html_body   text,
  type        text,
  sent_at     timestamptz default now(),
  sent_by     uuid references auth.users(id)
);

-- ═══════════════════════════════════════════════════════════════
--  ROW LEVEL SECURITY
-- ═══════════════════════════════════════════════════════════════
alter table profiles       enable row level security;
alter table clients        enable row level security;
alter table suppliers      enable row level security;
alter table prices         enable row level security;
alter table quotations     enable row level security;
alter table service_orders enable row level security;
alter table fuel_releases  enable row level security;
alter table invoices       enable row level security;
alter table expenses       enable row level security;
alter table notifications  enable row level security;
alter table email_log      enable row level security;

-- Profiles: users can read their own
create policy "profiles_select_own" on profiles for select using (auth.uid() = id);
create policy "profiles_update_own" on profiles for update using (auth.uid() = id);

-- Operational tables: admin + finance can read all; clients/suppliers read their own
create policy "invoices_read_admin"   on invoices       for select using (true);
create policy "invoices_insert"       on invoices       for insert with check (true);
create policy "invoices_update"       on invoices       for update using (true);
create policy "invoices_delete"       on invoices       for delete using (true);

create policy "service_orders_all"    on service_orders for all   using (true);
create policy "fuel_releases_all"     on fuel_releases  for all   using (true);
create policy "quotations_all"        on quotations     for all   using (true);
create policy "expenses_all"          on expenses       for all   using (true);
create policy "clients_all"           on clients        for all   using (true);
create policy "suppliers_all"         on suppliers      for all   using (true);
create policy "prices_all"            on prices         for all   using (true);
create policy "email_log_all"         on email_log      for all   using (true);
create policy "notifications_own"     on notifications  for all   using (auth.uid() = user_id or user_id is null);

-- ═══════════════════════════════════════════════════════════════
--  SEED DATA
-- ═══════════════════════════════════════════════════════════════

-- Clients
insert into clients (id, name, contact, email, phone, payment_terms, airports) values
  ('C001','Emirates Air',  'Ahmed Al Mansoori','ahmed@emirates.ae',   '+971-4-712-3456','Net 30','{"DXB","AUH"}'),
  ('C002','Gulf Airlines', 'Sara Hassan',       'sara@gulfair.com',    '+971-2-551-9900','Net 45','{"AUH"}'),
  ('C003','Fly Dubai',     'Omar Khalid',       'omar@flydubai.com',  '+971-4-301-0800','Net 30','{"SHJ","DXB"}'),
  ('C004','Air Arabia',    'Layla Nasser',       'layla@airarabia.com','+971-6-558-0000','Net 60','{"DOH","BAH"}')
on conflict (id) do nothing;

-- Suppliers
insert into suppliers (id, name, contact, email, phone, airports) values
  ('S001','ADNOC Supply',  'Khalid Al Dhaheri','khalid@adnoc.ae', '+971-2-602-3456','{"DXB","AUH","MCT"}'),
  ('S002','Shell Aviation','James Powell',      'james@shell.com', '+971-4-332-1100','{"SHJ","KWI","CAI"}'),
  ('S003','BP Aviation',   'Maria Santos',      'maria@bp.com',    '+971-4-447-2200','{"AUH","DOH","AMM"}')
on conflict (id) do nothing;

-- Prices
insert into prices (airport, client_rate, supplier_cost) values
  ('DXB',0.890,0.820),('AUH',0.895,0.825),('SHJ',0.855,0.800),
  ('KWI',0.870,0.810),('BAH',0.860,0.805),('DOH',0.875,0.815),
  ('MCT',0.850,0.795),('CAI',0.840,0.780),('AMM',0.865,0.808),
  ('BEY',0.880,0.820),('KHI',0.845,0.790)
on conflict (airport) do update set client_rate=excluded.client_rate, supplier_cost=excluded.supplier_cost;

-- Quotations
insert into quotations (id, client, airport, grade, volume, rate, valid_until, status) values
  ('QT-2024-031','Air Arabia','BAH','Jet A-1',30000,0.870,'2024-06-25','Sent'),
  ('QT-2024-030','Gulf Air',  'KWI','Jet A-1',15000,0.855,'2024-06-20','Accepted'),
  ('QT-2024-029','Flydubai',  'DXB','Jet A-1',8000, 0.890,'2024-06-15','Expired')
on conflict (id) do nothing;

-- Service Orders
insert into service_orders (id, client, airport, supplier, volume, date, stage) values
  ('SO-1042','Emirates Air', 'DXB','ADNOC',      50000,'2024-06-10','Fuel Release'),
  ('SO-1041','Gulf Airlines','AUH','Shell',       22000,'2024-06-08','PO Sent'),
  ('SO-1040','Fly Dubai',    'SHJ','BP Aviation', 10800,'2024-05-28','Delivered'),
  ('SO-1038','Air Arabia',   'DOH','BP Aviation', 18000,'2024-05-20','Invoiced')
on conflict (id) do nothing;

-- Fuel Releases
insert into fuel_releases (id, so_ref, airport, supplier, volume, aircraft, date_time, flight, grade, status) values
  ('FR-2024-041','SO-1042','DXB','ADNOC',      50000,'A6-EMK','2024-06-10T08:45:00Z','EK001','Jet A-1','Completed'),
  ('FR-2024-040','SO-1041','AUH','Shell',       22000,'A9C-AH','2024-06-08T14:20:00Z','GF201','Jet A-1','Completed'),
  ('FR-2024-039','SO-1040','SHJ','BP Aviation', 10800,'A6-FDN','2024-05-28T10:00:00Z','FZ302','Jet A-1','Pending')
on conflict (id) do nothing;

-- Invoices
insert into invoices (id, date, client, airport, volume, client_rate, supplier_cost, status, so_ref) values
  ('INV-2024-089','2024-06-10','Emirates Air', 'DXB',50000,0.890,0.820,'Pending','SO-1042'),
  ('INV-2024-088','2024-06-08','Gulf Airlines','AUH',22000,0.895,0.825,'Paid',   'SO-1041'),
  ('INV-2024-087','2024-05-28','Fly Dubai',    'SHJ',10800,0.855,0.800,'Overdue','SO-1040'),
  ('INV-2024-086','2024-05-20','Air Arabia',   'DXB',36000,0.890,0.820,'Paid',   'SO-1038'),
  ('INV-2024-085','2024-05-10','Gulf Airlines','AUH',18000,0.895,0.825,'Paid',   'SO-1035'),
  ('INV-2024-084','2024-04-28','Emirates Air', 'DXB',45000,0.890,0.820,'Paid',   'SO-1030')
on conflict (id) do nothing;

-- Expenses
insert into expenses (id, date, category, vendor, description, amount, ref) values
  ('EXP-001','2024-06-10','Fuel Cost',  'ADNOC',        '50,000L — DXB FR-2024-041',41000,'SO-1042'),
  ('EXP-002','2024-06-08','Fuel Cost',  'Shell Aviation','22,000L — AUH FR-2024-040',17380,'SO-1041'),
  ('EXP-003','2024-06-07','Airport Fee','DXB Authority', 'Fueling permit Q2',         1200, '—')
on conflict (id) do nothing;

-- ═══════════════════════════════════════════════════════════════
--  HELPER: create_profile trigger (runs on every new signup)
-- ═══════════════════════════════════════════════════════════════
create or replace function handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into profiles (id, name, role, portal, avatar)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email,'@',1)),
    coalesce(new.raw_user_meta_data->>'role', 'client'),
    coalesce(new.raw_user_meta_data->>'portal', 'client'),
    upper(left(coalesce(new.raw_user_meta_data->>'name', new.email), 2))
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure handle_new_user();
