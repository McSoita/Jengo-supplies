create table if not exists public.payment_attempts (
  checkout_request_id text primary key,
  order_id uuid references public.orders(id) on delete set null,
  order_ref text,
  provider text not null default 'daraja',
  amount numeric(12,2) not null default 0,
  phone text,
  merchant_request_id text,
  status text not null default 'pending',
  result_code text,
  result_desc text,
  mpesa_receipt_number text,
  transaction_date text,
  callback_received_at timestamptz,
  initiated_at timestamptz,
  warning text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.payment_attempts
  add column if not exists order_id uuid references public.orders(id) on delete set null,
  add column if not exists order_ref text,
  add column if not exists provider text not null default 'daraja',
  add column if not exists amount numeric(12,2) not null default 0,
  add column if not exists phone text,
  add column if not exists merchant_request_id text,
  add column if not exists status text not null default 'pending',
  add column if not exists result_code text,
  add column if not exists result_desc text,
  add column if not exists mpesa_receipt_number text,
  add column if not exists transaction_date text,
  add column if not exists callback_received_at timestamptz,
  add column if not exists initiated_at timestamptz,
  add column if not exists warning text,
  add column if not exists created_at timestamptz not null default timezone('utc', now()),
  add column if not exists updated_at timestamptz not null default timezone('utc', now());

create index if not exists payment_attempts_order_id_idx on public.payment_attempts (order_id);
create index if not exists payment_attempts_status_idx on public.payment_attempts (status);
create index if not exists payment_attempts_initiated_at_idx on public.payment_attempts (initiated_at desc);

drop trigger if exists payment_attempts_set_updated_at on public.payment_attempts;
create trigger payment_attempts_set_updated_at
before update on public.payment_attempts
for each row
execute function public.set_updated_at();

alter table public.payment_attempts enable row level security;

drop policy if exists payment_attempts_admin_manage on public.payment_attempts;
create policy payment_attempts_admin_manage
on public.payment_attempts
for all
using (public.is_admin_user())
with check (public.is_admin_user());
