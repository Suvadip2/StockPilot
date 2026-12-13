const express = require('express');
const validate = require('../../middleware/validate');
const { authenticate, requireBusinessContext } = require('../../middleware/authenticate');
const { requirePermission } = require('../../middleware/authorize');
const controller = require('./sale.controller');
const { createSaleSchema, recordPaymentSchema, returnSaleSchema } = require('./sale.validation');

const router = express.Router();
router.use(authenticate, requireBusinessContext);

router.get('/', requirePermission('sales.read'), controller.list);
router.get('/:id', requirePermission('sales.read'), controller.getById);
router.get('/:id/invoice', requirePermission('sales.read'), controller.invoice);
router.post('/', requirePermission('sales.write'), validate({ body: createSaleSchema }), controller.create);
router.post('/:id/payment', requirePermission('sales.write'), validate({ body: recordPaymentSchema }), controller.recordPayment);
router.post('/:id/return', requirePermission('sales.write'), validate({ body: returnSaleSchema }), controller.returnSale);

module.exports = router;

