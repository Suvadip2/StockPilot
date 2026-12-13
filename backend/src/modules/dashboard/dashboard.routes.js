const express = require('express');
const { authenticate, requireBusinessContext } = require('../../middleware/authenticate');
const { requirePermission } = require('../../middleware/authorize');
const controller = require('./dashboard.controller');

const router = express.Router();
router.use(authenticate, requireBusinessContext);

router.get('/overview', requirePermission('dashboard.view'), controller.overview);
router.get('/sales', requirePermission('dashboard.view'), controller.salesAnalytics);
router.get('/purchases', requirePermission('dashboard.view'), controller.purchaseAnalytics);

module.exports = router;

