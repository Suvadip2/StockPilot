const asyncHandler = require('../../utils/asyncHandler');
const employeeService = require('./employee.service');

const listEmployees = asyncHandler(async (req, res) => {
  const items = await employeeService.listEmployees(req.business.id);
  res.json({ items });
});

const inviteEmployee = asyncHandler(async (req, res) => {
  const employee = await employeeService.inviteEmployee(req.business.id, req.user.id, req.body, req.ip);
  res.status(201).json({ employee });
});

const updateEmployee = asyncHandler(async (req, res) => {
  const employee = await employeeService.updateEmployee(req.business.id, req.user.id, Number(req.params.id), req.body, req.ip);
  res.json({ employee });
});

const listRoles = asyncHandler(async (req, res) => {
  const items = await employeeService.listRoles(req.business.id);
  res.json({ items });
});

const createRole = asyncHandler(async (req, res) => {
  const role = await employeeService.createRole(req.business.id, req.body);
  res.status(201).json({ role });
});

const updateRolePermissions = asyncHandler(async (req, res) => {
  const role = await employeeService.updateRolePermissions(req.business.id, Number(req.params.id), req.body.permission_keys);
  res.json({ role });
});

const listPermissions = asyncHandler(async (_req, res) => {
  const items = await employeeService.listPermissions();
  res.json({ items });
});

const listActivityLogs = asyncHandler(async (req, res) => {
  const items = await employeeService.listActivityLogs(req.business.id);
  res.json({ items });
});

module.exports = {
  listEmployees,
  inviteEmployee,
  updateEmployee,
  listRoles,
  createRole,
  updateRolePermissions,
  listPermissions,
  listActivityLogs,
};

