const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const env = require('../config/environment');

async function migrate() {
  const schemaPath = path.resolve(__dirname, '../../../database/schema/stockpilot.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: true,
  });

  try {
    await connection.query(sql);
    console.log('Database schema migrated successfully:', env.db.database);
  } finally {
    await connection.end();
  }
}

if (require.main === module) {
  migrate().catch((err) => {
    console.error('Migration failed:', err.message);
    process.exit(1);
  });
}

module.exports = migrate;

