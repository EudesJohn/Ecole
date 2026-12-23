const express = require('express');
const cors = require('cors');
require('./supabase');
const rateLimit = require('./middleware/rateLimit');

const app = express();
// Vercel overwrites the immediate forwarding hop; local listeners remain loopback-only.
app.set('trust proxy', process.env.VERCEL ? 1 : 'loopback');
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  next();
});
const origins = (process.env.APP_ORIGINS || 'https://erp-ecole.bj')
  .split(',')
  .map((value) => value.trim());
if (process.env.NODE_ENV !== 'production')
  origins.push('http://localhost:5173', 'http://127.0.0.1:5173');
app.use(cors({ origin: (origin, done) => done(null, !origin || origins.includes(origin)) }));
app.use(rateLimit({ prefix: 'global', max: 120 }));
app.use(express.json({ limit: '64kb' }));
app.get('/api/health', (_req, res) => res.json({ status: 'online' }));
for (const name of ['auth', 'admin', 'teacher', 'parent', 'schools', 'super-admin']) {
  app.use(`/api/${name}`, require(`./routes/${name}`));
}
app.use((_req, res) => res.status(404).json({ error: 'Route introuvable.' }));
app.use((error, _req, res, _next) => {
  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error('API: request failed');
  res
    .status(status)
    .json({ error: status === 400 ? 'Requête invalide.' : 'La requête n’a pas pu être traitée.' });
});

module.exports = app;
