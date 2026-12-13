const express = require('express');
const validate = require('../../middleware/validate');
const { authenticate, requireBusinessContext } = require('../../middleware/authenticate');
const { requirePermission } = require('../../middleware/authorize');
const controller = require('./customer.controller');
const { customerSchema } = require('./customer.validation');

const router = express.Router();
router.use(authenticate, requireBusinessContext);

router.get('/', requirePermission('customers.read'), controller.list);
router.get('/:id/history', requirePermission('customers.read'), controller.history);
router.post('/', requirePermission('customers.write'), validate({ body: customerSchema }), controller.create);
router.put('/:id', requirePermission('customers.write'), validate({ body: customerSchema }), controller.update);

module.exports = router;

