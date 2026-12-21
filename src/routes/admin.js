const router = require('express').Router();
const db = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

// Every route in this file needs a logged-in admin.
router.use(requireAuth, requireAdmin);

router.get('/metrics', async (_req, res) => {
  try {
    const one = async (sql) => (await db.query(sql)).rows[0].n;
    const [total_reports, reports_24h, verified_reports, registered_users, advisories] = await Promise.all([
      one('SELECT COUNT(*)::int n FROM reports'),
      one(`SELECT COUNT(*)::int n FROM reports WHERE created_at > NOW() - INTERVAL '24 hours'`),
      one('SELECT COUNT(*)::int n FROM reports WHERE verified'),
      one('SELECT COUNT(*)::int n FROM users'),
      one('SELECT COUNT(*)::int n FROM advisories'),
    ]);
    // "Active outage area" = the most recent report (last 12h) for that area says outage.
    const active = await db.query(
      `SELECT area, city, created_at FROM (
         SELECT DISTINCT ON (LOWER(area), LOWER(city)) area, city, status, created_at
         FROM reports WHERE created_at > NOW() - INTERVAL '12 hours'
         ORDER BY LOWER(area), LOWER(city), created_at DESC
       ) latest WHERE status = 'outage' ORDER BY created_at DESC`);
    res.json({
      total_reports, reports_24h, verified_reports, registered_users, advisories,
      active_outage_areas: active.rows.length, active_outage_list: active.rows,
    });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not load metrics.' }); }
});

// Mark a report as verified (or un-verify)
router.patch('/reports/:id/verify', async (req, res) => {
  const verified = req.body.verified !== false;
  const { rows } = await db.query('UPDATE reports SET verified=$1 WHERE id=$2 RETURNING id, verified', [verified, parseInt(req.params.id)]);
  if (!rows[0]) return res.status(404).json({ error: 'Report not found.' });
  res.json({ report: rows[0] });
});

// Moderation queue: newest, unverified reports first
router.get('/queue', async (_req, res) => {
  const { rows } = await db.query(
    `SELECT r.id, r.city, r.area, r.status, r.notes, r.verified, r.created_at, u.name AS reporter, u.email,
            (SELECT COUNT(*) FROM confirmations c WHERE c.report_id=r.id)::int AS confirmations
     FROM reports r JOIN users u ON u.id=r.user_id
     ORDER BY r.verified ASC, r.created_at DESC LIMIT 50`);
  res.json({ reports: rows });
});

module.exports = router;
