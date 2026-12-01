// Static checks on the migration text. They catch a forgotten security statement, but they do NOT
// prove what the database enforces: that needs the live project (tests/integration, S4 part 2).

import * as fs from 'node:fs';
import * as path from 'node:path';

import { BEACON_PAYLOAD_VERSION, BEACON_SLOT_S, BEACON_SLOT_TOLERANCE, BEACON_VERIFY_PER_MIN, SMS_SEQ_MODULUS } from '../config';

const ROOT = path.join(__dirname, '..', '..', '..');
const MIGRATIONS = path.join(ROOT, 'supabase', 'migrations');

const FILES = fs
  .readdirSync(MIGRATIONS)
  .filter((name) => name.endsWith('.sql'))
  .sort();
// DR3's migration and its later fixes, DRG2's driver registration, and the retire notice (text, then data)
const DRIVER_SIDE = '20261013000000_driver_side.sql';
const DRIVER_REGISTRATION = '20261027000000_driver_registration.sql';
const RETIRE_NOTICE = '20261028000000_retire_notice.sql';
const RETIRE_NOTICE_DATA = '20261029000000_retire_notice_data.sql';
// 2026-11-19 (owner): the LTFRB selfie registration, which keeps a registering driver's name
const LTFRB_REGISTRATION = '20261119000000_ltfrb_selfie_registration.sql';
// 2026-11-22 (owner): abang, several drivers on one plate
const ABANG = '20261122000000_abang_shared_plate.sql';
// 2026-11-23 (owner): a plain Approve or Reject (console_decide still clears a rejected driver's name)
const PLAIN_DECISION = '20261123000003_plain_registration_decision.sql';
// 2026-12-01: retire texts retried, the retire text kept for the online check, and a driver leaving
const RETIRE_REACH = '20261201000000_driver_retire_reach.sql';
const DRIVER_SIDE_FILES = FILES.filter(
  (name) =>
    name.startsWith('20261013') ||
    name === DRIVER_REGISTRATION ||
    name === RETIRE_NOTICE ||
    name === RETIRE_NOTICE_DATA ||
    name === LTFRB_REGISTRATION ||
    name === ABANG ||
    name === PLAIN_DECISION ||
    name === RETIRE_REACH,
);
// The one drop in the migrations: abang replaces the one-phone-per-vehicle index (a rule, not data)
const ALLOWED_DROP = 'drop index if exists public.driver_devices_one_active_per_vehicle';

const read = (names: string[]) =>
  names
    .map((name) => fs.readFileSync(path.join(MIGRATIONS, name), 'utf8'))
    .join('\n')
    // Drop comments, so a word in a comment cannot satisfy or fail a check
    .replace(/--.*$/gm, '')
    .toLowerCase();

const sql = read(FILES);
// The commuter side, where no table may hold a rider's personal details
const riderSql = read(FILES.filter((name) => !DRIVER_SIDE_FILES.includes(name)));
// DR3: the driver side (driver SIM numbers, the SMS queue), server-only
const driverSql = read([DRIVER_SIDE]);
const DRIVER_SIDE_TABLES = [
  'public.vehicle_beacons',
  'public.driver_devices',
  'public.gateways',
  'public.sms_outbox',
  'public.sms_dispatch_state',
  'public.ops_alerts',
];

// Function bodies ($$ ... $$) are checked on their own; outside them, statements split on ';'
const bodies = [...sql.matchAll(/\$\$([\s\S]*?)\$\$/g)].map((match) => match[1]);
const outside = sql.replace(/\$\$[\s\S]*?\$\$/g, '$$body$$');
const statements = outside.split(';').map((s) => s.replace(/\s+/g, ' ').trim());
const functions = statements.filter((s) => s.startsWith('create function'));
const tables = [...sql.matchAll(/create table (public\.\w+)/g)].map((match) => match[1]);
const CLIENT_ROLES = /\b(anon|authenticated|public)\b/;

const grantsOn = (table: string) => statements.filter((s) => s.startsWith('grant ') && s.includes(` on ${table} `));
const clientGrantsOn = (table: string) =>
  grantsOn(table).filter((s) => CLIENT_ROLES.test(s.slice(s.indexOf(' to ') + 4)));
const policiesOn = (table: string) => statements.filter((s) => s.startsWith('create policy') && s.includes(` on ${table} `));

