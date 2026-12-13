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

async function req(baseUrl, method, urlPath, { token, businessId, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (businessId) headers['X-Business-Id'] = String(businessId);
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}

test('full end-to-end MySQL workflows, RBAC, isolation & concurrent sales', async (t) => {
  try {
    await pool.query('SELECT 1');
  } catch {
    t.skip('MySQL database not reachable in this environment');
    return;
  }

  let tempUserId = null;
  let tempBizId = null;

  await withServer(async (baseUrl) => {
    try {
      // 1. Register isolated test business
      const email = `reg-${Date.now()}@stockpilot-test.in`;
      const reg = await req(baseUrl, 'POST', '/api/auth/register', {
        body: {
          name: 'Regression Owner',
          email,
          password: 'Password@123',
          businessName: 'Regression Mart',
          businessType: 'Grocery',
          currency: 'INR',
        },
      });
      assert.equal(reg.status, 201);
      assert.equal(reg.data.user.password_hash, undefined);
      tempUserId = reg.data.user.id;
      tempBizId = reg.data.activeBusiness.id;
      const token = reg.data.accessToken;

      // 2. Refresh token rotation & reuse rejection
      const ref = await req(baseUrl, 'POST', '/api/auth/refresh', {
        body: { refreshToken: reg.data.refreshToken },
      });
      assert.equal(ref.status, 200);
      const reuse = await req(baseUrl, 'POST', '/api/auth/refresh', {
        body: { refreshToken: reg.data.refreshToken },
      });
      assert.equal(reuse.status, 401);

      // 3. Cross-business isolation against business #1
      const spoof = await req(baseUrl, 'GET', '/api/products', { token, businessId: 1 });
      assert.equal(spoof.status, 403);

      // 4. Category + Product + Opening Stock + Edit Persistence (regression for conn vs pool)
      const whRes = await req(baseUrl, 'GET', '/api/warehouses', { token, businessId: tempBizId });
      assert.equal(whRes.status, 200);
      const whId = whRes.data.items[0].id;

      const catRes = await req(baseUrl, 'POST', '/api/categories', {
        token, businessId: tempBizId, body: { name: 'Reg Category' },
      });
      assert.equal(catRes.status, 201);

      const prodRes = await req(baseUrl, 'POST', '/api/products', {
        token, businessId: tempBizId,
        body: {
          category_id: catRes.data.category.id,
          name: 'Reg Product',
          sku: 'REG-001',
          cost_price: 40,
          selling_price: 70,
          tax_rate: 10,
          opening_stock: 10,
          warehouse_id: whId,
        },
      });
      assert.equal(prodRes.status, 201);
      const prodId = prodRes.data.product.id;

      const updRes = await req(baseUrl, 'PUT', `/api/products/${prodId}`, {
        token, businessId: tempBizId,
        body: { selling_price: 80 },
      });
      assert.equal(updRes.status, 200);
      assert.equal(Number(updRes.data.product.selling_price), 80);

      // 5. Supplier + Purchase Order + Partial & Full Receive
      const supRes = await req(baseUrl, 'POST', '/api/suppliers', {
        token, businessId: tempBizId, body: { name: 'Reg Supplier' },
      });
      assert.equal(supRes.status, 201);

      const poRes = await req(baseUrl, 'POST', '/api/purchases', {
        token, businessId: tempBizId,
        body: {
          supplier_id: supRes.data.supplier.id,
          warehouse_id: whId,
          items: [{ product_id: prodId, quantity: 10, unit_cost: 40 }],
        },
      });
      assert.equal(poRes.status, 201);
      const poId = poRes.data.purchase.id;
      const poItemId = poRes.data.purchase.items[0].id;

      const recRes = await req(baseUrl, 'POST', `/api/purchases/${poId}/receive`, {
        token, businessId: tempBizId,
        body: { items: [{ purchase_order_item_id: poItemId, received_quantity: 10 }] },
      });
      assert.equal(recRes.status, 201);
      assert.equal(recRes.data.status, 'received');

      // 6. Sale + Historical Price Integrity + Return
      const saleRes = await req(baseUrl, 'POST', '/api/sales', {
        token, businessId: tempBizId,
        body: {
          warehouse_id: whId,
          discount_amount: 10,
          payment_method: 'upi',
          items: [{ product_id: prodId, quantity: 5 }],
        },
      });
      assert.equal(saleRes.status, 201);
      // 5 * 80 = 400 + 10% tax (40) - 10 discount = 430
      assert.equal(Number(saleRes.data.sale.total_amount), 430);
      const saleId = saleRes.data.sale.id;
      const saleItemId = saleRes.data.sale.items[0].id;

      // Update product price -> historical invoice must keep unit_price = 80
      await req(baseUrl, 'PUT', `/api/products/${prodId}`, {
        token, businessId: tempBizId, body: { selling_price: 150 },
      });
      const invRes = await req(baseUrl, 'GET', `/api/sales/${saleId}/invoice`, { token, businessId: tempBizId });
      assert.equal(Number(invRes.data.sale.items[0].unit_price), 80);

      // Return 2 units -> stock = 10 + 10 - 5 + 2 = 17
      const retRes = await req(baseUrl, 'POST', `/api/sales/${saleId}/return`, {
        token, businessId: tempBizId,
        body: { reason: 'Test return', items: [{ sale_item_id: saleItemId, quantity: 2 }] },
      });
      assert.equal(retRes.status, 201);

      // 7. Concurrent sales race condition test (regression for ER_LOCK_DEADLOCK)
      const [s1, s2] = await Promise.all([
        req(baseUrl, 'POST', '/api/sales', {
          token, businessId: tempBizId,
          body: { warehouse_id: whId, payment_method: 'cash', items: [{ product_id: prodId, quantity: 12 }] },
        }),
        req(baseUrl, 'POST', '/api/sales', {
          token, businessId: tempBizId,
          body: { warehouse_id: whId, payment_method: 'cash', items: [{ product_id: prodId, quantity: 12 }] },
        }),
      ]);
      assert.deepEqual([s1.status, s2.status].sort(), [201, 400]);

      const finalProd = await req(baseUrl, 'GET', `/api/products/${prodId}`, { token, businessId: tempBizId });
      assert.equal(Number(finalProd.data.product.total_stock), 5);
    } finally {
      if (tempBizId) {
        await pool.query('DELETE FROM sales_returns WHERE business_id = ?', [tempBizId]);
        await pool.query('DELETE FROM sales WHERE business_id = ?', [tempBizId]);
        await pool.query('DELETE FROM purchase_returns WHERE business_id = ?', [tempBizId]);
        await pool.query('DELETE FROM goods_receipts WHERE business_id = ?', [tempBizId]);
        await pool.query('DELETE FROM purchase_orders WHERE business_id = ?', [tempBizId]);
        await pool.query('DELETE FROM businesses WHERE id = ?', [tempBizId]);
      }
      if (tempUserId) {
        await pool.query('DELETE FROM users WHERE id = ?', [tempUserId]);
      }
    }
  });
});

test.after(async () => {
  await pool.end();
});

