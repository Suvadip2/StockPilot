const asyncHandler = require('../../utils/asyncHandler');
const businessService = require('./business.service');

const list = asyncHandler(async (req, res) => {
  const items = await businessService.listUserBusinesses(req.user.id);
  res.json({ items });
});

const create = asyncHandler(async (req, res) => {
  const business = await businessService.createBusiness(req.user.id, req.body, req.ip);
  res.status(201).json({ business });
});

const getById = asyncHandler(async (req, res) => {
  const business = await businessService.getBusinessById(req.user.id, Number(req.params.id));
  res.json({ business });
});

const update = asyncHandler(async (req, res) => {
  const business = await businessService.updateBusiness(req.user.id, Number(req.params.id), req.body, req.ip);
  res.json({ business });
});

module.exports = { list, create, getById, update };