describe('migration: tables', () => {
  it('creates the commuter-side tables (SB1), with the allowlist renamed to team_accounts', () => {
    expect(tables).toEqual(
      expect.arrayContaining([
        'public.app_config',
        'public.team_accounts',
        'public.profiles',
        'public.vehicles',
        'public.telemetry_latest',
        'public.telemetry_raw',
        'public.telemetry_ingest_log',
        'public.checkins',
        'public.energy_ledger',
        'public.feed_posts',
        'public.feed_flags',
        'public.feed_review_queue',
      ]),
    );
    expect(sql).not.toContain('telemetry_writers');
  });

  it('app_config holds the agreed rules', () => {
    for (const rule of [
      /night_start\s+time not null default '21:00'/,
      /night_end\s+time not null default '04:59'/,
      /night_tz\s+text not null default 'asia\/manila'/,
      /energy_wallet_cap\s+numeric\(4, 1\) not null default 5/,
      /energy_gps_report\s+numeric\(4, 1\) not null default 1\.0/,
      /energy_no_gps_report\s+numeric\(4, 1\) not null default 0\.5/,
      /energy_checkin\s+numeric\(4, 1\) not null default 0\.3/,
      /energy_passive_interval_h\s+smallint not null default 12/,
      /energy_passive_daily_max\s+smallint not null default 2/,
      /tracking_session_min\s+smallint not null default 30/,
      /feed_lifetime_min\s+smallint not null default 60/,
      /feed_flag_hide_count\s+smallint not null default 3/,
      /checkin_lifetime_min\s+smallint not null default 15/,
      /trust_badge_points smallint not null default 5/,
      /trust_daily_max smallint not null default 3/,
    ]) {
      expect(sql).toMatch(rule);
    }
  });

  it('profiles hold the user id and a 3 to 20 character unique username only', () => {
    const body = sql.slice(sql.indexOf('create table public.profiles'));
    const columns = body.slice(0, body.indexOf(');'));
    expect(columns).toMatch(/username\s+text unique check \(username ~ '\^\[a-za-z0-9_\]\{3,20\}\$'\)/);
    for (const word of ['gender', 'avatar', 'fare', 'destination', 'email']) expect(columns).not.toContain(word);
  });

  it('feed posts carry no coordinates and no free text, and clients never see user_id', () => {
    const body = sql.slice(sql.indexOf('create table public.feed_posts'));
    const columns = body.slice(0, body.indexOf(');'));
    expect(columns).not.toMatch(/\blat\b|\blon\b|\btext\s+text\b|message|comment/);
    expect(columns).toMatch(/phrase\s+text not null check \(phrase in \('full', 'few_seats', 'not_moving', 'heavy_traffic', 'loading'\)\)/);
    // B6 added stop_code and author_trusted in grants of their own, RL2a live_map, 2026-11-05 ended
    const grants = clientGrantsOn('public.feed_posts');
    expect(grants).toHaveLength(5);
    for (const grant of grants) {
      expect(grant).toMatch(/^grant select \(/);
      expect(grant).not.toContain('user_id');
    }
  });

  it('B6: posts name a stop code (never coordinates) and say whether the author was Trusted', () => {
    expect(sql).toMatch(/alter table public.feed_posts\s+add column stop_code text check \(stop_code ~ '\^\[a-z0-9\]\{2,8\}\$'\)/);
    expect(statements).toContain('grant select (stop_code) on public.feed_posts to authenticated');
    expect(statements).toContain('grant select (author_trusted) on public.feed_posts to authenticated');
    expect(statements).toContain('grant execute on function public.post_report(text, text, text, text, boolean, text) to authenticated');
    expect(statements).toContain('grant execute on function public.post_report(text, text, text, text, boolean, text, text) to authenticated');
  });

  it('B6: trust points live on the profile and only server triggers change them', () => {
    expect(sql).toMatch(/add column trust_points integer not null default 0 check \(trust_points >= 0\)/);
    for (const fn of ['trust_award(uuid)', 'trust_on_checkin()', 'trust_on_post()', 'trust_on_flag()']) {
      expect(statements).toContain(`revoke execute on function public.${fn} from public, anon, authenticated`);
      expect(statements.some((s) => s.startsWith(`grant execute on function public.${fn}`))).toBe(false);
    }
    // Plus the device ban's trigger (2026-11-22), which moves suspensions, not trust points
    expect(statements.filter((s) => s.startsWith('create trigger')).map((s) => s.split(' ')[2])).toEqual([
      'checkins_trust',
      'feed_posts_trust',
      'feed_flags_trust',
      'profiles_share_device_suspension',
      // The admin action log (2026-11-22), which only records
      'driver_registrations_log_decision',
      'driver_devices_log_retired',
      'driver_settings_log_pin',
    ]);
  });

  it('B4: the phrase is optional later, and still only a preset when given', () => {
    expect(statements).toContain('alter table public.feed_posts alter column phrase drop not null');
    expect(sql).not.toMatch(/drop constraint[^;]*phrase/);
  });

  it('gives telemetry_latest the verification columns with safe defaults', () => {
    expect(sql).toMatch(/verified\s+boolean not null default false/);
    expect(sql).toMatch(/verification_reasons\s+jsonb not null default '\[\]'::jsonb/);
  });

  it('stores no rider category, name, email or phone in any table; the avatar only as its preset number', () => {
    for (const word of ['classification', 'email', 'discount']) {
      expect(sql).not.toContain(word);
    }
    // A name is kept for registering drivers only (2026-11-19, the LTFRB document), never for a rider
    expect(riderSql).not.toContain('full_name');
    const withName = [...sql.matchAll(/alter table (public\.\w+)\s+add column full_name/g)].map((match) => match[1]);
    expect(withName).toEqual(['public.driver_registrations']);
    // 2026-11-13 (Emjay): the avatar follows the account as profiles.avatar_id, nothing else of it
    expect([...sql.matchAll(/\bavatar\w*/g)].map((match) => match[0]).filter((word) => word !== 'avatar' && word !== 'avatar_id')).toEqual([]);
    // The driver side (20261013000000_driver_side, 20261027000000_driver_registration) keeps the
    // numbers of driver phones, SMS gateways and registering drivers, never a rider's
    const withPhone = [...sql.matchAll(/create table (public\.\w+) \(([\s\S]*?)\);/g)]
      .filter((match) => match[2].includes('phone'))
      .map((match) => match[1]);
    expect(withPhone).toEqual(['public.driver_devices', 'public.gateways', 'public.registration_checks', 'public.driver_registrations']);
    // Phone numbers exist only on the driver side (driver and gateway SIMs), never for riders
    expect(riderSql).not.toContain('phone');
  });

  it('keeps the user id out of telemetry_latest, so rider identity cannot reach the map', () => {
    const body = sql.slice(sql.indexOf('create table public.telemetry_latest'));
    expect(body.slice(0, body.indexOf(');'))).not.toContain('user_id');
  });
});

describe('migration: row level security and grants', () => {
  it.each(tables)('%s enables row level security', (table) => {
    expect(statements).toContain(`alter table ${table} enable row level security`);
  });

  it.each(tables)('%s revokes default access from client roles and grants the service role', (table) => {
    expect(statements).toContain(`revoke all on ${table} from anon, authenticated`);
    expect(statements).toContain(`grant all on ${table} to service_role`);
  });

  it('never grants anything to anon or to public', () => {
    const toAnon = statements.filter((s) => s.startsWith('grant ') && /\bto\b.*\b(anon|public)\b/.test(s));
    expect(toAnon).toEqual([]);
  });

  it('telemetry_latest is read-only for clients: one SELECT grant, one SELECT policy, no write', () => {
    expect(clientGrantsOn('public.telemetry_latest')).toEqual(['grant select on public.telemetry_latest to authenticated']);
    const policies = policiesOn('public.telemetry_latest');
    expect(policies).toHaveLength(1);
    expect(policies[0]).toContain('for select to authenticated');
    expect(policies[0]).toContain('v.active');
    expect(policies[0]).toContain('public.is_team_account()');
  });

  it('vehicles is read-only for clients and limited to active vehicles', () => {
    expect(clientGrantsOn('public.vehicles')).toEqual(['grant select on public.vehicles to authenticated']);
    const policies = policiesOn('public.vehicles');
    expect(policies).toHaveLength(1);
    expect(policies[0]).toMatch(/for select to authenticated using \(active and \(select public\.is_team_account\(\)\)\)/);
  });

  it('server-only tables are invisible to clients: no grant and no policy', () => {
    for (const table of [
      'public.team_accounts',
      'public.telemetry_ingest_log',
      'public.telemetry_raw',
      'public.feed_flags',
      'public.feed_review_queue',
      ...DRIVER_SIDE_TABLES,
    ]) {
      expect(clientGrantsOn(table)).toEqual([]);
      expect(policiesOn(table)).toEqual([]);
    }
  });

  it('clients only read tables: every client grant is SELECT; writes go through functions', () => {
    for (const table of tables) {
      for (const grant of clientGrantsOn(table)) expect(grant).toMatch(/^grant select\b/);
    }
  });

  it('own-row tables let a user read only their own rows', () => {
    for (const table of ['public.profiles', 'public.checkins', 'public.energy_ledger']) {
      const policies = policiesOn(table);
      expect(policies).toHaveLength(1);
      expect(policies[0]).toContain('for select to authenticated using (user_id = (select auth.uid()))');
    }
  });

  it('the live map hides moving vehicles during Night Mode, on the server', () => {
    expect(policiesOn('public.telemetry_latest')[0]).toContain('not public.is_night(now())');
  });

  it('every function is security definer with an empty search_path, and only signed-in users may run it', () => {
    expect(functions.length).toBeGreaterThanOrEqual(14);
    for (const fn of functions) {
      expect(fn).toContain('security definer');
      expect(fn).toContain("set search_path = ''");
      const name = /create function (public\.\w+\([^)]*\))/.exec(fn)![1].replace(/\s*\w+\s+(\w+)(,|\))/g, '$1$2');
      expect(statements.some((s) => s.startsWith(`revoke execute on function ${name.replace(/\(.*$/, '')}`) && / from public, anon/.test(s))).toBe(true);
    }
  });

  it('team-only functions check the allowlist; the internal earn function is not callable by clients', () => {
    expect(statements).toContain('revoke execute on function public.energy_earn(text, text) from public, anon, authenticated');
    expect(statements.some((s) => s.startsWith('grant execute on function public.energy_earn'))).toBe(false);
    const teamOnly = bodies.filter((body) => body.includes('team accounts only in v0'));
    expect(teamOnly.length).toBeGreaterThanOrEqual(6);
  });

  it('delete_my_account removes the profile, ledger, check-ins, posts and flags of the caller', () => {
    const body = bodies.find((b) => b.includes('delete from auth.users'))!;
    for (const table of ['feed_flags', 'feed_posts', 'checkins', 'energy_ledger', 'profiles']) {
      expect(body).toContain(`delete from public.${table} where user_id = uid`);
    }
  });

  it('every policy names the authenticated role, never anon or public', () => {
    const policies = statements.filter((s) => s.startsWith('create policy'));
    expect(policies.length).toBeGreaterThan(0);
    for (const policy of policies) expect(policy).toMatch(/ to authenticated /);
  });

  it('open sign-up: the commuter functions and the live map take any participant; publishing positions stays team-only', () => {
    expect(sql).toMatch(/alter table public.app_config add column open_signup boolean not null default true/);
    expect(bodies.filter((body) => body.includes('sign in to take part')).length).toBeGreaterThanOrEqual(6);
    expect(statements.filter((s) => s.startsWith('alter policy') && s.includes('may_participate()')).length).toBe(2);
    const ingest = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', 'ingest', 'index.ts'), 'utf8');
    expect(ingest).toMatch(/from\('team_accounts'\)/);
  });

  it('night feed delay (PRD 10.4): a post naming a stop, posted at night, waits for others but not its author', () => {
    expect(sql).toMatch(/add column night_feed_delay_min int not null default 2/);
    const feed = statements.filter((s) => s.startsWith('alter policy "feed_posts:'));
    expect(feed).toHaveLength(2);
    for (const policy of feed) {
      expect(policy).toContain('stop_code is null');
      expect(policy).toContain('user_id = (select auth.uid())');
      expect(policy).toContain('not public.is_night(created_at)');
      expect(policy).toContain('night_feed_delay_min');
    }
  });

  it('night Crowdsource (2026-10-31, option a): only authors who relayed before; live map and own posts untouched', () => {
    expect(sql).toMatch(/add column author_relayed_before boolean not null default false/);
    const feed = statements.filter((s) => s.startsWith('alter policy "feed_posts:')).pop()!;
    expect(feed).toMatch(/live_map\s+or author_relayed_before\s+or user_id = \(select auth\.uid\(\)\)\s+or not public\.is_night\(now\(\)\)/);
    // The newest trust_on_post keeps the badge and the point, and stamps the new flag from unhidden posts
    const last = [...sql.matchAll(/create (?:or replace )?function public\.trust_on_post\(\)[^$]*\$\$([\s\S]*?)\$\$/g)].pop()![1];
    expect(last).toContain('new.author_trusted');
    expect(last).toContain('public.trust_award(new.user_id)');
    expect(last).toMatch(/new\.author_relayed_before := exists[\s\S]*not f\.hidden/);
  });

  it('2026-11-13: the live map is open to every signed-in account again (switchable); the night rule stays', () => {
    const last = (table: string) => statements.filter((s) => s.startsWith(`alter policy "${table}:`) && s.includes(' using ')).pop() ?? '';
    expect(last('vehicles')).toContain('public.may_use_live_map()');
    expect(last('telemetry_latest')).toContain('public.may_use_live_map()');
    expect(last('telemetry_latest')).toContain('not public.is_night(now())');
    expect(sql).toMatch(/rename to "telemetry_latest: live map users read active vehicles"/);
    expect(sql).toMatch(/rename to "vehicles: live map users read active vehicles"/);
  });

  it('Night Mode (Emjay, 2026-11-03): the last telemetry_latest rule hides every vehicle at night, standing ones too', () => {
    const last = statements.filter((s) => s.startsWith('alter policy "telemetry_latest:') && s.includes(' using ')).pop() ?? '';
    expect(last).toContain('and not public.is_night(now())');
    expect(last).not.toContain('stationary_speed_kmh');
  });

  it('ST2-D2: the last Energy switch makes tracking cost Energy again (applied live; kept, Emjay 2026-10-12)', () => {
    const switches = statements.filter((s) => s.startsWith('update public.app_config set energy_enabled'));
    expect(switches.pop()).toBe('update public.app_config set energy_enabled = true');
  });

  it('CA1.1: check-ins spend 0.3 a route before they count; GPS relays and waiting refill; every account starts full', () => {
    expect(sql).toMatch(/add column energy_checkin_route_cost numeric\(4, 1\) not null default 0\.3/);
    expect(sql).toMatch(/add column energy_welcome numeric\(4, 1\) not null default 5/);
    expect(statements.filter((s) => s.startsWith('update public.app_config set energy_no_gps_report')).pop()).toBe('update public.app_config set energy_no_gps_report = 0');
    expect(statements).toContain('revoke execute on function public.energy_charge_checkin(int, text) from public, anon, authenticated');
    expect(statements.some((s) => s.startsWith('grant execute on function public.energy_charge_checkin'))).toBe(false);
    // The newest check_in and check_in_routes charge before inserting, and no longer earn
    for (const name of ['public.check_in(', 'public.check_in_routes(']) {
      const last = [...sql.matchAll(/create (?:or replace )?function ([\w.]+\()[^$]*\$\$([\s\S]*?)\$\$/g)].filter((m) => m[1] === name).pop()![2];
      expect(last.indexOf('energy_charge_checkin')).toBeGreaterThan(-1);
      expect(last.indexOf('energy_charge_checkin')).toBeLessThan(last.indexOf('insert into public.checkins'));
      expect(last).not.toContain("energy_earn('checkin'");
    }
  });

  it('publishes telemetry_latest, and only it, to Realtime', () => {
    const published = statements.filter((s) => s.startsWith('alter publication supabase_realtime'));
    expect(published).toEqual(['alter publication supabase_realtime add table public.telemetry_latest']);
  });

  it('contains no destructive statement (apart from the one index abang replaces)', () => {
    expect(statements.filter((s) => /^(drop|truncate|delete) /.test(s) && s !== ALLOWED_DROP)).toEqual([]);
    expect(statements.filter((s) => s === ALLOWED_DROP)).toHaveLength(1);
  });
});

