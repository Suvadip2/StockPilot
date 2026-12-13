import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Package, Boxes, ShoppingCart, ShoppingBag, Users, Truck,
  BarChart3, Bell, Settings, Search, ChevronDown, Menu, X, UserRound, LogOut,
  ShieldCheck, UserCog, Building2, Plus, Check
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { businessService, extractErrorMessage, notificationService, productService } from '../services/api';
import { getInitials } from '../utils/format';
import { useToast } from '../components/common/ToastProvider';
import Modal from '../components/common/Modal';

const NAV_ITEMS = [
  { to: '/app', icon: LayoutDashboard, label: 'Overview', perm: 'dashboard.view', end: true },
  { to: '/app/products', icon: Package, label: 'Products', perm: 'products.read' },
  { to: '/app/inventory', icon: Boxes, label: 'Inventory', perm: 'inventory.read' },
  { to: '/app/sales', icon: ShoppingCart, label: 'Sales & POS', perm: 'sales.read' },
  { to: '/app/purchases', icon: ShoppingBag, label: 'Purchases', perm: 'purchases.read' },
  { to: '/app/customers', icon: Users, label: 'Customers', perm: 'customers.read' },
  { to: '/app/suppliers', icon: Truck, label: 'Suppliers', perm: 'suppliers.read' },
  { to: '/app/reports', icon: BarChart3, label: 'Reports', perm: 'reports.view' },
  { to: '/app/employees', icon: UserCog, label: 'Team & RBAC', perm: 'employees.manage' },
];

