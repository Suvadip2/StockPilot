const express = require('express');
const { authenticate, requireBusinessContext } = require('../../middleware/authenticate');
const { requirePermission } = require('../../middleware/authorize');
const controller = require('./report.controller');

const router = express.Router();
router.use(authenticate, requireBusinessContext);
router.use(requirePermission('reports.view'));

router.get('/inventory', controller.inventory);
router.get('/profit-loss', controller.profitLoss);
router.get('/top-products', controller.topProducts);
router.get('/stock-movement', controller.stockMovement);
router.get('/suppliers', controller.suppliers);
router.get('/:type/export', controller.exportCsv);

module.exports = router;

