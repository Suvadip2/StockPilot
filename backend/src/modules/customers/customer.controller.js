const asyncHandler = require('../../utils/asyncHandler');
const customerService = require('./customer.service');

const list = asyncHandler(async (req, res) => {
  const result = await customerService.listCustomers(req.business.id, req.query);
  res.json(result);
});

const history = asyncHandler(async (req, res) => {
  const result = await customerService.getCustomerHistory(req.business.id, Number(req.params.id));
  res.json(result);
});

const create = asyncHandler(async (req, res) => {
  const customer = await customerService.createCustomer(req.business.id, req.body);
  res.status(201).json({ customer });
});

const update = asyncHandler(async (req, res) => {
  const customer = await customerService.updateCustomer(req.business.id, Number(req.params.id), req.body);
  res.json({ customer });
});

module.exports = { list, history, create, update };

