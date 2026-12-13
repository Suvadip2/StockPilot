const express = require('express');
const validate = require('../../middleware/validate');
const { authenticate, requireBusinessContext } = require('../../middleware/authenticate');
const { requirePermission } = require('../../middleware/authorize');
const controller = require('./branch.controller');
const { branchSchema, warehouseSchema } = require('./branch.validation');

const branchRouter = express.Router();
branchRouter.use(authenticate, requireBusinessContext);
branchRouter.get('/', controller.listBranches);
branchRouter.post('/', requirePermission('branches.manage'), validate({ body: branchSchema }), controller.createBranch);
branchRouter.put('/:id', requirePermission('branches.manage'), validate({ body: branchSchema }), controller.updateBranch);

const warehouseRouter = express.Router();
warehouseRouter.use(authenticate, requireBusinessContext);
warehouseRouter.get('/', controller.listWarehouses);
warehouseRouter.post('/', requirePermission('branches.manage'), validate({ body: warehouseSchema }), controller.createWarehouse);
warehouseRouter.put('/:id', requirePermission('branches.manage'), validate({ body: warehouseSchema }), controller.updateWarehouse);

module.exports = { branchRouter, warehouseRouter };

