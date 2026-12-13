import { useEffect, useState } from 'react';
import { Plus, Search, Pencil, History } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage, supplierService } from '../../services/api';
import { formatDate, formatMoney } from '../../utils/format';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import { useToast } from '../../components/common/ToastProvider';

const EMPTY = { name: '', contact_person: '', email: '', phone: '', gstin: '', address: '', outstanding_balance: '0', status: 'active' };

export default function SuppliersPage() {
  const { activeBusiness, hasPermission } = useAuth();
  const toast = useToast();
  const currency = activeBusiness?.currency || 'INR';
  const canWrite = hasPermission('suppliers.write');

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
      const res = await supplierService.list({ page, limit: 15, search });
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
        await supplierService.update(editingId, payload);
        toast.success('Supplier updated');
      } else {
        await supplierService.create(payload);
        toast.success('Supplier added');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const openHistory = async (id) => {
    try {
      const res = await supplierService.history(id);
      setHistoryData(res);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <>
      <PageHeader
        title="Suppliers"
        subtitle="Vendor directory, GST details, purchase volume, and payable balances."
        actions={
          canWrite && (
            <button type="button" className="primary-btn" onClick={() => { setEditingId(null); setForm(EMPTY); setModalOpen(true); }}>
              <Plus size={16} /> Add Supplier
            </button>
          )
        }
      />

      <section className="panel">
        <div className="toolbar">
          <div className="inline-search">
            <Search size={16} />
            <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search suppliers..." />
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Supplier</th><th>Contact</th><th>Orders</th><th>Total Purchased</th><th>Outstanding</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {items.map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.name}</strong><br /><small className="muted">{s.gstin || 'No GSTIN'}</small></td>
                  <td>{s.contact_person || '—'}<br /><small className="muted">{s.phone || s.email || '—'}</small></td>
                  <td>{s.total_orders}</td>
                  <td><strong>{formatMoney(s.total_purchased, currency)}</strong></td>
                  <td className={Number(s.outstanding_balance) > 0 ? 'stock-amber' : ''}>{formatMoney(s.outstanding_balance, currency)}</td>
                  <td><StatusBadge status={s.status} /></td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="select-btn" onClick={() => openHistory(s.id)}><History size={13} /> History</button>
                      {canWrite && (
                        <button type="button" className="row-menu" onClick={() => { setEditingId(s.id); setForm({ ...EMPTY, ...s, outstanding_balance: String(s.outstanding_balance || 0) }); setModalOpen(true); }}>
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Supplier' : 'Add Supplier'}>
        <form onSubmit={handleSave} className="form-grid">
          <label className="field"><span>Supplier Name *</span><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="field"><span>Contact Person</span><input value={form.contact_person || ''} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} /></label>
          <label className="field"><span>Phone</span><input value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
          <label className="field"><span>Email</span><input type="email" value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label className="field"><span>GSTIN</span><input value={form.gstin || ''} onChange={(e) => setForm({ ...form, gstin: e.target.value })} /></label>
          <label className="field"><span>Outstanding Payable</span><input type="number" step="0.01" min="0" value={form.outstanding_balance} onChange={(e) => setForm({ ...form, outstanding_balance: e.target.value })} /></label>
          <label className="field full-span"><span>Address</span><input value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
          <div className="form-actions full-span">
            <button type="button" className="select-btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="primary-btn">Save Supplier</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(historyData)} onClose={() => setHistoryData(null)} title={historyData ? `${historyData.supplier.name} — Purchase History` : ''} size="lg">
        {historyData && (
          <div className="table-wrap">
            <table>
              <thead><tr><th>PO #</th><th>Date</th><th>Warehouse</th><th>Total</th><th>Status</th></tr></thead>
              <tbody>
                {historyData.orders.length === 0 ? (
                  <tr><td colSpan={5} className="muted-cell">No purchase orders placed yet.</td></tr>
                ) : (
                  historyData.orders.map((o) => (
                    <tr key={o.id}>
                      <td><strong>{o.order_number}</strong></td>
                      <td>{formatDate(o.order_date)}</td>
                      <td>{o.warehouse_name}</td>
                      <td>{formatMoney(o.total_amount, currency)}</td>
                      <td><StatusBadge status={o.status} /></td>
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

