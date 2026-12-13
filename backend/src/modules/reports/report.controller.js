const asyncHandler = require('../../utils/asyncHandler');
const reportService = require('./report.service');
const { ValidationError } = require('../../utils/AppError');

const inventory = asyncHandler(async (req, res) => {
  const data = await reportService.getInventoryReport(req.business.id);
  res.json(data);
});

const profitLoss = asyncHandler(async (req, res) => {
  const data = await reportService.getProfitLossReport(req.business.id, req.query);
  res.json(data);
});

const topProducts = asyncHandler(async (req, res) => {
  const data = await reportService.getTopProductsReport(req.business.id);
  res.json(data);
});

const stockMovement = asyncHandler(async (req, res) => {
  const data = await reportService.getStockMovementReport(req.business.id);
  res.json(data);
});

const suppliers = asyncHandler(async (req, res) => {
  const data = await reportService.getSupplierPerformanceReport(req.business.id);
  res.json(data);
});

const exportCsv = asyncHandler(async (req, res) => {
  const type = req.params.type;
  let rows = [];
  if (type === 'inventory') rows = (await reportService.getInventoryReport(req.business.id)).items;
  else if (type === 'top-products') rows = (await reportService.getTopProductsReport(req.business.id)).items;
  else if (type === 'stock-movement') rows = (await reportService.getStockMovementReport(req.business.id)).items;
  else if (type === 'suppliers') rows = (await reportService.getSupplierPerformanceReport(req.business.id)).items;
  else throw new ValidationError('Unsupported export report type');

  const csv = reportService.toCsv(rows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="stockpilot-${type}-report.csv"`);
  res.send(csv);
});

module.exports = { inventory, profitLoss, topProducts, stockMovement, suppliers, exportCsv };

