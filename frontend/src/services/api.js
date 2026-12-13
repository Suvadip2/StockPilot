import axios from 'axios';

const STORAGE_KEY = 'stockpilot_auth_v1';

export function getStoredAuth() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredAuth(payload) {
  if (!payload) {
    localStorage.removeItem(STORAGE_KEY);
  } else {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }
}

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const auth = getStoredAuth();
  if (auth?.accessToken) {
    config.headers.Authorization = `Bearer ${auth.accessToken}`;
  }
  if (auth?.activeBusinessId) {
    config.headers['X-Business-Id'] = String(auth.activeBusinessId);
  }
  return config;
});

let refreshPromise = null;

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry && !original.url?.includes('/auth/refresh') && !original.url?.includes('/auth/login')) {
      const auth = getStoredAuth();
      if (!auth?.refreshToken) {
        return Promise.reject(error);
      }

      original._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = axios.post('/api/auth/refresh', {
            refreshToken: auth.refreshToken,
            businessId: auth.activeBusinessId || undefined,
          }).finally(() => {
            refreshPromise = null;
          });
        }
        const { data } = await refreshPromise;
        setStoredAuth({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          activeBusinessId: data.activeBusiness?.id || auth.activeBusinessId || null,
        });
        original.headers.Authorization = `Bearer ${data.accessToken}`;
        return api(original);
      } catch (refreshError) {
        setStoredAuth(null);
        window.dispatchEvent(new Event('stockpilot:unauthorized'));
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(error);
  }
);

export function extractErrorMessage(err, fallback = 'Something went wrong') {
  return err?.response?.data?.message || err?.message || fallback;
}

export const authService = {
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data),
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data),
  logout: (refreshToken) => api.post('/auth/logout', { refreshToken }).then((r) => r.data),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }).then((r) => r.data),
  resetPassword: (payload) => api.post('/auth/reset-password', payload).then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
  updateProfile: (payload) => api.put('/auth/profile', payload).then((r) => r.data),
  changePassword: (payload) => api.post('/auth/change-password', payload).then((r) => r.data),
  sessions: () => api.get('/auth/sessions').then((r) => r.data),
  revokeSession: (id) => api.delete(`/auth/sessions/${id}`).then((r) => r.data),
};

export const businessService = {
  list: () => api.get('/businesses').then((r) => r.data),
  create: (payload) => api.post('/businesses', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/businesses/${id}`, payload).then((r) => r.data),
  listBranches: () => api.get('/branches').then((r) => r.data),
  createBranch: (payload) => api.post('/branches', payload).then((r) => r.data),
  updateBranch: (id, payload) => api.put(`/branches/${id}`, payload).then((r) => r.data),
  listWarehouses: () => api.get('/warehouses').then((r) => r.data),
  createWarehouse: (payload) => api.post('/warehouses', payload).then((r) => r.data),
  updateWarehouse: (id, payload) => api.put(`/warehouses/${id}`, payload).then((r) => r.data),
};

export const productService = {
  list: (params) => api.get('/products', { params }).then((r) => r.data),
  search: (q) => api.get('/products/search', { params: { q } }).then((r) => r.data),
  byBarcode: (code) => api.get(`/products/barcode/${encodeURIComponent(code)}`).then((r) => r.data),
  get: (id) => api.get(`/products/${id}`).then((r) => r.data),
  create: (payload) => api.post('/products', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/products/${id}`, payload).then((r) => r.data),
  archive: (id) => api.delete(`/products/${id}`).then((r) => r.data),
  listCategories: () => api.get('/categories').then((r) => r.data),
  createCategory: (payload) => api.post('/categories', payload).then((r) => r.data),
  deleteCategory: (id) => api.delete(`/categories/${id}`).then((r) => r.data),
};

export const inventoryService = {
  list: (params) => api.get('/inventory', { params }).then((r) => r.data),
  lowStock: () => api.get('/inventory/low-stock').then((r) => r.data),
  transactions: (params) => api.get('/inventory/transactions', { params }).then((r) => r.data),
  valuation: () => api.get('/inventory/valuation').then((r) => r.data),
  expiring: (days = 45) => api.get('/inventory/expiring', { params: { days } }).then((r) => r.data),
  reorderSuggestions: () => api.get('/inventory/reorder-suggestions').then((r) => r.data),
  adjust: (payload) => api.post('/inventory/adjustments', payload).then((r) => r.data),
  transfer: (payload) => api.post('/inventory/transfers', payload).then((r) => r.data),
};

