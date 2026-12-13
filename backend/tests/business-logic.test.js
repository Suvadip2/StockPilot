const test = require('node:test');
const assert = require('node:assert/strict');
const { z } = require('zod');

const { calculateSmartReorder } = require('../src/modules/inventory/inventory.service');
const { toCsv } = require('../src/modules/reports/report.service');
const { signAccessToken, verifyAccessToken, hashToken, generateRefreshToken } = require('../src/utils/tokens');
const { DEFAULT_ROLE_MATRIX, PERMISSIONS } = require('../src/utils/permissions');
const { requirePermission, requireSuperAdmin } = require('../src/middleware/authorize');
const validate = require('../src/middleware/validate');

test('smart reorder engine computes (avgDailySales * leadTimeDays) + safetyStock', () => {
  const result = calculateSmartReorder({
    currentStock: 25,
    avgDailySales: 10,
    leadTimeDays: 3,
    safetyStock: 10,
    minimumStock: 15,
  });
  assert.equal(result.reorderPoint, 40);
  assert.equal(result.needsReorder, true);
  assert.equal(result.recommendedOrderQty, 85); // (40 - 25) + 7 days * 10
});

test('smart reorder engine returns needsReorder=false when stock is healthy', () => {
  const result = calculateSmartReorder({
    currentStock: 120,
    avgDailySales: 5,
    leadTimeDays: 3,
    safetyStock: 10,
    minimumStock: 10,
  });
  assert.equal(result.reorderPoint, 25);
  assert.equal(result.needsReorder, false);
  assert.equal(result.recommendedOrderQty, 0);
});

test('CSV exporter escapes quotes, commas, and newlines safely', () => {
  const csv = toCsv([
    { name: 'Rice, "Basmati"', qty: 10 },
    { name: 'Tea\nTin', qty: 5 },
  ]);
  assert.equal(csv, 'name,qty\n"Rice, ""Basmati""",10\n"Tea\nTin",5');
});

test('JWT signing, verification, and refresh token hashing work cleanly', () => {
  const token = signAccessToken({ sub: 42, businessId: 7 });
  const decoded = verifyAccessToken(token);
  assert.equal(decoded.sub, 42);
  assert.equal(decoded.businessId, 7);

  const raw1 = generateRefreshToken();
  const raw2 = generateRefreshToken();
  assert.notEqual(raw1, raw2);
  assert.equal(hashToken(raw1).length, 64);
  assert.equal(hashToken(raw1), hashToken(raw1));
});

test('RBAC matrix restricts Cashier from managing products or subscriptions', () => {
  const ownerPerms = DEFAULT_ROLE_MATRIX['Business Owner'];
  const cashierPerms = DEFAULT_ROLE_MATRIX.Cashier;

  assert.equal(ownerPerms.length, PERMISSIONS.length);
  assert.ok(cashierPerms.includes('sales.write'));
  assert.ok(!cashierPerms.includes('products.write'));
  assert.ok(!cashierPerms.includes('employees.manage'));
  assert.ok(!cashierPerms.includes('subscriptions.manage'));
});

test('authorize middleware enforces permission keys and super admin isolation', () => {
  let errCaptured = null;
  requirePermission('products.write')(
    { business: { permissions: ['sales.read'] } },
    {},
    (err) => { errCaptured = err || null; }
  );
  assert.equal(errCaptured?.statusCode, 403);

  let okErr = 'unset';
  requirePermission('sales.read')(
    { business: { permissions: ['sales.read'] } },
    {},
    (err) => { okErr = err; }
  );
  assert.equal(okErr, undefined);

  let adminErr = null;
  requireSuperAdmin()(
    { user: { isSuperAdmin: false } },
    {},
    (err) => { adminErr = err || null; }
  );
  assert.equal(adminErr?.statusCode, 403);
});

test('validate middleware forwards 400 VALIDATION_ERROR on invalid Zod input', () => {
  const mw = validate({ body: z.object({ quantity: z.number().positive() }) });
  let captured = null;
  mw({ body: { quantity: -5 } }, {}, (err) => { captured = err; });
  assert.equal(captured?.statusCode, 400);
  assert.equal(captured?.code, 'VALIDATION_ERROR');
});

