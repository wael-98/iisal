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
  for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}

// أيقونات خطية (بأسلوب Lucide)
const ICONS = {
  home: 'M3 10.5 12 3l9 7.5M5 9.5V20h5v-6h4v6h5V9.5',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  bell: 'M6 16v-5a6 6 0 1 1 12 0v5l2 2H4zM10 21a2 2 0 0 0 4 0',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  shieldCheck: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
  package: 'M12 3 20 7.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  truck: 'M3 6h11v10H3zM14 9h4l3 3v4h-7M7.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  check: 'M20 6 9 17l-5-5',
  checkCircle: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-5',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  pin: 'M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  share: 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
  key: 'M15 7a4 4 0 1 1-3.9 4.9L3 20v-3h3v-3h3l2.1-2.1A4 4 0 0 1 15 7zM16 9h.01',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 1 1 8 0v4',
  alert: 'M12 3 2 20h20zM12 10v4M12 17h.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  logout: 'M15 4h4v16h-4M10 16l4-4-4-4M14 12H4',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.7M12 17h.01',
  inbox: 'M3 13h5l1.5 3h5L16 13h5M5 5h14l2 8v6H3v-6z',
  chev: 'M9 6l6 6-6 6',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18',
  weight: 'M6 8h12l2 12H4zM9.5 8a2.5 2.5 0 1 1 5 0',
  note: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5',
  x: 'M6 6l12 12M18 6 6 18',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4-6.3',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
  ban: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8',
  pause: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM10 9v6M14 9v6',
};
function icon(name, cls = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'ico ' + cls);
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', ICONS[name] || ICONS.info);
  svg.append(p);
  return svg;
}

const locale = () => (state.lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB');
const fmtDate = (sec) => new Date(sec * 1000).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' });
function ago(sec) {
  const d = sec - Date.now() / 1000;
  const rtf = new Intl.RelativeTimeFormat(state.lang === 'ar' ? 'ar-u-nu-latn' : 'en', { numeric: 'auto' });
  const a = Math.abs(d);
  if (a < 60) return t('ago_now');
  if (a < 3600) return rtf.format(Math.round(d / 60), 'minute');
  if (a < 86400) return rtf.format(Math.round(d / 3600), 'hour');
  if (a < 86400 * 30) return rtf.format(Math.round(d / 86400), 'day');
  return fmtDate(sec);
}

let toastTimer;
function toast(msg, err = false) {
  const el = document.getElementById('toast');
  el.replaceChildren(icon(err ? 'alert' : 'checkCircle'), h('span', { text: msg }));
  el.className = 'toast' + (err ? ' err' : '');
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 3200);
}

// ---------- الاتصال بالخادم ----------
class ApiError extends Error { constructor(data) { super(data.error); this.data = data; } }
async function api(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method, credentials: 'same-origin',
      headers: { 'x-iisal': '1', ...(method !== 'GET' ? { 'content-type': 'application/json' } : {}) },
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
    ev?.preventDefault?.();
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
function mount(...nodes) {
  const v = view();
  v.replaceChildren(...nodes.flat().filter((n) => n !== null && n !== undefined && n !== false));
  v.style.animation = 'none'; void v.offsetWidth; v.style.animation = '';
  window.scrollTo(0, 0);
}
const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };
const skeleton = () => [h('div', { class: 'skel line' }), h('div', { class: 'skel line' }), h('div', { class: 'skel card' }), h('div', { class: 'skel card' }), h('div', { class: 'skel card' })];

const PUBLIC = new Set(['login', 'track']);
async function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const name = parts[0] || (state.user ? 'home' : 'login');
  if (!state.user && !PUBLIC.has(name)) return go('#/login');
  if (state.user && name === 'login') return go('#/home');
  if (state.user && !state.user.name && name !== 'setup') return go('#/setup');
  renderNav(name);
  const r = ROUTES[name] || ROUTES.home;
  const timer = setTimeout(() => view().replaceChildren(...skeleton()), 120);
  try { await r(...parts.slice(1)); }
  catch (e) { mount(h('div', { class: 'card' }, h('div', { class: 'banner danger' }, icon('alert'), h('div', { text: errText(e) })))); }
  finally { clearTimeout(timer); }
}

function renderNav(active) {
  const nav = document.getElementById('nav');
  const show = !!(state.user && state.user.name);
  nav.hidden = !show;
  document.body.classList.toggle('has-nav', show);
  if (!show) return;
  const items = [['home', 'home', 'nav_home']];
  if (state.user.role !== 'courier') items.push(['new', 'plus', 'nav_new']);
  items.push(['track', 'search', 'nav_track'], ['notifs', 'bell', 'nav_notifs']);
  if (state.user.role === 'admin') items.push(['admin', 'chart', 'nav_admin']);
  items.push(['me', 'user', 'nav_me']);
  nav.replaceChildren(...items.map(([r, ic, label]) => {
    const a = h('a', { href: '#/' + r, class: active === r || (active === 's' && r === 'home') ? 'on' : '' }, icon(ic), h('span', { text: t(label) }));
    if (r === 'notifs' && state.unread) a.append(h('span', { class: 'dot', text: state.unread > 9 ? '9+' : state.unread }));
    return a;
  }));
}

async function refreshMe() {
  try { const r = await api('GET', '/api/me'); state.user = r.user; state.unread = r.unread; }
  catch { state.user = null; }
}

