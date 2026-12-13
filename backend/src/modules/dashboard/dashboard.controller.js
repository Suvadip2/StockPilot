const asyncHandler = require('../../utils/asyncHandler');
const dashboardService = require('./dashboard.service');

const overview = asyncHandler(async (req, res) => {
  const data = await dashboardService.getOverview(req.business.id);
  res.json(data);
});

const salesAnalytics = asyncHandler(async (req, res) => {
  const data = await dashboardService.getSalesAnalytics(req.business.id, req.query.days);
  res.json(data);
});

const purchaseAnalytics = asyncHandler(async (req, res) => {
  const data = await dashboardService.getPurchaseAnalytics(req.business.id, req.query.days);
  res.json(data);
});

module.exports = { overview, salesAnalytics, purchaseAnalytics };

