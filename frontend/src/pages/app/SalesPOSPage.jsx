import { useEffect, useState } from 'react';
import {
  ShoppingCart, Barcode, Plus, Minus, Trash2, Printer, CreditCard, RotateCcw, Search, Receipt
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  businessService, customerService, extractErrorMessage, productService, salesService
} from '../../services/api';
import { formatDateTime, formatMoney } from '../../utils/format';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import { useToast } from '../../components/common/ToastProvider';

export default function SalesPOSPage() {
  const { activeBusiness, hasPermission } = useAuth();
  const toast = useToast();
  const currency = activeBusiness?.currency || 'INR';
  const canWrite = hasPermission('sales.write');

  const [tab, setTab] = useState(canWrite ? 'pos' : 'history');

  // POS State
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [posSearch, setPosSearch] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [cart, setCart] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState('');
  const [selectedWarehouse, setSelectedWarehouse] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [checkingOut, setCheckingOut] = useState(false);

  // History State
  const [sales, setSales] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [historySearch, setHistorySearch] = useState('');
  const [invoiceData, setInvoiceData] = useState(null);
  const [paymentSale, setPaymentSale] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('upi');

  const loadPosRefs = async () => {
    try {
      const [prodRes, custRes, whRes] = await Promise.all([
        productService.list({ limit: 100 }),
        customerService.list({ limit: 100 }),
        businessService.listWarehouses(),
      ]);
      setProducts(prodRes.items || []);
      setCustomers(custRes.items || []);
      setWarehouses(whRes.items || []);
      if (!selectedWarehouse && whRes.items?.[0]) {
        setSelectedWarehouse(String(whRes.items[0].id));
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const loadSales = async () => {
    try {
      const res = await salesService.list({ page, limit: 15, search: historySearch });
      setSales(res.items || []);
      setPagination(res.pagination);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    if (activeBusiness?.id) {
      loadPosRefs();
      loadSales();
    }
  }, [activeBusiness?.id, page, historySearch]);

  const addToCart = (product) => {
    if (Number(product.total_stock) <= 0) {
      toast.error(`"${product.name}" is currently out of stock`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product_id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        if (next[idx].quantity + 1 > Number(product.total_stock)) {
          toast.error(`Only ${product.total_stock} ${product.unit} available`);
          return prev;
        }
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          product_id: product.id,
          name: product.name,
          sku: product.sku,
          unit: product.unit,
          unit_price: Number(product.selling_price),
          tax_rate: Number(product.tax_rate || 0),
          max_stock: Number(product.total_stock),
          quantity: 1,
        },
      ];
    });
  };

  const handleBarcodeScan = async (e) => {
    e.preventDefault();
    const code = barcodeInput.trim();
    if (!code) return;
    try {
      const res = await productService.byBarcode(code);
      addToCart(res.product);
      setBarcodeInput('');
      toast.success(`Scanned: ${res.product.name}`);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Barcode not found'));
    }
  };

  const updateCartQty = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.product_id !== productId) return c;
          const nextQty = c.quantity + delta;
          if (nextQty > c.max_stock) {
            toast.error(`Maximum available stock is ${c.max_stock}`);
            return c;
          }
          return { ...c, quantity: nextQty };
        })
        .filter((c) => c.quantity > 0)
    );
  };

  const subtotal = cart.reduce((s, c) => s + c.unit_price * c.quantity, 0);
  const taxTotal = cart.reduce((s, c) => s + (c.unit_price * c.quantity * c.tax_rate) / 100, 0);
  const grandTotal = Math.max(0, subtotal + taxTotal - Number(discountAmount || 0));

  const handleCheckout = async () => {
    if (cart.length === 0) return toast.error('Add items to cart first');
    setCheckingOut(true);
    try {
      const res = await salesService.create({
        warehouse_id: selectedWarehouse ? Number(selectedWarehouse) : undefined,
        customer_id: selectedCustomer ? Number(selectedCustomer) : null,
        discount_amount: Number(discountAmount || 0),
        payment_method: paymentMethod,
        items: cart.map((c) => ({
          product_id: c.product_id,
          quantity: c.quantity,
          unit_price: c.unit_price,
        })),
      });
      toast.success(`Invoice ${res.sale.invoice_number} created!`);
      setCart([]);
      setDiscountAmount('0');
      const inv = await salesService.invoice(res.sale.id);
      setInvoiceData(inv);
      await Promise.all([loadPosRefs(), loadSales()]);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setCheckingOut(false);
    }
  };

  const openInvoice = async (saleId) => {
    try {
      const inv = await salesService.invoice(saleId);
      setInvoiceData(inv);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    try {
      await salesService.recordPayment(paymentSale.id, {
        payment_method: payMethod,
        amount: Number(payAmount),
      });
      toast.success('Payment recorded');
      setPaymentSale(null);
      await loadSales();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleReturnItem = async (sale, item) => {
    const remaining = Number(item.quantity) - Number(item.returned_quantity || 0);
    if (remaining <= 0) return;
    try {
      const res = await salesService.returnSale(sale.id, {
        reason: 'Customer return via invoice view',
        items: [{ sale_item_id: item.id, quantity: 1 }],
      });
      toast.success(`Returned 1 unit (${res.returnNumber}) & restored stock`);
      const inv = await salesService.invoice(sale.id);
      setInvoiceData(inv);
      await Promise.all([loadPosRefs(), loadSales()]);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const filteredProducts = products.filter(
    (p) =>
      !posSearch ||
      p.name.toLowerCase().includes(posSearch.toLowerCase()) ||
      p.sku.toLowerCase().includes(posSearch.toLowerCase()) ||
      (p.barcode || '').includes(posSearch)
  );

  return (
    <>
      <PageHeader
        title="Sales & POS"
        subtitle="Fast barcode checkout, atomic stock deduction, GST invoicing, and returns."
      />

      <div className="tabs-bar">
        {canWrite && (
          <button type="button" className={tab === 'pos' ? 'tab active' : 'tab'} onClick={() => setTab('pos')}>
            <ShoppingCart size={15} /> POS Terminal
          </button>
        )}
        <button type="button" className={tab === 'history' ? 'tab active' : 'tab'} onClick={() => setTab('history')}>
          <Receipt size={15} /> Sales & Invoices
        </button>
      </div>

      {tab === 'pos' && canWrite && (
        <div className="pos-grid">
          <section className="panel pos-catalog">
            <div className="toolbar wrap">
              <form onSubmit={handleBarcodeScan} className="inline-search">
                <Barcode size={16} />
                <input
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder="Scan barcode & press Enter..."
                />
              </form>
              <div className="inline-search">
                <Search size={16} />
                <input
                  value={posSearch}
                  onChange={(e) => setPosSearch(e.target.value)}
                  placeholder="Filter catalog..."
                />
              </div>
            </div>

            <div className="pos-cards">
              {filteredProducts.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  className={Number(p.total_stock) <= 0 ? 'pos-card disabled' : 'pos-card'}
                  onClick={() => addToCart(p)}
                >
                  <div className="pos-card-top">
                    <small>{p.sku}</small>
                    <span className={Number(p.total_stock) <= 0 ? 'stock-red' : 'stock-green'}>
                      {p.total_stock} {p.unit}
                    </span>
                  </div>
                  <strong>{p.name}</strong>
                  <div className="pos-card-price">
                    <span>{formatMoney(p.selling_price, currency)}</span>
                    <small>GST {p.tax_rate}%</small>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section className="panel pos-cart">
            <div className="panel-head">
              <div>
                <h3>Current Bill ({cart.length})</h3>
                <p>Atomic checkout with row-level lock</p>
              </div>
              {cart.length > 0 && (
                <button type="button" className="text-btn danger" onClick={() => setCart([])}>Clear</button>
              )}
            </div>

            <div className="pos-controls">
              <label className="field">
                <span>Warehouse</span>
                <select value={selectedWarehouse} onChange={(e) => setSelectedWarehouse(e.target.value)}>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Customer</span>
                <select value={selectedCustomer} onChange={(e) => setSelectedCustomer(e.target.value)}>
                  <option value="">Walk-in Customer</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.phone || 'No phone'})</option>)}
                </select>
              </label>
            </div>

            <div className="cart-items">
              {cart.length === 0 ? (
                <p className="empty-mini">Click any product or scan a barcode to start billing.</p>
              ) : (
                cart.map((c) => (
                  <div className="cart-row" key={c.product_id}>
                    <div className="cart-info">
                      <strong>{c.name}</strong>
                      <small>{formatMoney(c.unit_price, currency)} + {c.tax_rate}% tax</small>
                    </div>
                    <div className="qty-stepper">
                      <button type="button" onClick={() => updateCartQty(c.product_id, -1)}><Minus size={13} /></button>
                      <span>{c.quantity}</span>
                      <button type="button" onClick={() => updateCartQty(c.product_id, 1)}><Plus size={13} /></button>
                    </div>
                    <button type="button" className="row-menu danger" onClick={() => updateCartQty(c.product_id, -c.quantity)}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="cart-summary">
              <div className="sum-row"><span>Subtotal</span><span>{formatMoney(subtotal, currency)}</span></div>
              <div className="sum-row"><span>Tax (GST)</span><span>{formatMoney(taxTotal, currency)}</span></div>
              <div className="sum-row">
                <span>Discount</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  className="compact-input"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                />
              </div>
              <div className="sum-row total"><span>Grand Total</span><strong>{formatMoney(grandTotal, currency)}</strong></div>

              <label className="field" style={{ marginTop: 10 }}>
                <span>Payment Method</span>
                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="credit">Customer Credit (Pay Later)</option>
                </select>
              </label>

              <button
                type="button"
                className="primary-btn full lg"
                style={{ marginTop: 12 }}
                disabled={checkingOut || cart.length === 0}
                onClick={handleCheckout}
              >
                {checkingOut ? 'Processing...' : `Complete Sale · ${formatMoney(grandTotal, currency)}`}
              </button>
            </div>
          </section>
        </div>
      )}

      {tab === 'history' && (
        <section className="panel">
          <div className="toolbar">
            <div className="inline-search">
              <Search size={16} />
              <input value={historySearch} onChange={(e) => { setHistorySearch(e.target.value); setPage(1); }} placeholder="Search invoice # or customer..." />
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Invoice</th><th>Customer</th><th>Date</th><th>Items</th><th>Total</th><th>Paid</th><th>Payment</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {sales.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.invoice_number}</strong></td>
                    <td>{s.customer_name}</td>
                    <td>{formatDateTime(s.created_at)}</td>
                    <td>{s.item_count}</td>
                    <td><strong>{formatMoney(s.total_amount, currency)}</strong></td>
                    <td>{formatMoney(s.paid_amount, currency)}</td>
                    <td><StatusBadge status={s.payment_status} /></td>
                    <td><StatusBadge status={s.status} /></td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="select-btn" onClick={() => openInvoice(s.id)}>
                          <Printer size={13} /> Invoice
                        </button>
                        {canWrite && s.payment_status !== 'paid' && (
                          <button
                            type="button"
                            className="select-btn"
                            onClick={() => {
                              setPaymentSale(s);
                              setPayAmount(String(Number(s.total_amount) - Number(s.paid_amount)));
                            }}
                          >
                            <CreditCard size={13} /> Pay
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
      )}

      {/* Printable Invoice & Returns Modal */}
      <Modal
        open={Boolean(invoiceData)}
        onClose={() => setInvoiceData(null)}
        title={invoiceData ? `Tax Invoice ${invoiceData.sale.invoice_number}` : ''}
        size="lg"
      >
        {invoiceData && (
          <div className="invoice-sheet">
            <div className="invoice-head">
              <div>
                <h2>{invoiceData.business.name}</h2>
                <p>{invoiceData.business.address}</p>
                {invoiceData.business.gstin && <small>GSTIN: {invoiceData.business.gstin}</small>}
              </div>
              <div className="invoice-meta">
                <strong>{invoiceData.sale.invoice_number}</strong>
                <small>{formatDateTime(invoiceData.sale.created_at)}</small>
                <small>Customer: {invoiceData.sale.customer_name}</small>
                <StatusBadge status={invoiceData.sale.payment_status} />
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead><tr><th>Item</th><th>Qty</th><th>Returned</th><th>Rate</th><th>Tax %</th><th>Line Total</th><th /></tr></thead>
                <tbody>
                  {invoiceData.sale.items.map((item) => (
                    <tr key={item.id}>
                      <td><strong>{item.product_name}</strong><br /><small className="muted">{item.sku}</small></td>
                      <td>{item.quantity} {item.unit}</td>
                      <td>{item.returned_quantity || 0}</td>
                      <td>{formatMoney(item.unit_price, currency)}</td>
                      <td>{item.tax_rate}%</td>
                      <td><strong>{formatMoney(item.total_price, currency)}</strong></td>
                      <td>
                        {canWrite && Number(item.quantity) - Number(item.returned_quantity || 0) > 0 && (
                          <button type="button" className="select-btn" onClick={() => handleReturnItem(invoiceData.sale, item)}>
                            <RotateCcw size={13} /> Return 1
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="invoice-totals">
              <div><span>Subtotal:</span><span>{formatMoney(invoiceData.sale.subtotal, currency)}</span></div>
              <div><span>Tax:</span><span>{formatMoney(invoiceData.sale.tax_amount, currency)}</span></div>
              <div><span>Discount:</span><span>-{formatMoney(invoiceData.sale.discount_amount, currency)}</span></div>
              <div className="grand"><span>Total:</span><strong>{formatMoney(invoiceData.sale.total_amount, currency)}</strong></div>
              <div><span>Paid:</span><span>{formatMoney(invoiceData.sale.paid_amount, currency)}</span></div>
            </div>

            <div className="form-actions">
              <button type="button" className="primary-btn" onClick={() => window.print()}>
                <Printer size={15} /> Print Tax Invoice
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Record Follow-up Payment Modal */}
      <Modal open={Boolean(paymentSale)} onClose={() => setPaymentSale(null)} title="Record Payment" size="sm">
        {paymentSale && (
          <form onSubmit={handleRecordPayment} className="auth-form">
            <p className="muted">Invoice {paymentSale.invoice_number} · Balance due: {formatMoney(Number(paymentSale.total_amount) - Number(paymentSale.paid_amount), currency)}</p>
            <label className="field">
              <span>Amount *</span>
              <input type="number" step="0.01" min="0.01" required value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
            </label>
            <label className="field">
              <span>Payment Method</span>
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </label>
            <button type="submit" className="primary-btn full">Save Payment</button>
          </form>
        )}
      </Modal>
    </>
  );
}

