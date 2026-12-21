const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { BACKUPS, clean } = require('../validate');

// Edit own profile
router.put('/me', requireAuth, async (req, res) => {
  try {
    const name = clean(req.body.name, 80);
    const city = clean(req.body.city, 80) || null;
    const neighborhood = clean(req.body.neighborhood, 80) || null;
    const backup = req.body.backup_setup;
    if (!name) return res.status(400).json({ error: 'Name is required.' });
    if (!BACKUPS.includes(backup)) return res.status(400).json({ error: 'Choose a valid backup setup.' });

    const { rows } = await db.query(
      `UPDATE users SET name=$1, city=$2, neighborhood=$3, backup_setup=$4
       WHERE id=$5 RETURNING id,name,email,role,city,neighborhood,backup_setup`,
      [name, city, neighborhood, backup, req.user.id]
    );
    res.json({ user: rows[0] });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not update profile.' }); }
});

// Change password (needs the current one)
router.put('/me/password', requireAuth, async (req, res) => {
  try {
    const { current_password, new_password } = req.body;
    if (typeof new_password !== 'string' || new_password.length < 8)
      return res.status(400).json({ error: 'New password must be at least 8 characters.' });
    const { rows } = await db.query('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
    if (!rows[0] || !(await bcrypt.compare(current_password || '', rows[0].password_hash)))
      return res.status(401).json({ error: 'Current password is incorrect.' });
    await db.query('UPDATE users SET password_hash=$1 WHERE id=$2', [await bcrypt.hash(new_password, 10), req.user.id]);
    res.json({ message: 'Password updated.' });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not change password.' }); }
});

module.exports = router;
