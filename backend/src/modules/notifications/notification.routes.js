const express = require('express');
const { authenticate, requireBusinessContext } = require('../../middleware/authenticate');
const controller = require('./notification.controller');

const router = express.Router();
router.use(authenticate, requireBusinessContext);

router.get('/', controller.list);
router.patch('/read-all', controller.markAllRead);
router.patch('/:id/read', controller.markRead);

module.exports = router;