export const supplierService = {
  list: (params) => api.get('/suppliers', { params }).then((r) => r.data),
  history: (id) => api.get(`/suppliers/${id}/history`).then((r) => r.data),
  create: (payload) => api.post('/suppliers', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/suppliers/${id}`, payload).then((r) => r.data),
};

export const purchaseService = {
  list: (params) => api.get('/purchases', { params }).then((r) => r.data),
  get: (id) => api.get(`/purchases/${id}`).then((r) => r.data),
  create: (payload) => api.post('/purchases', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/purchases/${id}`, payload).then((r) => r.data),
  receive: (id, payload) => api.post(`/purchases/${id}/receive`, payload).then((r) => r.data),
  returnGoods: (id, payload) => api.post(`/purchases/${id}/return`, payload).then((r) => r.data),
};

export const customerService = {
  list: (params) => api.get('/customers', { params }).then((r) => r.data),
  history: (id) => api.get(`/customers/${id}/history`).then((r) => r.data),
  create: (payload) => api.post('/customers', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/customers/${id}`, payload).then((r) => r.data),
};

export const salesService = {
  list: (params) => api.get('/sales', { params }).then((r) => r.data),
  get: (id) => api.get(`/sales/${id}`).then((r) => r.data),
  invoice: (id) => api.get(`/sales/${id}/invoice`).then((r) => r.data),
  create: (payload) => api.post('/sales', payload).then((r) => r.data),
  recordPayment: (id, payload) => api.post(`/sales/${id}/payment`, payload).then((r) => r.data),
  returnSale: (id, payload) => api.post(`/sales/${id}/return`, payload).then((r) => r.data),
};

export const dashboardService = {
  overview: () => api.get('/dashboard/overview').then((r) => r.data),
  salesAnalytics: (days = 30) => api.get('/dashboard/sales', { params: { days } }).then((r) => r.data),
  purchaseAnalytics: (days = 30) => api.get('/dashboard/purchases', { params: { days } }).then((r) => r.data),
};

export const reportService = {
  inventory: () => api.get('/reports/inventory').then((r) => r.data),
  profitLoss: (params) => api.get('/reports/profit-loss', { params }).then((r) => r.data),
  topProducts: () => api.get('/reports/top-products').then((r) => r.data),
  stockMovement: () => api.get('/reports/stock-movement').then((r) => r.data),
  suppliers: () => api.get('/reports/suppliers').then((r) => r.data),
  downloadCsv: async (type) => {
    const res = await api.get(`/reports/${type}/export`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stockpilot-${type}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },
};

export const employeeService = {
  list: () => api.get('/employees').then((r) => r.data),
  invite: (payload) => api.post('/employees', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/employees/${id}`, payload).then((r) => r.data),
  listRoles: () => api.get('/roles').then((r) => r.data),
  createRole: (payload) => api.post('/roles', payload).then((r) => r.data),
  updateRolePermissions: (id, permission_keys) =>
    api.put(`/roles/${id}/permissions`, { permission_keys }).then((r) => r.data),
  listPermissions: () => api.get('/permissions').then((r) => r.data),
  listActivityLogs: () => api.get('/activity-logs').then((r) => r.data),
};

export const notificationService = {
  list: () => api.get('/notifications').then((r) => r.data),
  markRead: (id) => api.patch(`/notifications/${id}/read`).then((r) => r.data),
  markAllRead: () => api.patch('/notifications/read-all').then((r) => r.data),
};

export const subscriptionService = {
  plans: () => api.get('/subscriptions/plans').then((r) => r.data),
  current: () => api.get('/subscriptions').then((r) => r.data),
  upgrade: (payload) => api.post('/subscriptions/upgrade', payload).then((r) => r.data),
  listTickets: () => api.get('/support/tickets').then((r) => r.data),
  createTicket: (payload) => api.post('/support/tickets', payload).then((r) => r.data),
};

export const adminService = {
  analytics: () => api.get('/platform/analytics').then((r) => r.data),
  businesses: () => api.get('/platform/businesses').then((r) => r.data),
  updateBusinessStatus: (id, status) =>
    api.patch(`/platform/businesses/${id}/status`, { status }).then((r) => r.data),
  plans: () => api.get('/platform/plans').then((r) => r.data),
  updatePlan: (id, payload) => api.put(`/platform/plans/${id}`, payload).then((r) => r.data),
  tickets: () => api.get('/platform/tickets').then((r) => r.data),
  updateTicket: (id, payload) => api.patch(`/platform/tickets/${id}`, payload).then((r) => r.data),
};

export default api;

