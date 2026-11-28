// واجهة «إيصال»: تطبيق صفحة واحدة بالتوجيه عبر # ، بلا مكتبات.
import { DICT } from './i18n.js';

// ---------- الحالة واللغة ----------
const state = { user: null, unread: 0, cfg: { dev: false }, lang: localStorage.getItem('lang') || 'ar' };

function t(key, params = {}) {
  let s = DICT[state.lang][key] ?? DICT.ar[key] ?? key;
  for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, v);
  return s;
}
const statusText = (s) => t('s_' + s);
const fwd = () => (state.lang === 'ar' ? ' ←' : ' →');
const back = () => (state.lang === 'ar' ? '→ ' : '← ');

function applyLang() {
  document.documentElement.lang = state.lang;
  document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
  document.title = t('app') + ' | ' + t('tagline');
  document.getElementById('langBtn').textContent = t('lang_switch');
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
}

// ---------- بناء العناصر بأمان (بلا innerHTML لبيانات المستخدم) ----------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}
const ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h14V10',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM20 20l-4-4',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
  user: 'M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9c-4.5-1-8-4-8-9V6z',
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', ICONS[name]);
  svg.append(p);
  return svg;
}

const fmtDate = (sec) => new Date(sec * 1000).toLocaleString(state.lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });

let toastTimer;
function toast(msg, err = false) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast' + (err ? ' err' : '');
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 3500);
}

// ---------- الاتصال بالخادم ----------
class ApiError extends Error { constructor(data) { super(data.error); this.data = data; } }
async function api(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method, credentials: 'same-origin',
      headers: { 'x-iisal': '1', ...(body !== undefined || method !== 'GET' ? { 'content-type': 'application/json' } : {}) },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
  } catch { throw new ApiError({ error: 'network' }); }
  const data = await res.json().catch(() => ({ error: 'server_error' }));
  if (!res.ok) {
    if (res.status === 401 && data.error === 'auth_required') { state.user = null; renderNav(); }
    throw new ApiError(data);
  }
  return data;
}
const errText = (e) => (e instanceof ApiError ? t('err_' + e.data.error, e.data) : t('err_server_error'));

// زر ينتظر الطلب: يمنع الضغط المزدوج ويعرض الخطأ.
function busy(btn, fn, errEl) {
  return async (ev) => {
    ev?.preventDefault();
    if (btn.disabled) return;
    btn.disabled = true;
    if (errEl) errEl.textContent = '';
    try { await fn(); }
    catch (e) { if (errEl) errEl.textContent = errText(e); else toast(errText(e), true); }
    finally { btn.disabled = false; }
  };
}

// ---------- التوجيه ----------
const view = () => document.getElementById('view');
function mount(...nodes) { const v = view(); v.replaceChildren(...nodes.filter((n) => n !== null && n !== undefined)); window.scrollTo(0, 0); }
const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

const PUBLIC = new Set(['login', 'track']);
async function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const name = parts[0] || (state.user ? 'home' : 'login');
  if (!state.user && !PUBLIC.has(name)) return go('#/login');
  if (state.user && name === 'login') return go('#/home');
  if (state.user && !state.user.name && name !== 'setup') return go('#/setup');
  renderNav(name);
  const r = ROUTES[name] || ROUTES.home;
  try { await r(...parts.slice(1)); }
  catch (e) { mount(h('div', { class: 'card' }, h('p', { class: 'err-text', text: errText(e) }))); }
}

function renderNav(active) {
  const nav = document.getElementById('nav');
  if (!state.user || !state.user.name) { nav.hidden = true; return; }
  nav.hidden = false;
  const items = [['home', 'home', 'nav_home']];
  if (state.user.role === 'customer' || state.user.role === 'admin') items.push(['new', 'plus', 'nav_new']);
  items.push(['track', 'search', 'nav_track'], ['notifs', 'bell', 'nav_notifs']);
  if (state.user.role === 'admin') items.push(['admin', 'shield', 'nav_admin']);
  items.push(['me', 'user', 'nav_me']);
  nav.replaceChildren(...items.map(([r, ic, label]) => {
    const a = h('a', { href: '#/' + r, class: active === r ? 'on' : '' }, icon(ic), h('span', { text: t(label) }));
    if (r === 'notifs' && state.unread) a.append(h('span', { class: 'dot', text: state.unread > 9 ? '9+' : state.unread }));
    return a;
  }));
}

