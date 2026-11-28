// إرسال الرسائل النصية. المزوّد يُختار بـ SMS_MODE:
//  dev      لا يُرسل شيء، تُحفظ الرسالة في sms_outbox (مجاني، للعرض والتجربة)
//  twilio   Twilio Messages API        (لم يُجرَّب بطلب حقيقي)
//  unifonic Unifonic Messages API (سعودي) (لم يُجرَّب بطلب حقيقي)
import { config } from './config.js';
import { now } from './db.js';

async function sendTwilio(phone, body) {
  const { sid, token, from } = config.twilio;
  if (!sid || !token || !from) throw new Error('twilio env vars missing');
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: phone, From: from, Body: body }),
  });
  if (!res.ok) throw new Error('twilio HTTP ' + res.status);
}

async function sendUnifonic(phone, body) {
  const { appSid, sender } = config.unifonic;
  if (!appSid || !sender) throw new Error('unifonic env vars missing');
  const res = await fetch('https://el.cloud.unifonic.com/rest/SMS/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ AppSid: appSid, SenderID: sender, Recipient: phone.replace('+', ''), Body: body }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false || json.success === 'false') throw new Error('unifonic failed ' + res.status);
}

export function makeSms(db) {
  const log = db.prepare('INSERT INTO sms_outbox (phone, body, provider, ok, created_at) VALUES (?,?,?,?,?)');
  return async function sendSms(phone, body) {
    const mode = config.smsMode;
    if (mode === 'dev') {
      log.run(phone, body, 'dev', 1, now());
      return true;
    }
    try {
      if (mode === 'twilio') await sendTwilio(phone, body);
      else if (mode === 'unifonic') await sendUnifonic(phone, body);
      else throw new Error('unknown SMS_MODE ' + mode);
      // في الوضع الحقيقي لا يُحفظ نص الرسالة (فيه الرمز)، فقط أنها أُرسلت.
      log.run(phone, '[sent]', mode, 1, now());
      return true;
    } catch (e) {
      console.error('[sms]', e.message);
      log.run(phone, '[failed]', mode, 0, now());
      return false;
    }
  };
}
