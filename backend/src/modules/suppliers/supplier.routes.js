const express = require('express');
const validate = require('../../middleware/validate');
const { authenticate, requireBusinessContext } = require('../../middleware/authenticate');
const { requirePermission } = require('../../middleware/authorize');
const controller = require('./supplier.controller');
const { supplierSchema } = require('./supplier.validation');

const router = express.Router();
router.use(authenticate, requireBusinessContext);

router.get('/', requirePermission('suppliers.read'), controller.list);
router.get('/:id/history', requirePermission('suppliers.read'), controller.history);
router.post('/', requirePermission('suppliers.write'), validate({ body: supplierSchema }), controller.create);
router.put('/:id', requirePermission('suppliers.write'), validate({ body: supplierSchema }), controller.update);

module.exports = router;

