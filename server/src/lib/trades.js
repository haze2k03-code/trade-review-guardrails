// Groups fills into TRADES.
//
// A trade = one position in one contract, from flat (0) back to flat.
// Example: BUY 75 @ 100, BUY 75 @ 110, SELL 150 @ 120  -> one LONG trade.
// Gross P&L = money from sells - money spent on buys (exact once flat).
// If a single fill flips the position (long 75, then SELL 150), the first 75
// closes the trade and the other 75 opens a new SHORT trade.
// Positions still open at the end of the file are reported separately.

function newTrade(f) {
  return {
    symbol: f.symbol, segment: f.segment, expiryKey: f.expiryKey,
    direction: f.side === 'BUY' ? 'LONG' : 'SHORT',
    entryTs: f.ts, entryDateKey: f.dateKey, entryMinute: f.minuteOfDay,
    buyValue: 0, sellValue: 0, qty: 0, charges: 0, orders: new Set(),
  };
}

function addPart(t, f, qty) {
  const share = qty / f.qty; // part of this fill used by this trade
  if (f.side === 'BUY') t.buyValue += qty * f.price; else t.sellValue += qty * f.price;
  if ((t.direction === 'LONG') === (f.side === 'BUY')) t.qty += qty; // size opened
  t.charges += f.charges * share;
  t.orders.add(f.orderId);
}

function closeTrade(t, f) {
  const gross = t.sellValue - t.buyValue;
  return {
    symbol: t.symbol, segment: t.segment, direction: t.direction,
    entryTs: t.entryTs, exitTs: f.ts,
    entryDateKey: t.entryDateKey, exitDateKey: f.dateKey,
    entryMinute: t.entryMinute,
    qty: t.qty,
    gross: round2(gross),
    charges: round2(t.charges),
    net: round2(gross - t.charges),
    orders: [...t.orders],
    // Did it close on the contract's expiry day?
    onExpiryDay: t.expiryKey ? f.dateKey === t.expiryKey : false,
  };
}

const round2 = n => Math.round(n * 100) / 100;

export function buildTrades(fills) {
  const book = new Map(); // symbol -> { pos, trade }
  const trades = [];

  for (const f of fills) {
    const s = book.get(f.symbol) ?? { pos: 0, trade: null };
    const signed = f.side === 'BUY' ? f.qty : -f.qty;

    if (s.pos === 0 || Math.sign(signed) === Math.sign(s.pos)) {
      // Opening or adding to a position.
      if (s.pos === 0) s.trade = newTrade(f);
      addPart(s.trade, f, f.qty);
      s.pos += signed;
    } else {
      // Reducing (and maybe flipping) a position.
      const closeQty = Math.min(f.qty, Math.abs(s.pos));
      addPart(s.trade, f, closeQty);
      s.pos += Math.sign(signed) * closeQty;
      if (s.pos === 0) {
        trades.push(closeTrade(s.trade, f));
        s.trade = null;
        const rest = f.qty - closeQty;
        if (rest > 0) { // flipped: the remainder opens a new trade
          s.trade = newTrade(f);
          addPart(s.trade, f, rest);
          s.pos = Math.sign(signed) * rest;
        }
      }
    }
    book.set(f.symbol, s);
  }

  const openPositions = [...book.entries()]
    .filter(([, s]) => s.pos !== 0)
    .map(([symbol, s]) => ({ symbol, qty: s.pos }));

  trades.sort((a, b) => a.exitTs - b.exitTs);
  return { trades, openPositions };
}
