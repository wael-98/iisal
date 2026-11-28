// تشغيل: node server/server.js   ثم افتح http://localhost:3000
import http from 'node:http';
import os from 'node:os';
import { config } from './config.js';
import { openDb } from './db.js';
import { makeSms } from './sms.js';
import { createApp } from './app.js';
import { seedDemo } from './seed.js';

if (!['dev', 'twilio', 'unifonic'].includes(config.smsMode)) {
  console.error(`SMS_MODE غير معروف: ${config.smsMode} (المسموح: dev أو twilio أو unifonic)`);
  process.exit(1);
}

const db = openDb(config.dbFile);
if (config.seedDemo && seedDemo(db)) console.log('أُضيفت بيانات العرض التجريبية.');
db.prepare('DELETE FROM sessions WHERE expires_at < unixepoch()').run();
db.prepare('DELETE FROM otps WHERE expires_at < unixepoch() - 86400').run();

const handler = createApp({ db, sendSms: makeSms(db) });
const server = http.createServer(handler);
server.listen(config.port, config.host, () => {
  console.log(`\nإيصال يعمل الآن:  http://localhost:${config.port}`);
  for (const list of Object.values(os.networkInterfaces()))
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) console.log(`من جوال على نفس الشبكة: http://${a.address}:${config.port}`);
  console.log(`وضع الرسائل: ${config.smsMode}${config.smsMode === 'dev' ? ' (تجريبي: الرموز تظهر على الشاشة ولا تُرسل)' : ''}\n`);
});
