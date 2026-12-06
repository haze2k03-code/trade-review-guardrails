import React from 'react';

// Reads the chosen CSV in the browser and passes its text up.
export default function Upload({ onFile, onSample, loading }) {
  const pick = e => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      alert('Please save the tradebook as CSV first (Excel: File > Save As > CSV).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => onFile(String(reader.result));
    reader.readAsText(file);
  };

  return (
    <section className="card upload">
      <label className="button primary">
        {loading ? 'Reading…' : 'Upload tradebook (CSV)'}
        <input type="file" accept=".csv" onChange={pick} hidden disabled={loading} />
      </label>
      <button className="button" onClick={onSample} disabled={loading}>Try sample data</button>
      <p className="muted small">
        Angel One app: Account → Trades and charges → Download trade history. Other brokers work too;
        if a column isn't recognised you can map it.
      </p>
    </section>
  );
}
