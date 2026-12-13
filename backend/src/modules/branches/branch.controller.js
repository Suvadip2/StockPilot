const asyncHandler = require('../../utils/asyncHandler');
const branchService = require('./branch.service');

const listBranches = asyncHandler(async (req, res) => {
  const items = await branchService.listBranches(req.business.id);
  res.json({ items });
});

const createBranch = asyncHandler(async (req, res) => {
  const branch = await branchService.createBranch(req.business.id, req.body);
  res.status(201).json({ branch });
});

const updateBranch = asyncHandler(async (req, res) => {
  const branch = await branchService.updateBranch(req.business.id, Number(req.params.id), req.body);
  res.json({ branch });
});

const listWarehouses = asyncHandler(async (req, res) => {
  const items = await branchService.listWarehouses(req.business.id);
  res.json({ items });
});

const createWarehouse = asyncHandler(async (req, res) => {
  const warehouse = await branchService.createWarehouse(req.business.id, req.body);
  res.status(201).json({ warehouse });
});

const updateWarehouse = asyncHandler(async (req, res) => {
  const warehouse = await branchService.updateWarehouse(req.business.id, Number(req.params.id), req.body);
  res.json({ warehouse });
});

module.exports = {
  listBranches,
  createBranch,
  updateBranch,
  listWarehouses,
  createWarehouse,
  updateWarehouse,
};

