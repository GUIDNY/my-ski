-- Business expenses saved from Idan's Telegram bot ("הוצאה").
-- Reached only through service-role API routes: RLS on, no policies.
create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  expense_date date,
  supplier text,
  amount numeric(12,2) not null,
  currency text not null default 'EUR',
  category text not null,
  reason text,
  apartment text,
  doc_number text,
  file_path text,
  morning_id text,
  source text not null default 'telegram'
);
alter table expenses enable row level security;
create index if not exists expenses_date_idx on expenses (expense_date desc);
