const asyncHandler = require('../../utils/asyncHandler');
const categoryService = require('./category.service');

const list = asyncHandler(async (req, res) => {
  const items = await categoryService.listCategories(req.business.id);
  res.json({ items });
});

const create = asyncHandler(async (req, res) => {
  const category = await categoryService.createCategory(req.business.id, req.body);
  res.status(201).json({ category });
});

const update = asyncHandler(async (req, res) => {
  const category = await categoryService.updateCategory(req.business.id, Number(req.params.id), req.body);
  res.json({ category });
});

const remove = asyncHandler(async (req, res) => {
  const result = await categoryService.deleteCategory(req.business.id, Number(req.params.id));
  res.json(result);
});

module.exports = { list, create, update, remove };

