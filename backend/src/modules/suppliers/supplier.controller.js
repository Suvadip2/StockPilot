const asyncHandler = require('../../utils/asyncHandler');
const supplierService = require('./supplier.service');

const list = asyncHandler(async (req, res) => {
  const result = await supplierService.listSuppliers(req.business.id, req.query);
  res.json(result);
});

const history = asyncHandler(async (req, res) => {
  const result = await supplierService.getSupplierHistory(req.business.id, Number(req.params.id));
  res.json(result);
});

const create = asyncHandler(async (req, res) => {
  const supplier = await supplierService.createSupplier(req.business.id, req.body);
  res.status(201).json({ supplier });
});

const update = asyncHandler(async (req, res) => {
  const supplier = await supplierService.updateSupplier(req.business.id, Number(req.params.id), req.body);
  res.json({ supplier });
});

module.exports = { list, history, create, update };