describe('migration: driver side (DR3)', () => {
  const driverStatements = driverSql
    .replace(/\$\$[\s\S]*?\$\$/g, '$$body$$')
    .split(';')
    .map((s) => s.replace(/\s+/g, ' ').trim());
  const driverFunctions = driverStatements
    .filter((s) => s.startsWith('create function'))
    .map((s) => /create function public\.(\w+)/.exec(s)![1]);
  const tableBody = (table: string) => {
    const body = driverSql.slice(driverSql.indexOf(`create table ${table} (`));
    return body.slice(0, body.indexOf(');'));
  };

  it('creates the driver-side tables, all server-only', () => {
    expect(tables).toEqual(expect.arrayContaining(DRIVER_SIDE_TABLES));
    for (const table of DRIVER_SIDE_TABLES) {
      expect(clientGrantsOn(table)).toEqual([]);
      expect(policiesOn(table)).toEqual([]);
    }
  });

  it('leaves the commuter tables alone: vehicles, which signed-in users read, gains no column', () => {
    expect(driverStatements.filter((s) => s.startsWith('alter table') && !s.endsWith('enable row level security'))).toEqual([]);
    expect(driverStatements.filter((s) => /^(alter|create) policy/.test(s))).toEqual([]);
  });

  it('keeps secrets in Vault: tables hold only Vault ids, never a secret, key or token', () => {
    for (const table of DRIVER_SIDE_TABLES) expect(tableBody(table)).not.toMatch(/\b(secret|sms_key|token)\s+text\b/);
    expect(tableBody('public.vehicle_beacons')).toMatch(/secret_id\s+uuid not null/);
    expect(tableBody('public.driver_devices')).toMatch(/sms_key_id\s+uuid not null/);
    expect(tableBody('public.gateways')).toContain("token_hash         text not null check (token_hash ~ '^[0-9a-f]{64}$')");
  });

  it('holds driver numbers only in the two server-only tables, in E.164', () => {
    expect(DRIVER_SIDE_TABLES.filter((table) => tableBody(table).includes('phone_e164'))).toEqual(['public.driver_devices', 'public.gateways']);
    expect(tableBody('public.driver_devices')).toContain(String.raw`phone_e164      text not null check (phone_e164 ~ '^\+639[0-9]{9}$')`);
  });

  it('lets only the service role run the worker and admin functions; vault_put is internal', () => {
    expect(driverFunctions).toHaveLength(14);
    expect(driverStatements).toContain('revoke execute on function public.vault_put(text, text, text) from public, anon, authenticated');
    expect(driverStatements.some((s) => s.startsWith('grant execute on function public.vault_put'))).toBe(false);
    for (const name of driverFunctions.filter((fn) => fn !== 'vault_put')) {
      expect(name).toMatch(/^(worker|admin)_/);
      const revoke = driverStatements.find((s) => s.startsWith(`revoke execute on function public.${name}(`));
      expect(revoke).toMatch(/ from public, anon, authenticated$/);
      const grants = driverStatements.filter((s) => s.startsWith(`grant execute on function public.${name}(`));
      expect(grants).toHaveLength(1);
      expect(grants[0]).toMatch(/ to service_role$/);
    }
  });

  it('wraps sequence numbers at the protocol modulus and keeps one active phone per vehicle', () => {
    expect(driverSql).toContain(`% ${SMS_SEQ_MODULUS}`);
    expect(driverSql).toContain(`last_seq        integer check (last_seq between 0 and ${SMS_SEQ_MODULUS - 1})`);
    expect(driverSql).toContain('create unique index driver_devices_one_active_per_vehicle on public.driver_devices (vehicle_id) where active');
  });

  it('fix 20261013000001: an alert kind may contain digits (latency_p90)', () => {
    const fix = read(['20261013000001_ops_alerts_kind.sql']);
    expect(fix).toContain("add constraint ops_alerts_kind_check check (kind ~ '^[a-z0-9_]{1,40}$')");
    expect(new RegExp('^[a-z0-9_]{1,40}$').test('latency_p90')).toBe(true);
  });

  it('counts waiting commuters by the same rule as checkin_counts', () => {
    const body = bodies.find((b) => b.includes('from public.checkins c') && b.includes('count(*)::bigint') && b.includes('group by c.route_id'));
    expect(body).toContain('c.expires_at > now()');
  });
});

