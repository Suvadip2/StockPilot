import { useEffect, useState } from 'react';
import { Download, Printer, TrendingUp, Package, Truck, History } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage, reportService } from '../../services/api';
import { formatDateTime, formatMoney } from '../../utils/format';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import { useToast } from '../../components/common/ToastProvider';

export default function ReportsPage() {
  const { activeBusiness } = useAuth();
  const toast = useToast();
  const currency = activeBusiness?.currency || 'INR';

  const [tab, setTab] = useState('pnl');
  const [pnl, setPnl] = useState(null);
  const [invReport, setInvReport] = useState([]);
  const [topProducts, setTopProducts] = useState([]);
  const [movement, setMovement] = useState({ summary: [], items: [] });
  const [suppliers, setSuppliers] = useState([]);

  useEffect(() => {
    const load = async () => {
      try {
        const [pRes, iRes, tRes, mRes, sRes] = await Promise.all([
          reportService.profitLoss(),
          reportService.inventory(),
          reportService.topProducts(),
          reportService.stockMovement(),
          reportService.suppliers(),
        ]);
        setPnl(pRes);
        setInvReport(iRes.items || []);
        setTopProducts(tRes.items || []);
        setMovement(mRes);
        setSuppliers(sRes.items || []);
      } catch (err) {
        toast.error(extractErrorMessage(err));
      }
    };
    if (activeBusiness?.id) load();
  }, [activeBusiness?.id]);

  const handleDownload = async (type) => {
    try {
      await reportService.downloadCsv(type);
      toast.success(`Exported ${type} CSV`);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <>
      <PageHeader
        title="Reports & Business Intelligence"
        subtitle="Analyze profit margins, stock valuation, top sellers, and download CSV exports."
        actions={
          <button type="button" className="select-btn" onClick={() => window.print()}>
            <Printer size={15} /> Print / PDF
          </button>
        }
      />

      <div className="tabs-bar">
        <button type="button" className={tab === 'pnl' ? 'tab active' : 'tab'} onClick={() => setTab('pnl')}>
          <TrendingUp size={15} /> Profit & Loss
        </button>
        <button type="button" className={tab === 'inventory' ? 'tab active' : 'tab'} onClick={() => setTab('inventory')}>
          <Package size={15} /> Inventory Valuation
        </button>
        <button type="button" className={tab === 'top' ? 'tab active' : 'tab'} onClick={() => setTab('top')}>
          Top Products
        </button>
        <button type="button" className={tab === 'movement' ? 'tab active' : 'tab'} onClick={() => setTab('movement')}>
          <History size={15} /> Stock Movement
        </button>
        <button type="button" className={tab === 'suppliers' ? 'tab active' : 'tab'} onClick={() => setTab('suppliers')}>
          <Truck size={15} /> Suppliers
        </button>
      </div>

      {tab === 'pnl' && pnl && (
        <>
          <div className="stats-grid">
            <StatCard label="Net Sales" value={formatMoney(pnl.summary.netSales, currency)} icon={TrendingUp} tone="green" sublabel={`${pnl.summary.totalOrders} orders`} />
            <StatCard label="Estimated COGS" value={formatMoney(pnl.summary.estimatedCogs, currency)} icon={Package} tone="blue" sublabel="cost of goods sold" />
            <StatCard label="Gross Profit" value={formatMoney(pnl.summary.grossProfit, currency)} icon={TrendingUp} tone="violet" sublabel={`${pnl.summary.marginPercent}% gross margin`} />
            <StatCard label="GST Collected" value={formatMoney(pnl.summary.totalTax, currency)} icon={TrendingUp} tone="amber" sublabel="tax component" />
          </div>
          <section className="panel" style={{ padding: 18 }}>
            <div className="panel-head" style={{ padding: '0 0 12px' }}>
              <div><h3>Monthly Revenue vs Gross Profit</h3><p>Calculated from recorded cost prices at sale time</p></div>
            </div>
            <div style={{ height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pnl.monthly}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0ed" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} />
                  <YAxis axisLine={false} tickLine={false} />
                  <Tooltip formatter={(v) => formatMoney(v, currency)} />
                  <Bar dataKey="revenue" fill="#1d7554" radius={[6, 6, 0, 0]} name="Revenue" />
                  <Bar dataKey="profit" fill="#78d3a7" radius={[6, 6, 0, 0]} name="Gross Profit" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </>
      )}

      {tab === 'inventory' && (
        <section className="panel">
          <div className="panel-head">
            <div><h3>Inventory Valuation Report</h3><p>Cost vs retail stock value per product</p></div>
            <button type="button" className="primary-btn" onClick={() => handleDownload('inventory')}>
              <Download size={15} /> Export CSV
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Product</th><th>SKU</th><th>Category</th><th>Qty</th><th>Cost Value</th><th>Retail Value</th></tr></thead>
              <tbody>
                {invReport.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.name}</strong></td>
                    <td>{r.sku}</td>
                    <td>{r.category_name || '—'}</td>
                    <td>{r.quantity} {r.unit}</td>
                    <td>{formatMoney(r.cost_value, currency)}</td>
                    <td><strong>{formatMoney(r.retail_value, currency)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'top' && (
        <section className="panel">
          <div className="panel-head">
            <div><h3>Product Sales Performance</h3><p>Ranked by units sold and gross profit</p></div>
            <button type="button" className="primary-btn" onClick={() => handleDownload('top-products')}>
              <Download size={15} /> Export CSV
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Product</th><th>SKU</th><th>Category</th><th>Units Sold</th><th>Revenue</th><th>Est. Profit</th></tr></thead>
              <tbody>
                {topProducts.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.name}</strong></td>
                    <td>{p.sku}</td>
                    <td>{p.category_name || '—'}</td>
                    <td><strong>{p.units_sold}</strong></td>
                    <td>{formatMoney(p.revenue, currency)}</td>
                    <td className="stock-green"><strong>{formatMoney(p.estimated_profit, currency)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'movement' && (
        <section className="panel">
          <div className="panel-head">
            <div><h3>Stock Movement Audit</h3><p>Recent receipts, sales, transfers, and adjustments</p></div>
            <button type="button" className="primary-btn" onClick={() => handleDownload('stock-movement')}>
              <Download size={15} /> Export CSV
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Timestamp</th><th>Product</th><th>Warehouse</th><th>Type</th><th>Delta</th><th>Balance</th></tr></thead>
              <tbody>
                {movement.items.map((m) => (
                  <tr key={m.id}>
                    <td>{formatDateTime(m.created_at)}</td>
                    <td><strong>{m.product_name}</strong></td>
                    <td>{m.warehouse_name}</td>
                    <td><StatusBadge status={m.transaction_type} /></td>
                    <td>{m.quantity_change}</td>
                    <td><strong>{m.balance_after}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'suppliers' && (
        <section className="panel">
          <div className="panel-head">
            <div><h3>Supplier Performance Report</h3><p>Order completion and total spend</p></div>
            <button type="button" className="primary-btn" onClick={() => handleDownload('suppliers')}>
              <Download size={15} /> Export CSV
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Supplier</th><th>Total Orders</th><th>Completed</th><th>Total Spend</th><th>Outstanding</th></tr></thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.name}</strong></td>
                    <td>{s.total_orders}</td>
                    <td>{s.completed_orders}</td>
                    <td><strong>{formatMoney(s.total_spend, currency)}</strong></td>
                    <td>{formatMoney(s.outstanding_balance, currency)}</td>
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

