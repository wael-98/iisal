// رموز التحقق لمرة واحدة: للدخول برقم الجوال، ولاستلام الشحنة.
import crypto from 'node:crypto';
import { config } from './config.js';
import { now } from './db.js';
import { toLatinDigits } from './phone.js';

const secret = config.otpSecret || crypto.randomBytes(32).toString('hex');

export const hashCode = (phone, purpose, ref, code) =>
  crypto.createHmac('sha256', secret).update(`${phone}|${purpose}|${ref ?? ''}|${code}`).digest('hex');

export const randomCode = (len = config.otp.length) =>
  String(crypto.randomInt(0, 10 ** len)).padStart(len, '0');

const safeEqual = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function makeOtp(db) {
  const q = {
    lastForPhone: db.prepare(`SELECT created_at FROM otps WHERE phone=? AND purpose=? AND ref IS ? AND consumed=0 ORDER BY id DESC LIMIT 1`),
    countPhone: db.prepare(`SELECT COUNT(*) n FROM otps WHERE phone=? AND purpose='login' AND created_at>?`),
    countIp: db.prepare(`SELECT COUNT(*) n FROM otps WHERE ip=? AND purpose='login' AND created_at>?`),
    invalidate: db.prepare(`UPDATE otps SET consumed=1 WHERE phone=? AND purpose=? AND ref IS ? AND consumed=0`),
    insert: db.prepare(`INSERT INTO otps (phone,purpose,ref,code_hash,expires_at,ip,created_at) VALUES (?,?,?,?,?,?,?)`),
    active: db.prepare(`SELECT * FROM otps WHERE phone=? AND purpose=? AND ref IS ? AND consumed=0 ORDER BY id DESC LIMIT 1`),
    attempt: db.prepare(`UPDATE otps SET attempts=attempts+1 WHERE id=?`),
    consume: db.prepare(`UPDATE otps SET consumed=1 WHERE id=?`),
  };

  /** ينشئ رمزًا جديدًا ويُبطل ما قبله. يعيد {code} أو {error, retryAfter}. */
  function issue({ phone, purpose, ref = null, ip = null, ttlSec = config.otp.ttlSec, checkLimits = true }) {
    const t = now();
    if (checkLimits) {
      const last = q.lastForPhone.get(phone, purpose, ref);
      if (last && t - last.created_at < config.otp.resendAfterSec)
        return { error: 'wait', retryAfter: config.otp.resendAfterSec - (t - last.created_at) };
      if (purpose === 'login') {
        if (q.countPhone.get(phone, t - 3600).n >= config.otp.maxPerHourPerPhone) return { error: 'too_many', retryAfter: 3600 };
        if (ip && q.countIp.get(ip, t - 3600).n >= config.otp.maxPerHourPerIp) return { error: 'too_many', retryAfter: 3600 };
      }
    }
    const code = randomCode();
    q.invalidate.run(phone, purpose, ref);
    q.insert.run(phone, purpose, ref, hashCode(phone, purpose, ref, code), t + ttlSec, ip, t);
    return { code };
  }

  /** يعيد 'ok' | 'wrong' | 'expired' | 'locked' | 'none' */
  function verify({ phone, purpose, ref = null, code }) {
    const row = q.active.get(phone, purpose, ref);
    if (!row) return { result: 'none' };
    if (row.expires_at < now()) return { result: 'expired' };
    const max = purpose === 'delivery' ? config.delivery.maxFailed : config.otp.maxAttempts;
    if (row.attempts >= max) return { result: 'locked' };
    const clean = toLatinDigits(code).replace(/\D/g, '');
    if (safeEqual(hashCode(phone, purpose, ref, clean), row.code_hash)) {
      q.consume.run(row.id);
      return { result: 'ok' };
    }
    q.attempt.run(row.id);
    const left = max - row.attempts - 1;
    if (left <= 0) {
      q.consume.run(row.id);
      return { result: 'locked', left: 0 };
    }
    return { result: 'wrong', left };
  }

  return { issue, verify };
}
