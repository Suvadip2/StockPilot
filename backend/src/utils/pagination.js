function parsePagination(query = {}, defaults = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || defaults.limit || 25));
  const offset = (page - 1) * limit;
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  return { page, limit, offset, search };
}

function formatPaginated(items, total, { page, limit }) {
  return {
    items,
    pagination: {
      page,
      limit,
      total: Number(total || 0),
      totalPages: Math.max(1, Math.ceil(Number(total || 0) / limit)),
    },
  };
}

module.exports = { parsePagination, formatPaginated };

