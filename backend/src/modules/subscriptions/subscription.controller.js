const asyncHandler = require('../../utils/asyncHandler');
const subService = require('./subscription.service');

const plans = asyncHandler(async (_req, res) => {
  const items = await subService.listPlans();
  res.json({ items });
});

const current = asyncHandler(async (req, res) => {
  const result = await subService.getCurrentSubscription(req.business.id);
  res.json(result);
});

const upgrade = asyncHandler(async (req, res) => {
  const result = await subService.upgradeSubscription(req.business.id, req.user.id, req.body, req.ip);
  res.status(201).json(result);
});

const listTickets = asyncHandler(async (req, res) => {
  const items = await subService.listTickets(req.business.id);
  res.json({ items });
});

const createTicket = asyncHandler(async (req, res) => {
  const ticket = await subService.createTicket(req.business.id, req.user.id, req.body);
  res.status(201).json({ ticket });
});

module.exports = { plans, current, upgrade, listTickets, createTicket };

