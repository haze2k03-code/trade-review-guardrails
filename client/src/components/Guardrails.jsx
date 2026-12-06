import React from 'react';
import { rupees } from '../api.js';

const valueText = r => (r.unit === 'Rs' ? rupees(r.value) : `${r.value} ${r.unit}`);
const change = d => (d >= 0 ? `+${rupees(d)}` : rupees(d));

// Suggested limits from the trader's own numbers, each with the evidence and
// a replay of what it would have done to their past results.
export default function Guardrails({ g }) {
  const c = g.combined;
  return (
    <section>
      <h2>Suggested guardrails</h2>
      {!g.personalised && (
        <p className="muted small">Not yet personalised: fewer than 15 trading days in this file.</p>
      )}

      <div className="card combined">
        <span className="muted small">If all of these had been on</span>
        <strong className={c.difference >= 0 ? 'pos' : 'neg'}>{change(c.difference)}</strong>
        <span className="muted small">
          Net would have been {rupees(c.simulatedNet)} instead of {rupees(c.actualNet)};
          {' '}{c.tradesBlocked} trades blocked on {c.daysAffected} days.
        </span>
      </div>

      <div className="rules">
        {g.rules.map(r => (
          <div key={r.id} className="card rule">
            <span className="muted small">{r.label}</span>
            <strong>{valueText(r)}</strong>
            <p className="small">{r.why}</p>
            <p className="small muted">
              Replay: {change(r.replay.difference)} · {r.replay.tradesBlocked} trades blocked
            </p>
          </div>
        ))}
      </div>
      <p className="muted small">
        Replay blocks new trades once a rule is hit; it doesn't model the auto-exit price of open trades,
        and a blocked trade could have been a winner.
      </p>
    </section>
  );
}