// ---------- مكونات ----------
const FLOW = ['created', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered'];
const FLOW_ICONS = ['package', 'checkCircle', 'truck', 'pin', 'shieldCheck'];
const stCls = (s) => 'st-' + (s.onHold ? 'hold' : s.status);
const stIcon = (s) => (s.onHold ? 'pause' : s.status === 'cancelled' ? 'ban' : FLOW_ICONS[FLOW.indexOf(s.status)] || 'package');
const chip = (s) => h('span', { class: 'chip ' + stCls(s), text: s.onHold ? t('s_on_hold') : statusText(s.status) });

function stepper(status, light = false) {
  const idx = FLOW.indexOf(status);
  return h('div', { class: light ? 'light' : '' }, h('div', { class: 'stepper' }, FLOW.map((s, i) =>
    h('div', { class: 's' + (i <= idx ? ' done' : '') + (i === idx ? ' cur' : '') }, h('div', { class: 'dot' }, icon(i < idx ? 'check' : FLOW_ICONS[i])), h('div', { text: statusText(s) })))));
}

function shipCard(s) {
  const pct = s.status === 'cancelled' ? 0 : ((FLOW.indexOf(s.status) + 1) / FLOW.length) * 100;
  const bar = h('i'); bar.style.width = pct + '%';
  return h('a', { class: 'card ship ' + stCls(s), href: '#/s/' + s.id },
    h('div', { class: 'ship-ico' }, icon(stIcon(s))),
    h('div', { class: 'ship-body' },
      h('div', { class: 'ship-top' }, h('span', { class: 'tn', text: s.tracking }), chip(s)),
      h('div', { class: 'ship-sub', text: `${s.recipientName} · ${s.city}` }),
      h('div', { class: 'mini' }, bar),
      h('div', { class: 'ship-time', text: `${t('updated')} ${ago(s.updatedAt)}` })));
}

function phoneInput(id, value = '') {
  return h('div', { class: 'phone-field' }, h('span', {}, icon('phone', 'sm'), '+966'),
    h('input', { id, type: 'tel', inputmode: 'numeric', autocomplete: 'tel', placeholder: t('phone_ph'), maxlength: '14', value, required: true }));
}

function devBanner(code) {
  if (!code) return null;
  return h('div', { class: 'banner dev' }, icon('sparkle'),
    h('div', {}, h('div', { class: 'small', text: t('dev_code') }), h('span', { class: 'code-big', text: code }), h('div', { class: 'muted small', text: t('dev_note') })));
}

function emptyState(ic, title, sub, action) {
  return h('div', { class: 'card empty' }, h('div', { class: 'art' }, icon(ic)), h('h2', { text: title }), sub ? h('p', { text: sub }) : null, action || null);
}

// إدخال رمز من 6 خانات: لصق، وتقدم تلقائي، وأرقام عربية.
function otpBoxes(onComplete) {
  const toLatin = (s) => s.replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, '');
  const wrap = h('div', { class: 'otp' });
  const boxes = Array.from({ length: 6 }, (_, i) => h('input', { inputmode: 'numeric', autocomplete: i === 0 ? 'one-time-code' : 'off', 'aria-label': `${i + 1}` }));
  const value = () => boxes.map((b) => b.value).join('');
  const sync = () => { boxes.forEach((b) => b.classList.toggle('filled', !!b.value)); wrap.classList.remove('error'); if (value().length === 6) onComplete(value()); };
  const fill = (start, digits) => { digits.split('').slice(0, 6 - start).forEach((d, k) => (boxes[start + k].value = d)); boxes[Math.min(start + digits.length, 5)].focus(); sync(); };
  boxes.forEach((b, i) => {
    b.addEventListener('input', () => { const d = toLatin(b.value); b.value = ''; if (d) fill(i, d); else sync(); });
    b.addEventListener('keydown', (e) => { if (e.key === 'Backspace' && !b.value && i > 0) { boxes[i - 1].value = ''; boxes[i - 1].focus(); sync(); e.preventDefault(); } });
    b.addEventListener('paste', (e) => { e.preventDefault(); fill(i, toLatin(e.clipboardData.getData('text'))); });
    b.addEventListener('focus', () => b.select());
  });
  wrap.append(...boxes);
  return { el: wrap, value, focus: () => boxes[0].focus(), clear: () => { boxes.forEach((b) => (b.value = '')); sync(); wrap.classList.add('error'); boxes[0].focus(); } };
}

const trackUrl = (tn) => `${location.origin}/#/track/${tn}`;
async function shareTracking(tn) {
  const url = trackUrl(tn);
  if (navigator.share) { try { await navigator.share({ title: t('app'), text: `${t('tracking')}: ${tn}`, url }); return; } catch { /* أُلغي */ } }
  await navigator.clipboard?.writeText(url);
  toast(t('link_copied'));
}

// ---------- الشاشات ----------
const ROUTES = {};

// ===== الدخول =====
async function signIn(phone, code) {
  const r = await api('POST', '/api/auth/verify', { phone, code });
  state.user = r.user;
  await refreshMe();
  go(r.isNew ? '#/setup' : '#/home');
}

