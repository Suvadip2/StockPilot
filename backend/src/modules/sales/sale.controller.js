const asyncHandler = require('../../utils/asyncHandler');
const saleService = require('./sale.service');

const list = asyncHandler(async (req, res) => {
  const result = await saleService.listSales(req.business.id, req.query);
  res.json(result);
});

const getById = asyncHandler(async (req, res) => {
  const sale = await saleService.getSaleById(req.business.id, Number(req.params.id));
  res.json({ sale });
});

const create = asyncHandler(async (req, res) => {
  const sale = await saleService.createSale(req.business.id, req.user.id, req.business, req.body, req.ip);
  res.status(201).json({ sale });
});

const recordPayment = asyncHandler(async (req, res) => {
  const sale = await saleService.recordPayment(req.business.id, req.user.id, Number(req.params.id), req.body);
  res.status(201).json({ sale });
});

const returnSale = asyncHandler(async (req, res) => {
  const result = await saleService.returnSale(req.business.id, req.user.id, Number(req.params.id), req.body, req.ip);
  res.status(201).json(result);
});

const invoice = asyncHandler(async (req, res) => {
  const result = await saleService.getInvoice(req.business.id, Number(req.params.id));
  res.json(result);
});

module.exports = { list, getById, create, recordPayment, returnSale, invoice };

