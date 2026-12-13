const express = require('express');
const validate = require('../../middleware/validate');
const { authenticate } = require('../../middleware/authenticate');
const { requireSuperAdmin } = require('../../middleware/authorize');
const controller = require('./admin.controller');
const { updateBusinessStatusSchema, upsertPlanSchema, updateTicketSchema } = require('./admin.validation');

const router = express.Router();
router.use(authenticate, requireSuperAdmin());

router.get('/analytics', controller.analytics);
router.get('/businesses', controller.listBusinesses);
router.patch('/businesses/:id/status', validate({ body: updateBusinessStatusSchema }), controller.updateBusinessStatus);
router.get('/plans', controller.listPlans);
router.put('/plans/:id', validate({ body: upsertPlanSchema }), controller.updatePlan);
router.get('/tickets', controller.listTickets);
router.patch('/tickets/:id', validate({ body: updateTicketSchema }), controller.updateTicket);

module.exports = router;