describe('migration: boarding detection (DR8)', () => {
  const beaconSql = read(['20261014000000_beacon_verify.sql']);
  const body = (fn: string) => {
    const start = beaconSql.indexOf(`create function public.${fn}(`);
    const rest = beaconSql.slice(start);
    return rest.slice(0, rest.indexOf('$$;', rest.indexOf('as $$')));
  };

  it('verify_beacon is for signed-in users only: one grant, to authenticated', () => {
    expect(statements).toContain('revoke execute on function public.verify_beacon(text) from public, anon');
    expect(statements.filter((s) => s.startsWith('grant execute on function public.verify_beacon'))).toEqual(['grant execute on function public.verify_beacon(text) to authenticated']);
    expect(body('verify_beacon')).toContain('public.may_participate()');
  });

  it('the check that reads the secrets is internal: no client may call beacon_check', () => {
    expect(statements).toContain('revoke execute on function public.beacon_check(text) from public, anon, authenticated');
    expect(statements.some((s) => s.startsWith('grant execute on function public.beacon_check'))).toBe(false);
    expect(body('beacon_check')).toContain('vault.decrypted_secrets');
    // Only the vehicle, its route and plate (and a status) ever leave it
    expect(beaconSql).toContain('returns table (vehicle_id text, route_id text, plate text, status text)');
  });

  it('checks codes by the shared rule: version, 60 s slots, one slot either side', () => {
    const check = body('beacon_check');
    expect(check).toContain(`code_version <> ${BEACON_PAYLOAD_VERSION}`);
    expect(check).toContain(`extract(epoch from now()) / ${BEACON_SLOT_S}`);
    expect(check).toContain(`for slot_offset in -${BEACON_SLOT_TOLERANCE}..${BEACON_SLOT_TOLERANCE} loop`);
    expect(check).toContain("extensions.hmac(");
    expect(check).toContain("'sha256'");
  });

  it(`limits a user to ${BEACON_VERIFY_PER_MIN} checks a minute, counted in a server-only table`, () => {
    expect(body('verify_beacon')).toContain(`used > ${BEACON_VERIFY_PER_MIN}`);
    expect(clientGrantsOn('public.beacon_verify_calls')).toEqual([]);
    expect(policiesOn('public.beacon_verify_calls')).toEqual([]);
    expect(beaconSql).toContain('user_id       uuid primary key references auth.users (id) on delete cascade');
  });

  it('answers a bad code with a status, never an exception, so failed checks still count', () => {
    expect(body('verify_beacon')).not.toMatch(/raise exception '%'/);
    expect(body('beacon_check')).not.toContain('raise');
  });

  it('a relay may carry the code: an eight-argument post_report, the beacon without a default; beacon_ok stays server-only', () => {
    expect(statements).toContain('grant execute on function public.post_report(text, text, text, text, boolean, text, text, text) to authenticated');
    expect(beaconSql).toContain('stop text, beacon text, request_key text)');
    expect(beaconSql).not.toMatch(/beacon text default/);
    expect(statements).toContain('alter table public.feed_posts add column beacon_ok boolean');
    expect(statements.some((s) => s.startsWith('grant') && s.includes('beacon_ok'))).toBe(false);
  });
});

