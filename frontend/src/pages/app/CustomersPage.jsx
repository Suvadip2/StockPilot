import { useEffect, useState } from 'react';
import { Plus, Search, Pencil, History } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { customerService, extractErrorMessage } from '../../services/api';
import { formatDate, formatMoney } from '../../utils/format';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import { useToast } from '../../components/common/ToastProvider';

const EMPTY = { name: '', email: '', phone: '', gstin: '', address: '', outstanding_balance: '0', status: 'active' };

export default function CustomersPage() {
  const { activeBusiness, hasPermission } = useAuth();
  const toast = useToast();
  const currency = activeBusiness?.currency || 'INR';
  const canWrite = hasPermission('customers.write');

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [historyData, setHistoryData] = useState(null);

  const load = async () => {
    try {
      const res = await customerService.list({ page, limit: 15, search });
      setItems(res.items || []);
      setPagination(res.pagination);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    if (activeBusiness?.id) load();
  }, [activeBusiness?.id, page, search]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...form, outstanding_balance: Number(form.outstanding_balance || 0) };
      if (editingId) {
        await customerService.update(editingId, payload);
        toast.success('Customer updated');
      } else {
        await customerService.create(payload);
        toast.success('Customer added');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const openHistory = async (id) => {
    try {
      const res = await customerService.history(id);
      setHistoryData(res);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Manage customer profiles, purchase history, and outstanding receivables."
        actions={
          canWrite && (
            <button type="button" className="primary-btn" onClick={() => { setEditingId(null); setForm(EMPTY); setModalOpen(true); }}>
              <Plus size={16} /> Add Customer
            </button>
          )
        }
      />

      <section className="panel">
        <div className="toolbar">
          <div className="inline-search">
            <Search size={16} />
            <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search customers..." />
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Customer</th><th>Contact</th><th>Orders</th><th>Total Spent</th><th>Credit Due</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {items.map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.name}</strong><br /><small className="muted">{c.address || '—'}</small></td>
                  <td>{c.phone || '—'}<br /><small className="muted">{c.email || '—'}</small></td>
                  <td>{c.total_orders}</td>
                  <td><strong>{formatMoney(c.total_spent, currency)}</strong></td>
                  <td className={Number(c.outstanding_balance) > 0 ? 'stock-amber' : ''}>{formatMoney(c.outstanding_balance, currency)}</td>
                  <td><StatusBadge status={c.status} /></td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="select-btn" onClick={() => openHistory(c.id)}><History size={13} /> History</button>
                      {canWrite && (
                        <button type="button" className="row-menu" onClick={() => { setEditingId(c.id); setForm({ ...EMPTY, ...c, outstanding_balance: String(c.outstanding_balance || 0) }); setModalOpen(true); }}>
                          <Pencil size={15} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination pagination={pagination} onPageChange={setPage} />
      </section>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Customer' : 'Add Customer'}>
        <form onSubmit={handleSave} className="form-grid">
          <label className="field"><span>Customer Name *</span><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="field"><span>Phone</span><input value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
          <label className="field"><span>Email</span><input type="email" value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label className="field"><span>GSTIN</span><input value={form.gstin || ''} onChange={(e) => setForm({ ...form, gstin: e.target.value })} /></label>
          <label className="field full-span"><span>Address</span><input value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
          <div className="form-actions full-span">
            <button type="button" className="select-btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="primary-btn">Save Customer</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(historyData)} onClose={() => setHistoryData(null)} title={historyData ? `${historyData.customer.name} — Invoices` : ''} size="lg">
        {historyData && (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Invoice</th><th>Date</th><th>Items</th><th>Total</th><th>Payment</th></tr></thead>
              <tbody>
                {historyData.sales.length === 0 ? (
                  <tr><td colSpan={5} className="muted-cell">No sales recorded for this customer yet.</td></tr>
                ) : (
                  historyData.sales.map((s) => (
                    <tr key={s.id}>
                      <td><strong>{s.invoice_number}</strong></td>
                      <td>{formatDate(s.created_at)}</td>
                      <td>{s.item_count}</td>
                      <td>{formatMoney(s.total_amount, currency)}</td>
                      <td><StatusBadge status={s.payment_status} /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </>
  );
}

