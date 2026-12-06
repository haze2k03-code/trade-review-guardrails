// Turns raw CSV rows into clean "fills" (one executed buy or sell).
//
// fill = { symbol, side: 'BUY'|'SELL', qty, price, ts, dateKey, minuteOfDay,
//          orderId, segment: 'OPT'|'FUT'|'EQ', expiryKey }
//
// Times are treated as plain Indian market clock times. We never convert time
// zones: `ts` is built with Date.UTC from the printed date and time, so 09:20
// in the file is always 09:20 in the app.

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const toNumber = v => {
  const n = Number(String(v ?? '').replace(/[,₹\s]/g, ''));
  return Number.isFinite(n) ? n : NaN;
};

const pad = n => String(n).padStart(2, '0');

// Accepts 2026-11-03, 03-11-2026, 03/11/2026, 03-Nov-2026, 03 Nov 2026, 03-Nov-26.
// Day-first is assumed for dd-mm-yyyy because Indian brokers use it.
export function parseDate(raw) {
  const s = String(raw).trim();
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return { y: +m[1], mo: +m[2], d: +m[3] };
  m = s.match(/^(\d{1,2})[-/ ](\d{1,2})[-/ ](\d{2,4})/);
  if (m) return { y: fixYear(+m[3]), mo: +m[2], d: +m[1] };
  m = s.match(/^(\d{1,2})[-/ ]([A-Za-z]{3})[A-Za-z]*[-/ ,]+(\d{2,4})/);
  if (m) {
    const mo = MONTHS.indexOf(m[2].toUpperCase()) + 1;
    if (mo > 0) return { y: fixYear(+m[3]), mo, d: +m[1] };
  }
  return null;
}
const fixYear = y => (y < 100 ? 2000 + y : y);

// Finds HH:MM(:SS) anywhere in a string, with optional AM/PM.
export function parseTime(raw) {
  const m = String(raw ?? '').match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i);
  if (!m) return null;
  let h = +m[1];
  const ap = m[4]?.toUpperCase();
  if (ap === 'PM' && h < 12) h += 12;
  if (ap === 'AM' && h === 12) h = 0;
  return { h, mi: +m[2], s: +(m[3] ?? 0) };
}

export function parseSide(raw) {
  const s = String(raw).trim().toUpperCase();
  if (['BUY', 'B', 'BOUGHT', 'BUY ORDER'].includes(s) || s.startsWith('BUY')) return 'BUY';
  if (['SELL', 'S', 'SOLD', 'SELL ORDER'].includes(s) || s.startsWith('SELL')) return 'SELL';
  return null;
}

// Segment from the symbol: options end in CE/PE, futures contain FUT.
export function segmentOf(symbol) {
  const s = symbol.toUpperCase().replace(/\s+/g, '');
  if (/(CE|PE)$/.test(s)) return 'OPT';
  if (/FUT/.test(s)) return 'FUT';
  return 'EQ';
}

// Expiry date printed inside the contract name, e.g. NIFTY02DEC2525900CE or
// "NIFTY 02 DEC 2025 25900 CE". Returns 'YYYY-MM-DD' or null when the symbol
// only carries a month (monthly contracts in some formats).
export function expiryOf(symbol) {
  const s = symbol.toUpperCase().replace(/\s+/g, '');
  const MON = 'JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC';
  // Try a 4-digit year first (02DEC2025...), then a 2-digit year (02DEC25...).
  const m = s.match(new RegExp(`(\\d{2})(${MON})(20\\d{2})(?=\\d)`))
         ?? s.match(new RegExp(`(\\d{2})(${MON})(\\d{2})(?=\\d)`));
  if (!m) return null;
  const mo = MONTHS.indexOf(m[2]) + 1;
  const y = m[3].length === 4 ? +m[3] : 2000 + +m[3];
  return `${y}-${pad(mo)}-${pad(+m[1])}`;
}

// Main entry: rows + column mapping -> { fills, skipped }
export function rowsToFills(rows, cols) {
  const fills = [];
  let skipped = 0;

  rows.forEach((r, i) => {
    const symbol = String(r[cols.symbol] ?? '').trim();
    const date = parseDate(cols.date ? r[cols.date] : r[cols.datetime]);
    const time = parseTime(cols.time ? r[cols.time] : (cols.datetime ? r[cols.datetime] : r[cols.date]))
      ?? { h: 9, mi: 15, s: 0 }; // no time given: assume market open

    let side, qty, price;
    if (cols.side) {
      side = parseSide(r[cols.side]);
      qty = toNumber(r[cols.qty]);
      price = toNumber(r[cols.price]);
    } else {
      // Separate Buy Qty / Sell Qty columns.
      const bq = toNumber(r[cols.buyQty]), sq = toNumber(r[cols.sellQty]);
      if (bq > 0) { side = 'BUY'; qty = bq; price = toNumber(r[cols.buyPrice] ?? r[cols.price]); }
      else if (sq > 0) { side = 'SELL'; qty = sq; price = toNumber(r[cols.sellPrice] ?? r[cols.price]); }
    }

    if (!symbol || !date || !side || !(qty > 0) || !(price >= 0)) { skipped++; return; }

    const ts = Date.UTC(date.y, date.mo - 1, date.d, time.h, time.mi, time.s);
    fills.push({
      symbol: symbol.toUpperCase(),
      side,
      qty: Math.abs(qty),
      price,
      ts,
      dateKey: `${date.y}-${pad(date.mo)}-${pad(date.d)}`,
      minuteOfDay: time.h * 60 + time.mi,
      // Without an order id, treat every fill as its own order (worst case for charges).
      orderId: (cols.orderId && r[cols.orderId]) ? String(r[cols.orderId]) : `row-${i}`,
      segment: segmentOf(symbol),
      expiryKey: expiryOf(symbol),
      seq: i, // keeps file order for fills with the same timestamp
    });
  });

  fills.sort((a, b) => a.ts - b.ts || a.seq - b.seq);
  return { fills, skipped };
}
