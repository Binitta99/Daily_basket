-- Categories: Home screen needs a list of categories
create table categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order int not null default 0
);

-- Products: each product belongs to one category
create table products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references categories(id) on delete set null,
  name text not null,
  description text,
  price numeric(10,2) not null check (price >= 0),
  unit text not null,
  stock int not null default 0 check (stock >= 0),
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Order status can only be one of these 4 values
create type order_status as enum ('placed', 'packed', 'out_for_delivery', 'delivered');

-- Orders: delivery details are stored once per order
create table orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id),
  customer_name text not null,
  phone text not null,
  address text not null,
  delivery_slot text not null check (delivery_slot in ('morning', 'evening')),
  payment_method text not null check (payment_method in ('cod', 'razorpay')),
  status order_status not null default 'placed',
  total numeric(10,2) not null,
  created_at timestamptz not null default now()
);

-- Order items: one row per product in an order
create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  product_name text not null,
  qty int not null check (qty > 0),
  price numeric(10,2) not null
);

-- Turn on Row Level Security (the per-row permission system)
alter table categories  enable row level security;
alter table products    enable row level security;
alter table orders      enable row level security;
alter table order_items enable row level security;

-- Everyone can read categories and products
create policy "anyone reads categories" on categories for select using (true);
create policy "anyone reads products"   on products   for select using (true);

-- Customers can only see and create their own orders
create policy "users read own orders"   on orders for select using (auth.uid() = user_id);
create policy "users create own orders" on orders for insert with check (auth.uid() = user_id);

-- Customers can only see and add items that belong to their own orders
create policy "users read own items" on order_items for select
  using (exists (select 1 from orders o where o.id = order_id and o.user_id = auth.uid()));
create policy "users create own items" on order_items for insert
  with check (exists (select 1 from orders o where o.id = order_id and o.user_id = auth.uid()));

-- Live updates: lets the app hear when an order's status changes
alter publication supabase_realtime add table orders;
grant usage on schema public to anon, authenticated;
grant select on categories, products to anon, authenticated;
grant select, insert on orders, order_items to authenticated;
grant update on orders to authenticated;
grant all on products, categories to authenticated;