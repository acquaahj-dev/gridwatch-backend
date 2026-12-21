const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { BACKUPS, clean, isEmail } = require('../validate');

const sign = (u) => jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
const publicUser = (u) => ({
  id: u.id, name: u.name, email: u.email, role: u.role,
  city: u.city, neighborhood: u.neighborhood, backup_setup: u.backup_setup,
});

router.post('/register', async (req, res) => {
  try {
    const name = clean(req.body.name, 80);
    const email = clean(req.body.email, 160).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const city = clean(req.body.city, 80) || null;
    const neighborhood = clean(req.body.neighborhood, 80) || null;
    const backup = BACKUPS.includes(req.body.backup_setup) ? req.body.backup_setup : 'none';

    if (!name) return res.status(400).json({ error: 'Name is required.' });
    if (!isEmail(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });

    const hash = await bcrypt.hash(password, 10);
    // Role is NEVER taken from the request body: everyone who registers is a 'user'.
    const { rows } = await db.query(
      `INSERT INTO users (name,email,password_hash,city,neighborhood,backup_setup)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [name, email, hash, city, neighborhood, backup]
    );
    res.status(201).json({ token: sign(rows[0]), user: publicUser(rows[0]) });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'That email is already registered.' });
    console.error(e);
    res.status(500).json({ error: 'Could not create account.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const email = clean(req.body.email, 160).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const { rows } = await db.query('SELECT * FROM users WHERE email=$1', [email]);
    const user = rows[0];
    // Same message for "no such user" and "wrong password" so attackers can't probe for emails.
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }
    res.json({ token: sign(user), user: publicUser(user) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Login failed.' });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM users WHERE id=$1', [req.user.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Account not found.' });
  res.json({ user: publicUser(rows[0]) });
});

module.exports = router;
