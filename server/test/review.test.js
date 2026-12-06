// Run with: npm test   (uses Node's built-in test runner, no extra packages)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../src/lib/csv.js';
import { detectColumns, missingColumns } from '../src/lib/columns.js';
import { parseDate, expiryOf, segmentOf, rowsToFills } from '../src/lib/fills.js';
import { addCharges } from '../src/lib/charges.js';
import { buildTrades } from '../src/lib/trades.js';
import { buildReview, percentile, simulate } from '../src/lib/review.js';
import { generateSample } from '../scripts/generateSample.js';

const H = 'Trade Date,Trade Time,Symbol,Trade Type,Quantity,Price,Order ID\n';
const trades = csv => {
  const { headers, rows } = parseCsv(csv);
  const { fills } = rowsToFills(rows, detectColumns(headers));
  addCharges(fills);
  return buildTrades(fills);
};

test('CSV parser handles quotes and commas inside fields', () => {
  const { headers, rows } = parseCsv('a,b,c,d\n"1,000","x ""y""",3,4\n');
  assert.deepEqual(headers, ['a', 'b', 'c', 'd']);
  assert.equal(rows[0].a, '1,000');
  assert.equal(rows[0].b, 'x "y"');
});

test('detects Angel-style and Zerodha-style headers', () => {
  const a = detectColumns(['Trade Date', 'Trade Time', 'Symbol', 'Trade Type', 'Quantity', 'Price', 'Order ID']);
  assert.deepEqual(missingColumns(a), []);
  const z = detectColumns(['symbol', 'trade_date', 'trade_type', 'quantity', 'price', 'order_id', 'order_execution_time']);
  assert.deepEqual(missingColumns(z), []);
  assert.deepEqual(missingColumns(detectColumns(['foo', 'bar', 'baz', 'qux'])).sort(), ['date', 'price', 'qty', 'side', 'symbol']);
});

test('dates, expiry and segment', () => {
  assert.deepEqual(parseDate('03-11-2026'), { y: 2026, mo: 11, d: 3 });
  assert.deepEqual(parseDate('2026-11-03T09:20:00'), { y: 2026, mo: 11, d: 3 });
  assert.deepEqual(parseDate('03-Nov-2026'), { y: 2026, mo: 11, d: 3 });
  assert.equal(expiryOf('NIFTY03NOV2625900CE'), '2026-11-03');
  assert.equal(expiryOf('NIFTY 03 NOV 2026 25900 CE'), '2026-11-03');
  assert.equal(segmentOf('NIFTY03NOV2625900PE'), 'OPT');
  assert.equal(segmentOf('NIFTY26NOVFUT'), 'FUT');
  assert.equal(segmentOf('RELIANCE-EQ'), 'EQ');
});

test('scaling in and out makes ONE trade with exact gross P&L', () => {
  const { trades: t } = trades(H +
    '03-11-2026,09:20:00,NIFTY03NOV2625900CE,BUY,65,100,1\n' +
    '03-11-2026,09:25:00,NIFTY03NOV2625900CE,BUY,65,110,2\n' +
    '03-11-2026,09:40:00,NIFTY03NOV2625900CE,SELL,130,120,3\n');
  assert.equal(t.length, 1);
  assert.equal(t[0].gross, 130 * 120 - 65 * 100 - 65 * 110); // 1950
  assert.equal(t[0].direction, 'LONG');
  assert.equal(t[0].onExpiryDay, true);
  // 3 orders x Rs 20 = 60, STT 0.15% of 15,600 sold = 23.4, exchange 10.2, GST 12.7, stamp 0.4
  assert.ok(Math.abs(t[0].charges - 106.73) < 0.05);
});

test('a flip closes one trade and opens a short', () => {
  const { trades: t, openPositions } = trades(H +
    '04-11-2026,09:20:00,ABC,BUY,10,100,1\n' +
    '04-11-2026,09:30:00,ABC,SELL,15,105,2\n' +
    '04-11-2026,09:40:00,ABC,BUY,5,95,3\n');
  assert.equal(t.length, 2);
  assert.equal(t[0].gross, 50);  // long 10: 100 -> 105
  assert.equal(t[1].direction, 'SHORT');
  assert.equal(t[1].gross, 50);  // short 5: 105 -> 95
  assert.deepEqual(openPositions, []);
});

test('brokerage is charged once per order, not per fill', () => {
  const one = trades(H + '05-11-2026,10:00:00,X25NOV26100CE,BUY,10,10,1\n05-11-2026,10:05:00,X25NOV26100CE,SELL,10,10,2\n');
  const split = trades(H + '05-11-2026,10:00:00,X25NOV26100CE,BUY,10,10,1\n05-11-2026,10:05:00,X25NOV26100CE,SELL,5,10,2\n05-11-2026,10:05:00,X25NOV26100CE,SELL,5,10,2\n');
  assert.ok(Math.abs(one.trades[0].charges - split.trades[0].charges) < 0.01);
});

test('percentile matches a hand calculation', () => {
  assert.equal(percentile([1, 2, 3, 4, 5], 0.5), 3);
  assert.equal(percentile([0, 10], 0.1), 1);
});

test('loss limit blocks new trades once the day is down by the limit', () => {
  const mk = (min, net) => ({ entryTs: min * 60000, exitTs: (min + 1) * 60000, entryDateKey: 'd', net, orders: ['a'] });
  const day = [mk(0, -600), mk(5, -500), mk(10, 300)];
  const r = simulate(day, { lossLimit: 1000 });
  assert.equal(r.tradesBlocked, 1);   // the third trade is blocked (-1100 <= -1000)
  assert.equal(r.simulatedNet, -1100);
});

test('full review on the sample file', () => {
  const r = buildReview({ csv: generateSample(42) });
  assert.ok(r.summary.trades > 100);
  assert.ok(r.patterns.some(p => p.id === 'revenge'));
  assert.ok(r.guardrails.rules.some(g => g.id === 'lossLimit'));
  assert.equal(r.meta.skippedRows, 0);
});

test('unknown columns ask for a manual mapping', () => {
  const r = buildReview({ csv: 'When,Contract,BS,Lots Qty,Rate X\n03-11-2026 09:20,ABC,B,1,1\n' });
  assert.equal(r.needsMapping, true);
  const fixed = buildReview({
    csv: 'When,Contract,BS,Lots Qty,Rate X\n03-11-2026 09:20,ABC,B,1,1\n03-11-2026 09:30,ABC,S,1,2\n',
    mapping: { datetime: 'When', symbol: 'Contract', side: 'BS', qty: 'Lots Qty', price: 'Rate X' },
  });
  assert.equal(fixed.summary.trades, 1);
});
