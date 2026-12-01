-- A retired driver phone is reached even when the gateway cannot send at the moment (owner,
-- 2026-12-01). Until now a retire text that failed 3 times in a row (within about half a minute) was
-- given up for good, and SMS was the only way to tell the phone; on 2026-12-01 every notice since
-- 2026-11-25 had failed on the gateway, so retired phones kept showing their beacon as on.
--
-- 1. Notices are retried. A notice ("approved", "retired") that fails, or whose claim lapses, goes
--    back to the queue after notice_retry_s (sms_outbox.retry_at), until it expires (24 h). Heatmap
--    messages keep the 3-try rule. New five-argument worker_claim and worker_result; the
--    four-argument ones stay (migrations remove nothing) for a worker not yet redeployed.
-- 2. The signed retire text is kept on the phone's row (driver_devices.retire_notice), made by
--    admin_retire_device with the phone's own key just before it wipes the key. Any retire path keeps
--    it: the console, scripts/retire-device.ts and a re-registration that replaces a phone. The
--    driver app asks for it whenever it has internet (driver_retire_notice, through the
--    driver-registration Edge Function) and checks the signature itself, as it does for the SMS.
-- 3. A driver may leave Tunton from the driver app (driver_leave): a request signed with the phone's
--    key, HM2|LEAVE|<device id>|<mac>, retires the phone as the console does. The admin activity list
--    shows it as a retire "left by driver".
--
-- Backfill: phones retired before this keep the retire text from their newest retire notice; notices
-- that failed and have not expired go back to the queue.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------
alter table public.sms_outbox add column retry_at timestamptz;

alter table public.driver_devices add column retire_notice text
  check (retire_notice ~ '^HM2\|RETIRED\|[A-Z0-9-]{1,24}\|[0-9A-F]{8}$');

