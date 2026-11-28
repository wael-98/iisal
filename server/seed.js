// بيانات عرض تجريبية (تُضاف مرة واحدة إلى قاعدة فارغة في وضع dev).
import { now } from './db.js';

export const DEMO = {
  admin: { phone: '+966500000001', name: 'مشرف إيصال', role: 'admin', city: 'جازان' },
  courier: { phone: '+966500000002', name: 'مندوب: سالم', role: 'courier', city: 'جازان' },
  courier2: { phone: '+966500000004', name: 'مندوب: فهد', role: 'courier', city: 'صبيا' },
  customer: { phone: '+966500000003', name: 'عميل تجريبي', role: 'customer', city: 'أبو عريش' },
};

export function seedDemo(db) {
  if (db.prepare('SELECT COUNT(*) n FROM users').get().n > 0) return false;
  const t = now();
  const ins = db.prepare('INSERT INTO users (phone,name,role,city,created_at) VALUES (?,?,?,?,?)');
  const id = {};
  for (const [k, u] of Object.entries(DEMO)) id[k] = Number(ins.run(u.phone, u.name, u.role, u.city, t - 86400 * 6).lastInsertRowid);

  const ship = db.prepare(`INSERT INTO shipments (tracking,sender_id,recipient_name,recipient_phone,city,address,weight,description,status,courier_id,created_at,updated_at,delivered_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const ev = db.prepare('INSERT INTO events (shipment_id,status,note,actor_id,created_at) VALUES (?,?,?,?,?)');
  const flow = ['created', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered'];
  const rows = [
    ['IS20241001', id.customer, 'أحمد علي', '+966511111111', 'جازان', 'حي الروضة، شارع الأمير محمد', 2.5, 'كتب جامعية', 'delivered', id.courier, 5],
    ['IS20241002', id.customer, 'نورة محمد', '+966522222222', 'صبيا', 'حي الملك فهد، قرب المستشفى العام', 1.2, 'أجهزة إلكترونية', 'in_transit', id.courier, 2],
    ['IS20241003', id.customer, 'خالد حسن', '+966533333333', 'أبو عريش', 'المخطط الشمالي، بلوك 4', 4, 'ملابس', 'created', null, 0],
    ['IS20241004', id.admin, 'عميل تجريبي', DEMO.customer.phone, 'أبو عريش', 'حي النسيم، فيلا 12', 0.8, 'مستندات رسمية', 'picked_up', id.courier, 1],
  ];
  for (const [tn, sender, rn, rp, city, addr, w, desc, status, courier, daysAgo] of rows) {
    const created = t - daysAgo * 86400 - 3600;
    const steps = flow.slice(0, flow.indexOf(status) + 1);
    const updated = created + (steps.length - 1) * 5400;
    const sid = Number(ship.run(tn, sender, rn, rp, city, addr, w, desc, status, courier, created, updated, status === 'delivered' ? updated : null).lastInsertRowid);
    steps.forEach((st, i) => ev.run(sid, st, st === 'delivered' ? 'verified by recipient code' : '', null, created + i * 5400));
  }
  return true;
}
