-- ZeroWasteBite: complete database setup for a NEW Supabase project (Next.js + Smart AI Workflow edition).
-- Filename: shqema.sql
-- Run once in Supabase Dashboard > SQL Editor > New query > Run.
-- Then run supabase/admin.sql to create your hidden admin login.
-- Safe to run again: it only creates what is missing and refreshes the functions, policies and permissions.
--
-- Includes:
--   - Accounts (supplier / NGO / buyer) with NGO location captured at signup
--   - Free and discounted listings with optional food photo thumbnail & AI metadata
--   - Smart workflow coordination (listed -> matched -> accepted -> collected -> distributed)
--   - Pickup handoff verification code & workflow_events timeline
--   - Nearby NGO directory RPC (public-safe, distance-sorted, no emails/phones leaked)
--   - Smart NGO matching within 50 km
--   - Reservations and orders, impact numbers, notifications, star ratings
--   - Food reports with private photo, warnings and bans
--   - Hidden secure admin back end (bcrypt-hashed ID, key and password)

create extension if not exists pgcrypto with schema extensions;

-- =====================================================================
-- 1. TABLES
-- =====================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null default 'buyer' check (role in ('supplier','ngo','buyer')),
  full_name text,
  org_name text,
  phone text,
  email text,
  address text,
  lat double precision,
  lng double precision,
  privacy_accepted_at timestamptz,
  privacy_version text,
  banned boolean not null default false,
  warnings int not null default 0,        -- confirmed spoiled-food reports against a supplier
  fake_reports int not null default 0,    -- reports an admin found to be fake
  rating_avg numeric(3,2) not null default 0,
  rating_count int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists profiles_role_geo_idx on public.profiles (role, lat, lng) where not banned;

create table if not exists public.donations (
  id uuid primary key default gen_random_uuid(),
  donor_id uuid not null references public.profiles(id) on delete cascade,
  donor_name text,
  title text not null check (char_length(title) between 2 and 120),
  category text not null default 'cooked' check (category in ('cooked','packaged','bakery','produce','other')),
  servings int not null check (servings between 1 and 10000),
  weight_kg numeric(8,2) check (weight_kg is null or weight_kg > 0),
  notes text check (char_length(notes) <= 500),
  address text not null check (char_length(address) between 5 and 300),
  lat double precision,
  lng double precision,
  best_before timestamptz not null,
  kind text not null default 'free' check (kind in ('free','discount')),
  orig_price numeric(8,2),
  price numeric(8,2),
  left_qty int,
  status text not null default 'available' check (status in ('available','accepted','completed','cancelled')),
  workflow_stage text not null default 'listed' check (workflow_stage in ('listed','matched','accepted','collected','distributed','cancelled')),
  pickup_code text,
  matched_ngo_ids uuid[] not null default '{}',
  ai_food_summary jsonb,
  photo_thumb text check (photo_thumb is null or (char_length(photo_thumb) <= 450000 and photo_thumb like 'data:image/%')),
  accepted_by uuid references public.profiles(id) on delete set null,
  ngo_name text,
  ngo_phone text,
  accepted_at timestamptz,
  collected_at timestamptz,
  completed_at timestamptz,
  people_served int check (people_served is null or people_served >= 0),
  waste_kg numeric(8,2),
  created_at timestamptz not null default now(),
  constraint donations_price_check check (kind = 'free' or (orig_price is not null and price is not null and price > 0 and price < orig_price))
);
-- Add new columns safely if upgrading an existing database
alter table public.donations add column if not exists workflow_stage text not null default 'listed';
alter table public.donations add column if not exists pickup_code text;
alter table public.donations add column if not exists matched_ngo_ids uuid[] not null default '{}';
alter table public.donations add column if not exists ai_food_summary jsonb;
alter table public.donations add column if not exists photo_thumb text;
alter table public.donations add column if not exists collected_at timestamptz;

create index if not exists donations_status_idx on public.donations (status, best_before);
create index if not exists donations_donor_idx on public.donations (donor_id);
create index if not exists donations_accepted_idx on public.donations (accepted_by);
create index if not exists donations_geo_idx on public.donations (lat, lng) where status = 'available';

