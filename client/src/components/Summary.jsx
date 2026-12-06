import React from 'react';
import { rupees } from '../api.js';

const Stat = ({ label, value, sub, tone }) => (
  <div className="card stat">
    <span className="muted small">{label}</span>
    <strong className={tone}>{value}</strong>
    {sub && <span className="muted small">{sub}</span>}
  </div>
);

export default function Summary({ s }) {
  const ex = s.expiry;
  return (
    <section className="stats">
      <Stat label="Net P&L after charges" value={rupees(s.net)} tone={s.net < 0 ? 'neg' : 'pos'}
            sub={`Gross ${rupees(s.gross)}`} />
      <Stat label="Charges paid (estimated)" value={rupees(s.charges)}
            sub={`${s.chargesPctOfGrossWins}% of your gross winning P&L`} />
      <Stat label="Win rate" value={`${s.winRate}%`}
            sub={`Avg win ${rupees(s.avgWin)} · avg loss ${rupees(s.avgLoss)}`} />
      <Stat label="Activity" value={`${s.trades} trade${s.trades === 1 ? '' : 's'}`}
            sub={`${s.orders} orders over ${s.tradingDays} day${s.tradingDays === 1 ? '' : 's'}`} />
      {ex.expiryTrades > 0 && (
        <Stat label="Expiry-day trades" value={rupees(ex.expiryNet)} tone={ex.expiryNet < 0 ? 'neg' : 'pos'}
              sub={`${ex.expiryTrades} trades · other days ${rupees(ex.otherNet)} on ${ex.otherTrades}`} />
      )}
    </section>
  );
}
