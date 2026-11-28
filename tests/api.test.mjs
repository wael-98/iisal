// اختبار شامل للواجهة البرمجية على خادم حقيقي وقاعدة في الذاكرة.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { normalizePhone } from '../server/phone.js';

const sms = [];
const db = openDb(':memory:');
const server = http.createServer(createApp({ db, sendSms: async (phone, body) => { sms.push({ phone, body }); return true; } }));
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

function client() {
  let cookie = '';
  return async (method, path, body, extraHeaders = {}) => {
    const headers = { 'x-iisal': '1', ...extraHeaders };
    if (cookie) headers.cookie = cookie;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null), headers: res.headers };
  };
}
const lastCode = (phone) => {
  const p = normalizePhone(phone);
  const m = [...sms].reverse().find((x) => x.phone === p);
  return /\b(\d{6})\b/.exec(m.body)[1];
};

async function login(c, phone, name) {
  const r1 = await c('POST', '/api/auth/request', { phone });
  assert.equal(r1.status, 200, JSON.stringify(r1.json));
  const r2 = await c('POST', '/api/auth/verify', { phone, code: lastCode(phone) });
  assert.equal(r2.status, 200, JSON.stringify(r2.json));
  if (name) await c('PUT', '/api/me', { name, city: 'جازان' });
  return r2.json.user;
}

test('phone normalization', () => {
  assert.equal(normalizePhone('0512345678'), '+966512345678');
  assert.equal(normalizePhone('٠٥١٢٣٤٥٦٧٨'), '+966512345678');
  assert.equal(normalizePhone('+966 51 234 5678'), '+966512345678');
  assert.equal(normalizePhone('00966512345678'), '+966512345678');
  assert.equal(normalizePhone('0412345678'), null);
  assert.equal(normalizePhone('05123'), null);
});

test('CSRF header and JSON are required for writes', async () => {
  const r = await fetch(base + '/api/auth/request', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"phone":"0511111111"}' });
  assert.equal(r.status, 403);
});

test('security headers on pages', async () => {
  const r = await fetch(base + '/');
  assert.match(r.headers.get('content-security-policy') || '', /default-src 'self'/);
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
});

test('login by phone OTP: wrong code, lockout, resend wait, success', async () => {
  const c = client();
  const phone = '0550000010';
  assert.equal((await c('POST', '/api/auth/request', { phone: '123' })).status, 400);
  const r = await c('POST', '/api/auth/request', { phone });
  assert.equal(r.status, 200);
  assert.equal(r.json.devCode, lastCode(phone), 'dev mode returns the code');
  // إعادة الطلب قبل 60 ثانية مرفوضة
  const again = await c('POST', '/api/auth/request', { phone });
  assert.equal(again.status, 429);
  assert.ok(again.json.retryAfter > 0);
  // رمز خطأ
  const wrong = await c('POST', '/api/auth/verify', { phone, code: '000000' === lastCode(phone) ? '111111' : '000000' });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.json.error, 'otp_wrong');
  assert.equal(wrong.json.left, 4);
  // غير مسجل دخول بعد
  assert.equal((await c('GET', '/api/me')).status, 401);
  const ok = await c('POST', '/api/auth/verify', { phone, code: lastCode(phone) });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.isNew, true);
  assert.match(ok.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  // الرمز لمرة واحدة
  const c2 = client();
  assert.equal((await c2('POST', '/api/auth/verify', { phone, code: lastCode(phone) })).json.error, 'otp_none');
  const me = await c('GET', '/api/me');
  assert.equal(me.json.user.phone, '0550000010');
  assert.equal(me.json.user.role, 'customer');
});

