import React, { useState } from 'react';

const FIELDS = [
  ['date', 'Trade date'],
  ['time', 'Trade time (optional)'],
  ['symbol', 'Symbol / contract'],
  ['side', 'Buy or sell'],
  ['qty', 'Quantity'],
  ['price', 'Price'],
  ['orderId', 'Order ID (optional)'],
];

// Shown when the API couldn't find some columns. The user picks them by hand.
export default function ColumnMapper({ headers, detected, missing, onSubmit }) {
  const [m, setM] = useState(() => Object.fromEntries(FIELDS.map(([k]) => [k, detected[k] ?? ''])));

  return (
    <section className="card">
      <h3>Match your columns</h3>
      <p className="muted small">We couldn't find: {missing.join(', ')}. Pick the matching column from your file.</p>
      <div className="mapper">
        {FIELDS.map(([key, label]) => (
          <label key={key}>
            <span className={missing.includes(key) ? 'need' : ''}>{label}</span>
            <select value={m[key]} onChange={e => setM({ ...m, [key]: e.target.value })}>
              <option value="">—</option>
              {headers.map(h => <option key={h} value={h}>{h}</option>)}
            </select>
          </label>
        ))}
      </div>
      <button className="button primary" onClick={() => onSubmit(m)}>Run review</button>
    </section>
  );
}
