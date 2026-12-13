const asyncHandler = require('../../utils/asyncHandler');
const { ValidationError } = require('../../utils/AppError');
const productService = require('./product.service');

const list = asyncHandler(async (req, res) => {
  const result = await productService.listProducts(req.business.id, req.query);
  res.json(result);
});

const search = asyncHandler(async (req, res) => {
  const items = await productService.searchProducts(req.business.id, req.query.q || req.query.search || '');
  res.json({ items });
});

const byBarcode = asyncHandler(async (req, res) => {
  const product = await productService.getProductByBarcode(req.business.id, req.params.code);
  res.json({ product });
});

const getById = asyncHandler(async (req, res) => {
  const product = await productService.getProductById(req.business.id, Number(req.params.id));
  res.json({ product });
});

const create = asyncHandler(async (req, res) => {
  const product = await productService.createProduct(req.business.id, req.user.id, req.body, req.ip);
  res.status(201).json({ product });
});

const update = asyncHandler(async (req, res) => {
  const product = await productService.updateProduct(req.business.id, req.user.id, Number(req.params.id), req.body, req.ip);
  res.json({ product });
});

const archive = asyncHandler(async (req, res) => {
  const result = await productService.archiveProduct(req.business.id, req.user.id, Number(req.params.id), req.ip);
  res.json(result);
});

const uploadImage = asyncHandler(async (req, res) => {
  if (!req.file) throw new ValidationError('Image file is required');
  const imageUrl = `/uploads/${req.file.filename}`;
  const result = await productService.attachProductImage(req.business.id, Number(req.params.id), imageUrl);
  res.json(result);
});

module.exports = { list, search, byBarcode, getById, create, update, archive, uploadImage };