describe('migration: Energy for relays (RL2b)', () => {
  const rl2bSql = read(['20261101000000_relay_energy.sql']);
  const body = (fn: string) => {
    const from = rl2bSql.slice(rl2bSql.indexOf(`create or replace function public.${fn}`));
    return from.slice(0, from.indexOf('$$;'));
  };

  it('the live map earns 1.0 and Crowdsource 0.5, with no daily limit for either', () => {
    expect(rl2bSql).toMatch(/energy_live_report numeric\(4, 1\) not null default 1\.0/);
    expect(rl2bSql).toMatch(/energy_feed_report numeric\(4, 1\) not null default 0\.5/);
    expect(rl2bSql).toContain("'live_report', 'feed_report'");
    expect(body('energy_earn')).toContain("if earn_kind not in ('live_report', 'feed_report') then");
    expect(body('post_report')).toContain("case when post_report.live_map then 'live_report' else 'feed_report' end");
  });

  it('refuses the same multicab within relay_same_vehicle_gap_h, before anything is posted', () => {
    expect(rl2bSql).toMatch(/relay_same_vehicle_gap_h smallint not null default 3/);
    const post = body('post_report');
    expect(post).toContain("raise exception 'you already relayed this multicab'");
    expect(post.indexOf('you already relayed')).toBeLessThan(post.indexOf('insert into public.feed_posts'));
    // Still the RL2a gate first
    expect(post.indexOf('beacon_check')).toBeLessThan(post.indexOf('you already relayed'));
  });
});

describe('migration: driver registration (DRG2)', () => {
  const regSql = read([DRIVER_REGISTRATION]);
  const regStatements = regSql
    .replace(/\$\$[\s\S]*?\$\$/g, '$$body$$')
    .split(';')
    .map((s) => s.replace(/\s+/g, ' ').trim());
  const regFunctions = regStatements
    .filter((s) => /^create (or replace )?function/.test(s))
    .map((s) => /function public\.(\w+)/.exec(s)![1]);
  const body = (fn: string) => {
    const rest = regSql.slice(regSql.indexOf(`function public.${fn}(`));
    return rest.slice(0, rest.indexOf('$$;', rest.indexOf('as $$')));
  };
  const grantsOf = (fn: string) => regStatements.filter((s) => s.startsWith(`grant execute on function public.${fn}(`));
  const NEW_TABLES = ['public.admin_accounts', 'public.driver_settings', 'public.registration_checks', 'public.driver_registrations'];

  it('adds four server-only tables', () => {
    expect(tables).toEqual(expect.arrayContaining(NEW_TABLES));
    for (const table of NEW_TABLES) {
      expect(clientGrantsOn(table)).toEqual([]);
      expect(policiesOn(table)).toEqual([]);
    }
  });

  it('stores only hashes: the install token as SHA-256, the admin PIN salted; no secret column', () => {
    for (const table of NEW_TABLES) {
      const start = regSql.indexOf(`create table ${table} (`);
      expect(regSql.slice(start, regSql.indexOf(');', start))).not.toMatch(/\b(secret|sms_key|token|pin)\s+text\b/);
    }
    expect(regSql).toContain("install_token_hash  text not null unique check (install_token_hash ~ '^[0-9a-f]{64}$')");
    expect(regSql).toContain("admin_pin_hash  text check (admin_pin_hash ~ '^[0-9a-f]{64}$')");
  });

  it('the registration functions are for the service role only', () => {
    const registration = regFunctions.filter((fn) => fn.startsWith('registration_'));
    expect(registration).toEqual(['registration_check_start', 'registration_check_verify', 'registration_submit', 'registration_status', 'registration_collect']);
    for (const fn of registration) {
      expect(regStatements.find((s) => s.startsWith(`revoke execute on function public.${fn}(`))).toMatch(/ from public, anon, authenticated$/);
      expect(grantsOf(fn)).toHaveLength(1);
      expect(grantsOf(fn)[0]).toMatch(/ to service_role$/);
    }
  });

  it('every console function is for signed-in callers and checks is_admin first', () => {
    const console_ = regFunctions.filter((fn) => fn.startsWith('console_'));
    expect(console_).toHaveLength(7);
    for (const fn of console_) {
      expect(grantsOf(fn)).toEqual([expect.stringMatching(/ to authenticated$/)]);
      const code = body(fn).replace(/^[\s\S]*?\bbegin\b/, '').trim();
      expect(code.startsWith("if not public.is_admin() then raise exception 'admins only'")).toBe(true);
    }
  });

  it('keeps the photos private: a non-public bucket, JPEG only, 1 MB at most, read and deleted only by the admin', () => {
    expect(regSql).toContain("values ('driver-registrations', 'driver-registrations', false, 1000000, array['image/jpeg'])");
    const policies = regStatements.filter((s) => s.startsWith('create policy'));
    expect(policies).toHaveLength(2);
    for (const policy of policies) {
      expect(policy).toContain('on storage.objects for');
      expect(policy).toContain("bucket_id = 'driver-registrations' and (select public.is_admin())");
    }
    expect(policies.map((p) => / for (\w+) /.exec(p)![1]).sort()).toEqual(['delete', 'select']);
  });

  it('enforces the number-check limits and the wrong-try limit on the server', () => {
    const start = body('registration_check_start');
    for (const reason of ['daily_limit', 'number_limit', 'too_soon']) expect(start).toContain(`raise exception '${reason}'`);
    expect(start).toContain("(c.created_at at time zone 'asia/manila')::date = today");
    expect(body('registration_check_verify')).toContain('open_check.tries >= max_tries');
  });

  it('collects a setup once: only an approved registration, which becomes collected in the same transaction', () => {
    const collect = body('registration_collect');
    expect(collect).toContain("reg.status <> 'approved' then raise exception 'not_approved'");
    expect(collect).toContain('for update');
    expect(collect).toContain("set status = 'collected'");
    expect(collect).toContain('public.admin_provision_driver(');
    expect(collect).toContain('public.admin_retire_device(old_device');
  });

  it('heatmap rows keep their driver phone; other rows go to a number; the gateway reads either', () => {
    expect(regSql).toContain("(kind = 'heatmap' and device_id is not null and route_id is not null and seq is not null and to_e164 is null)");
    const claim = body('worker_claim');
    expect(claim).toContain('coalesce(o.to_e164, d.phone_e164)');
    expect(claim).toContain('(o.device_id is null or d.active)');
  });
});

