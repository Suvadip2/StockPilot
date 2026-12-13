const express = require('express');
const validate = require('../../middleware/validate');
const { authenticate, requireBusinessContext } = require('../../middleware/authenticate');
const { requirePermission } = require('../../middleware/authorize');
const controller = require('./inventory.controller');
const { adjustStockSchema, transferStockSchema } = require('./inventory.validation');

const router = express.Router();
router.use(authenticate, requireBusinessContext);

router.get('/', requirePermission('inventory.read'), controller.list);
router.get('/low-stock', requirePermission('inventory.read'), controller.lowStock);
router.get('/transactions', requirePermission('inventory.read'), controller.transactions);
router.get('/valuation', requirePermission('inventory.read'), controller.valuation);
router.get('/expiring', requirePermission('inventory.read'), controller.expiring);
router.get('/reorder-suggestions', requirePermission('inventory.read'), controller.reorderSuggestions);
router.post('/adjustments', requirePermission('inventory.write'), validate({ body: adjustStockSchema }), controller.adjust);
router.post('/transfers', requirePermission('inventory.write'), validate({ body: transferStockSchema }), controller.transfer);

module.exports = router;

