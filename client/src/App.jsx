import React, { useState } from 'react';
import { getReview, getSample } from './api.js';
import Upload from './components/Upload.jsx';
import ColumnMapper from './components/ColumnMapper.jsx';
import Summary from './components/Summary.jsx';
import BarChart from './components/BarChart.jsx';
import Patterns from './components/Patterns.jsx';
import Guardrails from './components/Guardrails.jsx';

export default function App() {
  const [csv, setCsv] = useState(null);         // the uploaded file's text
  const [review, setReview] = useState(null);   // API result
  const [mapping, setMapping] = useState(null); // { headers, detected, missing } when columns are unknown
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function run(text, manualMapping) {
    setLoading(true); setError('');
    try {
      const data = await getReview(text, manualMapping);
      if (data.needsMapping) { setMapping(data); setReview(null); }
      else { setReview(data); setMapping(null); }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const onFile = text => { setCsv(text); run(text); };
  const onSample = async () => { const text = await getSample(); onFile(text); };

  return (
    <div className="page">
      <header>
        <h1>Trade Review &amp; Smart Guardrails</h1>
        <p className="muted">
          Upload your broker tradebook. See how you really lose money, and get loss limits set from your own history.
        </p>
      </header>

      <Upload onFile={onFile} onSample={onSample} loading={loading} />
      {error && <p className="error">{error}</p>}

      {mapping && (
        <ColumnMapper
          headers={mapping.headers}
          detected={mapping.detected}
          missing={mapping.missing}
          onSubmit={m => run(csv, m)}
        />
      )}

      {review && (
        <>
          <p className="muted small">
            {review.meta.from} to {review.meta.to} · {review.meta.fills} fills
            {review.meta.skippedRows > 0 && ` · ${review.meta.skippedRows} rows skipped`}
            {review.meta.openPositions.length > 0 && ` · ${review.meta.openPositions.length} positions still open (not counted)`}
          </p>
          <Summary s={review.summary} />

          <section className="grid2">
            <div className="card">
              <h3>Net P&amp;L by the hour you entered</h3>
              <BarChart
                data={review.summary.byHour.filter(h => h.trades > 0).map(h => ({ label: `${h.hour}:00`, value: h.net }))}
              />
            </div>
            <div className="card">
              <h3>Net P&amp;L by day</h3>
              <BarChart data={review.summary.days.map(d => ({ label: d.date.slice(5), value: d.net }))} thin />
            </div>
          </section>

          <Patterns flags={review.patterns} />
          <Guardrails g={review.guardrails} />

          <p className="muted small footnote">
            {review.meta.note} This review describes your past trades only and is not investment advice.
            Your file is processed in memory and not stored.
          </p>
        </>
      )}
    </div>
  );
}
