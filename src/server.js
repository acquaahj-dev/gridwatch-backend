require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

if (!process.env.JWT_SECRET || !process.env.DATABASE_URL) {
  console.error('JWT_SECRET present:', !!process.env.JWT_SECRET);
  console.error('DATABASE_URL present:', !!process.env.DATABASE_URL);
  console.error('Related keys seen:', JSON.stringify(
    Object.keys(process.env).filter((k) => /JWT|DATABASE|DB_|CORS|ADMIN/i.test(k))
  ));
  process.exit(1);
}

const app = express();
app.set('trust proxy', 1); // Render sits behind a proxy; needed for correct rate-limit IPs
app.use(helmet());

const origins = (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({
  origin: (origin, cb) => (!origin || origins.includes(origin) ? cb(null, true) : cb(new Error('Origin not allowed by CORS'))),
}));
app.use(express.json({ limit: '50kb' }));

// Slow down password guessing
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: 50, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many attempts. Try again in a few minutes.' } }));

app.get('/', (_req, res) => res.json({ name: 'GridWatch GH API', status: 'ok' }));
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/tips', require('./routes/tips'));
app.use('/api/advisories', require('./routes/advisories'));
app.use('/api/admin', require('./routes/admin'));

app.use((_req, res) => res.status(404).json({ error: 'Route not found.' }));
app.use((err, _req, res, _next) => { console.error(err.message); res.status(500).json({ error: 'Something went wrong.' }); });

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`GridWatch API running on port ${port}`));
