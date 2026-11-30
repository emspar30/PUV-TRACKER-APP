-- Does a shared multicab's sharing reach the commuter's spot? (owner, 2026-11-26, option c)
-- The multicab card tells a would-be tracker whether the multicab's sharing passes their spot or ends
-- before it, so nobody spends Energy on a multicab that will vanish before it comes. The riders'
-- drop-offs stay private: the server already keeps each relaying rider's metres left to their
-- drop-off (relay_sessions.left_m, BT1) and only answers yes or no; no place, distance or rider is
-- ever returned.
-- - The commuter's phone sends the metres by road from the multicab to their spot (ahead_m). The
--   commuter's own position is not sent.
-- - "passes" when the live rider farthest from their drop-off still has ahead_m minus
--   relay_reach_slack_m or more left (the commuter can walk that much); "ends_before" otherwise;
--   null when no rider shares the multicab (a driver's beacon, or nobody yet), which is not counted.
-- - Probing: repeated asks with different distances would narrow down a drop-off, so a commuter gets
--   one answer per multicab per relay_reach_ask_min; asking again within it repeats that answer.
-- No table, row or column is removed.

alter table public.app_config
  add column relay_reach_ask_min smallint not null default 15 check (relay_reach_ask_min > 0),
  add column relay_reach_slack_m smallint not null default 100 check (relay_reach_slack_m >= 0);

-- The last answer each commuter got for each multicab. Holds no position or distance.
create table public.relay_reach_asks (
  user_id    uuid not null references auth.users (id) on delete cascade,
  vehicle_id text not null,
  asked_at   timestamptz not null default now(),
  answer     text not null check (answer in ('passes', 'ends_before')),
  primary key (user_id, vehicle_id)
);

alter table public.relay_reach_asks enable row level security;
revoke all on public.relay_reach_asks from anon, authenticated;
grant all on public.relay_reach_asks to service_role;

create function public.relay_reach(vehicle text, ahead_m real)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  ask_window interval := make_interval(mins => (select c.relay_reach_ask_min from public.app_config c));
  liveness interval := make_interval(secs => (select c.relay_liveness_s from public.app_config c));
  slack real := (select c.relay_reach_slack_m from public.app_config c);
  earlier public.relay_reach_asks%rowtype;
  farthest real;
  result text;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not (public.may_participate() and public.may_use_live_map()) then
    raise exception 'live map not allowed' using errcode = '42501';
  end if;
  if relay_reach.ahead_m is null or relay_reach.ahead_m < 0 then
    raise exception 'ahead_m must be 0 or more' using errcode = '22023';
  end if;

  -- One answer per multicab per window: the same answer again, whatever distance is sent
  select * into earlier
    from public.relay_reach_asks a
   where a.user_id = uid and a.vehicle_id = relay_reach.vehicle and a.asked_at > now() - ask_window;
  if found then return earlier.answer; end if;

  select max(r.left_m) into farthest
    from public.relay_sessions r
   where r.vehicle_id = relay_reach.vehicle and r.last_seen > now() - liveness;
  if farthest is null then return null; end if;

  result := case when farthest + slack >= relay_reach.ahead_m then 'passes' else 'ends_before' end;
  insert into public.relay_reach_asks as a (user_id, vehicle_id, asked_at, answer)
  values (uid, relay_reach.vehicle, now(), result)
  on conflict (user_id, vehicle_id) do update set asked_at = excluded.asked_at, answer = excluded.answer;
  return result;
end;
$$;

revoke execute on function public.relay_reach(text, real) from public, anon;
grant execute on function public.relay_reach(text, real) to authenticated;
