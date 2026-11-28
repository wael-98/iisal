// قاعدة البيانات: SQLite المدمجة في Node 24 (node:sqlite) بلا أي حزمة خارجية.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id          INTEGER PRIMARY KEY,
      phone       TEXT NOT NULL UNIQUE,
      name        TEXT NOT NULL DEFAULT '',
      city        TEXT NOT NULL DEFAULT '',
      role        TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','courier','admin')),
      lang        TEXT NOT NULL DEFAULT 'ar',
      blocked     INTEGER NOT NULL DEFAULT 0,
      created_at  INTEGER NOT NULL,
      last_login  INTEGER
    );

    -- رموز التحقق: تُحفظ بصمتها فقط (HMAC) لا الرمز نفسه.
    CREATE TABLE IF NOT EXISTS otps (
      id          INTEGER PRIMARY KEY,
      phone       TEXT NOT NULL,
      purpose     TEXT NOT NULL CHECK (purpose IN ('login','delivery')),
      ref         INTEGER,
      code_hash   TEXT NOT NULL,
      expires_at  INTEGER NOT NULL,
      attempts    INTEGER NOT NULL DEFAULT 0,
      consumed    INTEGER NOT NULL DEFAULT 0,
      ip          TEXT,
      created_at  INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS otps_phone ON otps(phone, purpose, created_at);

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash  TEXT PRIMARY KEY,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at  INTEGER NOT NULL,
      created_at  INTEGER NOT NULL,
      ua          TEXT
    );

    CREATE TABLE IF NOT EXISTS shipments (
      id               INTEGER PRIMARY KEY,
      tracking         TEXT NOT NULL UNIQUE,
      sender_id        INTEGER NOT NULL REFERENCES users(id),
      recipient_name   TEXT NOT NULL,
      recipient_phone  TEXT NOT NULL,
      city             TEXT NOT NULL,
      address          TEXT NOT NULL,
      weight           REAL NOT NULL,
      description      TEXT NOT NULL DEFAULT '',
      status           TEXT NOT NULL DEFAULT 'created',
      courier_id       INTEGER REFERENCES users(id),
      failed_codes     INTEGER NOT NULL DEFAULT 0,
      on_hold          INTEGER NOT NULL DEFAULT 0,
      created_at       INTEGER NOT NULL,
      updated_at       INTEGER NOT NULL,
      delivered_at     INTEGER
    );
    CREATE INDEX IF NOT EXISTS ship_sender ON shipments(sender_id);
    CREATE INDEX IF NOT EXISTS ship_recipient ON shipments(recipient_phone);
    CREATE INDEX IF NOT EXISTS ship_courier ON shipments(courier_id);

    CREATE TABLE IF NOT EXISTS events (
      id           INTEGER PRIMARY KEY,
      shipment_id  INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
      status       TEXT NOT NULL,
      note         TEXT NOT NULL DEFAULT '',
      actor_id     INTEGER,
      created_at   INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id          INTEGER PRIMARY KEY,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind        TEXT NOT NULL,
      data        TEXT NOT NULL DEFAULT '{}',
      read        INTEGER NOT NULL DEFAULT 0,
      created_at  INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id           INTEGER PRIMARY KEY,
      kind         TEXT NOT NULL,
      shipment_id  INTEGER,
      phone        TEXT,
      details      TEXT NOT NULL DEFAULT '',
      resolved     INTEGER NOT NULL DEFAULT 0,
      created_at   INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id          INTEGER PRIMARY KEY,
      user_id     INTEGER NOT NULL REFERENCES users(id),
      subject     TEXT NOT NULL,
      message     TEXT NOT NULL,
      tracking    TEXT,
      status      TEXT NOT NULL DEFAULT 'open',
      reply       TEXT,
      created_at  INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit (
      id          INTEGER PRIMARY KEY,
      actor_id    INTEGER,
      action      TEXT NOT NULL,
      details     TEXT NOT NULL DEFAULT '',
      ip          TEXT,
      created_at  INTEGER NOT NULL
    );

    -- صندوق الرسائل التجريبي (وضع dev فقط): ما كان سيُرسل SMS.
    CREATE TABLE IF NOT EXISTS sms_outbox (
      id          INTEGER PRIMARY KEY,
      phone       TEXT NOT NULL,
      body        TEXT NOT NULL,
      provider    TEXT NOT NULL,
      ok          INTEGER NOT NULL DEFAULT 1,
      created_at  INTEGER NOT NULL
    );
  `);
  return db;
}

export const now = () => Math.floor(Date.now() / 1000);
