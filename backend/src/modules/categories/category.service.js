const pool = require('../../config/database');
const { NotFoundError } = require('../../utils/AppError');

async function listCategories(businessId) {
  const [rows] = await pool.query(
    `SELECT c.*, COUNT(p.id) AS product_count
     FROM categories c
     LEFT JOIN products p ON p.category_id = c.id AND p.is_archived = FALSE
     WHERE c.business_id = ?
     GROUP BY c.id
     ORDER BY c.name ASC`,
    [businessId]
  );
  return rows;
}

async function createCategory(businessId, data) {
  const [res] = await pool.query(
    'INSERT INTO categories (business_id, name, description) VALUES (?, ?, ?)',
    [businessId, data.name, data.description || null]
  );
  const [rows] = await pool.query('SELECT * FROM categories WHERE id = ?', [res.insertId]);
  return rows[0];
}

async function updateCategory(businessId, id, data) {
  const [res] = await pool.query(
    'UPDATE categories SET name = ?, description = ? WHERE id = ? AND business_id = ?',
    [data.name, data.description || null, id, businessId]
  );
  if (res.affectedRows === 0) throw new NotFoundError('Category not found');
  const [rows] = await pool.query('SELECT * FROM categories WHERE id = ?', [id]);
  return rows[0];
}

async function deleteCategory(businessId, id) {
  const [res] = await pool.query('DELETE FROM categories WHERE id = ? AND business_id = ?', [id, businessId]);
  if (res.affectedRows === 0) throw new NotFoundError('Category not found');
  return { message: 'Category deleted' };
}

module.exports = { listCategories, createCategory, updateCategory, deleteCategory };

