const asyncHandler = require('../../utils/asyncHandler');
const adminService = require('./admin.service');

const analytics = asyncHandler(async (_req, res) => {
  const data = await adminService.getPlatformAnalytics();
  res.json(data);
});

const listBusinesses = asyncHandler(async (_req, res) => {
  const items = await adminService.listBusinesses();
  res.json({ items });
});

const updateBusinessStatus = asyncHandler(async (req, res) => {
  const business = await adminService.updateBusinessStatus(Number(req.params.id), req.body.status);
  res.json({ business });
});

const listPlans = asyncHandler(async (_req, res) => {
  const items = await adminService.listPlans();
  res.json({ items });
});

const updatePlan = asyncHandler(async (req, res) => {
  const plan = await adminService.updatePlan(Number(req.params.id), req.body);
  res.json({ plan });
});

const listTickets = asyncHandler(async (_req, res) => {
  const items = await adminService.listAllTickets();
  res.json({ items });
});

const updateTicket = asyncHandler(async (req, res) => {
  const ticket = await adminService.updateTicket(Number(req.params.id), req.body);
  res.json({ ticket });
});

module.exports = {
  analytics,
  listBusinesses,
  updateBusinessStatus,
  listPlans,
  updatePlan,
  listTickets,
  updateTicket,
};