test('OTP locks after 5 wrong attempts', async () => {
  const c = client();
  const phone = '0550000011';
  await c('POST', '/api/auth/request', { phone });
  const real = lastCode(phone);
  const bad = real === '999999' ? '888888' : '999999';
  let r;
  for (let i = 0; i < 5; i++) r = await c('POST', '/api/auth/verify', { phone, code: bad });
  assert.equal(r.json.error, 'otp_locked');
  r = await c('POST', '/api/auth/verify', { phone, code: real });
  assert.notEqual(r.status, 200, 'real code no longer works after lockout');
});

test('full shipment flow with recipient delivery code', async () => {
  const admin = client(), courier = client(), sender = client(), recipient = client(), stranger = client();
  await login(admin, '0560000001', 'مشرف');
  db.prepare("UPDATE users SET role='admin' WHERE phone='+966560000001'").run();
  const cu = await login(courier, '0560000002', 'مندوب');
  db.prepare("UPDATE users SET role='courier' WHERE phone='+966560000002'").run();
  await login(sender, '0560000003', 'مرسل');
  await login(recipient, '0560000004', 'مستلم');
  await login(stranger, '0560000005', 'غريب');

  // إنشاء شحنة: تحقق من المدخلات
  assert.equal((await sender('POST', '/api/shipments', { recipientName: 'x', recipientPhone: '12', city: 'c', address: 'a', weight: 1 })).json.error, 'bad_phone');
  assert.equal((await sender('POST', '/api/shipments', { recipientName: 'x', recipientPhone: '0560000004', city: 'c', address: 'a', weight: 0 })).json.error, 'bad_weight');
  const cr = await sender('POST', '/api/shipments', { recipientName: 'مستلم', recipientPhone: '0560000004', city: 'جازان', address: 'حي 1', weight: '٢', description: '<b>x</b>' });
  assert.equal(cr.status, 200, JSON.stringify(cr.json));
  const s = cr.json.shipment;
  assert.match(s.tracking, /^IS\d{8}$/);
  assert.equal(s.weight, 2);

  // الخصوصية
  assert.equal((await stranger('GET', `/api/shipments/${s.id}`)).status, 404);
  const inc = await recipient('GET', '/api/shipments?box=incoming');
  assert.equal(inc.json.shipments.length, 1);
  const pub = await stranger('GET', `/api/track/${s.tracking}`);
  assert.equal(pub.status, 200);
  assert.equal(pub.json.recipientName, undefined);
  assert.equal(JSON.stringify(pub.json).includes('0560000004'), false);

  // الصلاحيات
  assert.equal((await sender('POST', `/api/shipments/${s.id}/status`, { status: 'picked_up' })).status, 403);
  assert.equal((await courier('POST', `/api/shipments/${s.id}/status`, { status: 'picked_up' })).status, 404, 'courier not assigned yet');
  assert.equal((await admin('POST', `/api/shipments/${s.id}/assign`, { courierId: cu.id })).status, 200);
  assert.equal((await courier('POST', `/api/shipments/${s.id}/status`, { status: 'in_transit' })).json.error, 'bad_transition');
  assert.equal((await courier('POST', `/api/shipments/${s.id}/status`, { status: 'picked_up' })).status, 200);
  assert.equal((await sender('POST', `/api/shipments/${s.id}/cancel`)).json.error, 'bad_transition');
  assert.equal((await courier('POST', `/api/shipments/${s.id}/status`, { status: 'in_transit' })).status, 200);
  // لا تسليم قبل الخروج للتوصيل
  assert.equal((await courier('POST', `/api/shipments/${s.id}/deliver`, { code: '123456' })).json.error, 'bad_transition');
  const out = await courier('POST', `/api/shipments/${s.id}/status`, { status: 'out_for_delivery' });
  assert.equal(out.status, 200);
  const code = lastCode('0560000004');
  assert.equal(out.json.devCode, code);

  // رمز خطأ ثم صحيح
  const w = await courier('POST', `/api/shipments/${s.id}/deliver`, { code: code === '000000' ? '111111' : '000000' });
  assert.equal(w.json.error, 'otp_wrong');
  assert.equal(w.json.left, 2);
  const d = await courier('POST', `/api/shipments/${s.id}/deliver`, { code });
  assert.equal(d.status, 200, JSON.stringify(d.json));
  assert.equal(d.json.shipment.status, 'delivered');
  assert.deepEqual(d.json.shipment.events.map((e) => e.status), ['created', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered']);

  const notifs = await sender('GET', '/api/notifications');
  assert.ok(notifs.json.notifications.some((n) => n.kind === 'status' && n.data.status === 'delivered'));
});

test('3 wrong delivery codes put the shipment on hold and alert admin; admin releases', async () => {
  const admin = client(), courier = client(), sender = client();
  await login(admin, '0570000001', 'مشرف');
  db.prepare("UPDATE users SET role='admin' WHERE phone='+966570000001'").run();
  const cu = await login(courier, '0570000002', 'مندوب');
  db.prepare("UPDATE users SET role='courier' WHERE phone='+966570000002'").run();
  await login(sender, '0570000003', 'مرسل');
  const s = (await sender('POST', '/api/shipments', { recipientName: 'م', recipientPhone: '0570000009', city: 'ج', address: 'ع', weight: 1 })).json.shipment;
  await admin('POST', `/api/shipments/${s.id}/assign`, { courierId: cu.id });
  for (const st of ['picked_up', 'in_transit', 'out_for_delivery']) assert.equal((await courier('POST', `/api/shipments/${s.id}/status`, { status: st })).status, 200);
  const real = lastCode('0570000009');
  const bad = real === '222222' ? '333333' : '222222';
  let r;
  for (let i = 0; i < 3; i++) r = await courier('POST', `/api/shipments/${s.id}/deliver`, { code: bad });
  assert.equal(r.json.error, 'otp_locked');
  assert.equal((await courier('POST', `/api/shipments/${s.id}/deliver`, { code: real })).json.error, 'on_hold');
  const alerts = (await admin('GET', '/api/admin/alerts')).json.alerts;
  const a = alerts.find((x) => x.kind === 'delivery_code_failed' && x.shipmentId === s.id);
  assert.ok(a);
  assert.equal((await admin('GET', '/api/admin/stats')).json.onHold >= 1, true);
  assert.equal((await admin('POST', `/api/admin/alerts/${a.id}/resolve`, { release: true })).status, 200);
  const re = await courier('POST', `/api/shipments/${s.id}/delivery-code`, {});
  assert.equal(re.status, 200, JSON.stringify(re.json));
  const d = await courier('POST', `/api/shipments/${s.id}/deliver`, { code: lastCode('0570000009') });
  assert.equal(d.json.shipment.status, 'delivered');
});

test('admin-only endpoints and blocking', async () => {
  const user = client(), admin = client();
  const u = await login(user, '0580000001', 'عادي');
  assert.equal((await user('GET', '/api/admin/stats')).status, 403);
  assert.equal((await user('GET', '/api/shipments?box=all')).status, 403);
  await login(admin, '0580000002', 'مشرف');
  db.prepare("UPDATE users SET role='admin' WHERE phone='+966580000002'").run();
  assert.equal((await admin('POST', `/api/admin/users/${u.id}`, { blocked: true })).status, 200);
  assert.equal((await user('GET', '/api/me')).status, 401, 'blocked user session is dropped');
  assert.equal((await user('POST', '/api/auth/request', { phone: '0580000001' })).status, 403);
});

test('tickets', async () => {
  const user = client();
  await login(user, '0590000001', 'عميل');
  assert.equal((await user('POST', '/api/tickets', { subject: '', message: 'x' })).json.error, 'required');
  assert.equal((await user('POST', '/api/tickets', { subject: 'تأخير', message: 'شحنتي متأخرة' })).status, 200);
  assert.equal((await user('GET', '/api/tickets')).json.tickets.length, 1);
});
