const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

const OUTCOMES = ['refurbish_resell', 'harvest_parts', 'recycle'];

async function loadJob(jobId) {
  const { rows } = await db.query(
    `SELECT j.*, r.request_id, r.owner_id, r.request_type, r.device_type, r.brand_model,
            s.shop_id, s.user_id AS shop_user_id, s.shop_name, u.name AS owner_name
     FROM jobs j
     JOIN quote_offers q ON q.quote_id = j.quote_id
     JOIN requests r ON r.request_id = q.request_id
     JOIN shops s ON s.shop_id = q.shop_id
     JOIN users u ON u.user_id = r.owner_id
     WHERE j.job_id = $1`,
    [jobId],
  );
  return rows[0] || null;
}

router.use(requireAuth);

// GET /api/jobs — list jobs belonging to the logged-in owner or shop
router.get('/', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT j.*, r.request_id, r.owner_id, r.request_type, r.device_type, r.brand_model,
              s.shop_id, s.user_id AS shop_user_id, s.shop_name, u.name AS owner_name
       FROM jobs j
       JOIN quote_offers q ON q.quote_id = j.quote_id
       JOIN requests r ON r.request_id = q.request_id
       JOIN shops s ON s.shop_id = q.shop_id
       JOIN users u ON u.user_id = r.owner_id
       WHERE r.owner_id = $1 OR s.user_id = $1
       ORDER BY j.job_id DESC`,
      [req.user.id],
    );
    return res.json({ jobs: rows });
  } catch (err) {
    return next(err);
  }
});

// GET /api/jobs/:id — view single job (only the job's owner or shop)
router.get('/:id(\\d+)', async (req, res, next) => {
  try {
    const job = await loadJob(req.params.id);
    if (!job || (job.owner_id !== req.user.id && job.shop_user_id !== req.user.id)) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    return res.json({ job });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/jobs/:id/handover — Owner confirms handover after completing all data-erase checklist items
router.patch('/:id(\\d+)/handover', requireRole('owner'), async (req, res, next) => {
  try {
    const job = await loadJob(req.params.id);
    if (!job || job.owner_id !== req.user.id) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    if (job.status === 'closed') {
      return res.status(409).json({ error: 'This job is already closed.' });
    }

    const { data_erased, accounts_removed, locks_removed } = req.body || {};
    if (data_erased !== true || accounts_removed !== true || locks_removed !== true) {
      return res.status(400).json({
        error: 'Complete all data-erase checklist items before confirming handover.',
        fields: {
          checklist: 'All items (data erased, accounts removed, locks removed) must be checked.',
        },
      });
    }

    const { rows } = await db.query(
      `UPDATE jobs
       SET erase_checklist_done = TRUE
       WHERE job_id = $1
       RETURNING *`,
      [job.job_id],
    );

    return res.json({ job: rows[0] });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/jobs/:id/outcome — Shop records outcome after owner handover; job becomes Closed
router.patch('/:id(\\d+)/outcome', requireRole('shop'), async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    const job = await loadJob(req.params.id);
    if (!job || job.shop_user_id !== req.user.id) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    if (job.status === 'closed') {
      return res.status(409).json({ error: 'This job is already closed.' });
    }
    if (!job.erase_checklist_done) {
      return res.status(400).json({
        error: 'Owner must complete the data-erase handover checklist first.',
      });
    }

    const outcome = String((req.body && req.body.outcome) || '').trim();
    if (!OUTCOMES.includes(outcome)) {
      return res.status(400).json({
        error: 'Choose a valid outcome: refurbish_resell, harvest_parts, or recycle.',
        fields: { outcome: 'Choose refurbish & resell, harvest parts, or recycle.' },
      });
    }

    await client.query('BEGIN');
    const { rows } = await client.query(
      `UPDATE jobs
       SET outcome = $2, status = 'closed', closed_at = NOW()
       WHERE job_id = $1
       RETURNING *`,
      [job.job_id, outcome],
    );
    await client.query(
      `INSERT INTO job_status_logs (job_id, status) VALUES ($1, 'closed')`,
      [job.job_id],
    );
    await client.query(
      `UPDATE requests SET status = 'closed', updated_at = NOW() WHERE request_id = $1`,
      [job.request_id],
    );
    await client.query('COMMIT');

    return res.json({ job: rows[0] });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return next(err);
  } finally {
    client.release();
  }
});

module.exports = router;
