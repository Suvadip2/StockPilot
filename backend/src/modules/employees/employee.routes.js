const express = require('express');
const validate = require('../../middleware/validate');
const { authenticate, requireBusinessContext } = require('../../middleware/authenticate');
const { requirePermission } = require('../../middleware/authorize');
const controller = require('./employee.controller');
const {
  inviteEmployeeSchema,
  updateEmployeeSchema,
  createRoleSchema,
  updateRolePermissionsSchema,
} = require('./employee.validation');

const employeeRouter = express.Router();
employeeRouter.use(authenticate, requireBusinessContext, requirePermission('employees.manage'));
employeeRouter.get('/', controller.listEmployees);
employeeRouter.post('/', validate({ body: inviteEmployeeSchema }), controller.inviteEmployee);
employeeRouter.put('/:id', validate({ body: updateEmployeeSchema }), controller.updateEmployee);

const roleRouter = express.Router();
roleRouter.use(authenticate, requireBusinessContext, requirePermission('employees.manage'));
roleRouter.get('/', controller.listRoles);
roleRouter.post('/', validate({ body: createRoleSchema }), controller.createRole);
roleRouter.put('/:id/permissions', validate({ body: updateRolePermissionsSchema }), controller.updateRolePermissions);

const permissionRouter = express.Router();
permissionRouter.use(authenticate);
permissionRouter.get('/', controller.listPermissions);

const activityLogRouter = express.Router();
activityLogRouter.use(authenticate, requireBusinessContext, requirePermission('employees.manage'));
activityLogRouter.get('/', controller.listActivityLogs);

module.exports = { employeeRouter, roleRouter, permissionRouter, activityLogRouter };