export default function AppShell() {
  const { user, businesses, activeBusiness, switchBusiness, logout, hasPermission, refreshSession } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);

  const [createBizOpen, setCreateBizOpen] = useState(false);
  const [newBiz, setNewBiz] = useState({ name: '', business_type: 'General Retail', gstin: '', phone: '' });
  const [creatingBiz, setCreatingBiz] = useState(false);

  const loadNotifications = async () => {
    if (!activeBusiness?.id) return;
    try {
      const data = await notificationService.list();
      setNotifications(data.items || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // ignore background poll failures
    }
  };

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 30000);
    return () => clearInterval(timer);
  }, [activeBusiness?.id]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!searchOpen || !activeBusiness?.id) return;
    const t = setTimeout(async () => {
      try {
        const res = await productService.search(searchQuery);
        setSearchResults(res.items || []);
      } catch {
        setSearchResults([]);
      }
    }, 180);
    return () => clearTimeout(t);
  }, [searchOpen, searchQuery, activeBusiness?.id]);

  const handleMarkRead = async (id) => {
    try {
      await notificationService.markRead(id);
      await loadNotifications();
    } catch {
      // ignore
    }
  };

  const handleCreateBusiness = async (e) => {
    e.preventDefault();
    setCreatingBiz(true);
    try {
      const res = await businessService.create(newBiz);
      await switchBusiness(res.business.id);
      await refreshSession();
      toast.success(`Workspace "${res.business.name}" created!`);
      setCreateBizOpen(false);
      setNewBiz({ name: '', business_type: 'General Retail', gstin: '', phone: '' });
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setCreatingBiz(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  const visibleNav = NAV_ITEMS.filter((item) => hasPermission(item.perm));

  return (
    <div className="app-shell">
      <aside className={sidebarOpen ? 'sidebar open' : 'sidebar'}>
        <div className="brand">
          <div className="brand-mark">
            <Boxes size={20} />
          </div>
          <span>StockPilot</span>
          <button className="close-sidebar" onClick={() => setSidebarOpen(false)} aria-label="Close navigation">
            <X size={18} />
          </button>
        </div>

        <nav>
          {visibleNav.map(({ to, icon: Icon, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}

          {user?.isSuperAdmin && (
            <NavLink
              to="/admin"
              className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
              onClick={() => setSidebarOpen(false)}
            >
              <ShieldCheck size={18} />
              <span>Platform Admin</span>
            </NavLink>
          )}
        </nav>

        <div className="sidebar-bottom">
          <NavLink
            to="/app/notifications"
            className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
            onClick={() => setSidebarOpen(false)}
          >
            <Bell size={18} />
            <span>Alerts</span>
            {unreadCount > 0 && <span className="nav-badge">{unreadCount}</span>}
          </NavLink>
          <NavLink
            to="/app/settings"
            className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
            onClick={() => setSidebarOpen(false)}
          >
            <Settings size={18} />
            <span>Settings</span>
          </NavLink>

          <div className="workspace-wrap">
            <button
              type="button"
              className="workspace-card"
              onClick={() => setWorkspaceMenuOpen(!workspaceMenuOpen)}
            >
              <div className="workspace-icon">
                {(activeBusiness?.name || 'SP').slice(0, 1).toUpperCase()}
              </div>
              <div>
                <strong>{activeBusiness?.name || 'No Workspace'}</strong>
                <small>{activeBusiness?.role_name || (user?.isSuperAdmin ? 'Super Admin' : 'Select business')}</small>
              </div>
              <ChevronDown size={15} />
            </button>

            {workspaceMenuOpen && (
              <div className="workspace-menu">
                <div className="workspace-menu-head">Switch Workspace</div>
                {businesses.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={b.id === activeBusiness?.id ? 'workspace-opt active' : 'workspace-opt'}
                    onClick={async () => {
                      await switchBusiness(b.id);
                      setWorkspaceMenuOpen(false);
                      toast.info(`Switched to ${b.name}`);
                    }}
                  >
                    <Building2 size={14} />
                    <span>{b.name}</span>
                    {b.id === activeBusiness?.id && <Check size={14} />}
                  </button>
                ))}
                <button
                  type="button"
                  className="workspace-opt create-opt"
                  onClick={() => {
                    setWorkspaceMenuOpen(false);
                    setCreateBizOpen(true);
                  }}
                >
                  <Plus size={14} />
                  <span>New business</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {sidebarOpen && <div className="overlay" onClick={() => setSidebarOpen(false)} />}

      <main className="main">
        <header className="topbar">
          <button className="menu-btn" onClick={() => setOpenOrClose(setSidebarOpen, true)} aria-label="Open menu">
            <Menu size={21} />
          </button>

          <button type="button" className="search" onClick={() => setSearchOpen(true)}>
            <Search size={17} />
            <span className="search-placeholder">Search products, SKU, barcode, or jump...</span>
            <kbd>Ctrl K</kbd>
          </button>

          <div className="top-actions">
            <div className="notif-wrap">
              <button
                type="button"
                className="icon-btn"
                onClick={() => setNotifOpen(!notifOpen)}
                aria-label="Notifications"
              >
                <Bell size={19} />
                {unreadCount > 0 && <i />}
              </button>

              {notifOpen && (
                <div className="popover-menu notif-popover">
                  <div className="popover-head">
                    <strong>Notifications ({unreadCount})</strong>
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/app/notifications');
                      }}
                    >
                      View all
                    </button>
                  </div>
                  <div className="popover-list">
                    {notifications.length === 0 ? (
                      <p className="empty-mini">You are all caught up.</p>
                    ) : (
                      notifications.slice(0, 5).map((n) => (
                        <div
                          key={n.id}
                          className={n.is_read ? 'notif-mini' : 'notif-mini unread'}
                          onClick={() => handleMarkRead(n.id)}
                        >
                          <strong>{n.title}</strong>
                          <small>{n.message}</small>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="profile-wrap">
              <button type="button" className="profile" onClick={() => setProfileOpen(!profileOpen)}>
                <div className="avatar">{getInitials(user?.name)}</div>
                <div>
                  <strong>{user?.name}</strong>
                  <small>{activeBusiness?.role_name || (user?.isSuperAdmin ? 'Platform Admin' : 'User')}</small>
                </div>
                <ChevronDown size={15} />
              </button>
              {profileOpen && (
                <div className="profile-menu">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/app/settings?tab=profile');
                    }}
                  >
                    <UserRound size={16} /> My profile
                  </button>
                  {user?.isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/admin');
                      }}
                    >
                      <ShieldCheck size={16} /> Super Admin
                    </button>
                  )}
                  <button type="button" onClick={handleSignOut}>
                    <LogOut size={16} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="content">
          <Outlet />
        </div>
      </main>

      {/* Global Command Search Modal */}
      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Quick Search & Navigation"
        subtitle="Search active catalog by product name, SKU, or barcode"
      >
        <div className="inline-search full-width">
          <Search size={16} />
          <input
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Type product name, SKU (e.g. ELC-001), or barcode..."
          />
        </div>
        <div className="cmd-section">
          <small className="cmd-label">Quick Jump</small>
          <div className="cmd-chips">
            {visibleNav.map((n) => (
              <button
                key={n.to}
                type="button"
                className="select-btn"
                onClick={() => {
                  setSearchOpen(false);
                  navigate(n.to);
                }}
              >
                {n.label}
              </button>
            ))}
          </div>
        </div>
        <div className="cmd-section">
          <small className="cmd-label">Matching Products ({searchResults.length})</small>
          <div className="cmd-results">
            {searchResults.map((p) => (
              <button
                key={p.id}
                type="button"
                className="cmd-row"
                onClick={() => {
                  setSearchOpen(false);
                  navigate('/app/products');
                }}
              >
                <div>
                  <strong>{p.name}</strong>
                  <small>SKU: {p.sku} · Barcode: {p.barcode || '—'}</small>
                </div>
                <span className="stock-pill">{p.total_stock} {p.unit}</span>
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {/* Create Business Modal */}
      <Modal
        open={createBizOpen}
        onClose={() => setCreateBizOpen(false)}
        title="Create New Business Workspace"
        subtitle="Each business gets isolated inventory, branches, staff, and reports"
      >
        <form onSubmit={handleCreateBusiness} className="form-grid">
          <label className="field">
            <span>Business Name *</span>
            <input
              required
              value={newBiz.name}
              onChange={(e) => setNewBiz({ ...newBiz, name: e.target.value })}
              placeholder="e.g. FreshMart Superstore"
            />
          </label>
          <label className="field">
            <span>Business Category</span>
            <select
              value={newBiz.business_type}
              onChange={(e) => setNewBiz({ ...newBiz, business_type: e.target.value })}
            >
              <option>Grocery & General Retail</option>
              <option>Medical Store / Pharmacy</option>
              <option>Electronics & Gadgets</option>
              <option>Clothing & Apparel</option>
              <option>Stationery & Books</option>
              <option>Wholesale Distribution</option>
            </select>
          </label>
          <label className="field">
            <span>GSTIN (optional)</span>
            <input
              value={newBiz.gstin}
              onChange={(e) => setNewBiz({ ...newBiz, gstin: e.target.value })}
              placeholder="27AABCN1234F1Z5"
            />
          </label>
          <label className="field">
            <span>Phone</span>
            <input
              value={newBiz.phone}
              onChange={(e) => setNewBiz({ ...newBiz, phone: e.target.value })}
              placeholder="+91-9876543210"
            />
          </label>
          <div className="form-actions full-span">
            <button type="button" className="select-btn" onClick={() => setCreateBizOpen(false)}>Cancel</button>
            <button type="submit" className="primary-btn" disabled={creatingBiz}>
              {creatingBiz ? 'Provisioning...' : 'Create Workspace'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function setOpenOrClose(setter, val) {
  setter(val);
}