ROUTES.login = () => {
  const err = h('div', { class: 'err-text' });
  const btn = h('button', { class: 'block primary-lg', type: 'submit' }, t('send_code'), icon('send', 'sm'));
  const form = h('form', { class: 'card' },
    h('h2', { text: t('login_title') }), h('p', { class: 'muted', text: t('login_sub') }),
    h('label', { for: 'phone', text: t('phone') }), phoneInput('phone', sessionStorage.getItem('phone') || ''), btn, err);
  form.addEventListener('submit', busy(btn, async () => {
    const r = await api('POST', '/api/auth/request', { phone: form.querySelector('#phone').value });
    sessionStorage.setItem('phone', r.phone);
    showOtp(r);
  }, err));

  let demo = null;
  if (state.cfg.dev) {
    const demoErr = h('div', { class: 'err-text' });
    const btns = [['0500000001', 'demo_admin', 'shield'], ['0500000002', 'demo_courier', 'truck'], ['0500000003', 'demo_customer', 'user']].map(([phone, label, ic]) => {
      const b = h('button', { type: 'button' }, icon(ic, 'lg'), t(label));
      b.addEventListener('click', busy(b, async () => {
        const r = await api('POST', '/api/auth/request', { phone });
        await signIn(phone, r.devCode);
      }, demoErr));
      return b;
    });
    demo = h('div', { class: 'card' }, h('div', { class: 'card-title' }, icon('sparkle'), h('h3', { text: t('demo_title') })),
      h('p', { class: 'muted small', text: t('demo_sub') }), h('div', { class: 'demo-grid' }, btns), demoErr);
  }

  mount(h('div', { class: 'auth' },
    h('div', { class: 'auth-hero' }, h('img', { src: '/icons/icon.svg', alt: '' }), h('h1', { text: t('app') }), h('p', { text: t('tagline') }),
      h('div', { class: 'pills' }, [['phone', 'pill_otp'], ['key', 'pill_code'], ['shieldCheck', 'pill_fraud']].map(([ic, k]) => h('span', { class: 'pill' }, icon(ic), t(k))))),
    form, demo,
    h('div', { class: 'card' }, h('div', { class: 'card-title' }, icon('shieldCheck'), h('h3', { text: t('how_title') })),
      h('ol', { class: 'how' }, [['phone', 'how_1'], ['key', 'how_2'], ['checkCircle', 'how_3']].map(([ic, k]) => h('li', {}, h('span', { class: 'num' }, icon(ic)), h('span', { text: t(k) }))))),
    h('a', { class: 'btn ghost block', href: '#/track' }, icon('search', 'sm'), t('track_public'))));
};

function showOtp(req) {
  const err = h('div', { class: 'err-text' });
  const btn = h('button', { class: 'block primary-lg', type: 'submit', text: t('verify') });
  const resendBtn = h('button', { class: 'link', type: 'button' });
  const devSlot = h('div', {}, devBanner(req.devCode));
  let timer;
  const submit = busy(btn, async () => {
    try { await signIn(req.phone, otp.value()); clearInterval(timer); }
    catch (e) { otp.clear(); throw e; }
  }, err);
  const otp = otpBoxes(() => submit());
  let left;
  const tick = () => { resendBtn.disabled = left > 0; resendBtn.textContent = left > 0 ? t('resend_in', { s: left }) : t('resend'); if (left-- <= 0) clearInterval(timer); };
  const startTimer = (s) => { left = s; clearInterval(timer); tick(); timer = setInterval(tick, 1000); };
  startTimer(req.retryAfter);
  resendBtn.addEventListener('click', busy(resendBtn, async () => {
    const r = await api('POST', '/api/auth/request', { phone: req.phone });
    devSlot.replaceChildren(devBanner(r.devCode) || '');
    startTimer(r.retryAfter);
  }, err));
  const form = h('form', { class: 'card' },
    h('div', { class: 'card-title' }, icon('lock'), h('h2', { text: t('otp_title') })),
    h('p', { class: 'muted' }, t('otp_sub', { phone: '' }), h('strong', { class: 'ltr', text: req.phone })),
    devSlot, otp.el, h('div', { class: 'hint' }, icon('clock', 'sm'), t('otp_hint')), btn, err,
    h('div', { class: 'row between' }, resendBtn, h('button', { class: 'link', type: 'button', text: t('change_phone'), onclick: () => { clearInterval(timer); ROUTES.login(); } })));
  form.addEventListener('submit', submit);
  mount(h('div', { class: 'auth' }, form));
  otp.focus();
}

ROUTES.setup = () => {
  const err = h('div', { class: 'err-text' });
  const btn = h('button', { class: 'block primary-lg', type: 'submit', text: t('continue') });
  const form = h('form', { class: 'card' },
    h('div', { class: 'profile-head' }, h('div', { class: 'avatar' }, icon('user', 'lg')), h('div', {}, h('h2', { text: t('profile_setup') }), h('p', { class: 'muted ltr', text: state.user.phone }))),
    h('label', { for: 'name', text: t('name') }), h('input', { id: 'name', maxlength: '60', required: true, value: state.user.name, autocomplete: 'name' }),
    h('label', { for: 'city', text: t('city') }), h('input', { id: 'city', maxlength: '40', value: state.user.city }), btn, err);
  form.addEventListener('submit', busy(btn, async () => {
    const r = await api('PUT', '/api/me', { name: form.querySelector('#name').value, city: form.querySelector('#city').value, lang: state.lang });
    state.user = r.user;
    go('#/home');
  }, err));
  mount(h('div', { class: 'auth' }, form));
  form.querySelector('#name').focus();
};

