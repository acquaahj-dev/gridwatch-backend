const router = require('express').Router();
const db = require('../db');
const { requireAuth, optionalAuth, requireAdmin } = require('../middleware/auth');
const { CATEGORIES, clean } = require('../validate');

router.get('/', optionalAuth, async (req, res) => {
  try {
    const uid = req.user ? req.user.id : 0;
    const params = [uid];
    const where = [];
    if (CATEGORIES.includes(req.query.category)) { params.push(req.query.category); where.push(`t.category = $${params.length}`); }
    const q = clean(req.query.q, 80);
    if (q) { params.push(`%${q}%`); where.push(`(t.title ILIKE $${params.length} OR t.body ILIKE $${params.length})`); }
    if (req.query.bookmarked === 'true') where.push('b.user_id IS NOT NULL');

    const { rows } = await db.query(
      `SELECT t.id, t.title, t.category, t.body, t.created_at, (b.user_id IS NOT NULL) AS bookmarked
       FROM tips t LEFT JOIN bookmarks b ON b.tip_id = t.id AND b.user_id = $1
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY t.id`, params);
    res.json({ tips: rows });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not load tips.' }); }
});

router.post('/:id/bookmark', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const t = await db.query('SELECT id FROM tips WHERE id=$1', [id]);
    if (!t.rows[0]) return res.status(404).json({ error: 'Tip not found.' });
    const del = await db.query('DELETE FROM bookmarks WHERE user_id=$1 AND tip_id=$2', [req.user.id, id]);
    if (del.rowCount === 0) await db.query('INSERT INTO bookmarks (user_id,tip_id) VALUES ($1,$2)', [req.user.id, id]);
    res.json({ bookmarked: del.rowCount === 0 });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not update bookmark.' }); }
});

// Admin-managed guides
router.post('/', requireAuth, requireAdmin, async (req, res) => {
  const title = clean(req.body.title, 140), body = clean(req.body.body, 4000);
  if (!title || !body || !CATEGORIES.includes(req.body.category)) return res.status(400).json({ error: 'Title, category and body are required.' });
  const { rows } = await db.query('INSERT INTO tips (title,category,body) VALUES ($1,$2,$3) RETURNING *', [title, req.body.category, body]);
  res.status(201).json({ tip: rows[0] });
});

router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  await db.query('DELETE FROM tips WHERE id=$1', [parseInt(req.params.id)]);
  res.json({ message: 'Tip deleted.' });
});

module.exports = router;
