const express = require('express');
const validate = require('../../middleware/validate');
const { authenticate, requireBusinessContext } = require('../../middleware/authenticate');
const { requirePermission } = require('../../middleware/authorize');
const { imageUpload } = require('../../middleware/upload');
const controller = require('./product.controller');
const { createProductSchema, updateProductSchema } = require('./product.validation');

const router = express.Router();
router.use(authenticate, requireBusinessContext);

router.get('/', requirePermission('products.read'), controller.list);
router.get('/search', requirePermission('products.read'), controller.search);
router.get('/barcode/:code', requirePermission('products.read'), controller.byBarcode);
router.get('/:id', requirePermission('products.read'), controller.getById);
router.post('/', requirePermission('products.write'), validate({ body: createProductSchema }), controller.create);
router.put('/:id', requirePermission('products.write'), validate({ body: updateProductSchema }), controller.update);
router.delete('/:id', requirePermission('products.write'), controller.archive);
router.post('/:id/image', requirePermission('products.write'), imageUpload.single('image'), controller.uploadImage);

module.exports = router;

