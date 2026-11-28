// الإعدادات كلها من متغيرات البيئة، ولكل منها قيمة افتراضية آمنة للتجربة.
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const env = process.env;
const int = (v, d) => (v === undefined || v === '' ? d : Number.parseInt(v, 10));

export const config = {
  root,
  port: int(env.PORT, 3000),
  host: env.HOST || '0.0.0.0',
  dbFile: env.DB_FILE || path.join(root, 'data', 'iisal.db'),
  // dev: الرسائل لا تُرسل، تُحفظ في «صندوق الرسائل التجريبي» ويظهر الرمز على الشاشة.
  // twilio أو unifonic: إرسال حقيقي (مدفوع) بمفاتيح في متغيرات البيئة.
  smsMode: (env.SMS_MODE || 'dev').toLowerCase(),
  // يضاف Secure للكوكي عند التشغيل خلف HTTPS.
  secureCookies: env.SECURE_COOKIES === '1',
  // خلف استضافة (Render وغيرها) عنوان الزائر الحقيقي في X-Forwarded-For.
  trustProxy: env.TRUST_PROXY === '1',
  // مفتاح سري لبصمة رموز التحقق. يتولد عشوائيًا عند كل تشغيل إن لم يُضبط.
  otpSecret: env.OTP_SECRET || null,
  adminPhone: env.ADMIN_PHONE || null,
  seedDemo: env.SEED_DEMO ? env.SEED_DEMO === '1' : (env.SMS_MODE || 'dev') === 'dev',
  otp: {
    length: 6,
    ttlSec: 5 * 60,
    maxAttempts: 5,
    resendAfterSec: 60,
    maxPerHourPerPhone: 5,
    maxPerHourPerIp: 30,
  },
  delivery: {
    ttlSec: 24 * 60 * 60,
    maxFailed: 3,
  },
  sessionDays: 30,
  twilio: {
    sid: env.TWILIO_ACCOUNT_SID,
    token: env.TWILIO_AUTH_TOKEN,
    from: env.TWILIO_FROM,
  },
  unifonic: {
    appSid: env.UNIFONIC_APP_SID,
    sender: env.UNIFONIC_SENDER_ID,
  },
};

export const isDev = () => config.smsMode === 'dev';
