import React from 'react';
import { rupees } from '../api.js';

// Costliest behaviour patterns, each with its rupee impact.
export default function Patterns({ flags }) {
  return (
    <section>
      <h2>Patterns that cost you money</h2>
      {flags.length === 0 && <p className="muted">No costly patterns found. Nice.</p>}
      <div className="flags">
        {flags.map(f => (
          <div key={f.id} className="card flag">
            <div className="row">
              <strong>{f.title}</strong>
              <span className="neg">{rupees(f.impact)}</span>
            </div>
            <span className="muted small">{f.detail}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
