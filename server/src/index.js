// Express API for the Trade Review.
//   POST /api/review   body: { csv: string, mapping?: {...}, settings?: {...} }
//   GET  /api/sample   returns the synthetic sample tradebook as text
// In production it also serves the built React app from ../client/dist.

import express from 'express';
import cors from 'cors';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { buildReview } from './lib/review.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' })); // tradebooks are sent as CSV text

app.post('/api/review', (req, res) => {
  try {
    const result = buildReview(req.body ?? {});
    if (result.error) return res.status(422).json(result);
    res.json(result); // may be { needsMapping: true, ... } -> UI shows the column mapper
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong while reading the file.' });
  }
});

app.get('/api/sample', (_req, res) => {
  const file = path.join(__dirname, '../data/sample_angel_tradebook.csv');
  res.type('text/csv').send(readFileSync(file, 'utf8'));
});

// Serve the built front end (npm run build in /client) if it exists.
const dist = path.join(__dirname, '../../client/dist');
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Trade Review API on http://localhost:${PORT}`));
