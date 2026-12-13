import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute({ children, permission, superAdminOnly = false }) {
  const { loading, user, activeBusiness, hasPermission } = useAuth();

  if (loading) {
    return <div className="loading-screen">Loading StockPilot...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (superAdminOnly && !user.isSuperAdmin) {
    return <Navigate to="/app" replace />;
  }

  if (!superAdminOnly && !activeBusiness && user.isSuperAdmin) {
    return <Navigate to="/admin" replace />;
  }

  if (permission && !hasPermission(permission)) {
    return (
      <div className="panel" style={{ padding: 28 }}>
        <h3>Access Restricted</h3>
        <p className="muted">Your current role ({activeBusiness?.role_name || 'Member'}) does not include the <code>{permission}</code> permission.</p>
      </div>
    );
  }

  return children;
}