-- Smart workflow event log (automatic audit trail of listing -> matching -> acceptance -> collection -> distribution)
create table if not exists public.workflow_events (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid not null references public.donations(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  stage text not null check (stage in ('listed','matched','accepted','collected','distributed','cancelled','reserved','order_completed','order_cancelled')),
  message text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists workflow_events_donation_idx on public.workflow_events (donation_id, created_at desc);

-- Supplier phone: visible only to the supplier, the NGO that accepted the pickup, and a buyer with an order
create table if not exists public.donation_contacts (
  donation_id uuid primary key references public.donations(id) on delete cascade,
  phone text not null check (char_length(phone) <= 20)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid not null references public.donations(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  buyer_name text,
  buyer_phone text,
  qty int not null check (qty >= 1),
  unit_price numeric(8,2) not null,
  total numeric(10,2) not null,
  fee numeric(10,2) not null,
  status text not null default 'reserved' check (status in ('reserved','completed','cancelled')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists orders_buyer_idx on public.orders (buyer_id);
create index if not exists orders_donation_idx on public.orders (donation_id);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  donation_id uuid references public.donations(id) on delete cascade,
  kind text not null default 'info' check (kind in ('info','greeting','thanks','warning','rating','report','workflow')),
  title text not null,
  body text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

create table if not exists public.ratings (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid not null references public.donations(id) on delete cascade,
  rater_id uuid not null references public.profiles(id) on delete cascade,
  rater_name text,
  supplier_id uuid not null references public.profiles(id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  created_at timestamptz not null default now(),
  unique (donation_id, rater_id)
);
create index if not exists ratings_supplier_idx on public.ratings (supplier_id);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid not null references public.donations(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reporter_name text,
  reporter_role text,
  supplier_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 10 and 600),
  photo text not null check (char_length(photo) <= 600000 and photo like 'data:image/%'),
  status text not null default 'open' check (status in ('open','upheld','dismissed')),
  admin_note text,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (donation_id, reporter_id)
);
create index if not exists reports_status_idx on public.reports (status, created_at desc);

-- Admin ID, key and password are stored ONLY here, as bcrypt hashes. They are never in the website code.
create table if not exists public.admin_credentials (
  admin_id text primary key,
  key_hash text not null,
  pass_hash text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.admin_sessions (
  token_hash text primary key,
  admin_id text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table if not exists public.admin_attempts (
  id bigserial primary key,
  ip text not null,
  ok boolean not null,
  at timestamptz not null default now()
);

-- =====================================================================
-- 2. HELPER FUNCTIONS
-- =====================================================================
create or replace function public.distance_km(a1 double precision, o1 double precision, a2 double precision, o2 double precision)
returns double precision language sql immutable as $$
  select 12742 * asin(sqrt(least(1.0, sin(radians(a2-a1)/2)^2 + cos(radians(a1))*cos(radians(a2))*sin(radians(o2-o1)/2)^2)))
$$;

create or replace function public.is_ngo() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from profiles where id = auth.uid() and role = 'ngo' and privacy_accepted_at is not null and not banned) $$;

create or replace function public.is_buyer() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from profiles where id = auth.uid() and role = 'buyer' and privacy_accepted_at is not null and not banned) $$;

create or replace function public.is_donor() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from profiles where id = auth.uid() and role = 'supplier' and privacy_accepted_at is not null and not banned) $$;

create or replace function public.has_order(p_id uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from orders where donation_id = p_id and buyer_id = auth.uid()) $$;

create or replace function public.owns_donation(p_id uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from donations where id = p_id and donor_id = auth.uid()) $$;

create or replace function public._can_review(p_donation uuid, p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from donations d join profiles u on u.id = p_user
    where d.id = p_donation and not u.banned and u.privacy_accepted_at is not null and (
      (u.role = 'ngo' and d.accepted_by = u.id and d.status in ('accepted','completed'))
      or (u.role = 'buyer' and exists (select 1 from orders o where o.donation_id = d.id and o.buyer_id = u.id and o.status in ('reserved','completed')))
    )
  )
$$;

create or replace function public._notify(p_uid uuid, p_donation uuid, p_kind text, p_title text, p_body text) returns void language sql security definer set search_path = public as
$$ insert into notifications (user_id, donation_id, kind, title, body) values (p_uid, p_donation, p_kind, p_title, p_body) $$;

create or replace function public._log_workflow(p_donation uuid, p_actor uuid, p_stage text, p_message text, p_meta jsonb default '{}'::jsonb) returns void language sql security definer set search_path = public as
$$ insert into workflow_events (donation_id, actor_id, stage, message, meta) values (p_donation, p_actor, p_stage, p_message, coalesce(p_meta, '{}'::jsonb)) $$;

create or replace function public._gen_pickup_code() returns text language sql volatile set search_path = public, extensions as
$$ select 'ZWB-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 4)) $$;

-- =====================================================================
-- 3. TRIGGERS
-- =====================================================================
-- new sign-up -> profile (includes NGO / user location captured at signup!)
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare
  r text := case new.raw_user_meta_data->>'role' when 'ngo' then 'ngo' when 'supplier' then 'supplier' else 'buyer' end;
  v_lat double precision;
  v_lng double precision;
begin
  begin
    if nullif(new.raw_user_meta_data->>'lat', '') is not null then
      v_lat := (new.raw_user_meta_data->>'lat')::double precision;
    end if;
    if nullif(new.raw_user_meta_data->>'lng', '') is not null then
      v_lng := (new.raw_user_meta_data->>'lng')::double precision;
    end if;
  exception when others then
    v_lat := null; v_lng := null;
  end;

  insert into profiles (id, role, full_name, org_name, phone, email, address, lat, lng) values (
    new.id, r,
    left(new.raw_user_meta_data->>'full_name', 100),
    left(new.raw_user_meta_data->>'org_name', 120),
    coalesce(nullif(new.phone,''), left(new.raw_user_meta_data->>'phone', 20)),
    new.email,
    left(nullif(new.raw_user_meta_data->>'address', ''), 300),
    v_lat,
    v_lng
  );
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- users can never change their own role, warnings, bans or ratings. Admin and system functions set zwb.sys to bypass this.
create or replace function public.lock_profile() returns trigger language plpgsql as $$
begin
  new.id := old.id; new.created_at := old.created_at;
  if auth.uid() is not null and coalesce(current_setting('zwb.sys', true), '') <> '1' then
    new.role := old.role; new.banned := old.banned; new.warnings := old.warnings; new.fake_reports := old.fake_reports;
    new.rating_avg := old.rating_avg; new.rating_count := old.rating_count;
  end if;
  return new;
end $$;
drop trigger if exists lock_profile on public.profiles;
create trigger lock_profile before update on public.profiles for each row execute function public.lock_profile();

create or replace function public.donation_before_insert() returns trigger language plpgsql security definer set search_path = public as $$
declare p profiles;
begin
  if new.best_before <= now() then raise exception 'Best-before time must be in the future.'; end if;
  select * into p from profiles where id = new.donor_id;
  new.donor_name := coalesce(nullif(p.org_name,''), p.full_name);
  new.status := 'available';
  new.workflow_stage := 'listed';
  new.pickup_code := null;
  new.accepted_by := null;
  new.accepted_at := null;
  new.collected_at := null;
  new.completed_at := null;
  new.people_served := null;
  new.waste_kg := null;
  new.ngo_name := null;
  new.ngo_phone := null;
  new.left_qty := case when new.kind = 'discount' then new.servings else null end;
  return new;
end $$;
drop trigger if exists donation_before_insert on public.donations;
create trigger donation_before_insert before insert on public.donations for each row execute function public.donation_before_insert();

-- Smart matching on insert: find suitable nearby NGOs (within 50 km), record matches, log workflow events & notify!
create or replace function public.donation_after_insert() returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_matched uuid[] := '{}';
  v_count int := 0;
begin
  perform _log_workflow(
    new.id,
    new.donor_id,
    'listed',
    'Listing published: ' || new.title || ' (' || new.servings || ' servings).',
    jsonb_build_object('kind', new.kind, 'category', new.category)
  );

  if new.kind = 'free' then
    select coalesce(array_agg(p.id order by case when new.lat is not null and p.lat is not null then distance_km(p.lat, p.lng, new.lat, new.lng) else 99999 end), '{}')
      into v_matched
    from (
      select p.id, p.lat, p.lng
      from profiles p
      where p.role = 'ngo' and p.privacy_accepted_at is not null and not p.banned
        and (new.lat is null or p.lat is null or distance_km(p.lat, p.lng, new.lat, new.lng) <= 50)
      order by case when new.lat is not null and p.lat is not null then distance_km(p.lat, p.lng, new.lat, new.lng) else 99999 end asc
      limit 25
    ) p;

    v_count := coalesce(array_length(v_matched, 1), 0);

    if v_count > 0 then
      update donations set matched_ngo_ids = v_matched, workflow_stage = 'matched' where id = new.id;
      insert into notifications (user_id, donation_id, kind, title, body)
      select m_id, new.id, 'workflow', 'New surplus food matched near you',
             new.title || ', ' || new.servings || ' servings, ' || new.address
      from unnest(v_matched) as m_id;

      perform _log_workflow(
        new.id,
        null,
        'matched',
        'Smart matching alerted ' || v_count || ' nearby NGO' || case when v_count = 1 then '' else 's' end || '.',
        jsonb_build_object('matched_count', v_count)
      );
    else
      perform _log_workflow(
        new.id,
        null,
        'matched',
        'No NGOs found within 50 km yet. Listing stays live on the map.',
        jsonb_build_object('matched_count', 0)
      );
    end if;
  end if;
  return new;
end $$;
drop trigger if exists donation_after_insert on public.donations;
create trigger donation_after_insert after insert on public.donations for each row execute function public.donation_after_insert();

-- =====================================================================
-- 4. NEARBY NGOs & SMART MATCHING FUNCTIONS
-- =====================================================================
-- Public-safe directory of verified/active NGOs for suppliers and buyers. Never exposes email, phone, or private fields.
create or replace function public.nearby_ngos(p_lat double precision default null, p_lng double precision default null, p_max_km double precision default 50)
returns table (
  id uuid,
  org_name text,
  address text,
  lat double precision,
  lng double precision,
  dist_km double precision,
  completed_pickups bigint
)
language sql stable security definer set search_path = public as $$
  select
    p.id,
    coalesce(nullif(p.org_name, ''), nullif(p.full_name, ''), 'Community NGO') as org_name,
    coalesce(nullif(p.address, ''), 'Location pinned on map') as address,
    p.lat,
    p.lng,
    case when p_lat is not null and p_lng is not null and p.lat is not null and p.lng is not null
         then round(distance_km(p_lat, p_lng, p.lat, p.lng)::numeric, 2)::double precision
         else null end as dist_km,
    (select count(*) from donations d where d.accepted_by = p.id and d.status = 'completed') as completed_pickups
  from profiles p
  where p.role = 'ngo'
    and not p.banned
    and p.privacy_accepted_at is not null
    and (
      p_lat is null or p_lng is null or p.lat is null or p.lng is null
      or distance_km(p_lat, p_lng, p.lat, p.lng) <= greatest(1, least(coalesce(p_max_km, 50), 200))
    )
  order by
    case when p_lat is not null and p_lng is not null and p.lat is not null and p.lng is not null
         then distance_km(p_lat, p_lng, p.lat, p.lng)
         else 999999 end asc,
    completed_pickups desc
  limit 100
$$;

-- Smart matching details for a specific donation (for donor's dashboard/cards)
create or replace function public.match_ngos_for_donation(p_donation_id uuid)
returns table (
  id uuid,
  org_name text,
  address text,
  lat double precision,
  lng double precision,
  dist_km double precision,
  completed_pickups bigint,
  match_score int
)
language sql stable security definer set search_path = public as $$
  with d as (
    select * from donations where id = p_donation_id and (donor_id = auth.uid() or accepted_by = auth.uid())
  )
  select
    p.id,
    coalesce(nullif(p.org_name, ''), nullif(p.full_name, ''), 'Community NGO') as org_name,
    coalesce(nullif(p.address, ''), 'Location pinned on map') as address,
    p.lat,
    p.lng,
    case when d.lat is not null and d.lng is not null and p.lat is not null and p.lng is not null
         then round(distance_km(d.lat, d.lng, p.lat, p.lng)::numeric, 2)::double precision
         else null end as dist_km,
    (select count(*) from donations d2 where d2.accepted_by = p.id and d2.status = 'completed') as completed_pickups,
    greatest(10, least(100, (
      case
        when d.lat is not null and p.lat is not null then
          greatest(0, 80 - floor(distance_km(d.lat, d.lng, p.lat, p.lng) * 1.5)::int)
        else 50
      end
      + least(20, ((select count(*) from donations d2 where d2.accepted_by = p.id and d2.status = 'completed')::int * 4))
    )))::int as match_score
  from d
  join profiles p on p.role = 'ngo' and not p.banned and p.privacy_accepted_at is not null
  where (d.lat is null or p.lat is null or distance_km(d.lat, d.lng, p.lat, p.lng) <= 50)
  order by match_score desc, dist_km asc nulls last
  limit 10
$$;

-- =====================================================================
-- 5. USER FUNCTIONS (all status changes go through these)
-- =====================================================================
create or replace function public.accept_donation(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  d donations;
  n profiles;
  v_code text;
begin
  if not is_ngo() then raise exception 'Only NGO accounts can accept pickups.'; end if;
  select * into n from profiles where id = auth.uid();
  v_code := _gen_pickup_code();
  update donations
     set status = 'accepted',
         workflow_stage = 'accepted',
         pickup_code = v_code,
         accepted_by = auth.uid(),
         accepted_at = now(),
         ngo_name = coalesce(nullif(n.org_name,''), n.full_name),
         ngo_phone = n.phone
   where id = p_id and kind = 'free' and status = 'available' and best_before > now()
   returning * into d;
  if d.id is null then raise exception 'This donation was already accepted, cancelled or has expired.'; end if;

  insert into notifications (user_id, donation_id, kind, title, body)
  values (d.donor_id, d.id, 'workflow', 'Your donation was accepted',
          d.ngo_name || ' will collect "' || d.title || '". Pickup code: ' || v_code || '.');

  perform _log_workflow(
    d.id, auth.uid(), 'accepted',
    d.ngo_name || ' accepted pickup. Verification code ' || v_code || ' generated.',
    jsonb_build_object('pickup_code', v_code, 'ngo_name', d.ngo_name)
  );
  return jsonb_build_object('id', d.id, 'title', d.title, 'pickup_code', v_code, 'address', d.address, 'workflow_stage', 'accepted');
end $$;

create or replace function public.mark_collected(p_id uuid, p_code text default null) returns void language plpgsql security definer set search_path = public as $$
declare d donations;
begin
  select * into d from donations where id = p_id and kind = 'free' and status = 'accepted' and (accepted_by = auth.uid() or donor_id = auth.uid());
  if d.id is null then raise exception 'Pickup not found or not ready for collection.'; end if;
  if p_code is not null and trim(p_code) <> '' and upper(trim(p_code)) <> upper(coalesce(d.pickup_code, '')) then
    raise exception 'Pickup verification code does not match.';
  end if;
  update donations set workflow_stage = 'collected', collected_at = coalesce(collected_at, now()) where id = d.id returning * into d;
  perform _log_workflow(d.id, auth.uid(), 'collected', 'Food collected from supplier and en route for distribution.', '{}'::jsonb);
  insert into notifications (user_id, donation_id, kind, title, body)
  values (case when auth.uid() = d.donor_id then d.accepted_by else d.donor_id end, d.id, 'workflow', 'Food collected', '"' || d.title || '" has been marked as collected.');
end $$;

create or replace function public.complete_donation(p_id uuid, p_people int) returns void language plpgsql security definer set search_path = public as $$
declare d donations;
begin
  update donations
     set status = 'completed',
         workflow_stage = 'distributed',
         collected_at = coalesce(collected_at, now()),
         completed_at = now(),
         people_served = greatest(coalesce(p_people, servings), 0),
         waste_kg = coalesce(weight_kg, round(servings * 0.35, 2))   -- keep 0.35 in sync with KG_PER_SERVING in src/lib/config.ts
   where id = p_id and kind = 'free' and accepted_by = auth.uid() and status = 'accepted'
   returning * into d;
  if d.id is null then raise exception 'Pickup not found or already completed.'; end if;
  insert into notifications (user_id, donation_id, kind, title, body)
  values (d.donor_id, d.id, 'thanks', 'Food distributed', '"' || d.title || '" reached ' || d.people_served || ' people. Thank you!');
  perform _log_workflow(d.id, auth.uid(), 'distributed', 'Distributed to ' || d.people_served || ' people (' || d.waste_kg || ' kg saved).', jsonb_build_object('people_served', d.people_served, 'waste_kg', d.waste_kg));
end $$;

create or replace function public.cancel_donation(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare d donations;
begin
  update donations set status = 'cancelled', workflow_stage = 'cancelled'
   where id = p_id and donor_id = auth.uid() and status in ('available','accepted') returning * into d;
  if d.id is null then raise exception 'This listing cannot be cancelled.'; end if;
  if d.accepted_by is not null then
    insert into notifications (user_id, donation_id, kind, title, body)
    values (d.accepted_by, d.id, 'info', 'Pickup cancelled', 'The donor cancelled "' || d.title || '".');
  end if;
  insert into notifications (user_id, donation_id, kind, title, body)
    select buyer_id, d.id, 'info', 'Reservation cancelled', 'The supplier cancelled "' || d.title || '".' from orders where donation_id = p_id and status = 'reserved';
  update orders set status = 'cancelled' where donation_id = p_id and status = 'reserved';
  perform _log_workflow(d.id, auth.uid(), 'cancelled', 'Listing cancelled by supplier.', '{}'::jsonb);
end $$;

create or replace function public.reserve_donation(p_id uuid, p_qty int) returns void language plpgsql security definer set search_path = public as $$
declare d donations; b profiles; bn text;
begin
  if not is_buyer() then raise exception 'Only buyer accounts can reserve meals.'; end if;
  if p_qty is null or p_qty < 1 then raise exception 'Choose at least 1 portion.'; end if;
  select * into b from profiles where id = auth.uid();
  update donations set left_qty = left_qty - p_qty
   where id = p_id and kind = 'discount' and status = 'available' and best_before > now() and left_qty >= p_qty returning * into d;
  if d.id is null then raise exception 'Not enough portions left, or the listing has expired.'; end if;
  bn := coalesce(nullif(b.full_name,''), 'A buyer');
  insert into orders (donation_id, buyer_id, buyer_name, buyer_phone, qty, unit_price, total, fee)
  values (d.id, auth.uid(), bn, b.phone, p_qty, d.price, d.price * p_qty,
          round(d.price * p_qty * 0.10, 2));   -- keep 0.10 in sync with SERVICE_FEE_PCT in src/lib/config.ts
  insert into notifications (user_id, donation_id, kind, title, body)
  values (d.donor_id, d.id, 'info', 'New reservation', bn || ' reserved ' || p_qty || ' x "' || d.title || '".');
  perform _log_workflow(d.id, auth.uid(), 'reserved', bn || ' reserved ' || p_qty || ' portion(s).', jsonb_build_object('qty', p_qty));
end $$;

create or replace function public.complete_order(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare o orders; t text;
begin
  update orders set status = 'completed', completed_at = now() where id = p_id and status = 'reserved' and owns_donation(donation_id) returning * into o;
  if o.id is null then raise exception 'Order not found or already closed.'; end if;
  select title into t from donations where id = o.donation_id;
  insert into notifications (user_id, donation_id, kind, title, body)
  values (o.buyer_id, o.donation_id, 'info', 'Pickup recorded', 'Your order for "' || t || '" was marked as picked up. Enjoy your meal!');
  perform _log_workflow(o.donation_id, auth.uid(), 'order_completed', 'Order completed for ' || coalesce(o.buyer_name, 'buyer') || '.', '{}'::jsonb);
end $$;

create or replace function public.cancel_order(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare o orders; d donations;
begin
  update orders set status = 'cancelled' where id = p_id and status = 'reserved' and (buyer_id = auth.uid() or owns_donation(donation_id)) returning * into o;
  if o.id is null then raise exception 'This order cannot be cancelled.'; end if;
  update donations set left_qty = left_qty + o.qty where id = o.donation_id returning * into d;
  insert into notifications (user_id, donation_id, kind, title, body)
  values (case when auth.uid() = o.buyer_id then d.donor_id else o.buyer_id end, d.id, 'info', 'Order cancelled', 'An order for "' || d.title || '" was cancelled.');
  perform _log_workflow(d.id, auth.uid(), 'order_cancelled', 'Order cancelled (' || o.qty || ' portion(s) restored).', '{}'::jsonb);
end $$;

-- impact for the signed-in user: suppliers see revenue after fee, buyers see money saved
create or replace function public.impact_series(p_unit text) returns table (bucket date, pickups bigint, meals bigint, people bigint, kg numeric, amount numeric)
language sql stable security definer set search_path = public as $$
  with ev as (
    select completed_at t, servings m, coalesce(people_served, servings) p, coalesce(waste_kg, 0) k, 0::numeric a
      from donations where kind='free' and status='completed' and (donor_id = auth.uid() or accepted_by = auth.uid())
    union all
    select o.completed_at, o.qty, o.qty, round(o.qty * 0.35, 2),
           case when d.donor_id = auth.uid() then o.total - o.fee else o.qty * (d.orig_price - d.price) end
      from orders o join donations d on d.id = o.donation_id
     where o.status='completed' and (d.donor_id = auth.uid() or o.buyer_id = auth.uid()))
  select date_trunc(p_unit, t)::date, count(*), sum(m)::bigint, sum(p)::bigint, coalesce(sum(k),0), coalesce(sum(a),0)
  from ev
  where p_unit in ('day','month','year')
    and t >= case p_unit when 'day' then now() - interval '30 days' when 'month' then now() - interval '12 months' else now() - interval '5 years' end
  group by 1 order by 1 $$;

-- public, aggregate-only numbers for the login screen
create or replace function public.platform_totals() returns table (pickups bigint, meals bigint, people bigint, kg numeric)
language sql stable security definer set search_path = public as $$
  select count(*), coalesce(sum(m),0)::bigint, coalesce(sum(p),0)::bigint, coalesce(sum(k),0) from (
    select servings m, coalesce(people_served, servings) p, coalesce(waste_kg, 0) k from donations where kind='free' and status='completed'
    union all select qty, qty, round(qty * 0.35, 2) from orders where status='completed') x $$;

create or replace function public.delete_my_account() returns void language sql security definer set search_path = public, auth as
$$ delete from auth.users where id = auth.uid() $$;

create or replace function public.supplier_ratings(p_ids uuid[]) returns table (id uuid, rating numeric, cnt int)
language sql stable security definer set search_path = public as
$$ select id, rating_avg, rating_count from profiles where id = any(p_ids) and role = 'supplier' $$;

create or replace function public.rate_food(p_id uuid, p_stars int) returns void language plpgsql security definer set search_path = public as $$
declare d donations; me profiles; nm text; had int;
begin
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'Choose 1 to 5 stars.'; end if;
  if not _can_review(p_id, auth.uid()) then raise exception 'You can rate food only after you accept or buy it.'; end if;
  select * into d from donations where id = p_id;
  select * into me from profiles where id = auth.uid();
  nm := coalesce(nullif(me.org_name,''), nullif(me.full_name,''), 'A user');
  select stars into had from ratings where donation_id = d.id and rater_id = me.id;
  insert into ratings (donation_id, rater_id, rater_name, supplier_id, stars) values (d.id, me.id, nm, d.donor_id, p_stars)
    on conflict (donation_id, rater_id) do update set stars = excluded.stars, created_at = now();
  perform set_config('zwb.sys', '1', true);
  update profiles p set rating_count = x.c, rating_avg = x.a
    from (select count(*)::int c, coalesce(round(avg(stars), 2), 0) a from ratings where supplier_id = d.donor_id) x where p.id = d.donor_id;
  insert into notifications (user_id, donation_id, kind, title, body) values (d.donor_id, d.id, 'rating',
    case when had is null then nm || ' rated you ' else nm || ' changed their rating to ' end || p_stars || case when p_stars = 1 then ' star' else ' stars' end,
    '"' || d.title || '" received ' || p_stars || ' out of 5.');
end $$;

create or replace function public.report_food(p_id uuid, p_reason text, p_photo text) returns void language plpgsql security definer set search_path = public as $$
declare d donations; me profiles; nm text;
begin
  p_reason := trim(coalesce(p_reason, ''));
  if char_length(p_reason) < 10 then raise exception 'Please explain the problem in at least 10 characters.'; end if;
  if p_photo is null or p_photo not like 'data:image/%' or char_length(p_photo) > 600000 then raise exception 'A photo of the food is required.'; end if;
  if not _can_review(p_id, auth.uid()) then raise exception 'You can report food only after you accept or buy it.'; end if;
  select * into d from donations where id = p_id;
  select * into me from profiles where id = auth.uid();
  nm := coalesce(nullif(me.org_name,''), nullif(me.full_name,''), 'A user');
  begin
    insert into reports (donation_id, reporter_id, reporter_name, reporter_role, supplier_id, reason, photo)
    values (d.id, me.id, nm, me.role, d.donor_id, left(p_reason, 600), p_photo);
  exception when unique_violation then raise exception 'You have already reported this food.';
  end;
  insert into notifications (user_id, donation_id, kind, title, body) values (d.donor_id, d.id, 'report',
    nm || ' reported your food',
    nm || ' reported "' || d.title || '". Our admin team will review it. If the food is found to be spoiled you will get a final warning, and a repeat can lead to permanent removal from ZeroWasteBite.');
end $$;

-- =====================================================================
-- 6. ADMIN BACK END (every function checks a secret session token)
-- =====================================================================
create or replace function public.admin_check(p_token text) returns text language plpgsql security definer set search_path = public, extensions as $$
declare a text;
begin
  select admin_id into a from admin_sessions where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') and expires_at > now();
  if a is null then raise exception 'Admin session expired. Please log in again.'; end if;
  perform set_config('zwb.sys', '1', true);
  return a;
end $$;

create or replace function public.admin_login(p_id text, p_key text, p_password text) returns text language plpgsql security definer set search_path = public, extensions as $$
declare c admin_credentials; v_ip text; fails int; tok text; good boolean;
begin
  v_ip := coalesce(nullif(split_part(coalesce((coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json)->>'x-forwarded-for', ''), ',', 1), ''), 'unknown');
  delete from admin_attempts where at < now() - interval '1 day';
  select count(*) into fails from admin_attempts where ip = v_ip and not ok and at > now() - interval '15 minutes';
  if fails >= 5 then return 'locked'; end if;
  select * into c from admin_credentials where admin_id = trim(coalesce(p_id, ''));
  if c.admin_id is null then perform crypt('x', gen_salt('bf', 10)); good := false;
  else good := c.key_hash = crypt(coalesce(p_key, ''), c.key_hash) and c.pass_hash = crypt(coalesce(p_password, ''), c.pass_hash); end if;
  if not good then insert into admin_attempts (ip, ok) values (v_ip, false); return null; end if;
  delete from admin_attempts where ip = v_ip;
  delete from admin_sessions where expires_at < now();
  tok := encode(gen_random_bytes(32), 'hex');
  insert into admin_sessions (token_hash, admin_id, expires_at) values (encode(digest(tok, 'sha256'), 'hex'), c.admin_id, now() + interval '2 hours');
  return tok;
end $$;

create or replace function public.admin_logout(p_token text) returns void language sql security definer set search_path = public, extensions as
$$ delete from admin_sessions where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') $$;

create or replace function public._ban_user(p_uid uuid) returns void language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  perform set_config('zwb.sys', '1', true);
  update profiles set banned = true where id = p_uid;
  update donations set status = 'cancelled', workflow_stage = 'cancelled' where donor_id = p_uid and status = 'available';
  insert into notifications (user_id, donation_id, kind, title, body)
    select o2.buyer_id, o2.donation_id, 'info', 'Reservation cancelled', 'The supplier is no longer on ZeroWasteBite, so your reservation was cancelled.'
    from orders o2 join donations d on d.id = o2.donation_id where d.donor_id = p_uid and o2.status = 'reserved';
  update orders set status = 'cancelled' where status = 'reserved' and donation_id in (select id from donations where donor_id = p_uid);
  for o in select * from orders where buyer_id = p_uid and status = 'reserved' loop
    update orders set status = 'cancelled' where id = o.id;
    update donations set left_qty = left_qty + o.qty where id = o.donation_id;
  end loop;
end $$;

create or replace function public.admin_overview(p_token text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  perform admin_check(p_token);
  return jsonb_build_object(
    'users', (select count(*) from profiles),
    'suppliers', (select count(*) from profiles where role = 'supplier'),
    'ngos', (select count(*) from profiles where role = 'ngo'),
    'buyers', (select count(*) from profiles where role = 'buyer'),
    'banned', (select count(*) from profiles where banned),
    'live', (select count(*) from donations where status = 'available' and best_before > now()),
    'listings', (select count(*) from donations),
    'orders', (select count(*) from orders),
    'open_reports', (select count(*) from reports where status = 'open'),
    'ratings', (select count(*) from ratings),
    'workflow_events', (select count(*) from workflow_events)
  );
end $$;

create or replace function public.admin_reports(p_token text, p_status text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  perform admin_check(p_token);
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
    select r.id, r.created_at, r.status, r.reason, r.admin_note, r.reporter_id, r.reporter_name, r.reporter_role, r.supplier_id,
           (select coalesce(nullif(org_name, ''), full_name) from profiles where id = r.supplier_id) as supplier_name,
           (select warnings from profiles where id = r.supplier_id) as supplier_warnings,
           (select fake_reports from profiles where id = r.reporter_id) as reporter_fakes,
           d.title as food, d.donor_name
    from reports r join donations d on d.id = r.donation_id
    where p_status = 'all' or r.status = p_status order by r.created_at desc limit 200) x), '[]'::jsonb);
end $$;

create or replace function public.admin_report_photo(p_token text, p_id uuid) returns text language plpgsql security definer set search_path = public, extensions as $$
declare p text;
begin perform admin_check(p_token); select photo into p from reports where id = p_id; return p; end $$;

create or replace function public.admin_resolve_report(p_token text, p_id uuid, p_verdict text, p_note text) returns void language plpgsql security definer set search_path = public, extensions as $$
declare r reports; s profiles; rp profiles; t text; note text;
begin
  perform admin_check(p_token);
  if p_verdict not in ('upheld', 'dismissed') then raise exception 'Choose a verdict.'; end if;
  note := nullif(trim(coalesce(p_note, '')), '');
  update reports set status = p_verdict, admin_note = note, resolved_at = now() where id = p_id and status = 'open' returning * into r;
  if r.id is null then raise exception 'Report not found or already reviewed.'; end if;
  select title into t from donations where id = r.donation_id;
  if p_verdict = 'upheld' then
    update profiles set warnings = warnings + 1 where id = r.supplier_id returning * into s;
    if s.warnings >= 2 then
      perform _ban_user(s.id);
      perform _notify(s.id, r.donation_id, 'warning', 'Your account has been removed',
        'Our admin team confirmed that "' || t || '" was spoiled. Because you had already received a final warning, your ZeroWasteBite account has been permanently removed.' || coalesce(' Admin note: ' || note, ''));
    else
      perform _notify(s.id, r.donation_id, 'warning', 'Final warning: spoiled food confirmed',
        'Our admin team reviewed the report on "' || t || '" and confirmed the food was spoiled. This is your last warning. If you do this again, your account will be removed from ZeroWasteBite forever.' || coalesce(' Admin note: ' || note, ''));
    end if;
    perform _notify(r.reporter_id, r.donation_id, 'thanks', 'Thank you for your report',
      'We reviewed your report on "' || t || '" and confirmed the food was spoiled. Action has been taken against the supplier. Thank you for helping keep ZeroWasteBite safe.');
  else
    perform _notify(r.supplier_id, r.donation_id, 'info', 'The earlier report was fake',
      'Our admin team reviewed the report on "' || t || '" and found it to be fake. No action will be taken against you. We are sorry for the trouble.' || coalesce(' Admin note: ' || note, ''));
    update profiles set fake_reports = fake_reports + 1 where id = r.reporter_id returning * into rp;
    if rp.fake_reports >= 2 then
      perform _ban_user(rp.id);
      perform _notify(rp.id, r.donation_id, 'warning', 'Your account has been removed',
        'Your report on "' || t || '" was found to be fake. Because you had already been warned, your ZeroWasteBite account has been permanently removed.');
    else
      perform _notify(rp.id, r.donation_id, 'warning', 'Warning: your report was found to be fake',
        'Our admin team reviewed your report on "' || t || '" and found that it was not genuine. If you submit a fake report once again, your account will be removed from ZeroWasteBite forever.' || coalesce(' Admin note: ' || note, ''));
    end if;
  end if;
end $$;

create or replace function public.admin_users(p_token text, p_q text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  perform admin_check(p_token);
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
    select id, role, full_name, org_name, email, phone, address, lat, lng, banned, warnings, fake_reports, rating_avg, rating_count, created_at
    from profiles
    where coalesce(p_q, '') = '' or concat_ws(' ', id::text, full_name, org_name, email, phone, address) ilike '%' || p_q || '%'
    order by created_at desc limit 100) x), '[]'::jsonb);
end $$;

create or replace function public.admin_user_action(p_token text, p_id uuid, p_action text) returns void language plpgsql security definer set search_path = public, auth, extensions as $$
begin
  perform admin_check(p_token);
  if p_action = 'warn' then
    update profiles set warnings = warnings + 1 where id = p_id;
    perform _notify(p_id, null, 'warning', 'Warning from ZeroWasteBite admin', 'Our admin team has issued a warning on your account. Please follow the platform rules. Repeated violations can lead to permanent removal.');
  elsif p_action = 'ban' then perform _ban_user(p_id);
  elsif p_action = 'unban' then update profiles set banned = false, warnings = 0, fake_reports = 0 where id = p_id;
  elsif p_action = 'delete' then delete from auth.users where id = p_id;
  else raise exception 'Unknown action.'; end if;
end $$;

create or replace function public.admin_list(p_token text, p_table text, p_q text, p_limit int) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare res jsonb;
begin
  perform admin_check(p_token);
  if p_table <> all (array['profiles','donations','orders','reports','ratings','notifications','workflow_events']) then raise exception 'Table not allowed.'; end if;
  execute format($f$select coalesce(jsonb_agg(x order by ca desc), '[]'::jsonb) from (
      select (to_jsonb(t) - 'photo' - 'photo_thumb') as x, t.created_at as ca from public.%I t
      where $1 = '' or (to_jsonb(t) - 'photo' - 'photo_thumb')::text ilike '%%' || $1 || '%%' order by t.created_at desc limit $2) s$f$, p_table)
    into res using coalesce(p_q, ''), least(greatest(coalesce(p_limit, 50), 1), 200);
  return res;
end $$;

create or replace function public.admin_update(p_token text, p_table text, p_id uuid, p_changes jsonb) returns void language plpgsql security definer set search_path = public, extensions as $$
declare k text; v jsonb;
begin
  perform admin_check(p_token);
  if p_table <> all (array['profiles','donations','orders','reports','ratings','notifications','workflow_events']) then raise exception 'Table not allowed.'; end if;
  for k, v in select * from jsonb_each(p_changes) loop
    if k in ('id', 'created_at', 'photo', 'photo_thumb') then continue; end if;
    if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = p_table and column_name = k) then raise exception 'Unknown field: %', k; end if;
    execute format('update public.%I set %I = (jsonb_populate_record(null::public.%I, $1)).%I where id = $2', p_table, k, p_table, k) using jsonb_build_object(k, v), p_id;
  end loop;
end $$;

create or replace function public.admin_delete(p_token text, p_table text, p_id uuid) returns void language plpgsql security definer set search_path = public, auth, extensions as $$
begin
  perform admin_check(p_token);
  if p_table <> all (array['profiles','donations','orders','reports','ratings','notifications','workflow_events']) then raise exception 'Table not allowed.'; end if;
  if p_table = 'profiles' then delete from auth.users where id = p_id;
  else execute format('delete from public.%I where id = $1', p_table) using p_id; end if;
end $$;

create or replace function public.admin_notify(p_token text, p_scope text, p_value text, p_kind text, p_title text, p_body text) returns int language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  perform admin_check(p_token);
  if p_kind not in ('info','greeting','thanks','warning') then raise exception 'Unknown message type.'; end if;
  p_title := trim(coalesce(p_title, '')); p_body := trim(coalesce(p_body, ''));
  if char_length(p_title) not between 1 and 120 then raise exception 'Title must be 1 to 120 characters.'; end if;
  if char_length(p_body) > 600 then raise exception 'Message must be 600 characters or fewer.'; end if;
  insert into notifications (user_id, kind, title, body)
  select id, p_kind, replace(p_title, '{name}', coalesce(nullif(full_name, ''), 'friend')), replace(p_body, '{name}', coalesce(nullif(full_name, ''), 'friend'))
  from profiles
  where not banned and case p_scope
      when 'all' then true
      when 'role' then role = p_value
      when 'user' then id::text = trim(p_value) or lower(email) = lower(trim(p_value)) or phone = trim(p_value)
      else false end;
  get diagnostics n = row_count;
  return n;
end $$;

-- =====================================================================
-- 7. ROW LEVEL SECURITY
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.donations enable row level security;
alter table public.donation_contacts enable row level security;
alter table public.workflow_events enable row level security;
alter table public.orders enable row level security;
alter table public.notifications enable row level security;
alter table public.ratings enable row level security;
alter table public.reports enable row level security;
alter table public.admin_credentials enable row level security;
alter table public.admin_sessions enable row level security;
alter table public.admin_attempts enable row level security;

drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "donations read" on public.donations;
create policy "donations read" on public.donations for select to authenticated using (
  donor_id = auth.uid() or accepted_by = auth.uid() or has_order(id)
  or (status = 'available' and kind = 'free' and is_ngo())
  or (status = 'available' and kind = 'discount' and is_buyer())
);
drop policy if exists "donor creates" on public.donations;
create policy "donor creates" on public.donations for insert to authenticated with check (donor_id = auth.uid() and is_donor());

drop policy if exists "workflow read" on public.workflow_events;
create policy "workflow read" on public.workflow_events for select to authenticated using (
  exists (
    select 1 from donations d
    where d.id = donation_id and (d.donor_id = auth.uid() or d.accepted_by = auth.uid() or has_order(d.id))
  )
);

drop policy if exists "contact read" on public.donation_contacts;
create policy "contact read" on public.donation_contacts for select to authenticated using (
  has_order(donation_id) or exists (select 1 from donations d where d.id = donation_id and (d.donor_id = auth.uid() or d.accepted_by = auth.uid()))
);
drop policy if exists "contact insert" on public.donation_contacts;
create policy "contact insert" on public.donation_contacts for insert to authenticated with check (
  exists (select 1 from donations d where d.id = donation_id and d.donor_id = auth.uid())
);

drop policy if exists "orders read" on public.orders;
create policy "orders read" on public.orders for select to authenticated using (buyer_id = auth.uid() or owns_donation(donation_id));

drop policy if exists "own notifications read" on public.notifications;
create policy "own notifications read" on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists "own notifications update" on public.notifications;
create policy "own notifications update" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "ratings read" on public.ratings;
create policy "ratings read" on public.ratings for select to authenticated using (rater_id = auth.uid() or supplier_id = auth.uid());
drop policy if exists "reports read" on public.reports;
create policy "reports read" on public.reports for select to authenticated using (reporter_id = auth.uid());

-- =====================================================================
-- 8. PERMISSIONS (start from nothing, then grant only what the website needs)
-- =====================================================================
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.orders, public.notifications, public.ratings, public.workflow_events to authenticated;
grant update (full_name, org_name, phone, address, lat, lng, privacy_accepted_at, privacy_version) on public.profiles to authenticated;
grant select, insert on public.donations, public.donation_contacts to authenticated;
grant update (read) on public.notifications to authenticated;
grant select (id, donation_id, reporter_id, reporter_name, reporter_role, supplier_id, reason, status, created_at, resolved_at) on public.reports to authenticated;  -- never the photo column

grant execute on function
  public.is_ngo(),
  public.is_buyer(),
  public.is_donor(),
  public.has_order(uuid),
  public.owns_donation(uuid),
  public.distance_km(double precision,double precision,double precision,double precision),
  public.nearby_ngos(double precision,double precision,double precision),
  public.match_ngos_for_donation(uuid),
  public.accept_donation(uuid),
  public.mark_collected(uuid,text),
  public.complete_donation(uuid,int),
  public.cancel_donation(uuid),
  public.reserve_donation(uuid,int),
  public.complete_order(uuid),
  public.cancel_order(uuid),
  public.impact_series(text),
  public.delete_my_account(),
  public.rate_food(uuid,int),
  public.report_food(uuid,text,text),
  public.supplier_ratings(uuid[])
to authenticated;

grant execute on function public.platform_totals() to anon, authenticated;

-- admin functions check the secret session token inside, so the browser may call them without a user account
grant execute on function
  public.admin_login(text,text,text),
  public.admin_logout(text),
  public.admin_overview(text),
  public.admin_reports(text,text),
  public.admin_report_photo(text,uuid),
  public.admin_resolve_report(text,uuid,text,text),
  public.admin_users(text,text),
  public.admin_user_action(text,uuid,text),
  public.admin_list(text,text,text,int),
  public.admin_update(text,text,uuid,jsonb),
  public.admin_delete(text,text,uuid),
  public.admin_notify(text,text,text,text,text,text)
to anon, authenticated;

-- =====================================================================
-- 9. REALTIME
-- =====================================================================
do $$ declare t text; begin
  foreach t in array array['notifications','donations','orders','workflow_events'] loop
    begin execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null; end;
  end loop;
end $$;
