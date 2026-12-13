const mysql = require('mysql2/promise');
const env = require('./environment');

const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  waitForConnections: true,
  connectionLimit: 15,
  queueLimit: 0,
  decimalNumbers: true,
  multipleStatements: false,
});

/**
 * Execute a callback within an atomic MySQL transaction.
 * Automatically commits on success, rolls back on error, and retries transient deadlocks.
 */
async function withTransaction(callback, maxRetries = 3) {
  let attempt = 0;
  while (true) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const result = await callback(connection);
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      const isDeadlock = error && (error.code === 'ER_LOCK_DEADLOCK' || error.errno === 1213);
      if (isDeadlock && attempt < maxRetries) {
        attempt += 1;
        await new Promise((resolve) => setTimeout(resolve, 25 * attempt));
        continue;
      }
      throw error;
    } finally {
      connection.release();
    }
  }
}

module.exports = pool;
module.exports.withTransaction = withTransaction;
