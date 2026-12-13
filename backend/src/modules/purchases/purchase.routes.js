const express = require('express');
const validate = require('../../middleware/validate');
const { authenticate, requireBusinessContext } = require('../../middleware/authenticate');
const { requirePermission } = require('../../middleware/authorize');
const controller = require('./purchase.controller');
const {
  createPurchaseSchema,
  updatePurchaseSchema,
  receiveGoodsSchema,
  returnPurchaseSchema,
} = require('./purchase.validation');

const router = express.Router();
router.use(authenticate, requireBusinessContext);

router.get('/', requirePermission('purchases.read'), controller.list);
router.get('/:id', requirePermission('purchases.read'), controller.getById);
router.post('/', requirePermission('purchases.write'), validate({ body: createPurchaseSchema }), controller.create);
router.put('/:id', requirePermission('purchases.write'), validate({ body: updatePurchaseSchema }), controller.update);
router.post('/:id/receive', requirePermission('purchases.write'), validate({ body: receiveGoodsSchema }), controller.receive);
router.post('/:id/return', requirePermission('purchases.write'), validate({ body: returnPurchaseSchema }), controller.returnGoods);

module.exports = router;

