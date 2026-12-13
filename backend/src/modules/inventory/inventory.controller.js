const asyncHandler = require('../../utils/asyncHandler');
const inventoryService = require('./inventory.service');

const list = asyncHandler(async (req, res) => {
  const result = await inventoryService.listInventory(req.business.id, req.query);
  res.json(result);
});

const lowStock = asyncHandler(async (req, res) => {
  const items = await inventoryService.getLowStock(req.business.id);
  res.json({ items });
});

const transactions = asyncHandler(async (req, res) => {
  const result = await inventoryService.listTransactions(req.business.id, req.query);
  res.json(result);
});

const adjust = asyncHandler(async (req, res) => {
  const result = await inventoryService.adjustStock(req.business.id, req.user.id, req.body, req.ip);
  res.status(201).json(result);
});

const transfer = asyncHandler(async (req, res) => {
  const result = await inventoryService.transferStock(req.business.id, req.user.id, req.body, req.ip);
  res.status(201).json(result);
});

const valuation = asyncHandler(async (req, res) => {
  const result = await inventoryService.getValuation(req.business.id);
  res.json(result);
});

const expiring = asyncHandler(async (req, res) => {
  const items = await inventoryService.getExpiringBatches(req.business.id, req.query.days);
  res.json({ items });
});

const reorderSuggestions = asyncHandler(async (req, res) => {
  const items = await inventoryService.getReorderSuggestions(req.business.id);
  res.json({ items });
});

module.exports = {
  list,
  lowStock,
  transactions,
  adjust,
  transfer,
  valuation,
  expiring,
  reorderSuggestions,
};

