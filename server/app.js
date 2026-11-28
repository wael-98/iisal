// خادم «إيصال»: واجهة برمجية JSON + ملفات الواجهة الثابتة.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config, isDev } from './config.js';
import { now } from './db.js';
import { normalizePhone, maskPhone, localPhone, toLatinDigits } from './phone.js';
import { makeOtp } from './otp.js';

const STATUSES = ['created', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'cancelled'];
// الانتقال المسموح للمندوب (والمشرف). التسليم لا يتم إلا برمز المستلم.
const NEXT = { created: 'picked_up', picked_up: 'in_transit', in_transit: 'out_for_delivery' };

class HttpError extends Error {
  constructor(status, code, extra = {}) { super(code); this.status = status; this.code = code; this.extra = extra; }
}
const fail = (status, code, extra) => { throw new HttpError(status, code, extra); };

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

const str = (v, max, { required = false, field = 'field' } = {}) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) fail(400, 'required', { field });
  if (s.length > max) fail(400, 'too_long', { field });
  return s;
};

// حدّ بسيط للطلبات في الذاكرة (لصفحة التتبع العامة).
function rateLimiter(limit, windowSec) {
  const hits = new Map();
  return (key) => {
    const t = now();
    const arr = (hits.get(key) || []).filter((x) => x > t - windowSec);
    arr.push(t);
    hits.set(key, arr);
    if (hits.size > 5000) hits.clear();
    return arr.length <= limit;
  };
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

export function createApp({ db, sendSms }) {
  const otp = makeOtp(db);
  const trackLimit = rateLimiter(60, 3600);
  const publicDir = path.join(config.root, 'public');

  // ---------- مساعدات قاعدة البيانات ----------
  const userById = db.prepare('SELECT * FROM users WHERE id=?');
  const userByPhone = db.prepare('SELECT * FROM users WHERE phone=?');
  const admins = db.prepare("SELECT id FROM users WHERE role='admin' AND blocked=0");
  const shipById = db.prepare('SELECT * FROM shipments WHERE id=?');
  const addEvent = db.prepare('INSERT INTO events (shipment_id,status,note,actor_id,created_at) VALUES (?,?,?,?,?)');
  const addNotif = db.prepare('INSERT INTO notifications (user_id,kind,data,created_at) VALUES (?,?,?,?)');
  const addAlert = db.prepare('INSERT INTO alerts (kind,shipment_id,phone,details,created_at) VALUES (?,?,?,?,?)');
  const addAudit = db.prepare('INSERT INTO audit (actor_id,action,details,ip,created_at) VALUES (?,?,?,?,?)');

  const audit = (actor, action, details, ip) => addAudit.run(actor ?? null, action, typeof details === 'string' ? details : JSON.stringify(details), ip ?? null, now());
  const notify = (userId, kind, data = {}) => userId && addNotif.run(userId, kind, JSON.stringify(data), now());
  const notifyPhone = (phone, kind, data) => { const u = userByPhone.get(phone); if (u) notify(u.id, kind, data); };
  const alert = (kind, { shipmentId = null, phone = null, details = '' }) => {
    addAlert.run(kind, shipmentId, phone, details, now());
    for (const a of admins.all()) notify(a.id, 'fraud_alert', { kind, shipmentId });
  };

  const publicUser = (u) => u && ({ id: u.id, phone: localPhone(u.phone), name: u.name, city: u.city, role: u.role, lang: u.lang, blocked: !!u.blocked, createdAt: u.created_at });

  function shipmentView(s, viewer) {
    const sender = userById.get(s.sender_id);
    const courier = s.courier_id ? userById.get(s.courier_id) : null;
    const isSender = viewer && viewer.id === s.sender_id;
    const isRecipient = viewer && viewer.phone === s.recipient_phone;
    const isCourier = viewer && viewer.id === s.courier_id;
    const isAdmin = viewer && viewer.role === 'admin';
    return {
      id: s.id, tracking: s.tracking, status: s.status, onHold: !!s.on_hold, failedCodes: s.failed_codes,
      recipientName: s.recipient_name,
      recipientPhone: (isSender || isAdmin || isRecipient) ? localPhone(s.recipient_phone) : maskPhone(s.recipient_phone),
      city: s.city, address: s.address, weight: s.weight, description: s.description,
      sender: sender ? { name: sender.name, phone: (isAdmin || isCourier || isSender) ? localPhone(sender.phone) : maskPhone(sender.phone) } : null,
      courier: courier ? { id: courier.id, name: courier.name, phone: localPhone(courier.phone) } : null,
      createdAt: s.created_at, updatedAt: s.updated_at, deliveredAt: s.delivered_at,
      role: isAdmin ? 'admin' : isCourier ? 'courier' : isSender ? 'sender' : isRecipient ? 'recipient' : null,
      events: db.prepare('SELECT status,note,created_at FROM events WHERE shipment_id=? ORDER BY id').all(s.id)
        .map((e) => ({ status: e.status, note: e.note, at: e.created_at })),
    };
  }

  function canSee(s, u) {
    return u.role === 'admin' || s.sender_id === u.id || s.recipient_phone === u.phone || s.courier_id === u.id;
  }

  function loadShipment(id, user) {
    const s = shipById.get(Number(id));
    if (!s || !canSee(s, user)) fail(404, 'not_found');
    return s;
  }

  function setStatus(s, status, actor, note = '') {
    const t = now();
    db.prepare('UPDATE shipments SET status=?, updated_at=?, delivered_at=? WHERE id=?')
      .run(status, t, status === 'delivered' ? t : s.delivered_at, s.id);
    addEvent.run(s.id, status, note, actor?.id ?? null, t);
    const data = { tracking: s.tracking, status, shipmentId: s.id };
    if (s.sender_id !== actor?.id) notify(s.sender_id, 'status', data);
    const rec = userByPhone.get(s.recipient_phone);
    if (rec && rec.id !== actor?.id) notify(rec.id, 'status', data);
  }

  async function sendDeliveryCode(s, { checkLimits }) {
    const r = otp.issue({ phone: s.recipient_phone, purpose: 'delivery', ref: s.id, ttlSec: config.delivery.ttlSec, checkLimits });
    if (r.error) return r;
    const body = `إيصال: رمز استلام شحنتك ${s.tracking} هو ${r.code}. لا تعطه إلا للمندوب عند استلامك الشحنة بيدك.\niisal: delivery code for ${s.tracking} is ${r.code}. Share it only with the courier at handover.`;
    const ok = await sendSms(s.recipient_phone, body);
    notifyPhone(s.recipient_phone, 'delivery_code', { tracking: s.tracking, shipmentId: s.id });
    return { ok, devCode: isDev() ? r.code : undefined };
  }

  function newTracking() {
    for (;;) {
      const t = 'IS' + String(crypto.randomInt(0, 1e8)).padStart(8, '0');
      if (!db.prepare('SELECT 1 FROM shipments WHERE tracking=?').get(t)) return t;
    }
  }

  // ---------- الجلسات ----------
  function getUser(req) {
    const m = /(?:^|;\s*)sid=([A-Za-z0-9_-]{20,})/.exec(req.headers.cookie || '');
    if (!m) return null;
    const row = db.prepare('SELECT * FROM sessions WHERE token_hash=?').get(sha(m[1]));
    if (!row || row.expires_at < now()) return null;
    const u = userById.get(row.user_id);
    if (!u || u.blocked) return null;
    return u;
  }

  function cookie(token, maxAge) {
    return `sid=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${config.secureCookies ? '; Secure' : ''}`;
  }

  const need = (u, ...roles) => {
    if (!u) fail(401, 'auth_required');
    if (roles.length && !roles.includes(u.role)) fail(403, 'forbidden');
    return u;
  };

  // ---------- المسارات ----------
  const routes = [];
  const on = (method, pattern, fn) => {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
    routes.push({ method, re, keys, fn });
  };

  on('GET', '/api/config', () => ({ smsMode: config.smsMode, dev: isDev(), statuses: STATUSES }));

  // ===== الدخول برقم الجوال (بدل نفاذ) =====
  on('POST', '/api/auth/request', async ({ body, ip }) => {
    const phone = normalizePhone(body.phone);
    if (!phone) fail(400, 'bad_phone');
    const existing = userByPhone.get(phone);
    if (existing?.blocked) fail(403, 'blocked');
    const r = otp.issue({ phone, purpose: 'login', ip });
    if (r.error) {
      if (r.error === 'too_many') alert('otp_flood', { phone, details: `ip=${ip}` });
      fail(429, r.error, { retryAfter: r.retryAfter });
    }
    const ok = await sendSms(phone, `إيصال: رمز الدخول ${r.code}. صالح 5 دقائق. لا تشاركه مع أحد.\niisal login code: ${r.code}`);
    if (!ok) fail(502, 'sms_failed');
    audit(existing?.id, 'otp_requested', { phone: maskPhone(phone) }, ip);
    return { ok: true, phone: localPhone(phone), retryAfter: config.otp.resendAfterSec, expiresIn: config.otp.ttlSec, devCode: isDev() ? r.code : undefined };
  });

  on('POST', '/api/auth/verify', ({ body, ip, req, setHeader }) => {
    const phone = normalizePhone(body.phone);
    if (!phone) fail(400, 'bad_phone');
    const v = otp.verify({ phone, purpose: 'login', code: body.code });
    if (v.result !== 'ok') {
      audit(null, 'otp_failed', { phone: maskPhone(phone), result: v.result }, ip);
      if (v.result === 'locked') alert('otp_locked', { phone, details: `ip=${ip}` });
      fail(400, 'otp_' + v.result, { left: v.left });
    }
    let u = userByPhone.get(phone);
    let isNew = false;
    if (!u) {
      const role = config.adminPhone && normalizePhone(config.adminPhone) === phone ? 'admin' : 'customer';
      const id = db.prepare('INSERT INTO users (phone, role, created_at) VALUES (?,?,?)').run(phone, role, now()).lastInsertRowid;
      u = userById.get(id);
      isNew = true;
      notify(u.id, 'welcome', {});
    }
    if (u.blocked) fail(403, 'blocked');
    db.prepare('UPDATE users SET last_login=? WHERE id=?').run(now(), u.id);
    const token = crypto.randomBytes(32).toString('base64url');
    const maxAge = config.sessionDays * 86400;
    db.prepare('INSERT INTO sessions (token_hash,user_id,expires_at,created_at,ua) VALUES (?,?,?,?,?)')
      .run(sha(token), u.id, now() + maxAge, now(), String(req.headers['user-agent'] || '').slice(0, 200));
    setHeader('Set-Cookie', cookie(token, maxAge));
    audit(u.id, 'login', isNew ? 'new user' : '', ip);
    return { user: publicUser(u), isNew: isNew || !u.name };
  });

  on('POST', '/api/auth/logout', ({ req, setHeader }) => {
    const m = /(?:^|;\s*)sid=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || '');
    if (m) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha(m[1]));
    setHeader('Set-Cookie', cookie('x'.repeat(20), 0));
    return { ok: true };
  });

  on('GET', '/api/me', ({ user }) => {
    need(user);
    const unread = db.prepare('SELECT COUNT(*) n FROM notifications WHERE user_id=? AND read=0').get(user.id).n;
    return { user: publicUser(user), unread };
  });

  on('PUT', '/api/me', ({ user, body }) => {
    need(user);
    const name = str(body.name, 60, { required: true, field: 'name' });
    const city = str(body.city, 40);
    const lang = body.lang === 'en' ? 'en' : 'ar';
    db.prepare('UPDATE users SET name=?, city=?, lang=? WHERE id=?').run(name, city, lang, user.id);
    return { user: publicUser(userById.get(user.id)) };
  });

  // ===== الشحنات =====
  on('GET', '/api/shipments', ({ user, query }) => {
    need(user);
    const box = query.get('box') || 'sent';
    let rows;
    if (box === 'incoming') rows = db.prepare('SELECT * FROM shipments WHERE recipient_phone=? ORDER BY id DESC').all(user.phone);
    else if (box === 'assigned') { need(user, 'courier', 'admin'); rows = db.prepare("SELECT * FROM shipments WHERE courier_id=? ORDER BY CASE status WHEN 'delivered' THEN 1 WHEN 'cancelled' THEN 1 ELSE 0 END, id DESC").all(user.id); }
    else if (box === 'all') { need(user, 'admin'); rows = db.prepare('SELECT * FROM shipments ORDER BY id DESC LIMIT 500').all(); }
    else rows = db.prepare('SELECT * FROM shipments WHERE sender_id=? ORDER BY id DESC').all(user.id);
    return { shipments: rows.map((s) => { const v = shipmentView(s, user); delete v.events; return v; }) };
  });

  on('POST', '/api/shipments', ({ user, body, ip }) => {
    need(user);
    if (!user.name) fail(400, 'profile_required');
    const recipientName = str(body.recipientName, 60, { required: true, field: 'recipientName' });
    const recipientPhone = normalizePhone(body.recipientPhone);
    if (!recipientPhone) fail(400, 'bad_phone', { field: 'recipientPhone' });
    const city = str(body.city, 40, { required: true, field: 'city' });
    const address = str(body.address, 300, { required: true, field: 'address' });
    const description = str(body.description, 300);
    const weight = Number(toLatinDigits(body.weight));
    if (!(weight > 0 && weight <= 70)) fail(400, 'bad_weight', { field: 'weight' });
    // كشف بسيط للاحتيال: شحنات كثيرة جدًا من الحساب نفسه في ساعة.
    const recent = db.prepare('SELECT COUNT(*) n FROM shipments WHERE sender_id=? AND created_at>?').get(user.id, now() - 3600).n;
    if (recent >= 20) { alert('shipment_flood', { phone: user.phone, details: `${recent} shipments/hour` }); fail(429, 'too_many'); }
    const t = now();
    const tracking = newTracking();
    const id = db.prepare(`INSERT INTO shipments (tracking,sender_id,recipient_name,recipient_phone,city,address,weight,description,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).run(tracking, user.id, recipientName, recipientPhone, city, address, weight, description, t, t).lastInsertRowid;
    addEvent.run(id, 'created', '', user.id, t);
    notifyPhone(recipientPhone, 'incoming', { tracking, shipmentId: Number(id), from: user.name });
    audit(user.id, 'shipment_created', tracking, ip);
    return { shipment: shipmentView(shipById.get(id), user) };
  });

  on('GET', '/api/shipments/:id', ({ user, params }) => {
    need(user);
    return { shipment: shipmentView(loadShipment(params.id, user), user) };
  });

  on('POST', '/api/shipments/:id/status', async ({ user, params, body, ip }) => {
    need(user, 'courier', 'admin');
    const s = loadShipment(params.id, user);
    if (user.role === 'courier' && s.courier_id !== user.id) fail(403, 'forbidden');
    if (s.on_hold) fail(409, 'on_hold');
    const next = NEXT[s.status];
    if (!next || body.status !== next) fail(409, 'bad_transition');
    setStatus(s, next, user, str(body.note, 200));
    audit(user.id, 'status', `${s.tracking} → ${next}`, ip);
    let extra = {};
    if (next === 'out_for_delivery') extra = await sendDeliveryCode(s, { checkLimits: false });
    return { shipment: shipmentView(shipById.get(s.id), user), devCode: extra.devCode };
  });

  on('POST', '/api/shipments/:id/delivery-code', async ({ user, params, ip }) => {
    need(user);
    const s = loadShipment(params.id, user);
    const allowed = user.role === 'admin' || s.courier_id === user.id || s.recipient_phone === user.phone;
    if (!allowed) fail(403, 'forbidden');
    if (s.status !== 'out_for_delivery') fail(409, 'bad_transition');
    if (s.on_hold) fail(409, 'on_hold');
    const r = await sendDeliveryCode(s, { checkLimits: true });
    if (r.error) fail(429, r.error, { retryAfter: r.retryAfter });
    audit(user.id, 'delivery_code_resent', s.tracking, ip);
    return { ok: true, devCode: r.devCode };
  });

  // التسليم: المندوب يُدخل الرمز الذي وصل جوال المستلم. هذا يثبت أن المستلم الحقيقي حاضر.
  on('POST', '/api/shipments/:id/deliver', ({ user, params, body, ip }) => {
    need(user, 'courier', 'admin');
    const s = loadShipment(params.id, user);
    if (user.role === 'courier' && s.courier_id !== user.id) fail(403, 'forbidden');
    if (s.status !== 'out_for_delivery') fail(409, 'bad_transition');
    if (s.on_hold) fail(409, 'on_hold');
    const v = otp.verify({ phone: s.recipient_phone, purpose: 'delivery', ref: s.id, code: body.code });
    if (v.result === 'ok') {
      setStatus(s, 'delivered', user, 'verified by recipient code');
      audit(user.id, 'delivered', s.tracking, ip);
      return { shipment: shipmentView(shipById.get(s.id), user) };
    }
    db.prepare('UPDATE shipments SET failed_codes=failed_codes+1 WHERE id=?').run(s.id);
    audit(user.id, 'delivery_code_failed', `${s.tracking} ${v.result}`, ip);
    if (v.result === 'locked') {
      db.prepare('UPDATE shipments SET on_hold=1, updated_at=? WHERE id=?').run(now(), s.id);
      addEvent.run(s.id, 'on_hold', 'too many wrong delivery codes', user.id, now());
      alert('delivery_code_failed', { shipmentId: s.id, phone: s.recipient_phone, details: `${s.tracking} courier=${user.id}` });
      notify(s.sender_id, 'on_hold', { tracking: s.tracking, shipmentId: s.id });
      notifyPhone(s.recipient_phone, 'on_hold', { tracking: s.tracking, shipmentId: s.id });
    }
    fail(400, 'otp_' + v.result, { left: v.left });
  });

  on('POST', '/api/shipments/:id/cancel', ({ user, params, ip }) => {
    need(user);
    const s = loadShipment(params.id, user);
    if (!(user.role === 'admin' || s.sender_id === user.id)) fail(403, 'forbidden');
    if (s.status !== 'created') fail(409, 'bad_transition');
    setStatus(s, 'cancelled', user);
    audit(user.id, 'cancelled', s.tracking, ip);
    return { shipment: shipmentView(shipById.get(s.id), user) };
  });

  on('POST', '/api/shipments/:id/assign', ({ user, params, body, ip }) => {
    need(user, 'admin');
    const s = loadShipment(params.id, user);
    const c = userById.get(Number(body.courierId));
    if (!c || c.role !== 'courier' || c.blocked) fail(400, 'bad_courier');
    if (['delivered', 'cancelled'].includes(s.status)) fail(409, 'bad_transition');
    db.prepare('UPDATE shipments SET courier_id=?, updated_at=? WHERE id=?').run(c.id, now(), s.id);
    notify(c.id, 'assigned', { tracking: s.tracking, shipmentId: s.id });
    audit(user.id, 'assigned', `${s.tracking} → courier ${c.id}`, ip);
    return { shipment: shipmentView(shipById.get(s.id), user) };
  });

  // تتبع عام برقم الشحنة: بلا أسماء ولا أرقام ولا عنوان.
  on('GET', '/api/track/:tracking', ({ params, ip }) => {
    if (!trackLimit(ip)) fail(429, 'too_many');
    const tn = String(params.tracking).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const s = db.prepare('SELECT * FROM shipments WHERE tracking=?').get(tn);
    if (!s) fail(404, 'not_found');
    return {
      tracking: s.tracking, status: s.status, onHold: !!s.on_hold, city: s.city,
      events: db.prepare('SELECT status, created_at FROM events WHERE shipment_id=? ORDER BY id').all(s.id).map((e) => ({ status: e.status, at: e.created_at })),
    };
  });

  // ===== الإشعارات =====
  on('GET', '/api/notifications', ({ user }) => {
    need(user);
    const rows = db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100').all(user.id);
    return { notifications: rows.map((n) => ({ id: n.id, kind: n.kind, data: JSON.parse(n.data), read: !!n.read, at: n.created_at })) };
  });
  on('POST', '/api/notifications/read', ({ user }) => {
    need(user);
    db.prepare('UPDATE notifications SET read=1 WHERE user_id=?').run(user.id);
    return { ok: true };
  });

  // ===== الدعم الفني =====
  on('POST', '/api/tickets', ({ user, body }) => {
    need(user);
    const subject = str(body.subject, 100, { required: true, field: 'subject' });
    const message = str(body.message, 2000, { required: true, field: 'message' });
    const tracking = str(body.tracking, 20).toUpperCase() || null;
    const id = db.prepare('INSERT INTO tickets (user_id,subject,message,tracking,created_at) VALUES (?,?,?,?,?)').run(user.id, subject, message, tracking, now()).lastInsertRowid;
    for (const a of admins.all()) notify(a.id, 'ticket', { ticketId: Number(id) });
    return { ok: true, id: Number(id) };
  });
  on('GET', '/api/tickets', ({ user }) => {
    need(user);
    const rows = user.role === 'admin'
      ? db.prepare('SELECT t.*, u.name uname, u.phone uphone FROM tickets t JOIN users u ON u.id=t.user_id ORDER BY t.id DESC LIMIT 200').all()
      : db.prepare('SELECT * FROM tickets WHERE user_id=? ORDER BY id DESC').all(user.id);
    return { tickets: rows.map((t) => ({ id: t.id, subject: t.subject, message: t.message, tracking: t.tracking, status: t.status, reply: t.reply, at: t.created_at, user: t.uname !== undefined ? { name: t.uname, phone: localPhone(t.uphone) } : undefined })) };
  });
  on('POST', '/api/tickets/:id/reply', ({ user, params, body }) => {
    need(user, 'admin');
    const t = db.prepare('SELECT * FROM tickets WHERE id=?').get(Number(params.id));
    if (!t) fail(404, 'not_found');
    const reply = str(body.reply, 2000, { required: true, field: 'reply' });
    db.prepare("UPDATE tickets SET reply=?, status='closed' WHERE id=?").run(reply, t.id);
    notify(t.user_id, 'ticket_reply', { ticketId: t.id });
    return { ok: true };
  });

  // ===== لوحة المشرف =====
  on('GET', '/api/admin/stats', ({ user }) => {
    need(user, 'admin');
    const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
    for (const r of db.prepare('SELECT status, COUNT(*) n FROM shipments GROUP BY status').all()) byStatus[r.status] = r.n;
    const one = (sql, ...a) => db.prepare(sql).get(...a).n;
    return {
      users: one('SELECT COUNT(*) n FROM users'),
      couriers: one("SELECT COUNT(*) n FROM users WHERE role='courier'"),
      shipments: one('SELECT COUNT(*) n FROM shipments'),
      byStatus,
      onHold: one('SELECT COUNT(*) n FROM shipments WHERE on_hold=1'),
      openAlerts: one('SELECT COUNT(*) n FROM alerts WHERE resolved=0'),
      openTickets: one("SELECT COUNT(*) n FROM tickets WHERE status='open'"),
      verifiedDeliveries: one("SELECT COUNT(*) n FROM shipments WHERE status='delivered'"),
      failedCodes: one('SELECT COALESCE(SUM(failed_codes),0) n FROM shipments'),
      last7: db.prepare(`SELECT date(created_at,'unixepoch') d, COUNT(*) n FROM shipments WHERE created_at>? GROUP BY d ORDER BY d`).all(now() - 7 * 86400),
    };
  });
  on('GET', '/api/admin/users', ({ user, query }) => {
    need(user, 'admin');
    const role = query.get('role');
    const rows = role ? db.prepare('SELECT * FROM users WHERE role=? ORDER BY id').all(role) : db.prepare('SELECT * FROM users ORDER BY id DESC LIMIT 500').all();
    return { users: rows.map(publicUser) };
  });
  on('POST', '/api/admin/users/:id', ({ user, params, body, ip }) => {
    need(user, 'admin');
    const u = userById.get(Number(params.id));
    if (!u) fail(404, 'not_found');
    if (u.id === user.id) fail(400, 'self');
    const role = ['customer', 'courier', 'admin'].includes(body.role) ? body.role : u.role;
    const blocked = body.blocked === undefined ? u.blocked : body.blocked ? 1 : 0;
    db.prepare('UPDATE users SET role=?, blocked=? WHERE id=?').run(role, blocked, u.id);
    if (blocked) db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id);
    audit(user.id, 'user_updated', { id: u.id, role, blocked }, ip);
    return { user: publicUser(userById.get(u.id)) };
  });
  on('GET', '/api/admin/alerts', ({ user }) => {
    need(user, 'admin');
    const rows = db.prepare('SELECT a.*, s.tracking FROM alerts a LEFT JOIN shipments s ON s.id=a.shipment_id ORDER BY a.resolved, a.id DESC LIMIT 200').all();
    return { alerts: rows.map((a) => ({ id: a.id, kind: a.kind, shipmentId: a.shipment_id, tracking: a.tracking, phone: a.phone ? maskPhone(a.phone) : null, details: a.details, resolved: !!a.resolved, at: a.created_at })) };
  });
  on('POST', '/api/admin/alerts/:id/resolve', ({ user, params, body, ip }) => {
    need(user, 'admin');
    const a = db.prepare('SELECT * FROM alerts WHERE id=?').get(Number(params.id));
    if (!a) fail(404, 'not_found');
    db.prepare('UPDATE alerts SET resolved=1 WHERE id=?').run(a.id);
    // فك تعليق الشحنة إن طلب المشرف ذلك: يستطيع المندوب طلب رمز جديد للمستلم.
    if (a.shipment_id && body.release) {
      db.prepare('UPDATE shipments SET on_hold=0, failed_codes=0, updated_at=? WHERE id=?').run(now(), a.shipment_id);
      addEvent.run(a.shipment_id, 'released', 'released by admin', user.id, now());
    }
    audit(user.id, 'alert_resolved', { id: a.id, release: !!body.release }, ip);
    return { ok: true };
  });
  on('GET', '/api/admin/audit', ({ user }) => {
    need(user, 'admin');
    const rows = db.prepare('SELECT a.*, u.name uname FROM audit a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.id DESC LIMIT 300').all();
    return { audit: rows.map((r) => ({ id: r.id, actor: r.uname || null, action: r.action, details: r.details, ip: r.ip, at: r.created_at })) };
  });

  // صندوق الرسائل التجريبي: يظهر في وضع dev فقط.
  on('GET', '/api/dev/inbox', () => {
    if (!isDev()) fail(404, 'not_found');
    return { messages: db.prepare('SELECT id, phone, body, created_at FROM sms_outbox ORDER BY id DESC LIMIT 50').all().map((m) => ({ ...m, phone: localPhone(m.phone) })) };
  });

  // ---------- المعالج ----------
  async function readBody(req) {
    const chunks = [];
    let size = 0;
    for await (const c of req) {
      size += c.length;
      if (size > 64 * 1024) fail(413, 'too_large');
      chunks.push(c);
    }
    if (!size) return {};
    try { const v = JSON.parse(Buffer.concat(chunks).toString('utf8')); return v && typeof v === 'object' ? v : {}; }
    catch { fail(400, 'bad_json'); }
  }

  function serveStatic(req, res, pathname) {
    let rel = decodeURIComponent(pathname);
    if (rel === '/' || !path.extname(rel)) rel = '/index.html';
    const file = path.normalize(path.join(publicDir, rel));
    if (!file.startsWith(publicDir + path.sep)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404, SECURITY_HEADERS).end('Not found'); return; }
      const ext = path.extname(file);
      // الكود يُتحقق منه في كل مرة (تصل التحديثات فورًا)، والخطوط والأيقونات تُخزّن يومًا.
      const cache = ['.woff2', '.png', '.svg'].includes(ext) ? 'public, max-age=86400' : 'no-cache';
      res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': cache });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
  }

  return async function handler(req, res) {
    const url = new URL(req.url, 'http://local');
    const fwd = config.trustProxy ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '';
    const ip = fwd || (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
    if (url.pathname === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok'); return; }
    if (!url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
      serveStatic(req, res, url.pathname);
      return;
    }
    const headers = { ...SECURITY_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
    const send = (status, obj) => { res.writeHead(status, headers); res.end(JSON.stringify(obj)); };
    try {
      // حماية من CSRF: كل طلب يغيّر شيئًا يجب أن يكون JSON ومعه ترويسة التطبيق.
      if (req.method !== 'GET') {
        if (req.headers['x-iisal'] !== '1') fail(403, 'csrf');
        if (!String(req.headers['content-type'] || '').startsWith('application/json') && req.headers['content-length'] !== '0') fail(415, 'json_only');
      }
      const route = routes.find((r) => r.method === req.method && r.re.test(url.pathname));
      if (!route) fail(404, 'not_found');
      const m = route.re.exec(url.pathname);
      const params = Object.fromEntries(route.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      const body = req.method === 'GET' ? {} : await readBody(req);
      const ctx = { req, ip, params, body, query: url.searchParams, user: getUser(req), setHeader: (k, v) => { headers[k] = v; } };
      const out = await route.fn(ctx);
      send(200, out ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError) send(e.status, { error: e.code, ...e.extra });
      else { console.error(e); send(500, { error: 'server_error' }); }
    }
  };
}
