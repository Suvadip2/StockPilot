import { Navigate, Route, Routes } from 'react-router-dom';
import AppShell from './layouts/AppShell';
import { ProtectedRoute } from './routes/ProtectedRoute';

import LandingPage from './pages/public/LandingPage';
import { ForgotResetPasswordPage, LoginPage, RegisterPage } from './pages/public/AuthPages';
import LegalPage from './pages/public/LegalPage';

import DashboardPage from './pages/app/DashboardPage';
import ProductsPage from './pages/app/ProductsPage';
import InventoryPage from './pages/app/InventoryPage';
import PurchasesPage from './pages/app/PurchasesPage';
import SalesPOSPage from './pages/app/SalesPOSPage';
import SuppliersPage from './pages/app/SuppliersPage';
import CustomersPage from './pages/app/CustomersPage';
import ReportsPage from './pages/app/ReportsPage';
import EmployeesPage from './pages/app/EmployeesPage';
import NotificationsPage from './pages/app/NotificationsPage';
import SettingsPage from './pages/app/SettingsPage';
import AdminPanelPage from './pages/admin/AdminPanelPage';

export default function App() {
  return (
    <Routes>
      {/* Public SaaS Website */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotResetPasswordPage />} />
      <Route path="/legal/:doc" element={<LegalPage />} />

      {/* Business & Employee Workspace */}
      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route index element={<ProtectedRoute permission="dashboard.view"><DashboardPage /></ProtectedRoute>} />
        <Route path="products" element={<ProtectedRoute permission="products.read"><ProductsPage /></ProtectedRoute>} />
        <Route path="inventory" element={<ProtectedRoute permission="inventory.read"><InventoryPage /></ProtectedRoute>} />
        <Route path="purchases" element={<ProtectedRoute permission="purchases.read"><PurchasesPage /></ProtectedRoute>} />
        <Route path="sales" element={<ProtectedRoute permission="sales.read"><SalesPOSPage /></ProtectedRoute>} />
        <Route path="suppliers" element={<ProtectedRoute permission="suppliers.read"><SuppliersPage /></ProtectedRoute>} />
        <Route path="customers" element={<ProtectedRoute permission="customers.read"><CustomersPage /></ProtectedRoute>} />
        <Route path="reports" element={<ProtectedRoute permission="reports.view"><ReportsPage /></ProtectedRoute>} />
        <Route path="employees" element={<ProtectedRoute permission="employees.manage"><EmployeesPage /></ProtectedRoute>} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      {/* Platform Super Admin Console */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute superAdminOnly>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminPanelPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
