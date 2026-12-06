import React from 'react';
import { rupees } from '../api.js';

// Simple SVG bar chart around a zero line: profits up (green), losses down (red).
// No chart library needed. Hover a bar to see its value.
export default function BarChart({ data, thin = false, height = 180 }) {
  if (!data.length) return <p className="muted small">No data</p>;
  const W = 560, pad = 28;
  const max = Math.max(1, ...data.map(d => Math.abs(d.value)));
  const zero = height / 2;
  const slot = (W - pad * 2) / data.length;
  const barW = Math.max(2, slot * (thin ? 0.7 : 0.6));
  const scale = v => (Math.abs(v) / max) * (height / 2 - 18);
  const labelEvery = Math.ceil(data.length / 8); // avoid crowded labels

  return (
    <svg viewBox={`0 0 ${W} ${height + 18}`} className="chart" role="img" aria-label="Bar chart of net P&L">
      <line x1={pad} x2={W - pad} y1={zero} y2={zero} className="axis" />
      {data.map((d, i) => {
        const h = scale(d.value);
        const x = pad + i * slot + (slot - barW) / 2;
        return (
          <g key={d.label + i}>
            <rect x={x} y={d.value >= 0 ? zero - h : zero} width={barW} height={Math.max(1, h)}
                  className={d.value >= 0 ? 'bar pos' : 'bar neg'}>
              <title>{`${d.label}: ${rupees(d.value)}`}</title>
            </rect>
            {i % labelEvery === 0 && (
              <text x={x + barW / 2} y={height + 12} textAnchor="middle" className="tick">{d.label}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
