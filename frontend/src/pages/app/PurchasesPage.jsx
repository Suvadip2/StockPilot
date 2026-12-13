import { useEffect, useState } from 'react';
import { Plus, Search, PackageCheck, Eye, RotateCcw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { businessService, extractErrorMessage, productService, purchaseService, supplierService } from '../../services/api';
import { formatDate, formatMoney } from '../../utils/format';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import { useToast } from '../../components/common/ToastProvider';

export default function PurchasesPage() {
  const { activeBusiness, hasPermission } = useAuth();
  const toast = useToast();
  const currency = activeBusiness?.currency || 'INR';
  const canWrite = hasPermission('purchases.write');

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [suppliers, setSuppliers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);

  const [createOpen, setCreateOpen] = useState(false);
  const [poForm, setPoForm] = useState({
    supplier_id: '', warehouse_id: '', status: 'ordered', expected_date: '', tax_amount: '0', notes: '',
    items: [{ product_id: '', quantity: '10', unit_cost: '0' }],
  });

  const [detailPo, setDetailPo] = useState(null);
  const [receiveLines, setReceiveLines] = useState([]);
  const [receiving, setReceiving] = useState(false);

  const loadData = async () => {
    try {
      const [poRes, supRes, whRes, prodRes] = await Promise.all([
        purchaseService.list({ page, limit: 15, search, status: statusFilter || undefined }),
        supplierService.list({ limit: 100 }),
        businessService.listWarehouses(),
        productService.list({ limit: 100 }),
      ]);
      setItems(poRes.items || []);
      setPagination(poRes.pagination);
      setSuppliers(supRes.items || []);
      setWarehouses(whRes.items || []);
      setProducts(prodRes.items || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    if (activeBusiness?.id) loadData();
  }, [activeBusiness?.id, page, search, statusFilter]);

  const openCreateModal = () => {
    const firstProd = products[0];
    setPoForm({
      supplier_id: suppliers[0]?.id || '',
      warehouse_id: warehouses[0]?.id || '',
      status: 'ordered',
      expected_date: '',
      tax_amount: '0',
      notes: '',
      items: [{
        product_id: firstProd?.id || '',
        quantity: '10',
        unit_cost: firstProd ? String(firstProd.cost_price) : '0',
      }],
    });
    setCreateOpen(true);
  };

  const handleCreatePo = async (e) => {
    e.preventDefault();
    try {
      await purchaseService.create({
        supplier_id: Number(poForm.supplier_id),
        warehouse_id: Number(poForm.warehouse_id),
        status: poForm.status,
        expected_date: poForm.expected_date || null,
        tax_amount: Number(poForm.tax_amount || 0),
        notes: poForm.notes,
        items: poForm.items.map((l) => ({
          product_id: Number(l.product_id),
          quantity: Number(l.quantity),
          unit_cost: Number(l.unit_cost),
        })),
      });
      toast.success('Purchase order created');
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const openDetail = async (poId) => {
    try {
      const res = await purchaseService.get(poId);
      setDetailPo(res.purchase);
      setReceiveLines(
        (res.purchase.items || []).map((item) => ({
          purchase_order_item_id: item.id,
          product_name: item.product_name,
          ordered: Number(item.quantity),
          received: Number(item.received_quantity),
          receive_now: Math.max(0, Number(item.quantity) - Number(item.received_quantity)),
          batch_number: '',
          expiry_date: '',
        }))
      );
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleReceive = async (e) => {
    e.preventDefault();
    const toReceive = receiveLines
      .filter((l) => Number(l.receive_now) > 0)
      .map((l) => ({
        purchase_order_item_id: l.purchase_order_item_id,
        received_quantity: Number(l.receive_now),
        batch_number: l.batch_number || null,
        expiry_date: l.expiry_date || null,
      }));
    if (toReceive.length === 0) {
      toast.error('Enter at least one quantity to receive');
      return;
    }

    setReceiving(true);
    try {
      const res = await purchaseService.receive(detailPo.id, { items: toReceive });
      toast.success(`Goods receipt ${res.receiptNumber} recorded (${res.status.replace('_', ' ')})`);
      await openDetail(detailPo.id);
      await loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setReceiving(false);
    }
  };

  const handleQuickReturn = async (item) => {
    if (Number(item.received_quantity) <= 0) return;
    try {
      const res = await purchaseService.returnGoods(detailPo.id, {
        reason: 'Supplier return from PO detail',
        items: [{ product_id: item.product_id, quantity: 1, unit_cost: item.unit_cost }],
      });
      toast.success(`Returned 1 unit (${res.returnNumber})`);
      await openDetail(detailPo.id);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const poSubtotal = poForm.items.reduce((sum, l) => sum + Number(l.quantity || 0) * Number(l.unit_cost || 0), 0);

  return (
    <>
      <PageHeader
        title="Purchase Orders"
        subtitle="Create supplier purchase orders, receive partial or full deliveries, and manage returns."
        actions={
          canWrite && (
            <button type="button" className="primary-btn" onClick={openCreateModal}>
              <Plus size={16} /> New Purchase Order
            </button>
          )
        }
      />

      <section className="panel">
        <div className="toolbar wrap">
          <div className="inline-search">
            <Search size={16} />
            <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search PO # or supplier..." />
          </div>
          <select className="select-btn" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="ordered">Ordered</option>
            <option value="partially_received">Partially Received</option>
            <option value="received">Received</option>
          </select>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>PO Number</th><th>Supplier</th><th>Warehouse</th><th>Order Date</th><th>Items</th><th>Total</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr><td colSpan={8} className="muted-cell">No purchase orders found.</td></tr>
              ) : (
                items.map((po) => (
                  <tr key={po.id}>
                    <td><strong>{po.order_number}</strong></td>
                    <td>{po.supplier_name}</td>
                    <td>{po.warehouse_name}</td>
                    <td>{formatDate(po.order_date)}</td>
                    <td>{po.item_count}</td>
                    <td><strong>{formatMoney(po.total_amount, currency)}</strong></td>
                    <td><StatusBadge status={po.status} /></td>
                    <td>
                      <button type="button" className="select-btn" onClick={() => openDetail(po.id)}>
                        <Eye size={14} /> {po.status === 'ordered' || po.status === 'partially_received' ? 'Receive' : 'View'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination pagination={pagination} onPageChange={setPage} />
      </section>

      {/* Create PO Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Purchase Order" size="lg">
        <form onSubmit={handleCreatePo} className="form-grid">
          <label className="field">
            <span>Supplier *</span>
            <select required value={poForm.supplier_id} onChange={(e) => setPoForm({ ...poForm, supplier_id: e.target.value })}>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Receiving Warehouse *</span>
            <select required value={poForm.warehouse_id} onChange={(e) => setPoForm({ ...poForm, warehouse_id: e.target.value })}>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Expected Delivery Date</span>
            <input type="date" value={poForm.expected_date} onChange={(e) => setPoForm({ ...poForm, expected_date: e.target.value })} />
          </label>
          <label className="field">
            <span>Tax Amount</span>
            <input type="number" step="0.01" min="0" value={poForm.tax_amount} onChange={(e) => setPoForm({ ...poForm, tax_amount: e.target.value })} />
          </label>

          <div className="full-span variants-box">
            <div className="variants-head">
              <strong>Order Line Items</strong>
              <button
                type="button"
                className="select-btn"
                onClick={() => {
                  const p = products[0];
                  setPoForm({
                    ...poForm,
                    items: [...poForm.items, { product_id: p?.id || '', quantity: '1', unit_cost: p ? String(p.cost_price) : '0' }],
                  });
                }}
              >
                <Plus size={14} /> Add Line
              </button>
            </div>
            {poForm.items.map((line, idx) => (
              <div className="variant-row po-line-row" key={idx}>
                <select
                  value={line.product_id}
                  onChange={(e) => {
                    const p = products.find((x) => String(x.id) === e.target.value);
                    const next = [...poForm.items];
                    next[idx].product_id = e.target.value;
                    if (p) next[idx].unit_cost = String(p.cost_price);
                    setPoForm({ ...poForm, items: next });
                  }}
                >
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
                </select>
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  placeholder="Qty"
                  value={line.quantity}
                  onChange={(e) => {
                    const next = [...poForm.items]; next[idx].quantity = e.target.value; setPoForm({ ...poForm, items: next });
                  }}
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Unit Cost"
                  value={line.unit_cost}
                  onChange={(e) => {
                    const next = [...poForm.items]; next[idx].unit_cost = e.target.value; setPoForm({ ...poForm, items: next });
                  }}
                />
                {poForm.items.length > 1 && (
                  <button type="button" className="text-btn danger" onClick={() => setPoForm({ ...poForm, items: poForm.items.filter((_, i) => i !== idx) })}>
                    Remove
                  </button>
                )}
              </div>
            ))}
            <div className="po-total-bar">
              <span>Estimated Total (incl. tax):</span>
              <strong>{formatMoney(poSubtotal + Number(poForm.tax_amount || 0), currency)}</strong>
            </div>
          </div>

          <div className="form-actions full-span">
            <button type="button" className="select-btn" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" className="primary-btn">Create Purchase Order</button>
          </div>
        </form>
      </Modal>

      {/* PO Detail & Receive Goods Modal */}
      <Modal
        open={Boolean(detailPo)}
        onClose={() => setDetailPo(null)}
        title={detailPo ? `Purchase Order ${detailPo.order_number}` : ''}
        subtitle={detailPo ? `${detailPo.supplier_name} → ${detailPo.warehouse_name}` : ''}
        size="lg"
      >
        {detailPo && (
          <div className="po-detail">
            <div className="po-meta">
              <span>Status: <StatusBadge status={detailPo.status} /></span>
              <span>Total: <strong>{formatMoney(detailPo.total_amount, currency)}</strong></span>
              <span>Date: {formatDate(detailPo.order_date)}</span>
            </div>

            {canWrite && ['ordered', 'partially_received', 'draft'].includes(detailPo.status) ? (
              <form onSubmit={handleReceive}>
                <h4 className="subhead"><PackageCheck size={16} /> Receive Goods (Supports Partial Delivery)</h4>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Product</th><th>Ordered</th><th>Received</th><th>Receive Now</th><th>Batch #</th><th>Expiry</th></tr></thead>
                    <tbody>
                      {receiveLines.map((line, idx) => (
                        <tr key={line.purchase_order_item_id}>
                          <td><strong>{line.product_name}</strong></td>
                          <td>{line.ordered}</td>
                          <td>{line.received}</td>
                          <td>
                            <input
                              type="number"
                              step="0.001"
                              min="0"
                              max={Math.max(0, line.ordered - line.received)}
                              className="compact-input"
                              value={line.receive_now}
                              onChange={(e) => {
                                const next = [...receiveLines]; next[idx].receive_now = e.target.value; setReceiveLines(next);
                              }}
                            />
                          </td>
                          <td>
                            <input
                              placeholder="Optional"
                              className="compact-input"
                              value={line.batch_number}
                              onChange={(e) => {
                                const next = [...receiveLines]; next[idx].batch_number = e.target.value; setReceiveLines(next);
                              }}
                            />
                          </td>
                          <td>
                            <input
                              type="date"
                              className="compact-input"
                              value={line.expiry_date}
                              onChange={(e) => {
                                const next = [...receiveLines]; next[idx].expiry_date = e.target.value; setReceiveLines(next);
                              }}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="form-actions" style={{ marginTop: 14 }}>
                  <button type="submit" className="primary-btn" disabled={receiving}>
                    <PackageCheck size={15} /> {receiving ? 'Receiving...' : 'Post Goods Receipt & Update Stock'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Product</th><th>Ordered</th><th>Received</th><th>Unit Cost</th><th>Return</th></tr></thead>
                  <tbody>
                    {(detailPo.items || []).map((item) => (
                      <tr key={item.id}>
                        <td><strong>{item.product_name}</strong></td>
                        <td>{item.quantity}</td>
                        <td>{item.received_quantity}</td>
                        <td>{formatMoney(item.unit_cost, currency)}</td>
                        <td>
                          {canWrite && Number(item.received_quantity) > 0 && (
                            <button type="button" className="select-btn" onClick={() => handleQuickReturn(item)}>
                              <RotateCcw size={13} /> Return 1
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}

