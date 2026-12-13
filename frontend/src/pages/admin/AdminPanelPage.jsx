import { useEffect, useState } from 'react';
import { Building2, Users, CreditCard, LifeBuoy, ShieldCheck } from 'lucide-react';
import { adminService, extractErrorMessage } from '../../services/api';
import { formatDate, formatMoney } from '../../utils/format';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import { useToast } from '../../components/common/ToastProvider';

export default function AdminPanelPage() {
  const toast = useToast();
  const [tab, setTab] = useState('businesses');
  const [analytics, setAnalytics] = useState(null);
  const [businesses, setBusinesses] = useState([]);
  const [plans, setPlans] = useState([]);
  const [tickets, setTickets] = useState([]);

  const loadAll = async () => {
    try {
      const [aRes, bRes, pRes, tRes] = await Promise.all([
        adminService.analytics(),
        adminService.businesses(),
        adminService.plans(),
        adminService.tickets(),
      ]);
      setAnalytics(aRes);
      setBusinesses(bRes.items || []);
      setPlans(pRes.items || []);
      setTickets(tRes.items || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleBusinessStatus = async (biz) => {
    const next = biz.status === 'active' ? 'suspended' : 'active';
    try {
      await adminService.updateBusinessStatus(biz.id, next);
      toast.success(`${biz.name} marked ${next}`);
      await loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const resolveTicket = async (ticket, status) => {
    try {
      await adminService.updateTicket(ticket.id, {
        status,
        admin_notes: status === 'resolved' ? 'Resolved by Platform Operations' : 'Under review',
      });
      toast.success(`Ticket #${ticket.id} updated`);
      await loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const m = analytics?.metrics || {};

  return (
    <>
      <PageHeader
        title="Platform Administration"
        subtitle="Super Admin console — tenant lifecycle, subscription plans, platform metrics, and support triage."
      />

      <div className="stats-grid">
        <StatCard label="Registered Businesses" value={String(m.total_businesses || 0)} change={`${m.active_businesses || 0} active`} icon={Building2} tone="green" sublabel={`${m.suspended_businesses || 0} suspended`} />
        <StatCard label="Platform Users" value={String(m.total_users || 0)} icon={Users} tone="blue" sublabel="business owners & staff" />
        <StatCard label="Subscription Revenue" value={formatMoney(m.total_subscription_revenue || 0, 'INR')} icon={CreditCard} tone="violet" sublabel="collected SaaS billing" />
        <StatCard label="Open Support Tickets" value={String(m.open_tickets || 0)} icon={LifeBuoy} tone="amber" sublabel="needs response" />
      </div>

      <div className="tabs-bar">
        <button type="button" className={tab === 'businesses' ? 'tab active' : 'tab'} onClick={() => setTab('businesses')}><Building2 size={15} /> Businesses</button>
        <button type="button" className={tab === 'plans' ? 'tab active' : 'tab'} onClick={() => setTab('plans')}><CreditCard size={15} /> Subscription Plans</button>
        <button type="button" className={tab === 'tickets' ? 'tab active' : 'tab'} onClick={() => setTab('tickets')}><LifeBuoy size={15} /> Support Tickets</button>
      </div>

      {tab === 'businesses' && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><ShieldCheck size={15} className="inline-icon" /> Tenant Accounts</h3>
              <p>Platform isolation enforced: private inventory/sales remain inaccessible to Super Admin APIs</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Business</th><th>Type / GSTIN</th><th>Plan</th><th>Members</th><th>Branches</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {businesses.map((b) => (
                  <tr key={b.id}>
                    <td><strong>{b.name}</strong><br /><small className="muted">{b.email}</small></td>
                    <td>{b.business_type}<br /><small className="muted">{b.gstin || 'No GSTIN'}</small></td>
                    <td>{b.plan_name || 'Starter Free'}</td>
                    <td>{b.member_count}</td>
                    <td>{b.branch_count}</td>
                    <td><StatusBadge status={b.status} /></td>
                    <td>
                      <button type="button" className="select-btn" onClick={() => toggleBusinessStatus(b)}>
                        {b.status === 'active' ? 'Suspend' : 'Reactivate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'plans' && (
        <section className="panel">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Plan</th><th>Monthly</th><th>Yearly</th><th>Limits (Branches / Users / Products)</th><th>Status</th></tr></thead>
              <tbody>
                {plans.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.name}</strong><br /><small className="muted">{p.code}</small></td>
                    <td>{formatMoney(p.price_monthly, 'INR')}</td>
                    <td>{formatMoney(p.price_yearly, 'INR')}</td>
                    <td>{p.max_branches} / {p.max_users} / {p.max_products}</td>
                    <td><StatusBadge status={p.is_active ? 'active' : 'inactive'} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'tickets' && (
        <section className="panel">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Business / User</th><th>Subject</th><th>Priority</th><th>Status</th><th>Created</th><th>Action</th></tr></thead>
              <tbody>
                {tickets.map((t) => (
                  <tr key={t.id}>
                    <td><strong>{t.business_name || 'Platform'}</strong><br /><small className="muted">{t.user_name}</small></td>
                    <td><strong>{t.subject}</strong><br /><small className="muted">{t.description}</small></td>
                    <td><StatusBadge status={t.priority} /></td>
                    <td><StatusBadge status={t.status} /></td>
                    <td>{formatDate(t.created_at)}</td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="select-btn" onClick={() => resolveTicket(t, 'in_progress')}>In Progress</button>
                        <button type="button" className="primary-btn" onClick={() => resolveTicket(t, 'resolved')}>Resolve</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

