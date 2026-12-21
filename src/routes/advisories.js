const router = require('express').Router();
const db = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { SEVERITIES, clean } = require('../validate');

// Public: anyone can read official advisories
router.get('/', async (_req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT a.*, u.name AS author FROM advisories a LEFT JOIN users u ON u.id=a.author_id
       ORDER BY a.created_at DESC`);
    res.json({ advisories: rows });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not load advisories.' }); }
});

// Admin only: create / edit / delete
function parse(body) {
  const title = clean(body.title, 140), text = clean(body.body, 4000);
  const severity = SEVERITIES.includes(body.severity) ? body.severity : null;
  return { title, text, severity };
}

router.post('/', requireAuth, requireAdmin, async (req, res) => {
  const { title, text, severity } = parse(req.body);
  if (!title || !text || !severity) return res.status(400).json({ error: 'Title, message and severity are required.' });
  const { rows } = await db.query(
    'INSERT INTO advisories (author_id,title,body,severity) VALUES ($1,$2,$3,$4) RETURNING *',
    [req.user.id, title, text, severity]);
  res.status(201).json({ advisory: rows[0] });
});

router.put('/:id', requireAuth, requireAdmin, async (req, res) => {
  const { title, text, severity } = parse(req.body);
  if (!title || !text || !severity) return res.status(400).json({ error: 'Title, message and severity are required.' });
  const { rows } = await db.query(
    'UPDATE advisories SET title=$1, body=$2, severity=$3, updated_at=NOW() WHERE id=$4 RETURNING *',
    [title, text, severity, parseInt(req.params.id)]);
  if (!rows[0]) return res.status(404).json({ error: 'Advisory not found.' });
  res.json({ advisory: rows[0] });
});

router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  await db.query('DELETE FROM advisories WHERE id=$1', [parseInt(req.params.id)]);
  res.json({ message: 'Advisory deleted.' });
});

module.exports = router;
