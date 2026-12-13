const express = require('express');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/authenticate');
const controller = require('./business.controller');
const { createBusinessSchema, updateBusinessSchema } = require('./business.validation');

const router = express.Router();

router.use(authenticate);
router.get('/', controller.list);
router.post('/', validate({ body: createBusinessSchema }), controller.create);
router.get('/:id', controller.getById);
router.put('/:id', validate({ body: updateBusinessSchema }), controller.update);

module.exports = router;

