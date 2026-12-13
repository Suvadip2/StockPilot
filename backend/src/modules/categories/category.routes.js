const express = require('express');
const validate = require('../../middleware/validate');
const { authenticate, requireBusinessContext } = require('../../middleware/authenticate');
const { requirePermission } = require('../../middleware/authorize');
const controller = require('./category.controller');
const { categorySchema } = require('./category.validation');

const router = express.Router();
router.use(authenticate, requireBusinessContext);

router.get('/', requirePermission('products.read'), controller.list);
router.post('/', requirePermission('products.write'), validate({ body: categorySchema }), controller.create);
router.put('/:id', requirePermission('products.write'), validate({ body: categorySchema }), controller.update);
router.delete('/:id', requirePermission('products.write'), controller.remove);

module.exports = router;

