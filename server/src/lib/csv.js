// Minimal CSV parser (no libraries).
// Handles quoted fields ("a,b"), escaped quotes ("") and \r\n or \n line endings.
// Returns { headers: string[], rows: object[] } where each row is { header: value }.

export function parseCsv(text) {
  const records = [];
  let field = '';
  let record = [];
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      record.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      record.push(field); field = '';
      records.push(record); record = [];
    } else {
      field += ch;
    }
  }
  if (field !== '' || record.length) { record.push(field); records.push(record); }

  // Drop empty lines. Some broker exports put a title or blank lines above the
  // real header, so we take the first row that has at least 4 non-empty cells.
  const nonEmpty = records.filter(r => r.some(c => c.trim() !== ''));
  const headerIdx = nonEmpty.findIndex(r => r.filter(c => c.trim() !== '').length >= 4);
  if (headerIdx === -1) return { headers: [], rows: [] };

  const headers = nonEmpty[headerIdx].map(h => h.trim().replace(/^﻿/, ''));
  const rows = nonEmpty.slice(headerIdx + 1).map(r => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = (r[i] ?? '').trim(); });
    return obj;
  });
  return { headers, rows };
}
