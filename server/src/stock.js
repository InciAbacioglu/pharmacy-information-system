// Usable stock (domain model, section 2.6): boxes in batches that are not
// close to their expiry date. A batch is close to expiry when its expiry date
// is within `days` days from today. Expired batches are of course not usable.

const DAY = 24 * 60 * 60 * 1000;

function toDay(value) {
  // works with 'YYYY-MM-DD' strings and Date objects, ignores the time part
  const s = typeof value === 'string' ? value.slice(0, 10) : value.toISOString().slice(0, 10);
  return Date.parse(s + 'T00:00:00Z');
}

export function daysLeft(expiryDate, today) {
  return Math.round((toDay(expiryDate) - toDay(today)) / DAY);
}

export function isCloseToExpiry(expiryDate, today, days) {
  return daysLeft(expiryDate, today) <= days;
}

export function summarizeStock(batches, today, days) {
  const sorted = [...batches].sort((a, b) => toDay(a.expiry_date) - toDay(b.expiry_date));
  let total = 0;
  let usable = 0;
  const rows = sorted.map((b) => {
    const left = daysLeft(b.expiry_date, today);
    const close = left <= days;
    total += b.quantity;
    if (!close) usable += b.quantity;
    return { ...b, days_left: left, close_to_expiry: close, expired: left < 0 };
  });
  return { total, usable, batches: rows };
}

export function isLowStock(usable, minStockLevel) {
  return usable < minStockLevel;
}
