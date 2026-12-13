const pool = require('../config/database');
const { createNotification } = require('../utils/audit');

/**
 * Periodic job that checks for batches expiring within 14 days and emits alerts if not already notified today.
 */
async function scanExpiringBatches() {
  try {
    const [batches] = await pool.query(
      `SELECT sb.id, sb.business_id, sb.product_id, sb.batch_number, sb.expiry_date, sb.quantity,
              p.name AS product_name
       FROM stock_batches sb
       INNER JOIN products p ON p.id = sb.product_id
       WHERE sb.quantity > 0
         AND sb.expiry_date IS NOT NULL
         AND sb.expiry_date <= DATE_ADD(CURDATE(), INTERVAL 14 DAY)`
    );

    for (const batch of batches) {
      const [existing] = await pool.query(
        `SELECT id FROM notifications
         WHERE business_id = ? AND type = 'expiry' AND entity_type = 'stock_batch' AND entity_id = ?
           AND DATE(created_at) = CURDATE()
         LIMIT 1`,
        [batch.business_id, batch.id]
      );
      if (!existing[0]) {
        await createNotification({
          businessId: batch.business_id,
          type: 'expiry',
          title: `Expiry alert: ${batch.product_name}`,
          message: `Batch ${batch.batch_number} (${batch.quantity} units) expires on ${new Date(batch.expiry_date).toISOString().slice(0, 10)}.`,
          entityType: 'stock_batch',
          entityId: batch.id,
        });
      }
    }
  } catch (err) {
    // Do not crash server if DB is not yet migrated during startup
    if (err.code !== 'ER_NO_SUCH_TABLE' && err.code !== 'ECONNREFUSED') {
      console.error('[AlertScanner]', err.message);
    }
  }
}

function startAlertScanner(intervalMs = 6 * 60 * 60 * 1000) {
  const timer = setInterval(scanExpiringBatches, intervalMs);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  return timer;
}

module.exports = { scanExpiringBatches, startAlertScanner };

