// Generates a SYNTHETIC Angel One-style tradebook for demos and tests.
// Nifty weekly options, Sep-Nov 2026, one trader with a small edge who
// revenge-trades after losses and over-trades on some days.
// Run: node scripts/generateSample.js  ->  data/sample_angel_tradebook.csv

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Seeded random numbers so the file is the same on every run.
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const pad = n => String(n).padStart(2, '0');
const LOT = 65;

export function generateSample(seed = 42) {
  const rnd = mulberry32(seed);
  const between = (a, b) => a + rnd() * (b - a);
  const int = (a, b) => Math.floor(between(a, b + 1));

  const rows = [['Trade Date', 'Trade Time', 'Symbol', 'Trade Type', 'Quantity', 'Price', 'Order ID', 'Trade ID', 'Exchange', 'Segment']];
  let orderNo = 1000000, tradeNo = 5000000, nifty = 25400;

  const fmtTime = m => `${pad(Math.floor(m / 60))}:${pad(Math.floor(m % 60))}:${pad(int(0, 59))}`;

  for (let d = new Date(Date.UTC(2026, 8, 1)); d <= new Date(Date.UTC(2026, 10, 30)); d.setUTCDate(d.getUTCDate() + 1)) {
    const dow = d.getUTCDay();
    if (dow === 0 || dow === 6) continue;
    if (rnd() < 0.12) continue; // days off

    // Nearest weekly expiry: the coming Tuesday (or today if Tuesday).
    const exp = new Date(d); exp.setUTCDate(exp.getUTCDate() + ((2 - dow + 7) % 7));
    const isExpiry = dow === 2;
    const dateStr = `${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`;
    nifty += between(-120, 130);

    const tiltDay = rnd() < 0.18;
    let planned = tiltDay ? int(9, 14) : int(2, 6);
    if (isExpiry) planned += 2;
    let clock = 9 * 60 + int(17, 40);
    let lastWasLoss = false;

    while (planned > 0 && clock < 15 * 60) {
      const revenge = lastWasLoss && rnd() < 0.6;
      const entry = clock + (revenge ? between(1, 8) : between(5, 45));
      const hold = between(3, 22);
      const exit = entry + hold;
      if (exit > 15 * 60 + 20) break;

      const strike = Math.round((nifty + between(-150, 150)) / 50) * 50;
      const type = rnd() < 0.5 ? 'CE' : 'PE';
      const symbol = `NIFTY${pad(exp.getUTCDate())}${MON[exp.getUTCMonth()]}${String(exp.getUTCFullYear()).slice(2)}${strike}${type}`;
      const lots = revenge ? int(2, 4) : int(1, 2);
      const qty = lots * LOT;
      const buy = Math.round(between(70, 190) * 20) / 20;

      // Normal trades have a small edge; revenge and tilt-day trades don't.
      let winProb = 0.52;
      if (revenge) winProb = 0.32;
      if (tiltDay) winProb -= 0.06;
      if (isExpiry) winProb -= 0.03;
      const win = rnd() < winProb;
      const move = win ? between(6, 24) : -between(5, 18);
      const sell = Math.max(0.05, Math.round((buy + move) * 20) / 20);

      const buyOrder = orderNo++;
      rows.push([dateStr, fmtTime(entry), symbol, 'BUY', qty, buy, buyOrder, tradeNo++, 'NFO', 'Options']);
      const sellOrder = orderNo++;
      if (qty > LOT && rnd() < 0.3) {
        // Exit order filled in two pieces (same order id).
        rows.push([dateStr, fmtTime(exit), symbol, 'SELL', LOT, sell, sellOrder, tradeNo++, 'NFO', 'Options']);
        rows.push([dateStr, fmtTime(exit), symbol, 'SELL', qty - LOT, sell, sellOrder, tradeNo++, 'NFO', 'Options']);
      } else {
        rows.push([dateStr, fmtTime(exit), symbol, 'SELL', qty, sell, sellOrder, tradeNo++, 'NFO', 'Options']);
      }

      lastWasLoss = !win;
      clock = exit;
      planned--;
      if (lastWasLoss && revenge) planned++; // chasing losses adds trades
    }
  }
  return rows.map(r => r.join(',')).join('\n') + '\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = new URL('../data/sample_angel_tradebook.csv', import.meta.url);
  writeFileSync(out, generateSample());
  console.log('Wrote', fileURLToPath(out));
}