describe('migration: retire notice as a data SMS (owner, 2026-10-29)', () => {
  const dataSql = read([RETIRE_NOTICE_DATA]);

  it('redefines the two-argument console_retire in place, admin first, without dropping anything', () => {
    expect(dataSql).toContain('create or replace function public.console_retire(device text, notice_ttl_min integer)');
    expect(dataSql).not.toMatch(/\bdrop\b/);
    const code = dataSql.slice(dataSql.indexOf('as $$') + 'as $$'.length).replace(/^[\s\S]*?\bbegin\b/, '').trim();
    expect(code.startsWith("if not public.is_admin() then raise exception 'admins only'")).toBe(true);
    expect(dataSql).toContain('grant execute on function public.console_retire(text, integer) to authenticated');
  });

  it('queues the notice as data, on the bytes the phone decodes, and keeps its text for the log', () => {
    expect(dataSql).toContain("values ('notice', phone, 'data', signed_part || '|' || mac,");
    expect(dataSql).toContain("encode(decode('480200' || lpad(to_hex(length(device)), 2, '0') || encode(convert_to(device, 'utf8'), 'hex') || mac, 'hex'), 'base64')");
    expect(dataSql).toContain('return public.admin_retire_device(device,');
  });
});

describe('migration: relay gate (RL2a)', () => {
  const gateSql = read(['20261023000000_relay_gate.sql']);
  const postReport = 'public.post_report(text, text, text, text, boolean, text, text, boolean, text)';

  it('only the nine-argument post_report is callable; the older versions lose their grant', () => {
    expect(statements).toContain(`grant execute on function ${postReport} to authenticated`);
    for (const old of [
      'public.post_report(text, text, text, text, boolean, text)',
      'public.post_report(text, text, text, text, boolean, text, text)',
      'public.post_report(text, text, text, text, boolean, text, text, text)',
    ]) {
      expect(statements).toContain(`revoke execute on function ${old} from authenticated`);
    }
  });

  it('refuses a relay without a valid beacon code for the same route and vehicle', () => {
    expect(gateSql).toContain("if beacon is null then raise exception 'a registered multicab beacon is needed'");
    expect(gateSql).toMatch(/checked\.status is distinct from 'ok' or checked\.route_id is distinct from route/);
  });

  it('live_map is readable by clients, ended_at is not; old relays with GPS move to the live map', () => {
    expect(statements).toContain('grant select (live_map) on public.feed_posts to authenticated');
    expect(statements.some((s) => s.startsWith('grant') && s.includes('ended_at'))).toBe(false);
    expect(statements).toContain('update public.feed_posts set live_map = with_gps');
  });

  it('a post lapses after the grace minutes unless renewed; only its author renews or ends it', () => {
    expect(gateSql).toMatch(/relay_post_grace_min smallint not null default 15/);
    expect(gateSql).toMatch(/relay_post_revive_min smallint not null default 30/);
    for (const fn of ['renew_report', 'end_report']) {
      expect(statements).toContain(`grant execute on function public.${fn}(bigint) to authenticated`);
      const body = gateSql.slice(gateSql.indexOf(`create function public.${fn}`));
      expect(body.slice(0, body.indexOf('$$;'))).toContain('f.user_id = uid');
    }
    // An ended or hidden post never comes back
    expect(gateSql).toMatch(/f\.ended_at is null\s+and not f\.hidden/);
  });
});

describe('migration: ended Crowdsource relays stay (2026-11-05)', () => {
  const keepSql = read(['20261105000000_relay_end_keep.sql']);
  const body = keepSql.slice(keepSql.indexOf('create or replace function public.end_report'));

  it('clients read whether a relay ended, never when', () => {
    expect(keepSql).toContain('add column ended boolean generated always as (ended_at is not null) stored');
    expect(statements).toContain('grant select (ended) on public.feed_posts to authenticated');
    expect(statements.some((s) => s.startsWith('grant') && s.includes('ended_at'))).toBe(false);
  });

  it('keeps a running Crowdsource post until feed_lifetime_min after it was posted; the rest leave now', () => {
    expect(body).toContain('security definer');
    expect(body).toContain("set search_path = ''");
    expect(body).toContain('f.user_id = uid');
    expect(body).toContain('f.ended_at is null');
    expect(body).toMatch(/when not f\.live_map and f\.expires_at > now\(\)\s+then f\.created_at \+ make_interval\(mins => cfg\.feed_lifetime_min\)/);
    expect(body).toContain('else least(f.expires_at, now())');
    expect(keepSql).not.toMatch(/\bdrop\b/);
  });
});

describe('migration: verified relays (V1a)', () => {
  const sql = read(['20261102000000_relay_verified.sql']);

  it('only the author marks their own running, visible post verified', () => {
    expect(sql).toContain('create function public.verify_report(post bigint)');
    expect(sql).toContain('security definer');
    expect(sql).toContain("set search_path = ''");
    expect(sql).toContain('f.user_id = uid');
    expect(sql).toContain('f.ended_at is null');
    expect(sql).toContain('not f.hidden');
    expect(sql).toContain('set verified = true');
    expect(sql).not.toMatch(/\bdrop\b/);
  });

  it('is callable by signed-in accounts only', () => {
    expect(sql).toContain('revoke execute on function public.verify_report(bigint) from public, anon');
    expect(sql).toContain('grant execute on function public.verify_report(bigint) to authenticated');
  });
});

describe('migration: relay baton (BT1)', () => {
  const sql = read(['20261102000001_relay_baton.sql']);

  it('keeps riders server-only, behind row-level security', () => {
    expect(sql).toContain('create table public.relay_sessions (');
    expect(sql).toContain('alter table public.relay_sessions enable row level security');
    expect(sql).toContain('revoke all on public.relay_sessions from anon, authenticated');
  });

  it('heartbeats are for signed-in team accounts, one at a time per multicab, ranked as baton.ts', () => {
    expect(sql).toContain("if not public.is_team_account() then raise exception 'team accounts only'");
    expect(sql).toContain("pg_advisory_xact_lock(hashtext('relay_baton:' || relay_heartbeat.vehicle))");
    expect(sql).toContain('order by r.eligible desc, r.moved_back asc, r.left_m desc, r.joined_at asc');
    expect(sql).toContain('moved_back = r.moved_back or excluded.moved_back');
    expect(sql).toContain('relay_liveness_s smallint not null default 90');
  });

  it('the ingest function alone reads the Primary', () => {
    expect(sql).toContain('revoke execute on function public.relay_primary(text) from public, anon, authenticated');
    expect(sql).toContain('grant execute on function public.relay_primary(text) to service_role');
    expect(sql).toContain('grant execute on function public.relay_heartbeat(text, real, boolean, boolean) to authenticated');
    expect(sql).toContain('grant execute on function public.relay_leave(text) to authenticated');
  });
});

