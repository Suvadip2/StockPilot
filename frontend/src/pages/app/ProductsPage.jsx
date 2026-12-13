import { useEffect, useState } from 'react';
import { Plus, Search, Package, Barcode, Pencil, Archive, Tag, Printer } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { businessService, extractErrorMessage, productService } from '../../services/api';
import { formatMoney, getStockStatus } from '../../utils/format';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import BarcodeSvg from '../../components/common/BarcodeSvg';
import { useToast } from '../../components/common/ToastProvider';

const EMPTY_FORM = {
  name: '',
  sku: '',
  barcode: '',
  category_id: '',
  description: '',
  cost_price: '',
  selling_price: '',
  tax_rate: '18',
  unit: 'pcs',
  minimum_stock: '10',
  lead_time_days: '3',
  safety_stock: '5',
  track_expiry: false,
  opening_stock: '0',
  warehouse_id: '',
  batch_number: '',
  expiry_date: '',
};

export default function ProductsPage() {
  const { activeBusiness, hasPermission } = useAuth();
  const toast = useToast();
  const currency = activeBusiness?.currency || 'INR';
  const canWrite = hasPermission('products.write');

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [categories, setCategories] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [stockFilter, setStockFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [variants, setVariants] = useState([]);
  const [saving, setSaving] = useState(false);

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCat, setNewCat] = useState({ name: '', description: '' });

  const [barcodeItem, setBarcodeItem] = useState(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [prodRes, catRes, whRes] = await Promise.all([
        productService.list({ page, limit: 15, search, category_id: categoryFilter || undefined, stock_status: stockFilter || undefined }),
        productService.listCategories(),
        businessService.listWarehouses(),
      ]);
      setItems(prodRes.items || []);
      setPagination(prodRes.pagination);
      setCategories(catRes.items || []);
      setWarehouses(whRes.items || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeBusiness?.id) loadData();
  }, [activeBusiness?.id, page, search, categoryFilter, stockFilter]);

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, warehouse_id: warehouses[0]?.id || '' });
    setVariants([]);
    setModalOpen(true);
  };

  const openEdit = async (product) => {
    try {
      const res = await productService.get(product.id);
      const p = res.product;
      setEditingId(p.id);
      setForm({
        name: p.name,
        sku: p.sku,
        barcode: p.barcode || '',
        category_id: p.category_id || '',
        description: p.description || '',
        cost_price: String(p.cost_price),
        selling_price: String(p.selling_price),
        tax_rate: String(p.tax_rate),
        unit: p.unit,
        minimum_stock: String(p.minimum_stock),
        lead_time_days: String(p.lead_time_days),
        safety_stock: String(p.safety_stock),
        track_expiry: Boolean(p.track_expiry),
        opening_stock: '0',
        warehouse_id: '',
        batch_number: '',
        expiry_date: '',
      });
      setVariants(p.variants || []);
      setModalOpen(true);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        category_id: form.category_id ? Number(form.category_id) : null,
        cost_price: Number(form.cost_price),
        selling_price: Number(form.selling_price),
        tax_rate: Number(form.tax_rate || 0),
        minimum_stock: Number(form.minimum_stock || 0),
        lead_time_days: Number(form.lead_time_days || 3),
        safety_stock: Number(form.safety_stock || 5),
        opening_stock: Number(form.opening_stock || 0),
        warehouse_id: form.warehouse_id ? Number(form.warehouse_id) : undefined,
        sku: form.sku || undefined,
        barcode: form.barcode || undefined,
        variants,
      };
      if (editingId) {
        delete payload.opening_stock;
        delete payload.warehouse_id;
        await productService.update(editingId, payload);
        toast.success('Product updated');
      } else {
        await productService.create(payload);
        toast.success('Product added to catalog');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (product) => {
    try {
      await productService.archive(product.id);
      toast.success(`Archived "${product.name}"`);
      await loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    try {
      await productService.createCategory(newCat);
      toast.success('Category created');
      setNewCat({ name: '', description: '' });
      setCatModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <>
      <PageHeader
        title="Products & Catalog"
        subtitle="Manage SKUs, barcodes, pricing, variants, and reorder thresholds."
        actions={
          canWrite && (
            <>
              <button type="button" className="select-btn" onClick={() => setCatModalOpen(true)}>
                <Tag size={15} /> Categories
              </button>
              <button type="button" className="primary-btn" onClick={openCreate}>
                <Plus size={17} /> Add Product
              </button>
            </>
          )
        }
      />

      <section className="panel">
        <div className="toolbar wrap">
          <div className="inline-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search name, SKU, or barcode..."
            />
          </div>
          <div className="toolbar-filters">
            <select className="select-btn" value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}>
              <option value="">All Categories</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select className="select-btn" value={stockFilter} onChange={(e) => { setStockFilter(e.target.value); setPage(1); }}>
              <option value="">All Stock States</option>
              <option value="in_stock">In Stock</option>
              <option value="low_stock">Low Stock</option>
              <option value="out_of_stock">Out of Stock</option>
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>SKU / Barcode</th>
                <th>Category</th>
                <th>Cost / Sell</th>
                <th>Stock</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="muted-cell">Loading products...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={7} className="muted-cell">No products matched your filter.</td></tr>
              ) : (
                items.map((p) => {
                  const status = getStockStatus(p.total_stock, p.minimum_stock);
                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="table-product">
                          <div className="product-thumb" style={{ background: '#e8f4ef' }}><Package size={17} /></div>
                          <div>
                            <strong>{p.name}</strong>
                            <br /><small className="muted">GST {p.tax_rate}% · Min {p.minimum_stock} {p.unit}</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <strong>{p.sku}</strong>
                        <br /><small className="muted">{p.barcode || '—'}</small>
                      </td>
                      <td>{p.category_name || 'Uncategorized'}</td>
                      <td>
                        <small className="muted">{formatMoney(p.cost_price, currency)}</small>
                        <br /><strong>{formatMoney(p.selling_price, currency)}</strong>
                      </td>
                      <td><strong>{p.total_stock}</strong> {p.unit}</td>
                      <td><StatusBadge status={status} /></td>
                      <td>
                        <div className="row-actions">
                          <button type="button" className="row-menu" title="Barcode Label" onClick={() => setBarcodeItem(p)}>
                            <Barcode size={16} />
                          </button>
                          {canWrite && (
                            <>
                              <button type="button" className="row-menu" title="Edit" onClick={() => openEdit(p)}>
                                <Pencil size={15} />
                              </button>
                              <button type="button" className="row-menu danger" title="Archive" onClick={() => handleArchive(p)}>
                                <Archive size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pagination pagination={pagination} onPageChange={setPage} />
      </section>

      {/* Add/Edit Product Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Product' : 'Add New Product'}
        subtitle="Leave SKU or barcode blank to auto-generate unique codes"
        size="lg"
      >
        <form onSubmit={handleSave} className="form-grid">
          <label className="field">
            <span>Product Name *</span>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label className="field">
            <span>Category</span>
            <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
              <option value="">Uncategorized</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>SKU (optional)</span>
            <input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="Auto-generated if blank" />
          </label>
          <label className="field">
            <span>Barcode (optional)</span>
            <input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} placeholder="EAN-13 auto-generated if blank" />
          </label>
          <label className="field">
            <span>Cost Price *</span>
            <input type="number" step="0.01" min="0" required value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} />
          </label>
          <label className="field">
            <span>Selling Price *</span>
            <input type="number" step="0.01" min="0" required value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} />
          </label>
          <label className="field">
            <span>Tax / GST Rate (%)</span>
            <input type="number" step="0.01" min="0" max="100" value={form.tax_rate} onChange={(e) => setForm({ ...form, tax_rate: e.target.value })} />
          </label>
          <label className="field">
            <span>Unit of Measure</span>
            <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="pcs, kg, bottle, box" />
          </label>
          <label className="field">
            <span>Minimum Stock Alert Threshold</span>
            <input type="number" step="0.001" min="0" value={form.minimum_stock} onChange={(e) => setForm({ ...form, minimum_stock: e.target.value })} />
          </label>
          <label className="field">
            <span>Supplier Lead Time (days)</span>
            <input type="number" min="1" value={form.lead_time_days} onChange={(e) => setForm({ ...form, lead_time_days: e.target.value })} />
          </label>

          {!editingId && (
            <>
              <label className="field">
                <span>Opening Stock Quantity</span>
                <input type="number" step="0.001" min="0" value={form.opening_stock} onChange={(e) => setForm({ ...form, opening_stock: e.target.value })} />
              </label>
              <label className="field">
                <span>Target Warehouse</span>
                <select value={form.warehouse_id} onChange={(e) => setForm({ ...form, warehouse_id: e.target.value })}>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </label>
            </>
          )}

          <label className="field checkbox-field full-span">
            <input type="checkbox" checked={form.track_expiry} onChange={(e) => setForm({ ...form, track_expiry: e.target.checked })} />
            <span>Enable batch & expiry date tracking for this product</span>
          </label>

          {!editingId && form.track_expiry && (
            <>
              <label className="field">
                <span>Initial Batch #</span>
                <input value={form.batch_number} onChange={(e) => setForm({ ...form, batch_number: e.target.value })} />
              </label>
              <label className="field">
                <span>Expiry Date</span>
                <input type="date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} />
              </label>
            </>
          )}

          <div className="full-span variants-box">
            <div className="variants-head">
              <strong>Product Variants (Size / Colour)</strong>
              <button
                type="button"
                className="select-btn"
                onClick={() => setVariants([...variants, { variant_name: 'Size', variant_value: '', sku_suffix: '', additional_price: 0 }])}
              >
                <Plus size={14} /> Add Variant
              </button>
            </div>
            {variants.map((v, idx) => (
              <div className="variant-row" key={idx}>
                <input placeholder="Option (e.g. Size)" value={v.variant_name} onChange={(e) => {
                  const next = [...variants]; next[idx].variant_name = e.target.value; setVariants(next);
                }} />
                <input placeholder="Value (e.g. Large)" value={v.variant_value} onChange={(e) => {
                  const next = [...variants]; next[idx].variant_value = e.target.value; setVariants(next);
                }} />
                <input type="number" placeholder="+Price" value={v.additional_price} onChange={(e) => {
                  const next = [...variants]; next[idx].additional_price = Number(e.target.value); setVariants(next);
                }} />
                <button type="button" className="text-btn danger" onClick={() => setVariants(variants.filter((_, i) => i !== idx))}>Remove</button>
              </div>
            ))}
          </div>

          <div className="form-actions full-span">
            <button type="button" className="select-btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="primary-btn" disabled={saving}>
              {saving ? 'Saving...' : editingId ? 'Update Product' : 'Create Product'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Categories Modal */}
      <Modal open={catModalOpen} onClose={() => setCatModalOpen(false)} title="Manage Categories" size="sm">
        <form onSubmit={handleCreateCategory} className="auth-form">
          <label className="field">
            <span>New Category Name *</span>
            <input required value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} />
          </label>
          <button type="submit" className="primary-btn full">Add Category</button>
        </form>
        <div className="cat-list">
          {categories.map((c) => (
            <div key={c.id} className="cat-chip">
              <span>{c.name}</span>
              <small>{c.product_count} items</small>
            </div>
          ))}
        </div>
      </Modal>

      {/* Barcode Label Print Modal */}
      <Modal open={Boolean(barcodeItem)} onClose={() => setBarcodeItem(null)} title="Barcode Label" size="sm">
        {barcodeItem && (
          <div className="barcode-preview-card">
            <strong>{activeBusiness?.name}</strong>
            <p>{barcodeItem.name} · {formatMoney(barcodeItem.selling_price, currency)}</p>
            <BarcodeSvg value={barcodeItem.barcode || barcodeItem.sku} />
            <button type="button" className="primary-btn full" onClick={() => window.print()}>
              <Printer size={15} /> Print Label
            </button>
          </div>
        )}
      </Modal>
    </>
  );
}

