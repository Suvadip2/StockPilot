const bcrypt = require('bcryptjs');
const pool = require('../config/database');
const { withTransaction } = require('../config/database');
const { provisionNewBusiness, syncSystemPermissions } = require('./provisionBusiness');

async function seed() {
  await withTransaction(async (conn) => {
    await syncSystemPermissions(conn);

    // 1. Seed Subscription Plans
    const plans = [
      {
        code: 'free',
        name: 'Starter Free',
        description: 'Ideal for single-shop retail stores getting started.',
        price_monthly: 0,
        price_yearly: 0,
        max_branches: 1,
        max_users: 3,
        max_products: 100,
        features: ['Single Branch & Warehouse', 'POS Billing & Invoices', 'Low-Stock Alerts', 'Basic Reports'],
      },
      {
        code: 'pro',
        name: 'Growth Pro',
        description: 'Built for growing retail & pharmacy stores needing expiry & multi-staff control.',
        price_monthly: 999,
        price_yearly: 9990,
        max_branches: 3,
        max_users: 15,
        max_products: 2500,
        features: ['Up to 3 Branches', 'Batch & Expiry Tracking', 'Smart Reorder Engine', 'Barcode Printing & Exports'],
      },
      {
        code: 'business',
        name: 'Enterprise Business',
        description: 'Complete multi-branch operations with unlimited catalogs and priority support.',
        price_monthly: 2499,
        price_yearly: 24990,
        max_branches: 20,
        max_users: 100,
        max_products: 50000,
        features: ['Up to 20 Branches', 'Inter-Warehouse Transfers', 'Custom Role Permissions', 'Priority Support & Audit Logs'],
      },
    ];

    for (const plan of plans) {
      await conn.query(
        `INSERT INTO subscription_plans (code, name, description, price_monthly, price_yearly, max_branches, max_users, max_products, features)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), price_monthly = VALUES(price_monthly), price_yearly = VALUES(price_yearly),
         max_branches = VALUES(max_branches), max_users = VALUES(max_users), max_products = VALUES(max_products), features = VALUES(features)`,
        [plan.code, plan.name, plan.description, plan.price_monthly, plan.price_yearly, plan.max_branches, plan.max_users, plan.max_products, JSON.stringify(plan.features)]
      );
    }

    // Check if demo owner already seeded
    const [existing] = await conn.query("SELECT id FROM users WHERE email = 'owner@nexoraretail.in' LIMIT 1");
    if (existing[0]) {
      console.log('Seed data already present, skipping demo tenant insert.');
      return;
    }

    const demoPassHash = await bcrypt.hash('Demo@1234', 10);

    // 2. Super Admin
    await conn.query(
      `INSERT INTO users (name, email, phone, password_hash, is_super_admin, status)
       VALUES ('Platform Admin', 'admin@stockpilot.in', '+91-9800000001', ?, TRUE, 'active')`,
      [demoPassHash]
    );

    // 3. Demo Business Owner + Staff Users
    const [ownerRes] = await conn.query(
      `INSERT INTO users (name, email, phone, password_hash, is_super_admin, status)
       VALUES ('Arjun Singh', 'owner@nexoraretail.in', '+91-9876543210', ?, FALSE, 'active')`,
      [demoPassHash]
    );
    const ownerId = ownerRes.insertId;

    const [managerRes] = await conn.query(
      `INSERT INTO users (name, email, phone, password_hash, status)
       VALUES ('Meera Kapoor', 'manager@nexoraretail.in', '+91-9876543211', ?, 'active')`,
      [demoPassHash]
    );
    const [cashierRes] = await conn.query(
      `INSERT INTO users (name, email, phone, password_hash, status)
       VALUES ('Rohan Verma', 'cashier@nexoraretail.in', '+91-9876543212', ?, 'active')`,
      [demoPassHash]
    );

    // 4. Provision Primary Business: Nexora Retail
    const { businessId, branchId, warehouseId } = await provisionNewBusiness(conn, {
      userId: ownerId,
      name: 'Nexora Retail & Mart',
      businessType: 'Grocery & General Retail',
      gstin: '27AABCN1234F1Z5',
      email: 'billing@nexoraretail.in',
      phone: '+91-9876543210',
      address: '42 MG Road, Indiranagar, Bengaluru 560038',
      currency: 'INR',
      defaultTaxRate: 18.0,
    });

    // Upgrade Nexora Retail to Pro Plan for full demo showcase
    const [proPlan] = await conn.query("SELECT id, price_monthly FROM subscription_plans WHERE code = 'pro' LIMIT 1");
    if (proPlan[0]) {
      await conn.query(
        `UPDATE subscriptions SET plan_id = ?, status = 'active' WHERE business_id = ?`,
        [proPlan[0].id, businessId]
      );
      const [subRow] = await conn.query('SELECT id FROM subscriptions WHERE business_id = ? LIMIT 1', [businessId]);
      if (subRow[0]) {
        await conn.query(
          `INSERT INTO subscription_invoices (business_id, subscription_id, invoice_number, amount, payment_method, status, paid_at)
           VALUES (?, ?, 'SUB-2026-0001', ?, 'upi', 'paid', NOW())`,
          [businessId, subRow[0].id, proPlan[0].price_monthly]
        );
      }
    }

    // Second branch + warehouse
    const [branch2Res] = await conn.query(
      `INSERT INTO branches (business_id, branch_name, code, phone, address, is_primary)
       VALUES (?, 'Koramangala Express', 'BLR-02', '+91-9876543299', '18 80 Feet Rd, Koramangala, Bengaluru', FALSE)`,
      [businessId]
    );
    const [wh2Res] = await conn.query(
      `INSERT INTO warehouses (business_id, branch_id, name, location, is_default)
       VALUES (?, ?, 'Koramangala Store Room', 'Koramangala Branch', FALSE)`,
      [businessId, branch2Res.insertId]
    );
    const wh2Id = wh2Res.insertId;

    // Assign Manager & Cashier roles
    const [roles] = await conn.query('SELECT id, role_name FROM roles WHERE business_id = ?', [businessId]);
    const roleMap = new Map(roles.map((r) => [r.role_name, r.id]));

    await conn.query(
      `INSERT INTO business_members (business_id, user_id, role_id, branch_id, status, invited_by)
       VALUES (?, ?, ?, ?, 'active', ?), (?, ?, ?, ?, 'active', ?)`,
      [
        businessId, managerRes.insertId, roleMap.get('Manager'), branchId, ownerId,
        businessId, cashierRes.insertId, roleMap.get('Cashier'), branchId, ownerId,
      ]
    );

    // Second demo business for Super Admin multi-tenant view
    const [secondOwnerRes] = await conn.query(
      `INSERT INTO users (name, email, phone, password_hash, status)
       VALUES ('Kavita Nair', 'kavita@medcarepharmacy.in', '+91-9811122233', ?, 'active')`,
      [demoPassHash]
    );
    await provisionNewBusiness(conn, {
      userId: secondOwnerRes.insertId,
      name: 'MedCare Pharmacy',
      businessType: 'Medical Store',
      gstin: '29AABCM5678K1Z2',
      email: 'contact@medcarepharmacy.in',
      phone: '+91-9811122233',
      address: '14 Church Street, Kochi',
    });

    // 5. Categories
    const categoryNames = ['Grocery & Staples', 'Electronics', 'Stationery', 'Apparel', 'Beverages'];
    const catIds = {};
    for (const cname of categoryNames) {
      const [cRes] = await conn.query(
        'INSERT INTO categories (business_id, name, description) VALUES (?, ?, ?)',
        [businessId, cname, `${cname} catalog items`]
      );
      catIds[cname] = cRes.insertId;
    }

    // 6. Products + Inventory + Opening Stock Ledger + Batches
    const demoProducts = [
      { name: 'Organic Basmati Rice 5kg', sku: 'GRO-101', barcode: '8901234500101', cat: 'Grocery & Staples', cost: 420, price: 549, tax: 5, unit: 'bag', min: 15, lead: 3, safety: 10, qty: 62, expiry: '2027-06-30', trackExpiry: true },
      { name: 'Cold Pressed Groundnut Oil 1L', sku: 'GRO-102', barcode: '8901234500102', cat: 'Grocery & Staples', cost: 210, price: 279, tax: 5, unit: 'bottle', min: 20, lead: 3, safety: 12, qty: 14, expiry: '2026-12-28', trackExpiry: true },
      { name: 'Wireless Ergonomic Mouse', sku: 'ELC-001', barcode: '8901234500201', cat: 'Electronics', cost: 780, price: 1299, tax: 18, unit: 'pcs', min: 15, lead: 4, safety: 8, qty: 84, expiry: null, trackExpiry: false },
      { name: 'USB-C Fast Charging Cable', sku: 'ELC-008', barcode: '8901234500208', cat: 'Electronics', cost: 210, price: 499, tax: 18, unit: 'pcs', min: 25, lead: 3, safety: 10, qty: 142, expiry: null, trackExpiry: false },
      { name: 'Premium Cotton T-Shirt', sku: 'APP-014', barcode: '8901234500314', cat: 'Apparel', cost: 410, price: 899, tax: 12, unit: 'pcs', min: 20, lead: 5, safety: 10, qty: 12, expiry: null, trackExpiry: false },
      { name: 'Executive Hardcover Notebook A5', sku: 'STA-033', barcode: '8901234500433', cat: 'Stationery', cost: 75, price: 149, tax: 12, unit: 'pcs', min: 25, lead: 2, safety: 15, qty: 0, expiry: null, trackExpiry: false },
      { name: 'Artisanal Green Tea 100g', sku: 'BEV-019', barcode: '8901234500519', cat: 'Beverages', cost: 165, price: 295, tax: 5, unit: 'tin', min: 15, lead: 3, safety: 8, qty: 9, expiry: '2027-01-10', trackExpiry: true },
    ];

    const prodIds = [];
    for (const p of demoProducts) {
      const [pRes] = await conn.query(
        `INSERT INTO products (business_id, category_id, name, sku, barcode, cost_price, selling_price, tax_rate, unit, minimum_stock, lead_time_days, safety_stock, track_expiry)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [businessId, catIds[p.cat], p.name, p.sku, p.barcode, p.cost, p.price, p.tax, p.unit, p.min, p.lead, p.safety, p.trackExpiry]
      );
      const productId = pRes.insertId;
      prodIds.push({ id: productId, ...p });

      await conn.query(
        'INSERT INTO inventory (business_id, warehouse_id, product_id, quantity) VALUES (?, ?, ?, ?)',
        [businessId, warehouseId, productId, p.qty]
      );
      await conn.query(
        'INSERT INTO inventory (business_id, warehouse_id, product_id, quantity) VALUES (?, ?, ?, ?)',
        [businessId, wh2Id, productId, Math.floor(p.qty * 0.25)]
      );

      if (p.qty > 0) {
        await conn.query(
          `INSERT INTO inventory_transactions (business_id, product_id, warehouse_id, transaction_type, quantity_change, balance_after, reference_type, notes, created_by)
           VALUES (?, ?, ?, 'opening_stock', ?, ?, 'seed', 'Initial opening stock', ?)`,
          [businessId, productId, warehouseId, p.qty, p.qty, ownerId]
        );
      }

      if (p.trackExpiry && p.expiry) {
        await conn.query(
          `INSERT INTO stock_batches (business_id, product_id, warehouse_id, batch_number, expiry_date, quantity, cost_price)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [businessId, productId, warehouseId, `BCH-${p.sku}`, p.expiry, p.qty, p.cost]
        );
      }
    }

    // Add variants to Cotton T-Shirt
    const shirt = prodIds.find((p) => p.sku === 'APP-014');
    if (shirt) {
      await conn.query(
        `INSERT INTO product_variants (business_id, product_id, variant_name, variant_value, sku_suffix, additional_price)
         VALUES (?, ?, 'Size', 'M / Forest Green', 'M-GRN', 0), (?, ?, 'Size', 'L / Ivory', 'L-IVR', 50)`,
        [businessId, shirt.id, businessId, shirt.id]
      );
    }

    // 7. Suppliers & Customers
    const [sup1] = await conn.query(
      `INSERT INTO suppliers (business_id, name, contact_person, email, phone, gstin, address, outstanding_balance)
       VALUES (?, 'Apex FMCG & Wholesale', 'Vikram Mehta', 'orders@apexwholesale.in', '+91-9820011223', '27AABCA9988L1Z1', 'APMC Market Yard, Navi Mumbai', 18500.00)`,
      [businessId]
    );
    const [sup2] = await conn.query(
      `INSERT INTO suppliers (business_id, name, contact_person, email, phone, gstin, address, outstanding_balance)
       VALUES (?, 'TechLink Distributors', 'Neha Joshi', 'supply@techlink.in', '+91-9820099887', '29AABCT4422M1Z8', 'SP Road, Bengaluru', 0.00)`,
      [businessId]
    );

    const [cust1] = await conn.query(
      `INSERT INTO customers (business_id, name, email, phone, address, outstanding_balance)
       VALUES (?, 'Arjun Sharma', 'arjun.sharma@example.com', '+91-9900112233', 'Indiranagar 100ft Rd, Bengaluru', 0.00)`,
      [businessId]
    );
    const [cust2] = await conn.query(
      `INSERT INTO customers (business_id, name, email, phone, address, outstanding_balance)
       VALUES (?, 'Priya Das', 'priya.das@example.com', '+91-9900445566', 'HSR Layout Sector 2, Bengaluru', 2450.00)`,
      [businessId]
    );

    // 8. Demo Purchase Order
    const [po1] = await conn.query(
      `INSERT INTO purchase_orders (business_id, supplier_id, warehouse_id, order_number, status, order_date, expected_date, subtotal, tax_amount, total_amount, notes, created_by)
       VALUES (?, ?, ?, 'PO-2026-0101', 'ordered', CURDATE(), DATE_ADD(CURDATE(), INTERVAL 3 DAY), 12600.00, 630.00, 13230.00, 'Weekly restock order', ?)`,
      [businessId, sup1.insertId, warehouseId, ownerId]
    );
    await conn.query(
      `INSERT INTO purchase_order_items (purchase_order_id, product_id, quantity, received_quantity, unit_cost, line_total)
       VALUES (?, ?, 30, 0, 420.00, 12600.00)`,
      [po1.insertId, prodIds[0].id]
    );

    // 9. Demo Sales across recent dates for rich chart analytics
    const saleEntries = [
      { inv: 'INV-2026-1001', cust: cust1.insertId, prod: prodIds[2], qty: 4, daysAgo: 25, method: 'upi', status: 'paid' },
      { inv: 'INV-2026-1002', cust: cust2.insertId, prod: prodIds[0], qty: 6, daysAgo: 18, method: 'card', status: 'paid' },
      { inv: 'INV-2026-1003', cust: cust1.insertId, prod: prodIds[3], qty: 10, daysAgo: 10, method: 'cash', status: 'paid' },
      { inv: 'INV-2026-1004', cust: cust2.insertId, prod: prodIds[4], qty: 5, daysAgo: 3, method: 'credit', status: 'pending' },
      { inv: 'INV-2026-1005', cust: cust1.insertId, prod: prodIds[1], qty: 8, daysAgo: 0, method: 'upi', status: 'paid' },
    ];

    for (const s of saleEntries) {
      const subtotal = Number((s.prod.price * s.qty).toFixed(2));
      const tax = Number(((subtotal * s.prod.tax) / 100).toFixed(2));
      const total = Number((subtotal + tax).toFixed(2));
      const paid = s.status === 'paid' ? total : 0;

      const [saleRes] = await conn.query(
        `INSERT INTO sales (business_id, branch_id, warehouse_id, customer_id, invoice_number, subtotal, tax_amount, discount_amount, total_amount, paid_amount, payment_status, status, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'completed', ?, DATE_SUB(NOW(), INTERVAL ? DAY))`,
        [businessId, branchId, warehouseId, s.cust, s.inv, subtotal, tax, total, paid, s.status, cashierRes.insertId, s.daysAgo]
      );

      await conn.query(
        `INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, cost_price, tax_rate, discount_amount, total_price)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
        [saleRes.insertId, s.prod.id, s.qty, s.prod.price, s.prod.cost, s.prod.tax, total]
      );

      if (paid > 0) {
        await conn.query(
          `INSERT INTO sale_payments (business_id, sale_id, payment_method, amount, status, created_by)
           VALUES (?, ?, ?, ?, 'paid', ?)`,
          [businessId, saleRes.insertId, s.method, paid, cashierRes.insertId]
        );
      }
    }

    // 10. Notifications & Support Ticket
    await conn.query(
      `INSERT INTO notifications (business_id, type, title, message, entity_type, entity_id)
       VALUES
       (?, 'out_of_stock', 'Out of stock: Executive Hardcover Notebook A5', 'Available stock dropped to 0 pcs. Reorder immediately.', 'product', ?),
       (?, 'low_stock', 'Low stock alert: Cold Pressed Groundnut Oil 1L', 'Only 14 bottles remaining (minimum threshold: 20).', 'product', ?),
       (?, 'expiry', 'Expiry approaching: Cold Pressed Groundnut Oil 1L', 'Batch BCH-GRO-102 expires on 2026-12-28.', 'product', ?)`,
      [businessId, prodIds[5].id, businessId, prodIds[1].id, businessId, prodIds[1].id]
    );

    await conn.query(
      `INSERT INTO support_tickets (business_id, user_id, subject, description, priority, status)
       VALUES (?, ?, 'Need thermal barcode printer template size 50x25mm', 'Requesting confirmation on 50x25mm barcode label margin support.', 'medium', 'open')`,
      [businessId, ownerId]
    );

    console.log('Seed completed successfully! Demo Owner: owner@nexoraretail.in / Demo@1234');
  });

  if (require.main === module) {
    await pool.end();
  }
}

if (require.main === module) {
  seed().catch((err) => {
    console.error('Seed failed:', err.message);
    process.exit(1);
  });
}

module.exports = seed;

