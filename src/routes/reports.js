const router = require('express').Router();
const db = require('../db');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { STATUSES, clean } = require('../validate');

const RECENCY_HOURS = { '1h': 1, '6h': 6, '24h': 24, '7d': 168 };

// Shared SELECT: report + reporter name + confirmation count + "did I confirm it?"
const BASE = `
  SELECT r.id, r.user_id, r.city, r.area, r.status, r.duration_min, r.notes, r.verified, r.created_at,
         u.name AS reporter,
         (SELECT COUNT(*) FROM confirmations c WHERE c.report_id = r.id)::int AS confirmations,
         EXISTS (SELECT 1 FROM confirmations c WHERE c.report_id = r.id AND c.user_id = $1) AS confirmed_by_me
  FROM reports r JOIN users u ON u.id = r.user_id`;

// ---------- LIST + SEARCH + FILTER ----------
router.get('/', optionalAuth, async (req, res) => {
  try {
    const params = [req.user ? req.user.id : 0];
    const where = [];
    // replace EVERY ? in the snippet with the same $n placeholder
    const add = (sql, val) => { params.push(val); where.push(sql.replace(/\?/g, `$${params.length}`)); };

    const area = clean(req.query.area, 80);
    if (area) add('(r.area ILIKE ? OR r.city ILIKE ?)', `%${area}%`);
    if (STATUSES.includes(req.query.status)) add('r.status = ?', req.query.status);
    if (RECENCY_HOURS[req.query.recency]) add(`r.created_at > NOW() - (? || ' hours')::interval`, String(RECENCY_HOURS[req.query.recency]));
    const q = clean(req.query.q, 80);
    if (q) add('r.notes ILIKE ?', `%${q}%`);
    if (req.query.verified === 'true') where.push('r.verified = TRUE');
    if (req.query.mine === 'true' && req.user) add('r.user_id = ?', req.user.id);

    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const offset = Math.max(parseInt(req.query.offset) || 0, 0);
    params.push(limit, offset);

    const sql = `${BASE} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
                 ORDER BY r.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`;
    const { rows } = await db.query(sql, params);
    res.json({ reports: rows, limit, offset });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not load reports.' }); }
});

// ---------- AREA SUMMARY (must be declared BEFORE '/:id') ----------
router.get('/summary', async (req, res) => {
  try {
    const area = clean(req.query.area, 80);
    if (!area) return res.status(400).json({ error: 'Choose an area to summarise.' });
    const hours = RECENCY_HOURS[req.query.recency] || 24;
    const like = `%${area}%`;

    const counts = await db.query(
      `SELECT status, COUNT(*)::int AS n FROM reports
       WHERE (area ILIKE $1 OR city ILIKE $1) AND created_at > NOW() - ($2 || ' hours')::interval
       GROUP BY status`, [like, String(hours)]);

    const latest = await db.query(
      `SELECT r.status, r.created_at, r.notes, r.verified,
              (SELECT COUNT(*) FROM confirmations c WHERE c.report_id=r.id)::int AS confirmations
       FROM reports r WHERE (r.area ILIKE $1 OR r.city ILIKE $1)
       ORDER BY r.created_at DESC LIMIT 1`, [like]);

    const stats = await db.query(
      `SELECT ROUND(AVG(duration_min) FILTER (WHERE status='outage'))::int AS avg_outage_min,
              COUNT(*)::int AS total
       FROM reports WHERE (area ILIKE $1 OR city ILIKE $1) AND created_at > NOW() - ($2 || ' hours')::interval`,
      [like, String(hours)]);

    // Outages per hour-of-day over 14 days: the "pattern" used for planning study/work.
    const pattern = await db.query(
      `SELECT EXTRACT(HOUR FROM created_at AT TIME ZONE 'Africa/Accra')::int AS hour, COUNT(*)::int AS n
       FROM reports WHERE (area ILIKE $1 OR city ILIKE $1) AND status IN ('outage','low_voltage')
         AND created_at > NOW() - INTERVAL '14 days'
       GROUP BY 1 ORDER BY 1`, [like]);

    const byStatus = { on: 0, outage: 0, low_voltage: 0 };
    counts.rows.forEach((r) => { byStatus[r.status] = r.n; });

    res.json({
      area, window_hours: hours, total: stats.rows[0].total, by_status: byStatus,
      avg_outage_min: stats.rows[0].avg_outage_min, latest: latest.rows[0] || null,
      pattern: pattern.rows,
    });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not build summary.' }); }
});

// ---------- CREATE ----------
router.post('/', requireAuth, async (req, res) => {
  try {
    const city = clean(req.body.city, 80);
    const area = clean(req.body.area, 80);
    const status = req.body.status;
    const notes = clean(req.body.notes, 500) || null;
    let duration = req.body.duration_min === '' || req.body.duration_min == null ? null : parseInt(req.body.duration_min);

    if (!city || !area) return res.status(400).json({ error: 'City and area are required.' });
    if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Pick a valid power status.' });
    if (duration != null && (isNaN(duration) || duration < 0 || duration > 10080))
      return res.status(400).json({ error: 'Duration must be between 0 and 10080 minutes.' });

    const { rows } = await db.query(
      `INSERT INTO reports (user_id,city,area,status,duration_min,notes)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [req.user.id, city, area, status, duration, notes]);
    const out = await db.query(`${BASE} WHERE r.id = $2`, [req.user.id, rows[0].id]);
    res.status(201).json({ report: out.rows[0] });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not post report.' }); }
});

// ---------- UPDATE (owner only) ----------
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const cur = await db.query('SELECT user_id FROM reports WHERE id=$1', [id]);
    if (!cur.rows[0]) return res.status(404).json({ error: 'Report not found.' });
    if (cur.rows[0].user_id !== req.user.id) return res.status(403).json({ error: 'You can only edit your own reports.' });

    const status = req.body.status;
    const notes = clean(req.body.notes, 500) || null;
    const duration = req.body.duration_min === '' || req.body.duration_min == null ? null : parseInt(req.body.duration_min);
    if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Pick a valid power status.' });
    if (duration != null && (isNaN(duration) || duration < 0 || duration > 10080))
      return res.status(400).json({ error: 'Duration must be between 0 and 10080 minutes.' });

    await db.query('UPDATE reports SET status=$1, notes=$2, duration_min=$3 WHERE id=$4', [status, notes, duration, id]);
    const out = await db.query(`${BASE} WHERE r.id = $2`, [req.user.id, id]);
    res.json({ report: out.rows[0] });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not update report.' }); }
});

// ---------- DELETE (owner or admin) ----------
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const cur = await db.query('SELECT user_id FROM reports WHERE id=$1', [id]);
    if (!cur.rows[0]) return res.status(404).json({ error: 'Report not found.' });
    if (cur.rows[0].user_id !== req.user.id && req.user.role !== 'admin')
      return res.status(403).json({ error: 'You can only delete your own reports.' });
    await db.query('DELETE FROM reports WHERE id=$1', [id]);
    res.json({ message: 'Report removed.' });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not delete report.' }); }
});

// ---------- CONFIRM / UN-CONFIRM (toggle) ----------
router.post('/:id/confirm', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const r = await db.query('SELECT user_id, city, area, created_at FROM reports WHERE id=$1', [id]);
    const rep = r.rows[0];
    if (!rep) return res.status(404).json({ error: 'Report not found.' });
    if (rep.user_id === req.user.id) return res.status(400).json({ error: "You can't confirm your own report." });

    const already = await db.query('SELECT 1 FROM confirmations WHERE report_id=$1 AND user_id=$2', [id, req.user.id]);

    // Un-confirming is always allowed. New confirmations must be recent and in the user's area.
    if (!already.rowCount) {
      const ageHours = (Date.now() - new Date(rep.created_at)) / 3600000;
      if (ageHours > 24) return res.status(400).json({ error: 'Only reports from the last 24 hours can be confirmed.' });
      const me = (await db.query('SELECT city, neighborhood FROM users WHERE id=$1', [req.user.id])).rows[0];
      const norm = (s) => (s || '').trim().toLowerCase();
      const sameArea = norm(me.neighborhood) && norm(me.neighborhood) === norm(rep.area);
      const sameCity = norm(me.city) && norm(me.city) === norm(rep.city);
      if (!sameArea && !sameCity)
        return res.status(403).json({ error: 'You can only confirm reports in your own area. Set your city or suburb in your profile.' });
    }

    if (already.rowCount) await db.query('DELETE FROM confirmations WHERE report_id=$1 AND user_id=$2', [id, req.user.id]);
    else await db.query('INSERT INTO confirmations (report_id,user_id) VALUES ($1,$2)', [id, req.user.id]);

    const out = await db.query(`${BASE} WHERE r.id = $2`, [req.user.id, id]);
    res.json({ report: out.rows[0] });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not update confirmation.' }); }
});