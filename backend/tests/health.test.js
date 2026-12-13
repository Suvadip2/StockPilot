const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const pool = require('../src/config/database');

async function withServer(fn) {
  const server = app.listen(0);
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('health endpoint returns service metadata', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'StockPilot API');
    assert.ok(['connected', 'disconnected'].includes(body.database));
  });
});

test('protected tenant endpoints reject unauthenticated access with 401', async () => {
  await withServer(async (baseUrl) => {
    for (const endpoint of ['/api/products', '/api/inventory', '/api/sales', '/api/purchases']) {
      const response = await fetch(`${baseUrl}${endpoint}`);
      assert.equal(response.status, 401, `Expected 401 for ${endpoint}`);
    }
  });
});

test('super admin platform endpoints reject unauthenticated access with 401', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/platform/analytics`);
    assert.equal(response.status, 401);
  });
});

test('unknown routes return structured 404 JSON', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/non-existent-endpoint`);
    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(body.success, false);
    assert.equal(body.code, 'ROUTE_NOT_FOUND');
  });
});

test.after(async () => {
  await pool.end();
});
