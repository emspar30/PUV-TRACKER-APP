-- Seat status after getting off (owner, 2026-11-26). A rider whose relay ended at their destination
-- is asked the multicab's seat status as they get off (many riders may have boarded since they
-- picked it). The answer:
-- - earns energy_seat_status (+0.5) once per relay, within the wallet cap and with no daily limit;
-- - sets the multicab's seats taken on the live map at once (the middle of the level);
-- - is taken up by the riders still relaying that multicab: relay_seat_level gives each of them the
--   newest answer from another rider made after they joined, and their phones send it from then on.
-- The answer is tied to the rider's own relay post on that multicab, made within
-- relay_same_vehicle_gap_h + 1 hours (the 3-hour cap, with room for its "Still riding?" question).
-- A lone rider's answer still earns: the multicab is gone from the map with them, and the answer is
-- kept for whoever relays it next.
-- No table, row or column is removed.

alter table public.app_config
  add column energy_seat_status numeric(4, 1) not null default 0.5 check (energy_seat_status between 0 and 5);

alter table public.energy_ledger drop constraint energy_ledger_kind_check;
alter table public.energy_ledger add constraint energy_ledger_kind_check
  check (kind in ('gps_report', 'no_gps_report', 'live_report', 'feed_report', 'checkin', 'passive', 'tracking', 'welcome', 'seat_status'));

-- One answer per relay post
create table public.relay_seat_status (
  post_id     bigint primary key references public.feed_posts (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  vehicle_id  text not null,
  seat_tier   text not null check (seat_tier in ('green', 'yellow', 'amber', 'red')),
  answered_at timestamptz not null default now()
);

create index relay_seat_status_vehicle_idx on public.relay_seat_status (vehicle_id, answered_at desc);

alter table public.relay_seat_status enable row level security;
revoke all on public.relay_seat_status from anon, authenticated;
grant all on public.relay_seat_status to service_role;

-- The answer for the rider's relay post; returns the Energy booked (0 when already answered or the
-- wallet is full)
create function public.seat_status(post bigint, seat_tier text)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  cfg public.app_config;
  relay public.feed_posts%rowtype;
  balance numeric;
  booked numeric;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not public.may_participate() then raise exception 'sign in to take part' using errcode = '42501'; end if;
  if seat_status.seat_tier is null or seat_status.seat_tier not in ('green', 'yellow', 'amber', 'red') then
    raise exception 'unknown seat level' using errcode = '22023';
  end if;
  select * into cfg from public.app_config;

  select * into relay
    from public.feed_posts p
   where p.id = seat_status.post and p.user_id = uid and p.vehicle_id is not null
     and p.created_at > now() - make_interval(hours => cfg.relay_same_vehicle_gap_h + 1);
  if not found then raise exception 'no relay of yours to answer for' using errcode = '42501'; end if;

  perform pg_advisory_xact_lock(hashtext(uid::text));
  insert into public.relay_seat_status (post_id, user_id, vehicle_id, seat_tier)
  values (relay.id, uid, relay.vehicle_id, seat_status.seat_tier)
  on conflict (post_id) do nothing;
  if not found then return 0; end if;

  -- The middle of the level, as the app sends it (RELAY_SEATS_BY_TIER)
  update public.telemetry_latest t
     set seats_taken = case seat_status.seat_tier when 'green' then 2 when 'yellow' then 6 when 'amber' then 10 else 15 end
   where t.vehicle_id = relay.vehicle_id;

  select coalesce(sum(l.amount), 0) into balance from public.energy_ledger l where l.user_id = uid;
  booked := greatest(0, least(cfg.energy_seat_status, cfg.energy_wallet_cap - balance));
  if booked = 0 then return 0; end if;
  insert into public.energy_ledger (user_id, kind, amount, manila_day, request_key)
  values (uid, 'seat_status', booked, public.manila_day(now()), 'seat:' || relay.id::text)
  on conflict (user_id, request_key) do nothing;
  return booked;
end;
$$;

revoke execute on function public.seat_status(bigint, text) from public, anon;
grant execute on function public.seat_status(bigint, text) to authenticated;

-- For a rider relaying the multicab: the newest seat status another rider gave after this rider
-- joined, within relay_same_vehicle_gap_h; null when there is none
create function public.relay_seat_level(vehicle text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select s.seat_tier
    from public.relay_seat_status s
    join public.relay_sessions r on r.vehicle_id = s.vehicle_id and r.user_id = (select auth.uid())
   where s.vehicle_id = relay_seat_level.vehicle
     and s.user_id <> (select auth.uid())
     and s.answered_at > r.joined_at
     and s.answered_at > now() - make_interval(hours => (select c.relay_same_vehicle_gap_h from public.app_config c))
   order by s.answered_at desc
   limit 1;
$$;

revoke execute on function public.relay_seat_level(text) from public, anon;
grant execute on function public.relay_seat_level(text) to authenticated;