// ===== الرئيسية =====
ROUTES.home = async (tab) => {
  const role = state.user.role;
  const tabs = role === 'courier' ? ['assigned'] : role === 'admin' ? ['all', 'sent', 'incoming'] : ['sent', 'incoming'];
  const cur = tabs.includes(tab) ? tab : tabs[0];
  const { shipments } = await api('GET', '/api/shipments?box=' + cur);

  const active = shipments.filter((s) => !['delivered', 'cancelled'].includes(s.status)).length;
  const out = shipments.filter((s) => s.status === 'out_for_delivery').length;
  const done = shipments.filter((s) => s.status === 'delivered').length;
  const kpis = h('div', { class: 'kpis' },
    h('div', { class: 'kpi blue' }, icon('truck'), h('b', { text: active }), h('span', { text: t(role === 'courier' ? 'kpi_tasks' : 'kpi_active') })),
    h('div', { class: 'kpi amber' }, icon('pin'), h('b', { text: out }), h('span', { text: t('kpi_out') })),
    h('div', { class: 'kpi green' }, icon('shieldCheck'), h('b', { text: done }), h('span', { text: t('kpi_done') })));

  const list = h('div', {});
  const search = h('input', { type: 'search', placeholder: t('search_ph') });
  const render = () => {
    const q = search.value.trim().toLowerCase();
    const rows = shipments.filter((s) => !q || [s.tracking, s.recipientName, s.city, s.sender?.name].some((x) => String(x || '').toLowerCase().includes(q)));
    if (!shipments.length) {
      const k = cur === 'incoming' ? 'incoming' : cur === 'assigned' ? 'assigned' : 'sent';
      list.replaceChildren(emptyState(k === 'assigned' ? 'truck' : k === 'incoming' ? 'inbox' : 'package', t('empty_' + k), t('empty_' + k + '_sub'),
        k === 'sent' ? h('a', { class: 'btn', href: '#/new' }, icon('plus', 'sm'), t('new_first')) : null));
    } else list.replaceChildren(...(rows.length ? rows.map(shipCard) : [h('p', { class: 'muted empty', text: t('no_results') })]));
  };
  search.addEventListener('input', render);
  render();

  mount(
    h('div', { class: 'page-head' }, h('div', {}, h('p', { class: 'muted', text: t('welcome_back') }), h('h1', { text: state.user.name })),
      h('span', { class: 'role-badge' }, icon(role === 'admin' ? 'shield' : role === 'courier' ? 'truck' : 'user', 'sm'), t('r_' + role))),
    kpis,
    tabs.length > 1 ? h('div', { class: 'tabs' }, tabs.map((x) => h('button', { class: x === cur ? 'on' : '', text: t(x), onclick: () => go('#/home/' + x) }))) : null,
    shipments.length > 3 ? h('div', { class: 'input-icon search' }, icon('search'), search) : null,
    list);
};

// ===== شحنة جديدة =====
ROUTES.new = () => {
  const err = h('div', { class: 'err-text' });
  const btn = h('button', { class: 'block primary-lg', type: 'submit' }, icon('package', 'sm'), t('create'));
  const field = (id, label, attrs = {}) => [h('label', { for: id, text: label }), h(attrs.tag || 'input', { id, ...attrs, tag: undefined })];
  const form = h('form', {},
    h('div', { class: 'card' }, h('div', { class: 'card-title' }, icon('user'), h('h2', { text: t('sec_recipient') })),
      ...field('rname', t('recipient_name'), { maxlength: '60', required: true, autocomplete: 'off' }),
      h('label', { for: 'rphone', text: t('recipient_phone') }), phoneInput('rphone'),
      h('div', { class: 'hint' }, icon('key', 'sm'), t('recipient_phone_hint')),
      ...field('city', t('city'), { maxlength: '40', required: true, value: state.user.city }),
      ...field('address', t('address'), { tag: 'textarea', maxlength: '300', required: true })),
    h('div', { class: 'card' }, h('div', { class: 'card-title' }, icon('package'), h('h2', { text: t('sec_package') })),
      h('div', { class: 'grid2' },
        h('div', {}, ...field('weight', t('weight'), { inputmode: 'decimal', required: true, maxlength: '5', placeholder: '1.5' })),
        h('div', {}, ...field('desc', t('description'), { maxlength: '300' })))),
    h('div', { class: 'banner info' }, icon('shieldCheck'), h('div', { text: t('secure_note') })),
    btn, err);
  form.addEventListener('submit', busy(btn, async () => {
    const v = (id) => form.querySelector('#' + id).value;
    const r = await api('POST', '/api/shipments', { recipientName: v('rname'), recipientPhone: v('rphone'), city: v('city'), weight: v('weight'), address: v('address'), description: v('desc') });
    toast(t('created_ok', { tn: r.shipment.tracking }));
    go('#/s/' + r.shipment.id);
  }, err));
  mount(h('div', { class: 'page-head' }, h('h1', { text: t('new_title') })), form);
};

