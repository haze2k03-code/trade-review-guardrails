// The Trade Review: summary numbers, pattern flags, suggested guardrails and a
// "what if" replay of your own history with those guardrails switched on.
//
// Entry point: buildReview({ csv, mapping, settings }) -> plain JSON for the UI.

import { parseCsv } from './csv.js';
import { detectColumns, missingColumns } from './columns.js';
import { rowsToFills } from './fills.js';
import { addCharges } from './charges.js';
import { buildTrades } from './trades.js';

export const DEFAULTS = {
  revengeWindowMin: 10,      // a trade opened this soon after a losing trade = "revenge" trade
  overtradeMultiplier: 1.5,  // a day with 1.5x your usual order count = over-trading day
  coolOffMinutes: 30,        // suggested pause after a losing streak
  minDaysForPersonal: 15,    // fewer days than this = suggestions marked "not yet personalised"
};

// ---------- small maths helpers ----------
const sum = a => a.reduce((s, x) => s + x, 0);
const round = n => Math.round(n);
// Rs 1,20,831 style (Indian grouping), minus sign before Rs for losses.
const R = n => `${n < 0 ? '-' : ''}Rs ${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0); // one decimal
export function percentile(values, p) {
  if (!values.length) return 0;
  const v = [...values].sort((a, b) => a - b);
  const idx = (v.length - 1) * p;
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  return v[lo] + (v[hi] - v[lo]) * (idx - lo);
}
const median = v => percentile(v, 0.5);
const byKey = (items, key) => items.reduce((m, x) => {
  (m[x[key]] ??= []).push(x); return m;
}, {});

// ---------- 1. Summary ----------
function summarise(trades, fills) {
  const wins = trades.filter(t => t.net > 0);
  const losses = trades.filter(t => t.net <= 0);
  const gross = sum(trades.map(t => t.gross));
  const charges = sum(trades.map(t => t.charges));
  const grossWins = sum(trades.filter(t => t.gross > 0).map(t => t.gross));

  // Orders per day come from fills (an order can fill in several pieces).
  const ordersByDay = {};
  for (const f of fills) (ordersByDay[f.dateKey] ??= new Set()).add(f.orderId);

  const tradesByDay = byKey(trades, 'exitDateKey');
  const days = Object.keys({ ...ordersByDay, ...tradesByDay }).sort().map(date => ({
    date,
    net: round(sum((tradesByDay[date] ?? []).map(t => t.net))),
    trades: (tradesByDay[date] ?? []).length,
    orders: ordersByDay[date]?.size ?? 0,
  }));

  // P&L by the hour the trade was opened (9 = 9:00-9:59).
  const byHour = [];
  for (let h = 9; h <= 15; h++) {
    const ts = trades.filter(t => Math.floor(t.entryMinute / 60) === h);
    byHour.push({ hour: h, trades: ts.length, net: round(sum(ts.map(t => t.net))) });
  }

  const opt = trades.filter(t => t.segment === 'OPT');
  const exp = opt.filter(t => t.onExpiryDay);
  const nonExp = opt.filter(t => !t.onExpiryDay);

  return {
    tradingDays: days.length,
    trades: trades.length,
    orders: Object.values(ordersByDay).reduce((s, set) => s + set.size, 0),
    gross: round(gross),
    charges: round(charges),
    net: round(gross - charges),
    winRate: pct(wins.length, trades.length),
    avgWin: round(wins.length ? sum(wins.map(t => t.net)) / wins.length : 0),
    avgLoss: round(losses.length ? sum(losses.map(t => t.net)) / losses.length : 0),
    chargesPctOfGrossWins: pct(charges, grossWins),
    byHour,
    expiry: {
      expiryTrades: exp.length, expiryNet: round(sum(exp.map(t => t.net))),
      otherTrades: nonExp.length, otherNet: round(sum(nonExp.map(t => t.net))),
    },
    days,
  };
}

// ---------- 2. Pattern flags ----------
// How many losing trades in a row closed (same day) right before trade t opened?
function streakBefore(t, dayTrades) {
  const closed = dayTrades.filter(x => x !== t && x.exitTs <= t.entryTs).sort((a, b) => a.exitTs - b.exitTs);
  let n = 0;
  for (let i = closed.length - 1; i >= 0 && closed[i].net < 0; i--) n++;
  return { n, lastExit: closed.at(-1)?.exitTs ?? null };
}

function findPatterns(trades, summary, s) {
  const flags = [];
  const byDay = byKey(trades, 'entryDateKey');
  const avg = a => (a.length ? sum(a.map(t => t.net)) / a.length : 0);

  // (a) Revenge trades: opened within N minutes of a losing trade closing.
  const windowMs = s.revengeWindowMin * 60000;
  const revenge = trades.filter(t => (byDay[t.entryDateKey] ?? []).some(l =>
    l !== t && l.net < 0 && l.exitTs <= t.entryTs && t.entryTs - l.exitTs <= windowMs));
  if (revenge.length >= 3) {
    const rest = trades.filter(t => !revenge.includes(t));
    flags.push({
      id: 'revenge',
      title: `Trades within ${s.revengeWindowMin} min of a loss`,
      count: revenge.length,
      impact: round(sum(revenge.map(t => t.net))),
      detail: `${revenge.length} trades, win rate ${pct(revenge.filter(t => t.net > 0).length, revenge.length)}% vs ${pct(rest.filter(t => t.net > 0).length, rest.length)}% on your other trades`,
    });
  }

  // (b) Over-trading days: far more orders than your usual (median) day.
  const orders = summary.days.map(d => d.orders).filter(n => n > 0);
  const usual = median(orders);
  const threshold = Math.max(Math.ceil(usual * s.overtradeMultiplier), usual + 1);
  const heavy = summary.days.filter(d => d.orders >= threshold);
  if (heavy.length >= 2) {
    const heavyDates = new Set(heavy.map(d => d.date));
    const heavyCharges = sum(trades.filter(t => heavyDates.has(t.exitDateKey)).map(t => t.charges));
    const normal = summary.days.filter(d => !heavyDates.has(d.date));
    flags.push({
      id: 'overtrading',
      title: `Days with ${threshold}+ orders (your usual: ${round(usual)})`,
      count: heavy.length,
      impact: round(sum(heavy.map(d => d.net))),
      detail: `Avg net ${R(sum(heavy.map(d => d.net)) / heavy.length)} on these days vs ${R(normal.length ? sum(normal.map(d => d.net)) / normal.length : 0)} on other days; charges ${R(heavyCharges)}`,
    });
  }

  // (c) Trading on after a losing streak (3+ losses in a row that day).
  const afterStreak = trades.filter(t => streakBefore(t, byDay[t.entryDateKey] ?? []).n >= 3);
  if (afterStreak.length >= 3) {
    flags.push({
      id: 'streak',
      title: 'Trades taken after 3+ losses in a row',
      count: afterStreak.length,
      impact: round(sum(afterStreak.map(t => t.net))),
      detail: `Avg ${R(avg(afterStreak))} per trade vs ${R(avg(trades))} overall`,
    });
  }

  // Show the costliest pattern first; drop patterns that made money.
  return flags.filter(f => f.impact < 0).sort((a, b) => a.impact - b.impact);
}

// ---------- 3. "What if" replay ----------
// Replays every trade in the order it was opened and skips the ones a rule
// would have blocked. Only trades CLOSED before a new trade opens count
// towards the day's P&L, which is what a live platform would know.
// Simplification: the loss limit blocks NEW trades; it doesn't model the
// auto-exit price of trades already open.
export function simulate(trades, rules) {
  const sorted = [...trades].sort((a, b) => a.entryTs - b.entryTs);
  const day = {};
  let taken = 0, skipped = [];
  for (const t of sorted) {
    const d = (day[t.entryDateKey] ??= { taken: [], orders: 0 });
    const closed = d.taken.filter(x => x.exitTs <= t.entryTs).sort((a, b) => a.exitTs - b.exitTs);
    const dayNet = sum(closed.map(x => x.net));

    let blocked = false;
    if (rules.lossLimit && dayNet <= -rules.lossLimit) blocked = true;
    if (rules.orderCap && d.orders + t.orders.length > rules.orderCap) blocked = true;
    if (rules.coolOff) {
      const last = closed.slice(-rules.coolOff.afterLosses);
      const inStreak = last.length === rules.coolOff.afterLosses && last.every(x => x.net < 0);
      if (inStreak && t.entryTs - last.at(-1).exitTs < rules.coolOff.minutes * 60000) blocked = true;
    }

    if (blocked) { skipped.push(t); continue; }
    d.taken.push(t); d.orders += t.orders.length; taken += t.net;
  }
  const actual = sum(trades.map(t => t.net));
  return {
    actualNet: round(actual),
    simulatedNet: round(taken),
    difference: round(taken - actual),
    tradesBlocked: skipped.length,
    daysAffected: new Set(skipped.map(t => t.entryDateKey)).size,
  };
}

// ---------- 4. Suggested guardrails (from your own numbers) ----------
function suggestGuardrails(trades, summary, s) {
  const personal = summary.tradingDays >= s.minDaysForPersonal;
  const nets = summary.days.map(d => d.net);
  const out = { personalised: personal, rules: [] };

  // Daily loss limit: the loss on your worst 10% of days, rounded up to Rs 500.
  const p10 = percentile(nets, 0.10);
  if (p10 < 0) {
    const limit = Math.max(500, Math.ceil(-p10 / 500) * 500);
    const worse = summary.days.filter(d => d.net <= -limit);
    out.rules.push({
      id: 'lossLimit', label: 'Daily loss limit', value: limit, unit: 'Rs',
      why: `Your worst 10% of days lost more than ${R(-p10)}. ${worse.length} of ${summary.tradingDays} days ended beyond ${R(limit)}, losing ${R(-sum(worse.map(d => d.net)))} in total.`,
      replay: simulate(trades, { lossLimit: limit }),
    });
  }

  // Order cap: your 75th-percentile day, so 3 in 4 normal days are untouched.
  const orders = summary.days.map(d => d.orders).filter(n => n > 0);
  if (orders.length) {
    const cap = Math.max(2, Math.ceil(percentile(orders, 0.75)));
    const above = summary.days.filter(d => d.orders > cap);
    out.rules.push({
      id: 'orderCap', label: 'Max orders per day', value: cap, unit: 'orders',
      why: `Your usual day has ${round(median(orders))} orders. On the ${above.length} days above ${cap}, you made ${R(sum(above.map(d => d.net)))} net.`,
      replay: simulate(trades, { orderCap: cap }),
    });
  }

  // Cool-off: after how many losses in a row do your next trades do worst?
  const byDay = byKey(trades, 'entryDateKey');
  const avgAfter = n => {
    const ts = trades.filter(t => streakBefore(t, byDay[t.entryDateKey] ?? []).n >= n);
    return { n, count: ts.length, avg: ts.length ? sum(ts.map(t => t.net)) / ts.length : 0 };
  };
  const overall = trades.length ? sum(trades.map(t => t.net)) / trades.length : 0;
  const candidates = [2, 3, 4].map(avgAfter).filter(c => c.count >= 5 && c.avg < overall);
  const best = candidates.sort((a, b) => a.avg - b.avg)[0];
  if (best) {
    const rule = { afterLosses: best.n, minutes: s.coolOffMinutes };
    out.rules.push({
      id: 'coolOff', label: `Pause after ${best.n} losses in a row`, value: s.coolOffMinutes, unit: 'min',
      why: `After ${best.n}+ losses in a row, your next trades averaged ${R(best.avg)} vs ${R(overall)} overall (${best.count} trades).`,
      replay: simulate(trades, { coolOff: rule }),
    });
  }

  // All three together.
  const get = id => out.rules.find(r => r.id === id)?.value;
  const coolRule = out.rules.find(r => r.id === 'coolOff');
  out.combined = simulate(trades, {
    lossLimit: get('lossLimit'),
    orderCap: get('orderCap'),
    coolOff: coolRule ? { afterLosses: best.n, minutes: s.coolOffMinutes } : null,
  });
  return out;
}

// ---------- entry point ----------
export function buildReview({ csv, mapping = {}, settings = {} }) {
  const s = { ...DEFAULTS, ...settings };
  const { headers, rows } = parseCsv(csv ?? '');
  if (!headers.length) return { error: 'Could not read any rows. Is this a CSV file?' };

  const cols = { ...detectColumns(headers), ...Object.fromEntries(Object.entries(mapping).filter(([, v]) => v)) };
  const missing = missingColumns(cols);
  if (missing.length) return { needsMapping: true, headers, detected: cols, missing };

  const { fills, skipped } = rowsToFills(rows, cols);
  if (!fills.length) return { error: 'No valid trades found. Check the column mapping.', headers, detected: cols };

  addCharges(fills);
  const { trades, openPositions } = buildTrades(fills);
  if (!trades.length) return { error: 'No completed trades (every position is still open).' };

  const summary = summarise(trades, fills);
  return {
    meta: {
      rows: rows.length, fills: fills.length, skippedRows: skipped,
      from: summary.days[0]?.date, to: summary.days.at(-1)?.date,
      openPositions, columns: cols,
      note: 'Charges are estimates from published rates; your contract note is the exact figure.',
    },
    summary,
    patterns: findPatterns(trades, summary, s),
    guardrails: suggestGuardrails(trades, summary, s),
  };
}
