const asyncHandler = require('../../utils/asyncHandler');
const notificationService = require('./notification.service');

const list = asyncHandler(async (req, res) => {
  const result = await notificationService.listNotifications(req.business.id, req.user.id);
  res.json(result);
});

const markRead = asyncHandler(async (req, res) => {
  const result = await notificationService.markRead(req.business.id, Number(req.params.id));
  res.json(result);
});

const markAllRead = asyncHandler(async (req, res) => {
  const result = await notificationService.markAllRead(req.business.id, req.user.id);
  res.json(result);
});

module.exports = { list, markRead, markAllRead };

