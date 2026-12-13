const express = require('express');
const validate = require('../../middleware/validate');
const { authenticate, requireBusinessContext } = require('../../middleware/authenticate');
const { requirePermission } = require('../../middleware/authorize');
const controller = require('./subscription.controller');
const { upgradeSubscriptionSchema, createTicketSchema } = require('./subscription.validation');

const subscriptionRouter = express.Router();
subscriptionRouter.get('/plans', controller.plans);
subscriptionRouter.use(authenticate, requireBusinessContext);
subscriptionRouter.get('/', controller.current);
subscriptionRouter.post('/upgrade', requirePermission('subscriptions.manage'), validate({ body: upgradeSubscriptionSchema }), controller.upgrade);

const supportRouter = express.Router();
supportRouter.use(authenticate, requireBusinessContext);
supportRouter.get('/tickets', controller.listTickets);
supportRouter.post('/tickets', validate({ body: createTicketSchema }), controller.createTicket);

module.exports = { subscriptionRouter, supportRouter };