// ===== تفاصيل الشحنة =====
ROUTES.s = async (id, devCode) => {
  const { shipment: s } = await api('GET', '/api/shipments/' + encodeURIComponent(id));
  const me = state.user;
  const actions = [];
  const err = h('div', { class: 'err-text' });

  if (s.onHold) actions.push(h('div', { class: 'banner danger' }, icon('pause'), h('div', { text: t('on_hold_banner') })));
  if (s.status === 'delivered') actions.push(h('div', { class: 'banner ok' }, icon('shieldCheck'), h('div', { text: t('delivered_ok') })));

  const NEXT = { created: 'picked_up', picked_up: 'in_transit', in_transit: 'out_for_delivery' };
  const canOperate = (s.role === 'courier' || me.role === 'admin') && !s.onHold && (s.role === 'courier' || s.courier);
  if (canOperate && NEXT[s.status]) {
    const nx = NEXT[s.status];
    const b = h('button', { class: 'block primary-lg' }, icon(FLOW_ICONS[FLOW.indexOf(nx)], 'sm'), t('do_' + nx));
    b.style.marginTop = '0';
    b.addEventListener('click', busy(b, async () => {
      const r = await api('POST', `/api/shipments/${s.id}/status`, { status: nx });
      await ROUTES.s(s.id, r.devCode);
    }, err));
    actions.push(h('div', { class: 'card' }, b, err));
  }
  if (canOperate && s.status === 'out_for_delivery') {
    const devSlot = h('div', {}, devBanner(devCode));
    const b = h('button', { class: 'block primary-lg' }, icon('shieldCheck', 'sm'), t('deliver_btn'));
    const derr = h('div', { class: 'err-text' });
    const otp = otpBoxes(() => b.click());
    b.addEventListener('click', busy(b, async () => {
      try { await api('POST', `/api/shipments/${s.id}/deliver`, { code: otp.value() }); }
      catch (e) { otp.clear(); throw e; }
      toast(t('delivered_ok'));
      await ROUTES.s(s.id);
    }, derr));
    const rb = h('button', { class: 'link', type: 'button', text: t('resend_delivery') });
    rb.addEventListener('click', busy(rb, async () => {
      const r = await api('POST', `/api/shipments/${s.id}/delivery-code`);
      devSlot.replaceChildren(devBanner(r.devCode) || '');
      toast(t('code_resent'));
    }, derr));
    actions.push(h('div', { class: 'card' }, h('div', { class: 'card-title' }, icon('key'), h('h2', { text: t('deliver_title') })),
      h('p', { class: 'muted', text: t('deliver_sub') }), devSlot, otp.el, b, derr, h('div', { class: 'row' }, rb)));
  }
  if (s.role === 'recipient' && s.status === 'out_for_delivery' && !s.onHold) {
    const rb = h('button', { class: 'link', type: 'button', text: t('recipient_resend') });
    rb.addEventListener('click', busy(rb, async () => { await api('POST', `/api/shipments/${s.id}/delivery-code`); toast(t('code_resent')); }));
    actions.push(h('div', { class: 'banner info' }, icon('key'), h('div', {}, h('div', { text: t('recipient_banner') }), rb)));
  }
  if ((s.role === 'sender' || me.role === 'admin') && s.status === 'created') {
    const b = h('button', { class: 'danger-soft sm' }, icon('x', 'sm'), t('cancel'));
    b.addEventListener('click', busy(b, async () => { if (!confirm(t('cancel_confirm'))) return; await api('POST', `/api/shipments/${s.id}/cancel`); await ROUTES.s(s.id); }));
    actions.push(h('div', { class: 'row' }, b));
  }
  if (me.role === 'admin' && !['delivered', 'cancelled'].includes(s.status)) {
    const { users } = await api('GET', '/api/admin/users?role=courier');
    const sel = h('select', {}, h('option', { value: '', text: t('choose_courier') }), users.filter((u) => !u.blocked).map((u) => h('option', { value: u.id, text: `${u.name} (${u.phone})`, selected: s.courier?.id === u.id })));
    const b = h('button', { class: 'sm' }, t('assign'));
    b.addEventListener('click', busy(b, async () => { await api('POST', `/api/shipments/${s.id}/assign`, { courierId: sel.value }); toast(t('saved')); await ROUTES.s(s.id); }));
    sel.style.flex = '1';
    actions.push(h('div', { class: 'card' }, h('div', { class: 'card-title' }, icon('truck'), h('h3', { text: t('assign') })), h('div', { class: 'row nowrap' }, sel, b)));
  }

  const row = (ic, k, ...v) => h('div', { class: 'r' }, icon(ic), h('div', {}, h('div', { class: 'k', text: k }), h('div', { class: 'v' }, ...v)));
  const copyBtn = h('button', { class: 'icon-btn', type: 'button', title: t('copy_tn'), 'aria-label': t('copy_tn') }, icon('copy'));
  copyBtn.addEventListener('click', async () => { await navigator.clipboard?.writeText(s.tracking); toast(t('copied')); });
  const shareBtn = h('button', { class: 'icon-btn', type: 'button', title: t('share_track'), 'aria-label': t('share_track') }, icon('share'));
  shareBtn.addEventListener('click', () => shareTracking(s.tracking));

  mount(
    h('div', { class: 'ship-hero' },
      h('div', { class: 'row between nowrap' }, h('div', {}, h('div', { class: 'label', text: t('tracking') }), h('h1', { text: s.tracking })), h('div', { class: 'row nowrap' }, copyBtn, shareBtn)),
      h('div', { class: 'row' }, chip(s), h('span', { class: 'small', text: `${t('updated')} ${ago(s.updatedAt)}` })),
      h('div', { class: 'route' }, icon('pin', 'sm'), h('span', { text: `${s.city} · ${s.recipientName}` })),
      s.status === 'cancelled' ? null : stepper(s.status)),
    actions,
    h('div', { class: 'card' }, h('div', { class: 'card-title' }, icon('list'), h('h2', { text: t('details') })),
      h('div', { class: 'rows' },
        row('send', t('from'), s.sender ? s.sender.name + ' ' : '—', s.sender ? h('span', { class: 'ltr muted', text: s.sender.phone }) : null),
        row('user', t('to'), s.recipientName + ' ', h('span', { class: 'ltr muted', text: s.recipientPhone })),
        row('pin', t('address'), `${s.city}، ${s.address}`),
        row('weight', t('weight'), `${s.weight} ${t('weight_unit')}`),
        s.description ? row('note', t('description'), s.description) : null,
        row('truck', t('courier'), s.courier ? s.courier.name : t('none')))),
    h('div', { class: 'card' }, h('div', { class: 'card-title' }, icon('clock'), h('h2', { text: t('timeline') })), timeline(s.events)),
  );
};

function timeline(events) {
  return h('ul', { class: 'timeline' }, [...events].reverse().map((e) =>
    h('li', {}, h('strong', { text: statusText(e.status) }),
      e.note === 'verified by recipient code' ? h('span', { class: 'verified' }, icon('shieldCheck', 'sm'), t('verified_badge')) : null,
      h('div', { class: 'muted small', text: fmtDate(e.at) }))));
}

