alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.reviews enable row level security;
alter table public.settings enable row level security;

drop policy if exists profiles_select_self_or_admin on public.profiles;
create policy profiles_select_self_or_admin
on public.profiles
for select
to authenticated
using (id = auth.uid() or public.is_admin_user());

drop policy if exists profiles_insert_self_or_admin on public.profiles;
create policy profiles_insert_self_or_admin
on public.profiles
for insert
to authenticated
with check (id = auth.uid() or public.is_admin_user());

drop policy if exists profiles_update_self_or_admin on public.profiles;
create policy profiles_update_self_or_admin
on public.profiles
for update
to authenticated
using (id = auth.uid() or public.is_admin_user())
with check (id = auth.uid() or public.is_admin_user());

drop policy if exists profiles_delete_admin_only on public.profiles;
create policy profiles_delete_admin_only
on public.profiles
for delete
to authenticated
using (public.is_admin_user());

drop policy if exists categories_public_read on public.categories;
create policy categories_public_read
on public.categories
for select
to anon, authenticated
using (true);

drop policy if exists categories_admin_manage on public.categories;
create policy categories_admin_manage
on public.categories
for all
to authenticated
using (public.is_admin_user())
with check (public.is_admin_user());

drop policy if exists products_public_read_active on public.products;
create policy products_public_read_active
on public.products
for select
to anon, authenticated
using (status = 'active' or public.is_admin_user());

drop policy if exists products_admin_manage on public.products;
create policy products_admin_manage
on public.products
for all
to authenticated
using (public.is_admin_user())
with check (public.is_admin_user());

drop policy if exists orders_select_own_or_admin on public.orders;
create policy orders_select_own_or_admin
on public.orders
for select
to authenticated
using (user_id = auth.uid() or public.is_admin_user());

drop policy if exists orders_insert_own_or_admin on public.orders;
create policy orders_insert_own_or_admin
on public.orders
for insert
to authenticated
with check (user_id = auth.uid() or public.is_admin_user());

drop policy if exists orders_update_admin_only on public.orders;
create policy orders_update_admin_only
on public.orders
for update
to authenticated
using (public.is_admin_user())
with check (public.is_admin_user());

drop policy if exists orders_delete_admin_only on public.orders;
create policy orders_delete_admin_only
on public.orders
for delete
to authenticated
using (public.is_admin_user());

drop policy if exists order_items_select_owned_order_or_admin on public.order_items;
create policy order_items_select_owned_order_or_admin
on public.order_items
for select
to authenticated
using (public.owns_order(order_id) or public.is_admin_user());

drop policy if exists order_items_admin_manage on public.order_items;
create policy order_items_admin_manage
on public.order_items
for all
to authenticated
using (public.is_admin_user())
with check (public.is_admin_user());

drop policy if exists reviews_public_read_approved on public.reviews;
create policy reviews_public_read_approved
on public.reviews
for select
to anon, authenticated
using (is_approved = true or user_id = auth.uid() or public.is_admin_user());

drop policy if exists reviews_insert_own on public.reviews;
create policy reviews_insert_own
on public.reviews
for insert
to authenticated
with check (user_id = auth.uid() or public.is_admin_user());

drop policy if exists reviews_update_own_or_admin on public.reviews;
create policy reviews_update_own_or_admin
on public.reviews
for update
to authenticated
using (user_id = auth.uid() or public.is_admin_user())
with check (user_id = auth.uid() or public.is_admin_user());

drop policy if exists reviews_delete_own_or_admin on public.reviews;
create policy reviews_delete_own_or_admin
on public.reviews
for delete
to authenticated
using (user_id = auth.uid() or public.is_admin_user());

drop policy if exists settings_public_read on public.settings;
create policy settings_public_read
on public.settings
for select
to anon, authenticated
using (true);

drop policy if exists settings_admin_manage on public.settings;
create policy settings_admin_manage
on public.settings
for all
to authenticated
using (public.is_admin_user())
with check (public.is_admin_user());