-- ---------------------------------------------------------------------------
-- 1. Notices are retried until they expire
-- ---------------------------------------------------------------------------
create function public.worker_claim(gateway text, max_rows integer, lease_s integer, max_attempts integer, notice_retry_s integer)
returns table (id bigint, to_e164 text, encoding text, body_text text, body_b64 text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not exists (select 1 from public.gateways g where g.gateway_id = gateway and g.active) then
    raise exception 'unknown or inactive gateway' using errcode = '42501';
  end if;
  update public.sms_outbox o
  set status = case when o.kind = 'notice' or o.attempts < max_attempts then 'queued' else 'failed' end,
      retry_at = case when o.kind = 'notice' then now() + make_interval(secs => notice_retry_s) else null end,
      error = coalesce(o.error, 'lease expired'),
      claimed_at = null
  where o.status = 'claimed' and o.claimed_at < now() - make_interval(secs => lease_s);
  update public.sms_outbox o set status = 'expired' where o.status = 'queued' and o.expires_at <= now();

  return query
  with picked as (
    select o.id, coalesce(o.to_e164, d.phone_e164) as addressee
    from public.sms_outbox o
    left join public.driver_devices d on d.device_id = o.device_id
    where o.status = 'queued' and (o.device_id is null or d.active) and (o.retry_at is null or o.retry_at <= now())
    order by o.created_at, o.id
    limit max_rows
    for update of o skip locked
  )
  update public.sms_outbox o
  set status = 'claimed', claimed_at = now(), gateway_id = gateway, attempts = least(o.attempts + 1, 32767), retry_at = null
  from picked p
  where o.id = p.id
  returning o.id, p.addressee, o.encoding, o.body_text, o.body_b64;
end;
$$;

create function public.worker_result(message_id bigint, gateway text, result text, error_text text, max_attempts integer, notice_retry_s integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  changed integer;
begin
  if result = 'sent' then
    update public.sms_outbox o set status = 'sent', sent_at = now(), error = null
    where o.id = message_id and o.gateway_id = gateway and o.status = 'claimed';
  elsif result = 'delivered' then
    update public.sms_outbox o set status = 'delivered', delivered_at = now(), sent_at = coalesce(o.sent_at, now())
    where o.id = message_id and o.gateway_id = gateway and o.status in ('claimed', 'sent');
  elsif result = 'failed' then
    update public.sms_outbox o
    set status = case when o.kind = 'notice' or o.attempts < max_attempts then 'queued' else 'failed' end,
        retry_at = case when o.kind = 'notice' then now() + make_interval(secs => notice_retry_s) else null end,
        error = left(coalesce(error_text, 'failed'), 200),
        claimed_at = null
    where o.id = message_id and o.gateway_id = gateway and o.status = 'claimed';
  else
    raise exception 'result must be sent, delivered or failed' using errcode = '22023';
  end if;
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. The retire text is kept on the phone's row. Otherwise as in 20261122000000_abang_shared_plate.sql.
-- ---------------------------------------------------------------------------
create or replace function public.admin_retire_device(device text, new_beacon_secret text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  vehicle text;
  sms_secret_id uuid;
  sms_key text;
  signed_part text;
  notice text;
  beacon_id uuid;
begin
  if new_beacon_secret is not null and new_beacon_secret !~ '^[0-9a-f]{64}$' then
    raise exception 'secrets must be 64 lower-case hex characters' using errcode = '22023';
  end if;
  select d.vehicle_id, d.sms_key_id into vehicle, sms_secret_id from public.driver_devices d where d.device_id = device and d.active for update;
  if not found then return false; end if;

  -- Signed with the phone's own key, as console_retire signs the SMS, before the key is wiped
  select s.decrypted_secret into sms_key from vault.decrypted_secrets s where s.id = sms_secret_id;
  if sms_key is not null and device ~ '^[A-Z0-9-]{1,24}$' then
    signed_part := 'HM2|RETIRED|' || device;
    notice := signed_part || '|' || upper(left(encode(extensions.hmac(signed_part, sms_key, 'sha256'), 'hex'), 8));
  end if;

  update public.driver_devices d set active = false, retired_at = now(), retire_notice = notice where d.device_id = device;
  update public.sms_outbox o set status = 'expired', error = 'device retired' where o.device_id = device and o.status in ('queued', 'claimed');
  perform vault.update_secret(sms_secret_id, 'retired ' || gen_random_uuid()::text);
  update public.driver_registrations r set full_name = null where r.device_id = device;

  -- Abang: the other drivers of this multicab keep its beacon working
  if new_beacon_secret is not null
     and not exists (select 1 from public.driver_devices d where d.vehicle_id = vehicle and d.active) then
    select b.secret_id into beacon_id from public.vehicle_beacons b where b.vehicle_id = vehicle;
    if found then
      perform vault.update_secret(beacon_id, new_beacon_secret);
      update public.vehicle_beacons b set rotated_at = now() where b.vehicle_id = vehicle;
    end if;
  end if;
  return true;
end;
$$;

-- The driver app's online check: the retire text of a retired phone, or null (active or unknown).
-- Only the phone holding the key can check it, so handing it out tells nobody else anything useful.
create function public.driver_retire_notice(device text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select d.retire_notice from public.driver_devices d where d.device_id = device and not d.active;
$$;

-- ---------------------------------------------------------------------------
-- 3. A driver leaves Tunton from the driver app
-- ---------------------------------------------------------------------------
-- left: retired now; gone: already retired (the phone may forget its request); bad_signature: the
-- request was not signed with this phone's key; unknown: no such phone
create function public.driver_leave(device text, mac text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_active boolean;
  sms_secret_id uuid;
  sms_key text;
begin
  if device !~ '^DRV-[0-9]{4}$' or mac !~ '^[0-9A-F]{8}$' then return 'unknown'; end if;
  select d.active, d.sms_key_id into is_active, sms_secret_id from public.driver_devices d where d.device_id = device for update;
  if not found then return 'unknown'; end if;
  if not is_active then return 'gone'; end if;
  select s.decrypted_secret into sms_key from vault.decrypted_secrets s where s.id = sms_secret_id;
  if sms_key is null
     or upper(left(encode(extensions.hmac('HM2|LEAVE|' || device, sms_key, 'sha256'), 'hex'), 8)) <> mac then
    return 'bad_signature';
  end if;
  -- Read by the admin log trigger, for this transaction only
  perform set_config('tunton.retired_by', 'driver', true);
  perform public.admin_retire_device(device, encode(extensions.gen_random_bytes(32), 'hex'));
  return 'left';
end;
$$;

-- The admin log says when the driver left. Otherwise as in 20261122000003_admin_log.sql.
create or replace function public.log_device_retired()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.active and not new.active then
    insert into public.admin_log (actor, action, target, detail)
    values ((select auth.uid()), 'retire', new.device_id,
            case when coalesce(current_setting('tunton.retired_by', true), '') = 'driver'
                 then new.vehicle_id || ' · left by driver'
                 else new.vehicle_id end);
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Backfill
-- ---------------------------------------------------------------------------
update public.driver_devices d
set retire_notice = (
  select o.body_text
  from public.sms_outbox o
  where o.kind = 'notice'
    and o.body_text ~ '^HM2\|RETIRED\|[A-Z0-9-]{1,24}\|[0-9A-F]{8}$'
    and split_part(o.body_text, '|', 3) = d.device_id
  order by o.created_at desc
  limit 1
)
where not d.active and d.retire_notice is null;

update public.sms_outbox o
set status = 'queued', retry_at = now(), claimed_at = null
where o.kind = 'notice' and o.status = 'failed' and o.expires_at > now();

-- ---------------------------------------------------------------------------
-- Grants. Functions are executable by PUBLIC by default.
-- ---------------------------------------------------------------------------
revoke execute on function public.worker_claim(text, integer, integer, integer, integer) from public, anon, authenticated;
revoke execute on function public.worker_result(bigint, text, text, text, integer, integer) from public, anon, authenticated;
revoke execute on function public.driver_retire_notice(text) from public, anon, authenticated;
revoke execute on function public.driver_leave(text, text) from public, anon, authenticated;
revoke execute on function public.admin_retire_device(text, text) from public, anon, authenticated;
revoke execute on function public.log_device_retired() from public, anon, authenticated;

grant execute on function public.worker_claim(text, integer, integer, integer, integer) to service_role;
grant execute on function public.worker_result(bigint, text, text, text, integer, integer) to service_role;
grant execute on function public.driver_retire_notice(text) to service_role;
grant execute on function public.driver_leave(text, text) to service_role;
grant execute on function public.admin_retire_device(text, text) to service_role;