// ===== التتبع =====
ROUTES.track = async (tn) => {
  const err = h('div', { class: 'err-text' });
  const input = h('input', { placeholder: t('track_ph'), value: tn || '', autocapitalize: 'characters', dir: 'ltr', 'aria-label': t('tracking') });
  const btn = h('button', { type: 'submit', class: 'block primary-lg' }, icon('search', 'sm'), t('track_btn'));
  const out = h('div', {});
  const form = h('form', { class: 'card' }, h('div', { class: 'card-title' }, icon('search'), h('h2', { text: t('track_title') })),
    h('p', { class: 'muted small', text: t('track_sub') }), h('label', { text: t('tracking') }), h('div', { class: 'input-icon' }, icon('package'), input), btn, err);
  const run = busy(btn, async () => {
    const r = await api('GET', '/api/track/' + encodeURIComponent(input.value.trim() || 'x'));
    out.replaceChildren(
      h('div', { class: 'card' },
        h('div', { class: 'row between' }, h('div', {}, h('div', { class: 'muted small', text: t('tracking') }), h('h2', { class: 'ltr', text: r.tracking })), chip(r)),
        h('div', { class: 'hint' }, icon('pin', 'sm'), r.city),
        r.status === 'cancelled' ? null : stepper(r.status, true)),
      h('div', { class: 'card' }, h('div', { class: 'card-title' }, icon('clock'), h('h2', { text: t('timeline') })), timeline(r.events)));
  }, err);
  form.addEventListener('submit', run);
  mount(h('div', { class: state.user ? '' : 'auth' }, form, out,
    state.user ? null : h('a', { class: 'btn ghost block', href: '#/login' }, icon('phone', 'sm'), t('login_title'))));
  if (tn) run();
};

// ===== الإشعارات =====
const NOTIF_ICON = { welcome: ['sparkle', 'st-created'], status: ['truck', 'st-in_transit'], incoming: ['inbox', 'st-created'], delivery_code: ['key', 'st-out_for_delivery'], assigned: ['truck', 'st-in_transit'], on_hold: ['pause', 'st-hold'], fraud_alert: ['alert', 'st-hold'], ticket: ['help', 'st-created'], ticket_reply: ['help', 'st-delivered'] };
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
    let [ic, cls] = NOTIF_ICON[n.kind] || ['bell', ''];
    if (n.kind === 'status' && n.data.status === 'delivered') [ic, cls] = ['shieldCheck', 'st-delivered'];
    const href = link(n);
    return h(href ? 'a' : 'div', { class: 'list-item ' + cls + (n.read ? '' : ' unread'), href },
      h('div', { class: 'li-ico' }, icon(ic)), h('div', { class: 'li-body' }, h('div', { text: text(n) }), h('div', { class: 'muted small', text: ago(n.at) })));
  });
  mount(h('div', { class: 'page-head' }, h('h1', { text: t('nav_notifs') })),
    items.length ? h('div', { class: 'card' }, items) : emptyState('bell', t('no_notifs')));
  if (state.unread) { await api('POST', '/api/notifications/read'); state.unread = 0; renderNav('notifs'); }
};

// ===== حسابي =====
ROUTES.me = () => {
  const u = state.user;
  const err = h('div', { class: 'err-text' });
  const btn = h('button', { class: 'block', type: 'submit', text: t('save') });
  const form = h('form', { class: 'card', hidden: true },
    h('label', { for: 'name', text: t('name') }), h('input', { id: 'name', value: u.name, maxlength: '60', required: true }),
    h('label', { for: 'city', text: t('city') }), h('input', { id: 'city', value: u.city, maxlength: '40' }), btn, err);
  form.addEventListener('submit', busy(btn, async () => {
    const r = await api('PUT', '/api/me', { name: form.querySelector('#name').value, city: form.querySelector('#city').value, lang: state.lang });
    state.user = r.user; toast(t('saved')); ROUTES.me();
  }, err));
  const mi = (ic, label, attrs = {}, extra = null) => h(attrs.href ? 'a' : 'button', { class: 'mi ' + (attrs.cls || ''), type: attrs.href ? null : 'button', ...attrs, cls: undefined },
    h('span', { class: 'mi-ico' }, icon(ic)), h('span', { text: label }), extra || icon('chev', 'chev sm'));
  const logout = mi('logout', t('logout'), { cls: 'danger-text' }, h('span'));
  logout.addEventListener('click', busy(logout, async () => { await api('POST', '/api/auth/logout'); state.user = null; go('#/login'); }));
  const edit = mi('user', t('edit_profile'));
  edit.addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) form.querySelector('#name').focus(); });
  const lang = mi('globe', t('language'), {}, h('span', { class: 'chev muted small', text: t('lang_switch') }));
  lang.addEventListener('click', () => document.getElementById('langBtn').click());
  mount(
    h('div', { class: 'card' }, h('div', { class: 'profile-head' }, h('div', { class: 'avatar', text: (u.name || '؟').trim().charAt(0) }),
      h('div', {}, h('h2', { text: u.name }), h('div', { class: 'muted ltr', text: u.phone }), h('span', { class: 'role-badge' }, t('r_' + u.role)), u.city ? h('span', { class: 'muted small', text: '  ' + u.city }) : null))),
    form,
    h('div', { class: 'section-label', text: t('settings') }),
    h('div', { class: 'card menu' }, edit, lang, mi('help', t('support'), { href: '#/support' }), state.cfg.dev ? mi('inbox', t('dev_inbox'), { href: '#/inbox' }) : null, logout),
    h('div', { class: 'section-label', text: t('about') }),
    h('div', { class: 'card' }, h('div', { class: 'row nowrap' }, h('img', { src: '/icons/icon.svg', alt: '', width: '40', height: '40' }), h('p', { class: 'muted small', text: t('about_text') }))));
};

