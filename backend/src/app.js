const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const env = require('./config/environment');
const pool = require('./config/database');
const { createRateLimiter } = require('./middleware/rateLimiter');
const { uploadDir } = require('./middleware/upload');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./modules/auth/auth.routes');
const businessRoutes = require('./modules/businesses/business.routes');
const { branchRouter, warehouseRouter } = require('./modules/branches/branch.routes');
const categoryRoutes = require('./modules/categories/category.routes');
const productRoutes = require('./modules/products/product.routes');
const inventoryRoutes = require('./modules/inventory/inventory.routes');
const supplierRoutes = require('./modules/suppliers/supplier.routes');
const purchaseRoutes = require('./modules/purchases/purchase.routes');
const customerRoutes = require('./modules/customers/customer.routes');
const saleRoutes = require('./modules/sales/sale.routes');
const dashboardRoutes = require('./modules/dashboard/dashboard.routes');
const reportRoutes = require('./modules/reports/report.routes');
const {
  employeeRouter,
  roleRouter,
  permissionRouter,
  activityLogRouter,
} = require('./modules/employees/employee.routes');
const notificationRoutes = require('./modules/notifications/notification.routes');
const { subscriptionRouter, supportRouter } = require('./modules/subscriptions/subscription.routes');
const adminRoutes = require('./modules/admin/admin.routes');

const app = express();

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({ origin: env.frontendUrl, credentials: true }));
app.use(express.json({ limit: '4mb' }));
app.use(express.urlencoded({ extended: true }));

if (env.nodeEnv !== 'test') {
  app.use(morgan('dev'));
}

app.use('/uploads', express.static(uploadDir));
app.use('/api', createRateLimiter({ windowMs: 60_000, max: 300 }));

app.get('/api/health', async (_req, res) => {
  let dbStatus = 'disconnected';
  try {
    await pool.query('SELECT 1');
    dbStatus = 'connected';
  } catch {
    dbStatus = 'disconnected';
  }
  res.json({
    status: 'ok',
    service: 'StockPilot API',
    version: '1.0.0',
    database: dbStatus,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/businesses', businessRoutes);
app.use('/api/branches', branchRouter);
app.use('/api/warehouses', warehouseRouter);
app.use('/api/categories', categoryRoutes);
app.use('/api/products', productRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/suppliers', supplierRoutes);
app.use('/api/purchases', purchaseRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/sales', saleRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/employees', employeeRouter);
app.use('/api/roles', roleRouter);
app.use('/api/permissions', permissionRouter);
app.use('/api/activity-logs', activityLogRouter);
app.use('/api/notifications', notificationRoutes);
app.use('/api/subscriptions', subscriptionRouter);
app.use('/api/support', supportRouter);
app.use('/api/platform', adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
