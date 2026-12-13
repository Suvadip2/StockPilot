import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building2, GitBranch, UserRound, CreditCard, LifeBuoy, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  authService, businessService, extractErrorMessage, subscriptionService
} from '../../services/api';
import { formatDate, formatMoney } from '../../utils/format';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import { useToast } from '../../components/common/ToastProvider';

export default function SettingsPage() {
  const { user, activeBusiness, refreshSession, hasPermission } = useAuth();
  const [searchParams] = useSearchParams();
  const toast = useToast();

  const [tab, setTab] = useState(searchParams.get('tab') || 'business');

  // Business form
  const [bizForm, setBizForm] = useState({
    name: activeBusiness?.name || '',
    business_type: activeBusiness?.business_type || '',
    gstin: activeBusiness?.gstin || '',
    email: activeBusiness?.email || '',
    phone: activeBusiness?.phone || '',
    address: activeBusiness?.address || '',
    currency: activeBusiness?.currency || 'INR',
    default_tax_rate: String(activeBusiness?.default_tax_rate ?? 18),
    invoice_prefix: activeBusiness?.invoice_prefix || 'INV',
  });

  // Branches & Warehouses
  const [branches, setBranches] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [newBranch, setNewBranch] = useState({ branch_name: '', code: '', address: '' });
  const [newWh, setNewWh] = useState({ name: '', branch_id: '', location: '' });

  // Profile & Password
  const [profile, setProfile] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const [pwd, setPwd] = useState({ currentPassword: '', newPassword: '' });
  const [sessions, setSessions] = useState([]);

  // Subscription & Tickets
  const [plans, setPlans] = useState([]);
  const [subData, setSubData] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [ticketForm, setTicketForm] = useState({ subject: '', description: '', priority: 'medium' });

  const loadSettingsData = async () => {
    try {
      const [brRes, whRes, sessRes, plansRes, subRes, tktRes] = await Promise.all([
        businessService.listBranches(),
        businessService.listWarehouses(),
        authService.sessions(),
        subscriptionService.plans(),
        subscriptionService.current(),
        subscriptionService.listTickets(),
      ]);
      setBranches(brRes.items || []);
      setWarehouses(whRes.items || []);
      setSessions(sessRes.items || []);
      setPlans(plansRes.items || []);
      setSubData(subRes);
      setTickets(tktRes.items || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    if (user) {
      setProfile({ name: user.name || '', phone: user.phone || '' });
    }
  }, [user]);

  useEffect(() => {
    if (activeBusiness?.id) {
      setBizForm({
        name: activeBusiness.name || '',
        business_type: activeBusiness.business_type || '',
        gstin: activeBusiness.gstin || '',
        email: activeBusiness.email || '',
        phone: activeBusiness.phone || '',
        address: activeBusiness.address || '',
        currency: activeBusiness.currency || 'INR',
        default_tax_rate: String(activeBusiness.default_tax_rate ?? 18),
        invoice_prefix: activeBusiness.invoice_prefix || 'INV',
      });
      loadSettingsData();
    }
  }, [activeBusiness?.id]);

  const saveBusiness = async (e) => {
    e.preventDefault();
    try {
      await businessService.update(activeBusiness.id, {
        ...bizForm,
        default_tax_rate: Number(bizForm.default_tax_rate || 0),
      });
      await refreshSession();
      toast.success('Business settings saved');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const addBranch = async (e) => {
    e.preventDefault();
    try {
      await businessService.createBranch(newBranch);
      toast.success('Branch & warehouse created');
      setNewBranch({ branch_name: '', code: '', address: '' });
      await loadSettingsData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const addWarehouse = async (e) => {
    e.preventDefault();
    try {
      await businessService.createWarehouse({
        ...newWh,
        branch_id: newWh.branch_id ? Number(newWh.branch_id) : null,
      });
      toast.success('Warehouse added');
      setNewWh({ name: '', branch_id: '', location: '' });
      await loadSettingsData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    try {
      await authService.updateProfile(profile);
      await refreshSession();
      toast.success('Profile updated');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const changePwd = async (e) => {
    e.preventDefault();
    try {
      await authService.changePassword(pwd);
      setPwd({ currentPassword: '', newPassword: '' });
      toast.success('Password changed');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleUpgrade = async (planId) => {
    try {
      await subscriptionService.upgrade({ plan_id: planId, billing_cycle: 'monthly', payment_method: 'upi' });
      toast.success('Subscription updated!');
      await loadSettingsData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    try {
      await subscriptionService.createTicket(ticketForm);
      toast.success('Support ticket submitted');
      setTicketForm({ subject: '', description: '', priority: 'medium' });
      await loadSettingsData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <>
      <PageHeader title="Workspace & Account Settings" subtitle="Configure business profile, branches, security sessions, subscription plan, and support." />

      <div className="tabs-bar">
        <button type="button" className={tab === 'business' ? 'tab active' : 'tab'} onClick={() => setTab('business')}><Building2 size={15} /> Business</button>
        <button type="button" className={tab === 'branches' ? 'tab active' : 'tab'} onClick={() => setTab('branches')}><GitBranch size={15} /> Branches & Warehouses</button>
        <button type="button" className={tab === 'profile' ? 'tab active' : 'tab'} onClick={() => setTab('profile')}><UserRound size={15} /> Profile & Security</button>
        <button type="button" className={tab === 'billing' ? 'tab active' : 'tab'} onClick={() => setTab('billing')}><CreditCard size={15} /> Subscription & Billing</button>
        <button type="button" className={tab === 'support' ? 'tab active' : 'tab'} onClick={() => setTab('support')}><LifeBuoy size={15} /> Support</button>
      </div>

      {tab === 'business' && (
        <section className="panel" style={{ padding: 20 }}>
          <form onSubmit={saveBusiness} className="form-grid">
            <label className="field"><span>Business Name *</span><input required disabled={!hasPermission('business.manage')} value={bizForm.name} onChange={(e) => setBizForm({ ...bizForm, name: e.target.value })} /></label>
            <label className="field"><span>Business Type</span><input disabled={!hasPermission('business.manage')} value={bizForm.business_type} onChange={(e) => setBizForm({ ...bizForm, business_type: e.target.value })} /></label>
            <label className="field"><span>GSTIN</span><input disabled={!hasPermission('business.manage')} value={bizForm.gstin} onChange={(e) => setBizForm({ ...bizForm, gstin: e.target.value })} /></label>
            <label className="field"><span>Invoice Prefix</span><input disabled={!hasPermission('business.manage')} value={bizForm.invoice_prefix} onChange={(e) => setBizForm({ ...bizForm, invoice_prefix: e.target.value })} /></label>
            <label className="field"><span>Business Email</span><input type="email" disabled={!hasPermission('business.manage')} value={bizForm.email} onChange={(e) => setBizForm({ ...bizForm, email: e.target.value })} /></label>
            <label className="field"><span>Business Phone</span><input disabled={!hasPermission('business.manage')} value={bizForm.phone} onChange={(e) => setBizForm({ ...bizForm, phone: e.target.value })} /></label>
            <label className="field">
              <span>Currency</span>
              <select disabled={!hasPermission('business.manage')} value={bizForm.currency} onChange={(e) => setBizForm({ ...bizForm, currency: e.target.value })}>
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
            </label>
            <label className="field"><span>Default Tax Rate (%)</span><input type="number" step="0.01" disabled={!hasPermission('business.manage')} value={bizForm.default_tax_rate} onChange={(e) => setBizForm({ ...bizForm, default_tax_rate: e.target.value })} /></label>
            <label className="field full-span"><span>Address</span><input disabled={!hasPermission('business.manage')} value={bizForm.address} onChange={(e) => setBizForm({ ...bizForm, address: e.target.value })} /></label>
            {hasPermission('business.manage') && (
              <div className="form-actions full-span">
                <button type="submit" className="primary-btn">Save Business Settings</button>
              </div>
            )}
          </form>
        </section>
      )}

      {tab === 'branches' && (
        <div className="dashboard-grid two-col">
          <section className="panel" style={{ padding: 18 }}>
            <h3>Branches ({branches.length})</h3>
            {hasPermission('branches.manage') && (
              <form onSubmit={addBranch} className="inline-add-form">
                <input required placeholder="Branch name" value={newBranch.branch_name} onChange={(e) => setNewBranch({ ...newBranch, branch_name: e.target.value })} />
                <input placeholder="Code" value={newBranch.code} onChange={(e) => setNewBranch({ ...newBranch, code: e.target.value })} />
                <button type="submit" className="primary-btn"><Plus size={14} /> Add</button>
              </form>
            )}
            <div className="table-wrap">
              <table>
                <thead><tr><th>Branch</th><th>Code</th><th>Status</th></tr></thead>
                <tbody>
                  {branches.map((b) => (
                    <tr key={b.id}><td><strong>{b.branch_name}</strong></td><td>{b.code || '—'}</td><td><StatusBadge status={b.status} /></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel" style={{ padding: 18 }}>
            <h3>Warehouses ({warehouses.length})</h3>
            {hasPermission('branches.manage') && (
              <form onSubmit={addWarehouse} className="inline-add-form">
                <input required placeholder="Warehouse name" value={newWh.name} onChange={(e) => setNewWh({ ...newWh, name: e.target.value })} />
                <select value={newWh.branch_id} onChange={(e) => setNewWh({ ...newWh, branch_id: e.target.value })}>
                  <option value="">No branch</option>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.branch_name}</option>)}
                </select>
                <button type="submit" className="primary-btn"><Plus size={14} /> Add</button>
              </form>
            )}
            <div className="table-wrap">
              <table>
                <thead><tr><th>Warehouse</th><th>Branch</th><th>Status</th></tr></thead>
                <tbody>
                  {warehouses.map((w) => (
                    <tr key={w.id}><td><strong>{w.name}</strong></td><td>{w.branch_name || '—'}</td><td><StatusBadge status={w.status} /></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'profile' && (
        <div className="dashboard-grid two-col">
          <section className="panel" style={{ padding: 20 }}>
            <h3>My Profile</h3>
            <form onSubmit={saveProfile} className="auth-form">
              <label className="field"><span>Full Name</span><input required value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></label>
              <label className="field"><span>Phone</span><input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></label>
              <button type="submit" className="primary-btn">Update Profile</button>
            </form>

            <h3 style={{ marginTop: 24 }}>Change Password</h3>
            <form onSubmit={changePwd} className="auth-form">
              <label className="field"><span>Current Password</span><input type="password" required value={pwd.currentPassword} onChange={(e) => setPwd({ ...pwd, currentPassword: e.target.value })} /></label>
              <label className="field"><span>New Password</span><input type="password" required minLength={6} value={pwd.newPassword} onChange={(e) => setPwd({ ...pwd, newPassword: e.target.value })} /></label>
              <button type="submit" className="select-btn">Update Password</button>
            </form>
          </section>

          <section className="panel" style={{ padding: 20 }}>
            <h3>Active Refresh Sessions</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Device / Agent</th><th>IP</th><th>Expires</th><th>Action</th></tr></thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={s.id}>
                      <td><small>{(s.user_agent || 'Browser').slice(0, 36)}</small></td>
                      <td>{s.ip_address || '—'}</td>
                      <td>{formatDate(s.expires_at)}</td>
                      <td>
                        {s.revoked_at ? (
                          <small className="muted">Revoked</small>
                        ) : (
                          <button type="button" className="text-btn danger" onClick={async () => { await authService.revokeSession(s.id); await loadSettingsData(); }}>
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'billing' && subData && (
        <>
          <section className="panel" style={{ padding: 20, marginBottom: 16 }}>
            <div className="panel-head" style={{ padding: 0, marginBottom: 14 }}>
              <div>
                <h3>Current Plan: {subData.subscription?.plan_name || 'Starter Free'}</h3>
                <p>Active through {formatDate(subData.subscription?.end_date)}</p>
              </div>
              <StatusBadge status={subData.subscription?.status || 'active'} />
            </div>
            <div className="usage-grid">
              <div className="usage-card"><small>Branches Used</small><strong>{subData.usage.branches_used} / {subData.subscription?.max_branches || 1}</strong></div>
              <div className="usage-card"><small>Team Members</small><strong>{subData.usage.users_used} / {subData.subscription?.max_users || 3}</strong></div>
              <div className="usage-card"><small>Active Products</small><strong>{subData.usage.products_used} / {subData.subscription?.max_products || 100}</strong></div>
            </div>
          </section>

          <div className="pricing-grid" style={{ marginBottom: 16 }}>
            {plans.map((p) => {
              const isCurrent = subData.subscription?.plan_id === p.id;
              return (
                <div key={p.id} className={isCurrent ? 'pricing-card popular' : 'pricing-card'}>
                  <h3>{p.name}</h3>
                  <div className="price-row"><strong>{formatMoney(p.price_monthly, 'INR')}</strong><span>/month</span></div>
                  <p>{p.description}</p>
                  <small className="muted">{p.max_branches} branches · {p.max_users} users · {p.max_products} products</small>
                  {hasPermission('subscriptions.manage') && (
                    <button
                      type="button"
                      style={{ marginTop: 14 }}
                      disabled={isCurrent}
                      className={isCurrent ? 'select-btn full' : 'primary-btn full'}
                      onClick={() => handleUpgrade(p.id)}
                    >
                      {isCurrent ? 'Current Plan' : 'Switch to Plan'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <section className="panel">
            <div className="panel-head"><div><h3>Billing History</h3></div></div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Invoice</th><th>Amount</th><th>Method</th><th>Date</th><th>Status</th></tr></thead>
                <tbody>
                  {(subData.invoices || []).map((inv) => (
                    <tr key={inv.id}>
                      <td><strong>{inv.invoice_number}</strong></td>
                      <td>{formatMoney(inv.amount, 'INR')}</td>
                      <td>{inv.payment_method.toUpperCase()}</td>
                      <td>{formatDate(inv.created_at)}</td>
                      <td><StatusBadge status={inv.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {tab === 'support' && (
        <div className="dashboard-grid two-col">
          <section className="panel" style={{ padding: 20 }}>
            <h3>Submit Support Request</h3>
            <form onSubmit={handleCreateTicket} className="auth-form">
              <label className="field"><span>Subject *</span><input required value={ticketForm.subject} onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })} /></label>
              <label className="field">
                <span>Priority</span>
                <select value={ticketForm.priority} onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </label>
              <label className="field"><span>Description *</span><textarea rows={4} required value={ticketForm.description} onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })} /></label>
              <button type="submit" className="primary-btn">Send Support Ticket</button>
            </form>
          </section>

          <section className="panel">
            <div className="panel-head"><div><h3>Your Tickets</h3></div></div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Subject</th><th>Priority</th><th>Status</th><th>Date</th></tr></thead>
                <tbody>
                  {tickets.map((t) => (
                    <tr key={t.id}>
                      <td><strong>{t.subject}</strong>{t.admin_notes && <><br /><small className="muted">Admin: {t.admin_notes}</small></>}</td>
                      <td><StatusBadge status={t.priority} /></td>
                      <td><StatusBadge status={t.status} /></td>
                      <td>{formatDate(t.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