// ===== الدعم =====
ROUTES.support = async () => {
  const err = h('div', { class: 'err-text' });
  const btn = h('button', { class: 'block', type: 'submit' }, icon('send', 'sm'), t('send'));
  const form = h('form', { class: 'card' }, h('div', { class: 'card-title' }, icon('help'), h('h2', { text: t('support') })),
    h('label', { for: 'subj', text: t('subject') }), h('input', { id: 'subj', maxlength: '100', required: true }),
    h('label', { for: 'tn', text: t('tracking_opt') }), h('input', { id: 'tn', maxlength: '20', dir: 'ltr', placeholder: 'IS12345678' }),
    h('label', { for: 'msg', text: t('message') }), h('textarea', { id: 'msg', maxlength: '2000', required: true }), btn, err);
  form.addEventListener('submit', busy(btn, async () => {
    await api('POST', '/api/tickets', { subject: form.querySelector('#subj').value, tracking: form.querySelector('#tn').value, message: form.querySelector('#msg').value });
    toast(t('ticket_sent')); await ROUTES.support();
  }, err));
  const { tickets } = await api('GET', '/api/tickets');
  mount(form, tickets.length ? [h('div', { class: 'section-label', text: t('my_tickets') }), h('div', { class: 'card' }, tickets.map(ticketItem))] : null);
};

function ticketItem(tk) {
  const open = tk.status === 'open';
  return h('div', { class: 'list-item ' + (open ? 'st-out_for_delivery' : 'st-delivered') },
    h('div', { class: 'li-ico' }, icon(open ? 'clock' : 'checkCircle')),
    h('div', { class: 'li-body' },
      h('div', { class: 'row between' }, h('strong', { text: `#${tk.id} ${tk.subject}` }), h('span', { class: 'chip ' + (open ? 'st-out_for_delivery' : 'st-delivered'), text: t('t_' + tk.status) })),
      tk.user ? h('div', { class: 'muted small' }, tk.user.name + ' ', h('span', { class: 'ltr', text: tk.user.phone })) : null,
      tk.tracking ? h('div', { class: 'muted small ltr', text: tk.tracking }) : null,
      h('p', { text: tk.message }),
      tk.reply ? h('div', { class: 'banner ok' }, icon('send'), h('div', {}, h('strong', { text: t('reply') + ': ' }), tk.reply)) : null,
      h('div', { class: 'muted small', text: fmtDate(tk.at) })));
}

ROUTES.inbox = async () => {
  const { messages } = await api('GET', '/api/dev/inbox');
  mount(h('div', { class: 'page-head' }, h('div', {}, h('h1', { text: t('dev_inbox') }), h('p', { class: 'muted', text: t('dev_inbox_sub') }))),
    messages.length ? h('div', { class: 'card' }, messages.map((m) => h('div', {}, h('div', { class: 'muted small' }, icon('phone', 'sm'), ' ', h('span', { class: 'ltr', text: m.phone }), ' · ' + ago(m.created_at)), h('div', { class: 'sms', text: m.body }))))
      : emptyState('inbox', t('dev_inbox')));
};

// ===== لوحة الإدارة =====
ROUTES.admin = async (tab = 'overview', filter) => {
  if (state.user.role !== 'admin') return go('#/home');
  const tabs = [['overview', 'chart'], ['shipments', 'package'], ['users', 'users'], ['alerts', 'alert'], ['tickets', 'help'], ['audit', 'list']];
  const body = h('div', {});
  await (ADMIN[tab] || ADMIN.overview)(body, filter);
  mount(h('div', { class: 'page-head' }, h('h1', { text: t('admin_title') })),
    h('div', { class: 'tabs' }, tabs.map(([x]) => h('button', { class: x === tab ? 'on' : '', text: t('tab_' + x), onclick: () => go('#/admin/' + x) }))), body);
};

