import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  TrendingUp, Package, AlertTriangle, ShoppingCart, Plus,
  Sparkles, CalendarClock, ArrowRight
} from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { dashboardService, extractErrorMessage } from '../../services/api';
import { formatDate, formatMoney, formatNumber } from '../../utils/format';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import { useToast } from '../../components/common/ToastProvider';

export default function DashboardPage() {
  const { activeBusiness, hasPermission } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const currency = activeBusiness?.currency || 'INR';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await dashboardService.overview();
        if (active) setData(res);
      } catch (err) {
        toast.error(extractErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    };
    if (activeBusiness?.id) load();
    return () => { active = false; };
  }, [activeBusiness?.id]);

  if (loading || !data) {
    return (
      <>
        <PageHeader title="Dashboard" subtitle="Loading business intelligence..." />
        <div className="loading-panel">Fetching live inventory and sales metrics...</div>
      </>
    );
  }

  const { kpis, chartSeries, lowStockItems, expiringItems, reorderSuggestions, recentSales } = data;

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={`Live operations overview for ${activeBusiness?.name || 'your business'}`}
        actions={
          hasPermission('sales.write') && (
            <button type="button" className="primary-btn" onClick={() => navigate('/app/sales')}>
              <Plus size={17} /> Create Sale / POS
            </button>
          )
        }
      />

      <div className="stats-grid">
        <StatCard
          label="Total Revenue"
          value={formatMoney(kpis.totalRevenue, currency)}
          change={`${kpis.totalOrders} orders`}
          sublabel="all completed sales"
          icon={TrendingUp}
          tone="green"
        />
        <StatCard
          label="Inventory Cost Value"
          value={formatMoney(kpis.inventoryCostValue, currency)}
          change={`${formatNumber(kpis.totalProducts)} SKUs`}
          sublabel={`${formatNumber(kpis.totalUnits)} units on hand`}
          icon={Package}
          tone="blue"
        />
        <StatCard
          label="Low Stock Items"
          value={String(kpis.lowStockCount)}
          change={`${kpis.expiringCount} expiring`}
          direction={kpis.lowStockCount > 0 ? 'down' : 'up'}
          sublabel="below min threshold"
          icon={AlertTriangle}
          tone="amber"
        />
        <StatCard
          label="Today's Sales"
          value={formatMoney(kpis.todaySales, currency)}
          change={formatMoney(kpis.monthlyRevenue, currency)}
          sublabel="this month revenue"
          icon={ShoppingCart}
          tone="violet"
        />
      </div>

      <div className="dashboard-grid">
        <section className="panel chart-panel">
          <div className="panel-head">
            <div>
              <h3>Sales vs Purchases</h3>
              <p>Last 6 months transaction performance</p>
            </div>
          </div>
          <div className="chart-legend">
            <span><i className="dot sales" />Sales</span>
            <span><i className="dot purchases" />Purchases</span>
          </div>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartSeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1d7f5a" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#1d7f5a" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0ed" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#899087', fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} tick={{ fill: '#899087', fontSize: 11 }} />
                <Tooltip formatter={(v) => formatMoney(v, currency)} contentStyle={{ border: '1px solid #edf0ed', borderRadius: '10px', fontSize: '12px' }} />
                <Area type="monotone" dataKey="sales" stroke="#1d7f5a" strokeWidth={2.5} fill="url(#salesFill)" />
                <Area type="monotone" dataKey="purchases" stroke="#99a69d" strokeWidth={2} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel stock-panel">
          <div className="panel-head">
            <div>
              <h3>Low Stock Alerts</h3>
              <p>Products at or below threshold</p>
            </div>
            <button type="button" className="text-btn" onClick={() => navigate('/app/inventory')}>
              Manage
            </button>
          </div>
          <div className="stock-list">
            {lowStockItems.length === 0 ? (
              <p className="empty-mini">All products are above minimum stock levels.</p>
            ) : (
              lowStockItems.map((p) => (
                <div className="stock-row" key={p.id}>
                  <div className="product-thumb" style={{ background: p.total_stock <= 0 ? '#fdeeea' : '#fff4dc' }}>
                    <Package size={17} />
                  </div>
                  <div>
                    <strong>{p.name}</strong>
                    <small>{p.sku} · Min {p.minimum_stock}</small>
                  </div>
                  <b className={p.total_stock <= 0 ? 'stock-red' : 'stock-amber'}>
                    {p.total_stock} {p.unit}
                  </b>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <div className="dashboard-grid two-col">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Sparkles size={15} className="inline-icon" /> Smart Reorder Suggestions</h3>
              <p>Calculated from 30-day sales velocity × supplier lead time + safety stock</p>
            </div>
            <button type="button" className="text-btn" onClick={() => navigate('/app/purchases')}>
              Create PO <ArrowRight size={13} />
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>On Hand</th>
                  <th>Reorder Point</th>
                  <th>Suggested Qty</th>
                  <th>Est. Cost</th>
                </tr>
              </thead>
              <tbody>
                {reorderSuggestions.length === 0 ? (
                  <tr><td colSpan={5} className="muted-cell">No urgent reorders right now.</td></tr>
                ) : (
                  reorderSuggestions.map((r) => (
                    <tr key={r.id}>
                      <td><strong>{r.name}</strong><br /><small className="muted">{r.sku}</small></td>
                      <td>{r.current_stock} {r.unit}</td>
                      <td>{r.reorderPoint}</td>
                      <td><strong className="stock-amber">+{r.recommendedOrderQty} {r.unit}</strong></td>
                      <td>{formatMoney(r.estimated_cost, currency)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><CalendarClock size={15} className="inline-icon" /> Expiring Batches (30 Days)</h3>
              <p>Prevent shelf wastage before expiry</p>
            </div>
            <button type="button" className="text-btn" onClick={() => navigate('/app/inventory')}>
              View batches
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product & Batch</th>
                  <th>Warehouse</th>
                  <th>Qty</th>
                  <th>Expiry Date</th>
                </tr>
              </thead>
              <tbody>
                {expiringItems.length === 0 ? (
                  <tr><td colSpan={4} className="muted-cell">No batches expiring within 30 days.</td></tr>
                ) : (
                  expiringItems.map((b) => (
                    <tr key={b.id}>
                      <td><strong>{b.product_name}</strong><br /><small className="muted">{b.batch_number}</small></td>
                      <td>{b.warehouse_name}</td>
                      <td>{b.quantity} {b.unit}</td>
                      <td><b className={b.days_to_expiry <= 7 ? 'stock-red' : 'stock-amber'}>{formatDate(b.expiry_date)}</b></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="panel-head">
          <div>
            <h3>Recent Sales</h3>
            <p>Latest invoices issued across your branches</p>
          </div>
          <button type="button" className="text-btn" onClick={() => navigate('/app/sales')}>
            View all sales
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Customer</th>
                <th>Date</th>
                <th>Items</th>
                <th>Amount</th>
                <th>Payment</th>
              </tr>
            </thead>
            <tbody>
              {recentSales.length === 0 ? (
                <tr><td colSpan={6} className="muted-cell">No sales recorded yet.</td></tr>
              ) : (
                recentSales.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.invoice_number}</strong></td>
                    <td>{s.customer_name}</td>
                    <td>{formatDate(s.created_at)}</td>
                    <td>{s.item_count}</td>
                    <td><strong>{formatMoney(s.total_amount, currency)}</strong></td>
                    <td><StatusBadge status={s.payment_status} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

