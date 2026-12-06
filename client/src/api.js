// Talks to the Express API. The CSV is read in the browser and sent as text.

export async function getReview(csv, mapping) {
  const res = await fetch('/api/review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ csv, mapping }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

export async function getSample() {
  const res = await fetch('/api/sample');
  return res.text();
}

// Rs 12,345 style, Indian grouping, with a sign for losses.
export const rupees = n =>
  `${n < 0 ? '-' : ''}Rs ${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;
