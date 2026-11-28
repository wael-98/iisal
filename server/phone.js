// تطبيع أرقام الجوال السعودية إلى الصيغة الدولية +9665XXXXXXXX
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function toLatinDigits(s) {
  return String(s ?? '').replace(/[٠-٩۰-۹]/g, (c) => {
    const i = AR_DIGITS.indexOf(c);
    return String(i >= 0 ? i : FA_DIGITS.indexOf(c));
  });
}

/** يعيد +9665XXXXXXXX أو null إن لم يكن رقم جوال سعوديًا صالحًا. */
export function normalizePhone(input) {
  let s = toLatinDigits(input).replace(/[\s\-().]/g, '');
  if (s.startsWith('+')) s = s.slice(1);
  if (s.startsWith('00')) s = s.slice(2);
  if (s.startsWith('966')) s = s.slice(3);
  if (s.startsWith('0')) s = s.slice(1);
  if (!/^5\d{8}$/.test(s)) return null;
  return '+966' + s;
}

/** +966512345678 ← 05•••••678 */
export function maskPhone(p) {
  if (!p) return '';
  const local = '0' + p.slice(4);
  return local.slice(0, 2) + '•••••' + local.slice(-3);
}

export function localPhone(p) {
  return p ? '0' + p.slice(4) : '';
}
