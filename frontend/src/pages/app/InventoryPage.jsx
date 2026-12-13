import { useEffect, useState } from 'react';
import { ArrowLeftRight, Plus, Boxes, AlertTriangle, CalendarClock, Sparkles, History } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { businessService, extractErrorMessage, inventoryService, productService } from '../../services/api';
import { formatDate, formatDateTime, formatMoney, getStockStatus } from '../../utils/format';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import { useToast } from '../../components/common/ToastProvider';

export default function InventoryPage() {
  const { activeBusiness, hasPermission } = useAuth();
  const toast = useToast();
  const currency = activeBusiness?.currency || 'INR';
  const canWrite = hasPermission('inventory.write');

  const [tab, setTab] = useState('levels');
  const [levels, setLevels] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [warehouseFilter, setWarehouseFilter] = useState('');
  const [valuation, setValuation] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [expiring, setExpiring] = useState([]);
  const [reorderList, setReorderList] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustForm, setAdjustForm] = useState({
    product_id: '', warehouse_id: '', adjustment_type: 'adjustment_in', quantity: '1', batch_number: '', expiry_date: '', notes: '',
  });

  const [transferOpen, setTransferOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({
    from_warehouse_id: '', to_warehouse_id: '', product_id: '', quantity: '1', notes: '',
  });

  const loadAll = async () => {
    try {
      const [invRes, valRes, txRes, expRes, reoRes, whRes, prodRes] = await Promise.all([
        inventoryService.list({ page, limit: 20, warehouse_id: warehouseFilter || undefined }),
        inventoryService.valuation(),
        inventoryService.transactions({ limit: 30 }),
        inventoryService.expiring(60),
        inventoryService.reorderSuggestions(),
        businessService.listWarehouses(),
        productService.list({ limit: 100 }),
      ]);
      setLevels(invRes.items || []);
      setPagination(invRes.pagination);
      setValuation(valRes.summary || {});
      setTransactions(txRes.items || []);
      setExpiring(expRes.items || []);
      setReorderList(reoRes.items || []);
      setWarehouses(whRes.items || []);
      setProducts(prodRes.items || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    if (activeBusiness?.id) loadAll();
  }, [activeBusiness?.id, page, warehouseFilter]);

  const handleAdjust = async (e) => {
    e.preventDefault();
    try {
      await inventoryService.adjust({
        ...adjustForm,
        product_id: Number(adjustForm.product_id),
        warehouse_id: Number(adjustForm.warehouse_id),
        quantity: Number(adjustForm.quantity),
      });
      toast.success('Stock adjustment posted to immutable ledger');
      setAdjustOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    try {
      await inventoryService.transfer({
        from_warehouse_id: Number(transferForm.from_warehouse_id),
        to_warehouse_id: Number(transferForm.to_warehouse_id),
        notes: transferForm.notes,
        items: [{ product_id: Number(transferForm.product_id), quantity: Number(transferForm.quantity) }],
      });
      toast.success('Warehouse stock transfer completed');
      setTransferOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <>
      <PageHeader
        title="Inventory Control"
        subtitle="Multi-warehouse stock levels, immutable movement ledger, transfers & expiry tracking."
        actions={
          canWrite && (
            <>
              <button
                type="button"
                className="select-btn"
                onClick={() => {
                  setTransferForm({
                    from_warehouse_id: warehouses[0]?.id || '',
                    to_warehouse_id: warehouses[1]?.id || warehouses[0]?.id || '',
                    product_id: products[0]?.id || '',
                    quantity: '1',
                    notes: '',
                  });
                  setTransferOpen(true);
                }}
              >
                <ArrowLeftRight size={15} /> Transfer Stock
              </button>
              <button
                type="button"
                className="primary-btn"
                onClick={() => {
                  setAdjustForm({
                    product_id: products[0]?.id || '',
                    warehouse_id: warehouses[0]?.id || '',
                    adjustment_type: 'adjustment_in',
                    quantity: '1',
                    batch_number: '',
                    expiry_date: '',
                    notes: '',
                  });
                  setAdjustOpen(true);
                }}
              >
                <Plus size={16} /> Stock Adjustment
              </button>
            </>
          )
        }
      />

      <div className="stats-grid">
        <StatCard label="Cost Valuation" value={formatMoney(valuation?.cost_value || 0, currency)} icon={Boxes} tone="green" sublabel="at purchase cost" />
        <StatCard label="Retail Valuation" value={formatMoney(valuation?.retail_value || 0, currency)} icon={Boxes} tone="blue" sublabel="at selling price" />
        <StatCard label="Total Units" value={String(valuation?.total_units || 0)} icon={AlertTriangle} tone="amber" sublabel={`${valuation?.active_products || 0} active SKUs`} />
        <StatCard label="Expiring (60d)" value={String(expiring.length)} icon={CalendarClock} tone="violet" sublabel="batches requiring review" />
      </div>

      <div className="tabs-bar">
        <button type="button" className={tab === 'levels' ? 'tab active' : 'tab'} onClick={() => setTab('levels')}>
          <Boxes size={15} /> Stock Levels
        </button>
        <button type="button" className={tab === 'ledger' ? 'tab active' : 'tab'} onClick={() => setTab('ledger')}>
          <History size={15} /> Movement Ledger
        </button>
        <button type="button" className={tab === 'expiring' ? 'tab active' : 'tab'} onClick={() => setTab('expiring')}>
          <CalendarClock size={15} /> Expiry Batches ({expiring.length})
        </button>
        <button type="button" className={tab === 'reorder' ? 'tab active' : 'tab'} onClick={() => setTab('reorder')}>
          <Sparkles size={15} /> Smart Reorder ({reorderList.length})
        </button>
      </div>

      {tab === 'levels' && (
        <section className="panel">
          <div className="toolbar">
            <strong>Current Warehouse Stock</strong>
            <select className="select-btn" value={warehouseFilter} onChange={(e) => { setWarehouseFilter(e.target.value); setPage(1); }}>
              <option value="">All Warehouses</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>SKU</th>
                  <th>Warehouse</th>
                  <th>On Hand</th>
                  <th>Stock Value</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {levels.map((row) => (
                  <tr key={row.id}>
                    <td><strong>{row.product_name}</strong></td>
                    <td>{row.sku}</td>
                    <td>{row.warehouse_name}</td>
                    <td><strong>{row.quantity}</strong> {row.unit}</td>
                    <td>{formatMoney(Number(row.quantity) * Number(row.cost_price), currency)}</td>
                    <td><StatusBadge status={getStockStatus(row.quantity, row.minimum_stock)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination pagination={pagination} onPageChange={setPage} />
        </section>
      )}

      {tab === 'ledger' && (
        <section className="panel">
          <div className="panel-head">
            <div><h3>Immutable Stock Movement History</h3><p>Every movement records exact delta and balance after posting</p></div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Date</th><th>Product</th><th>Warehouse</th><th>Type</th><th>Change</th><th>Balance</th><th>Notes</th></tr>
              </thead>
              <tbody>
                {transactions.map((t) => (
                  <tr key={t.id}>
                    <td>{formatDateTime(t.created_at)}</td>
                    <td><strong>{t.product_name}</strong><br /><small className="muted">{t.sku}</small></td>
                    <td>{t.warehouse_name}</td>
                    <td><StatusBadge status={t.transaction_type} /></td>
                    <td className={Number(t.quantity_change) >= 0 ? 'stock-green' : 'stock-red'}>
                      <strong>{Number(t.quantity_change) > 0 ? `+${t.quantity_change}` : t.quantity_change}</strong>
                    </td>
                    <td><strong>{t.balance_after}</strong> {t.unit}</td>
                    <td>{t.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'expiring' && (
        <section className="panel">
          <div className="panel-head"><div><h3>Batches Approaching Expiry</h3><p>Next 60 days across all warehouses</p></div></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Product</th><th>Batch #</th><th>Warehouse</th><th>Quantity</th><th>Expiry Date</th><th>Days Left</th></tr></thead>
              <tbody>
                {expiring.length === 0 ? (
                  <tr><td colSpan={6} className="muted-cell">No batches expiring within 60 days.</td></tr>
                ) : (
                  expiring.map((b) => (
                    <tr key={b.id}>
                      <td><strong>{b.product_name}</strong></td>
                      <td>{b.batch_number}</td>
                      <td>{b.warehouse_name}</td>
                      <td>{b.quantity} {b.unit}</td>
                      <td>{formatDate(b.expiry_date)}</td>
                      <td><b className={b.days_to_expiry <= 10 ? 'stock-red' : 'stock-amber'}>{b.days_to_expiry} days</b></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'reorder' && (
        <section className="panel">
          <div className="panel-head"><div><h3>Smart Reorder Engine</h3><p>Formula: (Avg Daily Sales × Lead Time) + Safety Stock</p></div></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Product</th><th>Current Stock</th><th>Avg Daily Sales</th><th>Reorder Point</th><th>Recommended Order</th><th>Est. Purchase Cost</th></tr></thead>
              <tbody>
                {reorderList.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.name}</strong><br /><small className="muted">{r.sku}</small></td>
                    <td>{r.current_stock} {r.unit}</td>
                    <td>{r.avg_daily_sales}/day</td>
                    <td>{r.reorderPoint}</td>
                    <td><strong className="stock-amber">{r.recommendedOrderQty} {r.unit}</strong></td>
                    <td>{formatMoney(r.estimated_cost, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Stock Adjustment Modal */}
      <Modal open={adjustOpen} onClose={() => setAdjustOpen(false)} title="Post Stock Adjustment">
        <form onSubmit={handleAdjust} className="form-grid">
          <label className="field">
            <span>Product *</span>
            <select required value={adjustForm.product_id} onChange={(e) => setAdjustForm({ ...adjustForm, product_id: e.target.value })}>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
            </select>
          </label>
          <label className="field">
            <span>Warehouse *</span>
            <select required value={adjustForm.warehouse_id} onChange={(e) => setAdjustForm({ ...adjustForm, warehouse_id: e.target.value })}>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Movement Type *</span>
            <select value={adjustForm.adjustment_type} onChange={(e) => setAdjustForm({ ...adjustForm, adjustment_type: e.target.value })}>
              <option value="adjustment_in">Stock In (+)</option>
              <option value="opening_stock">Opening Stock (+)</option>
              <option value="adjustment_out">Manual Deduction (-)</option>
              <option value="damaged">Damaged Goods (-)</option>
              <option value="expired">Expired Write-off (-)</option>
            </select>
          </label>
          <label className="field">
            <span>Quantity *</span>
            <input type="number" step="0.001" min="0.001" required value={adjustForm.quantity} onChange={(e) => setAdjustForm({ ...adjustForm, quantity: e.target.value })} />
          </label>
          <label className="field full-span">
            <span>Notes / Reason</span>
            <input value={adjustForm.notes} onChange={(e) => setAdjustForm({ ...adjustForm, notes: e.target.value })} placeholder="Cycle count correction, damaged package, etc." />
          </label>
          <div className="form-actions full-span">
            <button type="button" className="select-btn" onClick={() => setAdjustOpen(false)}>Cancel</button>
            <button type="submit" className="primary-btn">Post Adjustment</button>
          </div>
        </form>
      </Modal>

      {/* Transfer Stock Modal */}
      <Modal open={transferOpen} onClose={() => setTransferOpen(false)} title="Inter-Warehouse Stock Transfer">
        <form onSubmit={handleTransfer} className="form-grid">
          <label className="field">
            <span>From Warehouse *</span>
            <select required value={transferForm.from_warehouse_id} onChange={(e) => setTransferForm({ ...transferForm, from_warehouse_id: e.target.value })}>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>To Warehouse *</span>
            <select required value={transferForm.to_warehouse_id} onChange={(e) => setTransferForm({ ...transferForm, to_warehouse_id: e.target.value })}>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Product *</span>
            <select required value={transferForm.product_id} onChange={(e) => setTransferForm({ ...transferForm, product_id: e.target.value })}>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
            </select>
          </label>
          <label className="field">
            <span>Quantity *</span>
            <input type="number" step="0.001" min="0.001" required value={transferForm.quantity} onChange={(e) => setTransferForm({ ...transferForm, quantity: e.target.value })} />
          </label>
          <label className="field full-span">
            <span>Transfer Notes</span>
            <input value={transferForm.notes} onChange={(e) => setTransferForm({ ...transferForm, notes: e.target.value })} placeholder="Branch restock transfer" />
          </label>
          <div className="form-actions full-span">
            <button type="button" className="select-btn" onClick={() => setTransferOpen(false)}>Cancel</button>
            <button type="submit" className="primary-btn">Complete Transfer</button>
          </div>
        </form>
      </Modal>
    </>
  );
}