const ADMIN = {
  async overview(body) {
    const s = await api('GET', '/api/admin/stats');
    const kpi = (n, label, ic, cls) => h('div', { class: 'kpi ' + cls }, icon(ic), h('b', { text: n }), h('span', { text: t(label) }));
    const max = Math.max(1, ...Object.values(s.byStatus));
    const bars = h('div', { class: 'bars' }, Object.entries(s.byStatus).map(([k, n]) => {
      const fill = h('div', { class: 'fill' }); fill.style.width = (n / max) * 100 + '%';
      return h('div', { class: 'bar st-' + k }, h('span', { text: statusText(k) }), h('div', { class: 'track' }, fill), h('b', { text: n }));
    }));
    for (const b of bars.querySelectorAll('.fill')) b.style.background = 'var(--c)';
    body.append(
      h('div', { class: 'kpis four' }, kpi(s.shipments, 'st_shipments', 'package', 'violet'), kpi(s.verifiedDeliveries, 'st_delivered', 'shieldCheck', 'green'),
        kpi(s.users, 'st_users', 'users', 'blue'), kpi(s.couriers, 'st_couriers', 'truck', 'blue')),
      h('div', { class: 'kpis four' }, kpi(s.openAlerts, 'st_alerts', 'alert', s.openAlerts ? 'red' : ''), kpi(s.onHold, 'st_on_hold', 'pause', s.onHold ? 'red' : ''),
        kpi(s.failedCodes, 'st_failed', 'key', s.failedCodes ? 'amber' : ''), kpi(s.openTickets, 'st_tickets', 'help', s.openTickets ? 'amber' : '')),
      h('div', { class: 'card' }, h('div', { class: 'card-title' }, icon('chart'), h('h2', { text: t('by_status') })), bars));
  },
  async shipments(body, filter = 'all') {
    const { shipments } = await api('GET', '/api/shipments?box=all');
    const keys = ['all', 'hold', ...FLOW, 'cancelled'];
    const rows = shipments.filter((s) => filter === 'all' || (filter === 'hold' ? s.onHold : s.status === filter));
    body.append(h('div', { class: 'chips' }, keys.map((k) => h('button', { class: k === filter ? 'on' : '', text: k === 'all' ? t('filter_all') : k === 'hold' ? t('s_on_hold') : statusText(k), onclick: () => go(`#/admin/shipments/${k}`) }))),
      ...(rows.length ? rows.map(shipCard) : [emptyState('package', t('empty'))]));
  },
  async users(body) {
    const { users } = await api('GET', '/api/admin/users');
    const rows = users.map((u) => {
      const sel = h('select', { disabled: u.id === state.user.id }, ['customer', 'courier', 'admin'].map((r) => h('option', { value: r, text: t('r_' + r), selected: u.role === r })));
      sel.addEventListener('change', async () => { try { await api('POST', `/api/admin/users/${u.id}`, { role: sel.value }); toast(t('saved')); } catch (e) { toast(errText(e), true); } });
      const b = h('button', { class: 'sm ' + (u.blocked ? 'soft' : 'danger-soft'), text: u.blocked ? t('unblock') : t('block'), disabled: u.id === state.user.id });
      b.addEventListener('click', busy(b, async () => { await api('POST', `/api/admin/users/${u.id}`, { blocked: !u.blocked }); await route(); }));
      return h('tr', {}, h('td', {}, h('strong', { text: u.name || '—' }), u.blocked ? h('div', {}, h('span', { class: 'chip st-hold', text: t('blocked') })) : null), h('td', {}, h('span', { class: 'ltr', text: u.phone })), h('td', {}, sel), h('td', {}, b));
    });
    body.append(h('div', { class: 'card table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { text: t('name') }), h('th', { text: t('phone') }), h('th', { text: t('role') }), h('th', {}))), h('tbody', {}, rows))));
  },
  async alerts(body) {
    const { alerts } = await api('GET', '/api/admin/alerts');
    if (!alerts.length) { body.append(emptyState('shieldCheck', t('no_alerts'))); return; }
    body.append(h('div', { class: 'card' }, alerts.map((a) => {
      const acts = h('div', { class: 'row' });
      if (!a.resolved) {
        const r = h('button', { class: 'sm ghost', text: t('resolve') });
        r.addEventListener('click', busy(r, async () => { await api('POST', `/api/admin/alerts/${a.id}/resolve`, {}); await route(); }));
        acts.append(r);
        if (a.shipmentId) {
          const rel = h('button', { class: 'sm', text: t('release') });
          rel.addEventListener('click', busy(rel, async () => { await api('POST', `/api/admin/alerts/${a.id}/resolve`, { release: true }); await route(); }));
          acts.append(rel);
        }
      }
      return h('div', { class: 'list-item ' + (a.resolved ? 'st-cancelled' : 'st-hold') },
        h('div', { class: 'li-ico' }, icon(a.resolved ? 'check' : 'alert')),
        h('div', { class: 'li-body' },
          h('div', { class: 'row between' }, h('strong', { text: t('a_' + a.kind) }), a.resolved ? h('span', { class: 'chip st-cancelled', text: t('resolved') }) : null),
          h('div', { class: 'muted small' }, a.tracking ? h('a', { href: '#/s/' + a.shipmentId, class: 'ltr', text: a.tracking }) : null, a.phone ? h('span', { class: 'ltr', text: ' ' + a.phone }) : null, ' · ' + ago(a.at)),
          acts.childNodes.length ? acts : null));
    })));
  },
  async tickets(body) {
    const { tickets } = await api('GET', '/api/tickets');
    if (!tickets.length) { body.append(emptyState('help', t('support'))); return; }
    body.append(h('div', { class: 'card' }, tickets.map((tk) => {
      const el = ticketItem(tk);
      if (tk.status === 'open') {
        const ta = h('textarea', { placeholder: t('reply_ph'), maxlength: '2000' });
        const b = h('button', { class: 'sm' }, icon('send', 'sm'), t('reply'));
        b.addEventListener('click', busy(b, async () => { await api('POST', `/api/tickets/${tk.id}/reply`, { reply: ta.value }); await route(); }));
        el.querySelector('.li-body').append(ta, h('div', { class: 'row' }, b));
      }
      return el;
    })));
  },
  async audit(body) {
    const { audit } = await api('GET', '/api/admin/audit');
    body.append(h('div', { class: 'card table-wrap' }, h('table', {}, h('tbody', {}, audit.map((a) =>
      h('tr', {}, h('td', { class: 'muted small', text: ago(a.at) }), h('td', { text: a.actor || '—' }), h('td', {}, h('strong', { text: a.action })), h('td', { class: 'ltr muted small', text: a.details })))))));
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
  try { state.cfg = await api('GET', '/api/config'); } catch { /* بلا اتصال */ }
  document.getElementById('devBadge').hidden = !state.cfg.dev;
  await refreshMe();
  await route();
  setInterval(async () => { if (state.user) { await refreshMe(); renderNav(location.hash.replace(/^#\/?/, '').split('/')[0]); } }, 60000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
