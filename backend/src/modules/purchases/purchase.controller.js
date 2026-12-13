const asyncHandler = require('../../utils/asyncHandler');
const purchaseService = require('./purchase.service');

const list = asyncHandler(async (req, res) => {
  const result = await purchaseService.listPurchases(req.business.id, req.query);
  res.json(result);
});

const getById = asyncHandler(async (req, res) => {
  const purchase = await purchaseService.getPurchaseById(req.business.id, Number(req.params.id));
  res.json({ purchase });
});

const create = asyncHandler(async (req, res) => {
  const purchase = await purchaseService.createPurchase(req.business.id, req.user.id, req.body, req.ip);
  res.status(201).json({ purchase });
});

const update = asyncHandler(async (req, res) => {
  const purchase = await purchaseService.updatePurchase(req.business.id, req.user.id, Number(req.params.id), req.body);
  res.json({ purchase });
});

const receive = asyncHandler(async (req, res) => {
  const result = await purchaseService.receiveGoods(req.business.id, req.user.id, Number(req.params.id), req.body, req.ip);
  res.status(201).json(result);
});

const returnGoods = asyncHandler(async (req, res) => {
  const result = await purchaseService.returnPurchase(req.business.id, req.user.id, Number(req.params.id), req.body, req.ip);
  res.status(201).json(result);
});

module.exports = { list, getById, create, update, receive, returnGoods };