describe('migration: the live map for every account (2026-11-13)', () => {
  const openSql = read(['20261113000000_live_map_open.sql']);
  const fn = openSql.slice(openSql.indexOf('create function public.may_use_live_map'));
  const heartbeat = openSql.slice(openSql.indexOf('create or replace function public.relay_heartbeat'));

  it('a switch, off by default, puts the team rule back', () => {
    expect(openSql).toContain('add column live_map_team_only boolean not null default false');
    expect(fn).toContain('security definer');
    expect(fn).toContain("set search_path = ''");
    expect(fn).toMatch(/\(select auth\.uid\(\)\) is not null\s+and \(not \(select c\.live_map_team_only from public\.app_config c\) or public\.is_team_account\(\)\)/);
    expect(openSql).toContain('revoke execute on function public.may_use_live_map() from public, anon');
    expect(openSql).toContain('grant execute on function public.may_use_live_map() to authenticated');
  });

  it('the baton takes any participant who may use the live map; the ranking is unchanged', () => {
    expect(heartbeat).toContain('if not (public.may_participate() and public.may_use_live_map()) then');
    expect(heartbeat).not.toContain('is_team_account');
    expect(heartbeat).toContain("pg_advisory_xact_lock(hashtext('relay_baton:' || relay_heartbeat.vehicle))");
    expect(heartbeat).toContain('order by r.eligible desc, r.moved_back asc, r.left_m desc, r.joined_at asc');
  });

  it('the ingest function follows the same switch, and still refuses suspended accounts', () => {
    const ingest = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', 'ingest', 'index.ts'), 'utf8');
    expect(ingest).toContain(".from('app_config').select('open_signup, live_map_team_only')");
    expect(ingest).toContain('if (config.open_signup && !config.live_map_team_only) return true;');
    expect(ingest).toContain('isSuspended');
  });

  it('removes nothing', () => {
    expect(openSql).not.toMatch(/\b(drop|truncate|delete from public\.(?!relay_sessions))/);
  });
});

describe('migration: the avatar follows the account (2026-11-13)', () => {
  const avatarSql = read(['20261113000001_profile_avatar.sql']);

  it('stores only a preset number, 0 to 15, on the account own row', () => {
    expect(avatarSql).toContain('add column avatar_id smallint check (avatar_id between 0 and 15)');
    expect(avatarSql).toContain('create function public.set_avatar(avatar smallint)');
    expect(avatarSql).toContain('security definer');
    expect(avatarSql).toContain("set search_path = ''");
    expect(avatarSql).toContain('insert into public.profiles (user_id, avatar_id) values (uid, set_avatar.avatar)');
    expect(avatarSql).toContain('revoke execute on function public.set_avatar(smallint) from public, anon');
    expect(avatarSql).toContain('grant execute on function public.set_avatar(smallint) to authenticated');
  });

  it('reading stays limited to the own row, and nothing is removed', () => {
    expect(avatarSql).not.toMatch(/create policy|grant select|\bdrop\b/);
  });
});

describe('migration: detours (DT1)', () => {
  const sql = read(['20261102000003_detours.sql']);

  it('admins switch detours; riders only read the active ones; the ingest function alone counts failures', () => {
    expect(sql).toContain("if not (public.is_admin() or (select auth.role()) = 'service_role') then raise exception 'admins only'");
    expect(sql).toContain('select a.alternative_id, a.route_id from public.route_alternatives a where a.active');
    expect(sql).toContain('grant execute on function public.active_detours() to authenticated, service_role');
    expect(sql).toContain('revoke execute on function public.note_off_route(text) from public, anon, authenticated');
    expect(sql).toContain('grant execute on function public.note_off_route(text) to service_role');
    for (const table of ['route_alternatives', 'off_route_days']) expect(sql).toContain(`alter table public.${table} enable row level security`);
  });

  it('the third failure in a Manila day raises one unknown_detour alert', () => {
    expect(sql).toContain('unknown_detour_alert_count smallint not null default 3');
    expect(sql).toContain("if count_now = (select c.unknown_detour_alert_count from public.app_config c) then");
    expect(sql).toContain("values ('unknown_detour'");
  });
});