async function refreshMe() {
  try { const r = await api('GET', '/api/me'); state.user = r.user; state.unread = r.unread; }
  catch { state.user = null; }
}

// ---------- مكونات ----------
const chip = (s) => h('span', { class: 'chip ' + (s.onHold ? 'hold' : s.status), text: s.onHold ? t('s_on_hold') : statusText(s.status) });
const FLOW = ['created', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered'];
function progress(status) {
  const idx = FLOW.indexOf(status);
  return h('div', { class: 'progress' }, FLOW.map((s, i) => h('div', { class: i <= idx ? 'done' : '', text: statusText(s) })));
}
function shipCard(s) {
  return h('a', { class: 'card ship', href: '#/s/' + s.id },
    h('div', { class: 'top' }, h('span', { class: 'tn', text: s.tracking }), chip(s)),
    h('div', { class: 'muted' }, `${t('to')}: ${s.recipientName} · ${s.city}`),
    h('div', { class: 'muted' }, fmtDate(s.updatedAt)));
}
function phoneInput(id, value = '') {
  return h('div', { class: 'phone-field' }, h('span', { text: '+966' }),
    h('input', { id, type: 'tel', inputmode: 'numeric', autocomplete: 'tel', placeholder: t('phone_ph'), maxlength: '14', value, required: true }));
}
function devBanner(code) {
  if (!code) return null;
  return h('div', { class: 'banner dev' }, h('div', { text: t('dev_code') }), h('strong', { class: 'code', text: code }), h('div', { class: 'muted', text: t('dev_note') }));
}

// ---------- الشاشات ----------
const ROUTES = {};

ROUTES.login = () => {
  const err = h('div', { class: 'err-text' });
  const btn = h('button', { class: 'block', type: 'submit', text: t('send_code') });
  const form = h('form', { class: 'card' },
    h('h2', { text: t('login_title') }), h('p', { class: 'muted', text: t('login_sub') }),
    h('label', { for: 'phone', text: t('phone') }), phoneInput('phone', sessionStorage.getItem('phone') || ''), btn, err);
  form.addEventListener('submit', busy(btn, async () => {
    const phone = form.querySelector('#phone').value;
    const r = await api('POST', '/api/auth/request', { phone });
    sessionStorage.setItem('phone', r.phone);
    showOtp(r);
  }, err));
  mount(
    h('div', { class: 'hero' }, h('img', { src: '/icons/icon.svg', alt: '' }), h('h1', { text: t('app') }), h('p', { class: 'muted', text: t('tagline') })),
    form,
    h('div', { class: 'card' }, h('h3', { text: t('how_title') }), h('ol', { class: 'steps-how' }, h('li', { text: t('how_1') }), h('li', { text: t('how_2') }), h('li', { text: t('how_3') }))),
    h('p', { class: 'muted', style: null }, h('a', { href: '#/track', text: t('track_public') + fwd() })),
  );
  form.querySelector('#phone').focus();
};

function showOtp(req) {
  const err = h('div', { class: 'err-text' });
  const input = h('input', { class: 'code', id: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: t('otp_ph'), required: true });
  const btn = h('button', { class: 'block', type: 'submit', text: t('verify') });
  const resendBtn = h('button', { class: 'link', type: 'button' });
  const devSlot = h('div', {}, devBanner(req.devCode));
  let left = req.retryAfter, timer;
  const tick = () => {
    resendBtn.disabled = left > 0;
    resendBtn.textContent = left > 0 ? t('resend_in', { s: left }) : t('resend');
    if (left-- <= 0) clearInterval(timer);
  };
  const startTimer = (s) => { left = s; clearInterval(timer); tick(); timer = setInterval(tick, 1000); };
  startTimer(req.retryAfter);
  resendBtn.addEventListener('click', busy(resendBtn, async () => {
    const r = await api('POST', '/api/auth/request', { phone: req.phone });
    devSlot.replaceChildren(devBanner(r.devCode) || '');
    startTimer(r.retryAfter);
  }, err));
  const form = h('form', { class: 'card' },
    h('h2', { text: t('otp_title') }), h('p', { class: 'muted' }, t('otp_sub', { phone: '' }), h('span', { class: 'ltr', text: req.phone })),
    devSlot, input, btn, err,
    h('div', { class: 'row between' }, resendBtn, h('button', { class: 'link', type: 'button', text: t('change_phone'), onclick: () => { clearInterval(timer); ROUTES.login(); } })));
  const submit = busy(btn, async () => {
    const r = await api('POST', '/api/auth/verify', { phone: req.phone, code: input.value });
    clearInterval(timer);
    state.user = r.user;
    await refreshMe();
    go(r.isNew ? '#/setup' : '#/home');
  }, err);
  form.addEventListener('submit', submit);
  input.addEventListener('input', () => { input.value = input.value.replace(/[^\d٠-٩]/g, ''); if (input.value.length === 6) submit(); });
  mount(form);
  input.focus();
}

ROUTES.setup = () => {
  const err = h('div', { class: 'err-text' });
  const btn = h('button', { class: 'block', type: 'submit', text: t('continue') });
  const form = h('form', { class: 'card' }, h('h2', { text: t('profile_setup') }),
    h('label', { for: 'name', text: t('name') }), h('input', { id: 'name', maxlength: '60', required: true, value: state.user.name, autocomplete: 'name' }),
    h('label', { for: 'city', text: t('city') }), h('input', { id: 'city', maxlength: '40', value: state.user.city }), btn, err);
  form.addEventListener('submit', busy(btn, async () => {
    const r = await api('PUT', '/api/me', { name: form.querySelector('#name').value, city: form.querySelector('#city').value, lang: state.lang });
    state.user = r.user;
    go('#/home');
  }, err));
  mount(form);
};

ROUTES.home = async (tab) => {
  const role = state.user.role;
  const tabs = role === 'courier' ? ['assigned'] : role === 'admin' ? ['all', 'sent', 'incoming'] : ['sent', 'incoming'];
  const cur = tabs.includes(tab) ? tab : tabs[0];
  const { shipments } = await api('GET', '/api/shipments?box=' + cur);
  const list = shipments.length ? shipments.map(shipCard)
    : [h('div', { class: 'card hero' }, h('p', { class: 'muted', text: t('empty') }), role !== 'courier' && cur === 'sent' ? h('a', { class: 'btn', href: '#/new', text: t('new_first') }) : null)];
  mount(
    h('h1', { text: t('hello', { name: state.user.name }) }),
    tabs.length > 1 ? h('div', { class: 'tabs' }, tabs.map((x) => h('button', { class: x === cur ? 'on' : '', text: t(x), onclick: () => go('#/home/' + x) }))) : h('h2', { text: t(cur) }),
    ...list);
};

ROUTES.new = () => {
  const err = h('div', { class: 'err-text' });
  const btn = h('button', { class: 'block', type: 'submit', text: t('create') });
  const f = (id, label, attrs = {}) => [h('label', { for: id, text: label }), h(attrs.tag || 'input', { id, ...attrs, tag: undefined })];
  const form = h('form', { class: 'card' }, h('h2', { text: t('new_title') }),
    ...f('rname', t('recipient_name'), { maxlength: '60', required: true }),
    h('label', { for: 'rphone', text: t('recipient_phone') }), phoneInput('rphone'), h('div', { class: 'hint', text: t('recipient_phone_hint') }),
    h('div', { class: 'grid2' },
      h('div', {}, ...f('city', t('city'), { maxlength: '40', required: true, value: state.user.city })),
      h('div', {}, ...f('weight', t('weight'), { type: 'text', inputmode: 'decimal', required: true, maxlength: '5' }))),
    ...f('address', t('address'), { tag: 'textarea', maxlength: '300', required: true }),
    ...f('desc', t('description'), { maxlength: '300' }),
    btn, err);
  form.addEventListener('submit', busy(btn, async () => {
    const v = (id) => form.querySelector('#' + id).value;
    const r = await api('POST', '/api/shipments', { recipientName: v('rname'), recipientPhone: v('rphone'), city: v('city'), weight: v('weight'), address: v('address'), description: v('desc') });
    toast(t('created_ok', { tn: r.shipment.tracking }));
    go('#/s/' + r.shipment.id);
  }, err));
  mount(form);
};

ROUTES.s = async (id, devCode) => {
  const { shipment: s } = await api('GET', '/api/shipments/' + encodeURIComponent(id));
  const me = state.user;
  const actions = h('div', {});
  const err = h('div', { class: 'err-text' });

  if (s.onHold) actions.append(h('div', { class: 'banner danger', text: t('on_hold_banner') }));
  if (s.status === 'delivered') actions.append(h('div', { class: 'banner ok', text: t('delivered_ok') }));

  // المندوب أو المشرف: الخطوة التالية
  const NEXT = { created: 'picked_up', picked_up: 'in_transit', in_transit: 'out_for_delivery' };
  const canOperate = (s.role === 'courier' || me.role === 'admin') && !s.onHold && (s.role === 'courier' || s.courier);
  if (canOperate && NEXT[s.status]) {
    const b = h('button', { class: 'block', text: t('do_' + NEXT[s.status]) });
    b.addEventListener('click', busy(b, async () => {
      const r = await api('POST', `/api/shipments/${s.id}/status`, { status: NEXT[s.status] });
      ROUTES.s(s.id, r.devCode);
    }, err));
    actions.append(h('div', { class: 'card' }, b, err));
  }
  // التسليم برمز المستلم
  if (canOperate && s.status === 'out_for_delivery') {
    const code = h('input', { class: 'code', inputmode: 'numeric', maxlength: '6', placeholder: t('otp_ph'), autocomplete: 'off' });
    const b = h('button', { class: 'block', text: t('deliver_btn') });
    const rb = h('button', { class: 'link', type: 'button', text: t('resend_delivery') });
    const devSlot = h('div', {}, devBanner(devCode));
    b.addEventListener('click', busy(b, async () => {
      await api('POST', `/api/shipments/${s.id}/deliver`, { code: code.value });
      toast(t('delivered_ok'));
      ROUTES.s(s.id);
    }, err));
    rb.addEventListener('click', busy(rb, async () => {
      const r = await api('POST', `/api/shipments/${s.id}/delivery-code`);
      devSlot.replaceChildren(devBanner(r.devCode) || '');
      toast(t('code_resent'));
    }, err));
    actions.append(h('div', { class: 'card' }, h('h2', { text: t('deliver_title') }), h('p', { class: 'muted', text: t('deliver_sub') }), devSlot,
      h('label', { text: t('deliver_code') }), code, b, err, rb));
  }
  // المستلم
  if (s.role === 'recipient' && s.status === 'out_for_delivery' && !s.onHold) {
    const rb = h('button', { class: 'link', type: 'button', text: t('recipient_resend') });
    rb.addEventListener('click', busy(rb, async () => { await api('POST', `/api/shipments/${s.id}/delivery-code`); toast(t('code_resent')); }));
    actions.append(h('div', { class: 'banner info' }, h('p', { text: t('recipient_banner') }), rb));
  }
  // المرسل: إلغاء
  if ((s.role === 'sender' || me.role === 'admin') && s.status === 'created') {
    const b = h('button', { class: 'ghost small', text: t('cancel') });
    b.addEventListener('click', busy(b, async () => { if (!confirm(t('cancel_confirm'))) return; await api('POST', `/api/shipments/${s.id}/cancel`); ROUTES.s(s.id); }));
    actions.append(h('div', { class: 'row' }, b));
  }
  // المشرف: الإسناد
  if (me.role === 'admin' && !['delivered', 'cancelled'].includes(s.status)) {
    const { users } = await api('GET', '/api/admin/users?role=courier');
    const sel = h('select', {}, h('option', { value: '', text: t('choose_courier') }), users.filter((u) => !u.blocked).map((u) => h('option', { value: u.id, text: `${u.name} (${u.phone})`, selected: s.courier?.id === u.id })));
    const b = h('button', { class: 'small', text: t('assign') });
    b.addEventListener('click', busy(b, async () => { await api('POST', `/api/shipments/${s.id}/assign`, { courierId: sel.value }); ROUTES.s(s.id); }));
    actions.append(h('div', { class: 'card' }, h('label', { text: t('assign') }), h('div', { class: 'row' }, sel, b)));
  }

  const dl = h('dl', { class: 'kv' });
  const kv = (k, v) => dl.append(h('dt', { text: k }), h('dd', {}, v));
  kv(t('from'), s.sender ? `${s.sender.name} ` : '—');
  if (s.sender) dl.lastChild.append(h('span', { class: 'ltr muted', text: s.sender.phone }));
  kv(t('to'), s.recipientName + ' ');
  dl.lastChild.append(h('span', { class: 'ltr muted', text: s.recipientPhone }));
  kv(t('city'), s.city);
  kv(t('address'), s.address);
  kv(t('weight'), String(s.weight));
  if (s.description) kv(t('description'), s.description);
  kv(t('courier'), s.courier ? s.courier.name : t('none'));

  mount(
    h('div', { class: 'card' },
      h('div', { class: 'row between' }, h('div', {}, h('div', { class: 'muted', text: t('tracking') }), h('h1', { class: 'ltr', text: s.tracking })), chip(s)),
      s.status === 'cancelled' ? null : progress(s.status)),
    actions,
    h('div', { class: 'card' }, h('h2', { text: t('details') }), dl),
    h('div', { class: 'card' }, h('h2', { text: t('timeline') }), timeline(s.events)),
  );
};

function timeline(events) {
  return h('ul', { class: 'timeline' }, [...events].reverse().map((e) =>
    h('li', {}, h('strong', { text: statusText(e.status) }), e.note === 'verified by recipient code' ? h('span', { class: 'muted', text: ' · ' + t('verified_note') }) : null,
      h('div', { class: 'muted', text: fmtDate(e.at) }))));
}

ROUTES.track = async (tn) => {
  const err = h('div', { class: 'err-text' });
  const input = h('input', { placeholder: t('track_ph'), value: tn || '', class: 'ltr', autocapitalize: 'characters' });
  input.style.width = '100%';
  const btn = h('button', { type: 'submit', class: 'block', text: t('track_btn') });
  const out = h('div', {});
  const form = h('form', { class: 'card' }, h('h2', { text: t('track_title') }), input, btn, err);
  const run = busy(btn, async () => {
    const r = await api('GET', '/api/track/' + encodeURIComponent(input.value.trim() || 'x'));
    out.replaceChildren(h('div', { class: 'card' },
      h('div', { class: 'row between' }, h('h2', { class: 'ltr', text: r.tracking }), chip(r)),
      h('div', { class: 'muted', text: `${t('city')}: ${r.city}` }), r.status === 'cancelled' ? null : progress(r.status)),
      h('div', { class: 'card' }, h('h2', { text: t('timeline') }), timeline(r.events)));
  }, err);
  form.addEventListener('submit', run);
  mount(form, out, state.user ? null : h('p', {}, h('a', { href: '#/login', text: back() + t('login_title') })));
  if (tn) run();
};

ROUTES.notifs = async () => {
  const { notifications } = await api('GET', '/api/notifications');
  const text = (n) => {
    const d = { ...n.data };
    if (d.status) d.status = statusText(d.status);
    if (n.kind === 'fraud_alert') d.kind = t('a_' + d.kind);
    return t('n_' + n.kind, d);
  };
  const link = (n) => n.data.shipmentId ? '#/s/' + n.data.shipmentId : n.kind === 'fraud_alert' ? '#/admin/alerts' : n.kind.startsWith('ticket') ? (state.user.role === 'admin' ? '#/admin/tickets' : '#/support') : null;
  const items = notifications.map((n) => {
    const href = link(n);
    const body = [h('div', { text: text(n) }), h('div', { class: 'muted', text: fmtDate(n.at) })];
    return h('div', { class: 'list-item' + (n.read ? '' : ' unread') }, href ? h('a', { href, class: 'ship' }, body) : body);
  });
  mount(h('div', { class: 'row between' }, h('h1', { text: t('nav_notifs') })),
    h('div', { class: 'card' }, items.length ? items : h('p', { class: 'muted', text: t('no_notifs') })));
  if (state.unread) { await api('POST', '/api/notifications/read'); state.unread = 0; renderNav('notifs'); }
};

ROUTES.me = () => {
  const u = state.user;
  const err = h('div', { class: 'err-text' });
  const btn = h('button', { class: 'block', type: 'submit', text: t('save') });
  const form = h('form', { class: 'card' }, h('h2', { text: t('my_account') }),
    h('dl', { class: 'kv' }, h('dt', { text: t('phone') }), h('dd', {}, h('span', { class: 'ltr', text: u.phone })), h('dt', { text: t('role') }), h('dd', { text: t('r_' + u.role) })),
    h('label', { for: 'name', text: t('name') }), h('input', { id: 'name', value: u.name, maxlength: '60', required: true }),
    h('label', { for: 'city', text: t('city') }), h('input', { id: 'city', value: u.city, maxlength: '40' }), btn, err);
  form.addEventListener('submit', busy(btn, async () => {
    const r = await api('PUT', '/api/me', { name: form.querySelector('#name').value, city: form.querySelector('#city').value, lang: state.lang });
    state.user = r.user; toast(t('saved'));
  }, err));
  const out = h('button', { class: 'ghost block', text: t('logout') });
  out.addEventListener('click', busy(out, async () => { await api('POST', '/api/auth/logout'); state.user = null; go('#/login'); }));
  mount(form,
    h('div', { class: 'card' },
      h('a', { class: 'ship list-item', href: '#/support', text: t('support') + fwd() }),
      state.cfg.dev ? h('a', { class: 'ship list-item', href: '#/inbox', text: t('dev_inbox') + fwd() }) : null),
    out);
};

ROUTES.support = async () => {
  const err = h('div', { class: 'err-text' });
  const btn = h('button', { class: 'block', type: 'submit', text: t('send') });
  const form = h('form', { class: 'card' }, h('h2', { text: t('support') }),
    h('label', { for: 'subj', text: t('subject') }), h('input', { id: 'subj', maxlength: '100', required: true }),
    h('label', { for: 'tn', text: t('tracking_opt') }), h('input', { id: 'tn', maxlength: '20', class: 'ltr' }),
    h('label', { for: 'msg', text: t('message') }), h('textarea', { id: 'msg', maxlength: '2000', required: true }), btn, err);
  form.querySelector('#tn').style.width = '100%';
  form.addEventListener('submit', busy(btn, async () => {
    await api('POST', '/api/tickets', { subject: form.querySelector('#subj').value, tracking: form.querySelector('#tn').value, message: form.querySelector('#msg').value });
    toast(t('ticket_sent')); ROUTES.support();
  }, err));
  const { tickets } = await api('GET', '/api/tickets');
  mount(form, tickets.length ? h('div', { class: 'card' }, h('h2', { text: t('my_tickets') }), tickets.map(ticketItem)) : null);
};

function ticketItem(tk) {
  return h('div', { class: 'list-item' },
    h('div', { class: 'row between' }, h('strong', { text: `#${tk.id} ${tk.subject}` }), h('span', { class: 'chip ' + (tk.status === 'open' ? 'out_for_delivery' : 'delivered'), text: t('t_' + tk.status) })),
    tk.user ? h('div', { class: 'muted' }, tk.user.name + ' ', h('span', { class: 'ltr', text: tk.user.phone })) : null,
    tk.tracking ? h('div', { class: 'muted ltr', text: tk.tracking }) : null,
    h('p', { text: tk.message }),
    tk.reply ? h('div', { class: 'banner info' }, h('strong', { text: t('reply') + ': ' }), tk.reply) : null,
    h('div', { class: 'muted', text: fmtDate(tk.at) }));
}

ROUTES.inbox = async () => {
  const { messages } = await api('GET', '/api/dev/inbox');
  mount(h('h1', { text: t('dev_inbox') }), h('p', { class: 'muted', text: t('dev_inbox_sub') }),
    h('div', { class: 'card' }, messages.map((m) => h('div', { class: 'sms' }, h('div', { class: 'muted' }, h('span', { class: 'ltr', text: m.phone }), ' · ' + fmtDate(m.created_at)), m.body))));
};

// ---------- لوحة الإدارة ----------
ROUTES.admin = async (tab = 'overview') => {
  if (state.user.role !== 'admin') return go('#/home');
  const tabs = ['overview', 'shipments', 'users', 'alerts', 'tickets', 'audit'];
  const body = h('div', {});
  mount(h('h1', { text: t('admin_title') }),
    h('div', { class: 'tabs' }, tabs.map((x) => h('button', { class: x === tab ? 'on' : '', text: t('tab_' + x), onclick: () => go('#/admin/' + x) }))), body);
  await (ADMIN[tab] || ADMIN.overview)(body);
};

const ADMIN = {
  async overview(body) {
    const s = await api('GET', '/api/admin/stats');
    const stat = (n, label, alertCls) => h('div', { class: 'stat' + (alertCls && n ? ' alert' : '') }, h('b', { text: n }), h('span', { text: t(label) }));
    const max = Math.max(1, ...Object.values(s.byStatus));
    const bars = h('div', { class: 'bars' }, Object.entries(s.byStatus).map(([k, n]) => {
      const fill = h('div', { class: 'fill' }); fill.style.width = (n / max) * 100 + '%';
      return h('div', { class: 'bar' }, h('span', { text: statusText(k) }), h('div', { class: 'track' }, fill), h('b', { text: n }));
    }));
    body.append(
      h('div', { class: 'stats' }, stat(s.shipments, 'st_shipments'), stat(s.verifiedDeliveries, 'st_delivered'), stat(s.users, 'st_users'), stat(s.couriers, 'st_couriers'),
        stat(s.openAlerts, 'st_alerts', true), stat(s.onHold, 'st_on_hold', true), stat(s.failedCodes, 'st_failed', true), stat(s.openTickets, 'st_tickets', true)),
      h('div', { class: 'card' }, h('h2', { text: t('by_status') }), bars));
  },
  async shipments(body) {
    const { shipments } = await api('GET', '/api/shipments?box=all');
    body.append(...(shipments.length ? shipments.map(shipCard) : [h('p', { class: 'muted', text: t('empty') })]));
  },
  async users(body) {
    const { users } = await api('GET', '/api/admin/users');
    const rows = users.map((u) => {
      const sel = h('select', { disabled: u.id === state.user.id }, ['customer', 'courier', 'admin'].map((r) => h('option', { value: r, text: t('r_' + r), selected: u.role === r })));
      sel.addEventListener('change', async () => { try { await api('POST', `/api/admin/users/${u.id}`, { role: sel.value }); toast(t('saved')); } catch (e) { toast(errText(e), true); } });
      const b = h('button', { class: 'small ' + (u.blocked ? '' : 'ghost'), text: u.blocked ? t('unblock') : t('block'), disabled: u.id === state.user.id });
      b.addEventListener('click', busy(b, async () => { await api('POST', `/api/admin/users/${u.id}`, { blocked: !u.blocked }); route(); }));
      return h('tr', {}, h('td', {}, u.name || '—', u.blocked ? h('div', { class: 'chip hold', text: t('blocked') }) : null), h('td', {}, h('span', { class: 'ltr', text: u.phone })), h('td', {}, sel), h('td', {}, b));
    });
    body.append(h('div', { class: 'card table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { text: t('name') }), h('th', { text: t('phone') }), h('th', { text: t('role') }), h('th', {}))), h('tbody', {}, rows))));
  },
  async alerts(body) {
    const { alerts } = await api('GET', '/api/admin/alerts');
    if (!alerts.length) { body.append(h('div', { class: 'card' }, h('p', { class: 'muted', text: t('no_alerts') }))); return; }
    body.append(h('div', { class: 'card' }, alerts.map((a) => {
      const acts = h('div', { class: 'row' });
      if (!a.resolved) {
        const r = h('button', { class: 'small ghost', text: t('resolve') });
        r.addEventListener('click', busy(r, async () => { await api('POST', `/api/admin/alerts/${a.id}/resolve`, {}); route(); }));
        acts.append(r);
        if (a.shipmentId) {
          const rel = h('button', { class: 'small', text: t('release') });
          rel.addEventListener('click', busy(rel, async () => { await api('POST', `/api/admin/alerts/${a.id}/resolve`, { release: true }); route(); }));
          acts.append(rel);
        }
      }
      return h('div', { class: 'list-item' },
        h('div', { class: 'row between' }, h('strong', { text: t('a_' + a.kind) }), h('span', { class: 'chip ' + (a.resolved ? 'cancelled' : 'hold'), text: a.resolved ? t('resolved') : '!' })),
        h('div', { class: 'muted' }, a.tracking ? h('a', { href: '#/s/' + a.shipmentId, class: 'ltr', text: a.tracking }) : null, a.phone ? h('span', { class: 'ltr', text: ' ' + a.phone }) : null),
        h('div', { class: 'muted', text: fmtDate(a.at) }), acts);
    })));
  },
  async tickets(body) {
    const { tickets } = await api('GET', '/api/tickets');
    body.append(h('div', { class: 'card' }, tickets.length ? tickets.map((tk) => {
      const el = ticketItem(tk);
      if (tk.status === 'open') {
        const ta = h('textarea', { placeholder: t('reply_ph'), maxlength: '2000' });
        const b = h('button', { class: 'small', text: t('reply') });
        b.addEventListener('click', busy(b, async () => { await api('POST', `/api/tickets/${tk.id}/reply`, { reply: ta.value }); route(); }));
        el.append(ta, b);
      }
      return el;
    }) : h('p', { class: 'muted', text: '—' })));
  },
  async audit(body) {
    const { audit } = await api('GET', '/api/admin/audit');
    body.append(h('div', { class: 'card table-wrap' }, h('table', {}, h('tbody', {}, audit.map((a) =>
      h('tr', {}, h('td', { class: 'muted', text: fmtDate(a.at) }), h('td', { text: a.actor || '—' }), h('td', {}, h('strong', { text: a.action })), h('td', { class: 'ltr', text: a.details })))))));
  },
};

// ---------- التشغيل ----------
document.getElementById('langBtn').addEventListener('click', async () => {
  state.lang = state.lang === 'ar' ? 'en' : 'ar';
  localStorage.setItem('lang', state.lang);
  applyLang();
  if (state.user?.name) api('PUT', '/api/me', { name: state.user.name, city: state.user.city, lang: state.lang }).catch(() => {});
  route();
});
window.addEventListener('hashchange', route);

(async () => {
  applyLang();
  try { state.cfg = await api('GET', '/api/config'); } catch {}
  document.getElementById('devBadge').hidden = !state.cfg.dev;
  await refreshMe();
  route();
  // تحديث عدد الإشعارات كل دقيقة
  setInterval(async () => { if (state.user) { await refreshMe(); renderNav(location.hash.replace(/^#\/?/, '').split('/')[0]); } }, 60000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
