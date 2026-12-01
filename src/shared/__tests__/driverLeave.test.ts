import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { SMS_NOTICE_RETRY_S, DRIVER_STATUS_CHECK_MIN } from '../config';
import { afterLeaveAnswer, readPendingLeave, retiredByServer } from '../driver/leave';
import { leaveMac, signRetiredNotice } from '../sms/protocol';

// Made-up test key
const KEY = 'a'.repeat(64);
const OTHER_KEY = 'b'.repeat(64);
const DEVICE = 'DRV-0030';

// The database signs as upper(left(encode(hmac(text, key, 'sha256'), 'hex'), 8))
const dbMac = (text: string, key: string) => createHmac('sha256', key).update(text).digest('hex').slice(0, 8).toUpperCase();

describe('driver leave and online retire check (owner, 2026-12-01)', () => {
  it('signs a leave request as the database checks it', () => {
    expect(leaveMac(DEVICE, KEY)).toBe(dbMac(`HM2|LEAVE|${DEVICE}`, KEY));
    expect(leaveMac(DEVICE, KEY)).not.toBe(leaveMac(DEVICE, OTHER_KEY));
    expect(() => leaveMac('drv 30', KEY)).toThrow(RangeError);
  });

  it('a leave signature never works as a retire notice', () => {
    expect(leaveMac(DEVICE, KEY)).not.toBe(signRetiredNotice(DEVICE, KEY).split('|')[3]);
  });

  it('believes the server only for a retire text signed with this phone key for this phone', () => {
    const notice = `HM2|RETIRED|${DEVICE}|${dbMac(`HM2|RETIRED|${DEVICE}`, KEY)}`;
    expect(retiredByServer(notice, DEVICE, KEY)).toBe(true);
    expect(retiredByServer(notice, DEVICE, OTHER_KEY)).toBe(false);
    expect(retiredByServer(notice, 'DRV-0031', KEY)).toBe(false);
    expect(retiredByServer(null, DEVICE, KEY)).toBe(false);
    expect(retiredByServer('HM2|RETIRED|DRV-0030|00000000', DEVICE, KEY)).toBe(false);
  });

  it('keeps a pending leave only while the server could not be reached', () => {
    expect(afterLeaveAnswer({ ok: true })).toBe('done');
    expect(afterLeaveAnswer({ ok: false, error: 'offline' })).toBe('retry');
    expect(afterLeaveAnswer({ ok: false, error: 'server_error' })).toBe('retry');
    expect(afterLeaveAnswer({ ok: false, error: 'bad_signature' })).toBe('drop');
    expect(afterLeaveAnswer({ ok: false, error: 'unknown' })).toBe('drop');
  });

  it('reads a stored pending leave back, and anything odd as nothing pending', () => {
    expect(readPendingLeave({ deviceId: DEVICE, mac: 'ABCD1234' })).toEqual({ deviceId: DEVICE, mac: 'ABCD1234' });
    expect(readPendingLeave({ deviceId: DEVICE, mac: 'abcd1234' })).toBeNull();
    expect(readPendingLeave({ deviceId: 'x', mac: 'ABCD1234' })).toBeNull();
    expect(readPendingLeave(undefined)).toBeNull();
  });

  it('retries notices every 5 minutes and checks online every 30 minutes', () => {
    expect(SMS_NOTICE_RETRY_S).toBe(300);
    expect(DRIVER_STATUS_CHECK_MIN).toBe(30);
  });
});

describe('migration 20261201000000_driver_retire_reach.sql', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'supabase', 'migrations', '20261201000000_driver_retire_reach.sql'), 'utf8');
  const body = (fn: string) => sql.slice(sql.indexOf(`function public.${fn}(`), sql.indexOf('$$;', sql.indexOf(`function public.${fn}(`)));

  it('drops nothing and keeps the older worker functions for a worker not yet redeployed', () => {
    expect(sql).not.toMatch(/\bdrop\b/);
    expect(sql).toContain('create function public.worker_claim(gateway text, max_rows integer, lease_s integer, max_attempts integer, notice_retry_s integer)');
    expect(sql).toContain('create function public.worker_result(message_id bigint, gateway text, result text, error_text text, max_attempts integer, notice_retry_s integer)');
  });

  it('a failed notice waits and is queued again; a heatmap message keeps the try limit', () => {
    for (const fn of ['worker_claim', 'worker_result']) {
      expect(body(fn)).toContain("case when o.kind = 'notice' or o.attempts < max_attempts then 'queued' else 'failed' end");
      expect(body(fn)).toContain("case when o.kind = 'notice' then now() + make_interval(secs => notice_retry_s) else null end");
    }
    expect(body('worker_claim')).toContain('(o.retry_at is null or o.retry_at <= now())');
    expect(body('worker_claim')).toContain('(o.device_id is null or d.active)');
  });

  it('keeps the signed retire text on the phone row, signed before the key is wiped', () => {
    const retire = body('admin_retire_device');
    expect(retire.indexOf('extensions.hmac(signed_part, sms_key')).toBeLessThan(retire.indexOf('vault.update_secret(sms_secret_id'));
    expect(retire).toContain('retire_notice = notice');
    expect(body('driver_retire_notice')).toContain('and not d.active');
  });

  it('a driver leaves only with a request signed by the phone key', () => {
    const leave = body('driver_leave');
    expect(leave).toContain("extensions.hmac('HM2|LEAVE|' || device, sms_key, 'sha256')");
    expect(leave).toContain("return 'bad_signature'");
    expect(leave.indexOf("return 'bad_signature'")).toBeLessThan(leave.indexOf('public.admin_retire_device('));
    expect(leave).toContain("set_config('tunton.retired_by', 'driver', true)");
  });

  it('only the server may run the new functions', () => {
    for (const fn of [
      'worker_claim(text, integer, integer, integer, integer)',
      'worker_result(bigint, text, text, text, integer, integer)',
      'driver_retire_notice(text)',
      'driver_leave(text, text)',
    ]) {
      expect(sql).toContain(`revoke execute on function public.${fn} from public, anon, authenticated`);
      expect(sql).toContain(`grant execute on function public.${fn} to service_role`);
    }
    expect(sql).not.toMatch(/grant execute[^;]*to (anon|authenticated)/);
  });
});