describe('migration: LTFRB selfie registration (2026-11-19)', () => {
  const ltfrbSql = read([LTFRB_REGISTRATION]);
  const ltfrbStatements = ltfrbSql
    .split(';')
    .map((statement) => statement.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  it('adds the name, the document type, the selfie time and the checks, and no image column', () => {
    expect(ltfrbSql).toContain('add column full_name text check (char_length(full_name) between 2 and 80)');
    expect(ltfrbSql).toContain("add column document_type text check (document_type in ('academy_id', 'academy_certificate'))");
    expect(ltfrbSql).toContain('add column selfie_taken_at timestamptz');
    expect(ltfrbSql).toContain('add column checks jsonb');
    expect(ltfrbSql).not.toMatch(/add column \w*(photo|image|selfie_path|bytea)/);
    expect(ltfrbSql).not.toMatch(/\bbytea\b/);
  });

  it('applies the approve rule in the database: face passes for the old ID and is N/A for the certificate', () => {
    expect(ltfrbSql).toContain("when 'academy_id' then review ->> 'face' = 'pass'");
    expect(ltfrbSql).toContain("when 'academy_certificate' then review ->> 'face' = 'na'");
    for (const check of ['document', 'name', 'list', 'plate']) expect(ltfrbSql).toContain(`review ->> '${check}' = 'pass'`);
    expect(ltfrbSql).toContain("if not public.registration_can_approve(reg.document_type, review) then raise exception 'checks_not_passed'");
    expect(ltfrbSql).toContain("raise exception 'no_failed_check'");
  });

  it('clears the name when the registration is rejected, replaced, expired or its phone retired', () => {
    expect(ltfrbSql).toContain("set status = 'rejected', reason = left(trim(decision_reason), 200), checks = review, full_name = null");
    expect(ltfrbSql).toContain("set status = 'expired', reason = 'replaced by a newer registration', full_name = null");
    expect(ltfrbSql).toContain("update public.driver_registrations r set status = 'expired', full_name = null");
    expect(ltfrbSql).toContain('update public.driver_registrations r set full_name = null where r.device_id = device');
  });

  it('closes the old decide to the console, and lets only the service role submit', () => {
    expect(ltfrbStatements).toContain('revoke execute on function public.console_decide(uuid, boolean, text, integer) from authenticated');
    expect(ltfrbStatements).toContain('grant execute on function public.console_decide(uuid, boolean, jsonb, text, integer) to authenticated');
    expect(ltfrbStatements).toContain(
      'revoke execute on function public.registration_submit(uuid, text, text, text, integer, text, text, timestamptz) from public, anon, authenticated',
    );
    expect(ltfrbStatements).toContain('grant execute on function public.registration_submit(uuid, text, text, text, integer, text, text, timestamptz) to service_role');
    for (const fn of ['registration_checks_valid(jsonb)', 'registration_can_approve(text, jsonb)']) {
      expect(ltfrbStatements).toContain(`revoke execute on function public.${fn} from public, anon, authenticated`);
      expect(ltfrbStatements.some((s) => s.startsWith(`grant execute on function public.${fn}`))).toBe(false);
    }
  });

  it('removes nothing, and stores nothing from the LTFRB list', () => {
    expect(ltfrbSql).not.toMatch(/\b(drop|truncate)\b|delete from/);
    expect(ltfrbSql).not.toMatch(/ltfrb_list|create table/);
  });
});

describe('migration: abang, several drivers on one plate (2026-11-22)', () => {
  const abangSql = read([ABANG]);
  const abangStatements = abangSql
    .split(';')
    .map((statement) => statement.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const body = (name: string) => [...abangSql.matchAll(/create or replace function ([\w.]+)\([^$]*\$\$([\s\S]*?)\$\$/g)].find((m) => m[1] === name)![2];

  it('allows one active phone per number instead of one per vehicle', () => {
    expect(abangStatements).toContain(ALLOWED_DROP);
    expect(abangStatements).toContain('create unique index driver_devices_one_active_per_phone on public.driver_devices (phone_e164) where active');
  });

  it('provisions a second phone on a multicab with its beacon secret, and refuses a number already active', () => {
    const provision = body('public.admin_provision_driver');
    expect(provision).toContain('where d.phone_e164 = phone and d.active');
    expect(provision).not.toContain('where d.vehicle_id = vehicle and d.active;');
    expect(provision).toContain("raise exception 'vehicle % is shared: give the new phone its beacon secret'");
    // The secret is replaced only when no other phone of the multicab is active
    expect(provision.indexOf('if shared then')).toBeLessThan(provision.indexOf('perform vault.update_secret(beacon_id, beacon_secret)'));
  });

  it('collects a setup without retiring the other drivers of the plate', () => {
    const collect = body('public.registration_collect');
    expect(collect).toContain('where d.active and d.phone_e164 = reg.phone_e164');
    expect(collect).not.toContain("replace(v.plate, ' ', '')");
    expect(collect).toContain('if stored is not null then beacon := stored; end if;');
  });

  it('retires one driver only: the beacon secret changes only when no driver of the multicab is left', () => {
    const retire = body('public.admin_retire_device');
    expect(retire).toContain('and not exists (select 1 from public.driver_devices d where d.vehicle_id = vehicle and d.active) then');
    expect(retire).toContain('update public.driver_devices d set active = false, retired_at = now() where d.device_id = device');
    expect(retire).toContain('update public.driver_registrations r set full_name = null where r.device_id = device');
  });

  it('keeps the functions to the service role, and deletes no row', () => {
    for (const fn of ['admin_provision_driver(text, text, text, text, integer, text, text, text)', 'admin_retire_device(text, text)', 'registration_collect(text, integer)']) {
      expect(abangStatements).toContain(`revoke execute on function public.${fn} from public, anon, authenticated`);
      expect(abangStatements).toContain(`grant execute on function public.${fn} to service_role`);
    }
    expect(abangSql).not.toMatch(/\btruncate\b|delete from|update public\.driver_devices d set (?!active = false)/);
  });
});

describe('migration: device ban (2026-11-22, PRD 10.3)', () => {
  const banSql = read(['20261122000001_device_ban.sql']);
  const banStatements = banSql
    .split(';')
    .map((statement) => statement.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  it('stores only a keyed HMAC of the Android ID, with the key in Vault, never replaced', () => {
    expect(banSql).toContain("encode(extensions.hmac(lower(android_id), s.decrypted_secret, 'sha256'), 'hex')");
    expect(banSql).toContain("if not exists (select 1 from vault.secrets s where s.name = 'device-fingerprint-key') then");
    expect(banSql).toContain("device_hash  text not null check (device_hash ~ '^[0-9a-f]{64}$')");
    expect(banSql).not.toMatch(/android_id\s+text\s+(not null|check)|add column android_id/);
  });

  it('keeps the table from every client, and lets only signed-in accounts register their phone', () => {
    expect(banStatements).toContain('revoke all on public.account_devices from anon, authenticated');
    expect(banStatements).toContain('alter table public.account_devices enable row level security');
    expect(banStatements).toContain('grant execute on function public.register_device(text) to authenticated');
    expect(banStatements).toContain('revoke execute on function public.share_device_suspension() from public, anon, authenticated');
    expect(banSql).toContain('references auth.users (id) on delete cascade');
  });

  it('applies a ban already on the phone at sign-in, and spreads or lifts a later one once', () => {
    expect(banSql).toContain('where d.device_hash = fingerprint and d.user_id <> uid and p.suspended_until > now()');
    expect(banSql).toContain('if pg_trigger_depth() > 1 then return new; end if;');
    expect(banSql).toContain('and p.suspended_until = old.suspended_until');
    expect(banSql).not.toMatch(/\b(drop|truncate)\b|delete from/);
  });
});

describe('migration: admin two-factor sign-in (2026-11-22)', () => {
  const mfaSql = read(['20261122000002_admin_mfa.sql']);

  it('makes every admin check need the second factor (aal2), replaced in place', () => {
    expect(mfaSql).toContain('create or replace function public.is_admin()');
    expect(mfaSql).toContain("and coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'");
    // The last is_admin() in the migrations is this one
    const last = [...sql.matchAll(/create (?:or replace )?function public\.is_admin\(\)[^$]*\$\$([\s\S]*?)\$\$/g)].pop()![1];
    expect(last).toContain("'aal2'");
    expect(mfaSql).not.toMatch(/\b(drop|truncate)\b|delete from/);
  });
});

describe('migration: admin action log (2026-11-22)', () => {
  const logSql = read(['20261122000003_admin_log.sql']);
  const logStatements = logSql
    .split(';')
    .map((statement) => statement.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  it('records approve, reject, retire and PIN changes, never the PIN or personal details', () => {
    expect(logSql).toContain("check (action in ('approve', 'reject', 'retire', 'pin_change'))");
    expect(logSql).toContain('after update of status on public.driver_registrations');
    expect(logSql).toContain('after update of active on public.driver_devices');
    expect(logSql).toContain('after update of admin_pin_hash on public.driver_settings');
    expect(logSql).not.toMatch(/admin_log[^;]*(phone_e164|full_name|pin_hash,|photo)/);
  });

  it('keeps the log from every client; only an admin reads it, through the console function', () => {
    expect(logStatements).toContain('revoke all on public.admin_log from anon, authenticated');
    expect(logStatements).toContain('grant execute on function public.console_admin_log(integer) to authenticated');
    expect(logSql).toContain("if not public.is_admin() then raise exception 'admins only'");
    expect(logSql).not.toMatch(/update public\.admin_log|delete from public\.admin_log|\btruncate\b/);
  });
});
