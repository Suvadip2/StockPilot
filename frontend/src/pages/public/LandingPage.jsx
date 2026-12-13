import { Link } from 'react-router-dom';
import {
  Boxes, CheckCircle2, ArrowRight, ShieldCheck, BarChart3,
  ShoppingCart, BellRing, Truck, Layers, Sparkles, Store
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const SEGMENTS = [
  { name: 'Grocery Stores', need: 'Stock levels, daily POS billing & expiry date alerts' },
  { name: 'Medical Stores', need: 'Batch tracking, expiry prevention & GST invoicing' },
  { name: 'Electronics Shops', need: 'SKU/barcode catalog & multi-branch stock lookup' },
  { name: 'Clothing & Apparel', need: 'Size & colour variants with reorder automation' },
  { name: 'Stationery Shops', need: 'Fast barcode checkout & low-stock alerts' },
  { name: 'Wholesale Businesses', need: 'Bulk purchase orders, partial receipts & supplier ledgers' },
];

const FEATURES = [
  { icon: ShoppingCart, title: 'Atomic POS & GST Billing', desc: 'Scan barcodes, apply discounts/GST, split payments, and deduct stock safely inside MySQL transactions.' },
  { icon: Layers, title: 'Immutable Stock Ledger', desc: 'Every opening stock, purchase receipt, sale, transfer, and adjustment is permanently recorded.' },
  { icon: Sparkles, title: 'Smart Reorder Suggestions', desc: 'Calculates reorder points automatically from 30-day sales velocity, lead times, and safety stock.' },
  { icon: Truck, title: 'Purchase Orders & Partial GRNs', desc: 'Receive partial or full supplier deliveries with batch numbers and expiry dates.' },
  { icon: ShieldCheck, title: 'Multi-Tenant RBAC Security', desc: 'Isolated business workspaces with configurable Owner, Manager, Inventory Staff, and Cashier roles.' },
  { icon: BarChart3, title: 'Live P&L & Exportable Reports', desc: 'Inventory valuation, estimated profit margins, top sellers, and one-click CSV exports.' },
];

const PLANS = [
  {
    name: 'Starter Free',
    price: '₹0',
    period: '/month',
    desc: 'For independent shops moving away from paper registers.',
    features: ['1 Branch & 1 Warehouse', 'Up to 3 Team Members', 'Up to 100 Active Products', 'POS Billing & Low-Stock Alerts'],
  },
  {
    name: 'Growth Pro',
    price: '₹999',
    period: '/month',
    popular: true,
    desc: 'For growing retail & medical stores needing expiry and reorder intelligence.',
    features: ['Up to 3 Branches', 'Up to 15 Team Members', '2,500 Products + Variants', 'Batch & Expiry + Smart Reorder'],
  },
  {
    name: 'Enterprise Business',
    price: '₹2,499',
    period: '/month',
    desc: 'For multi-branch retail chains and wholesale distributors.',
    features: ['Up to 20 Branches', 'Up to 100 Team Members', '50,000 Products', 'Inter-Warehouse Transfers & Custom RBAC'],
  },
];

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="public-page">
      <header className="pub-nav">
        <div className="pub-container pub-nav-inner">
          <Link to="/" className="pub-brand">
            <div className="brand-mark dark"><Boxes size={20} /></div>
            <span>StockPilot</span>
          </Link>
          <nav className="pub-links">
            <a href="#features">Features</a>
            <a href="#industries">Industries</a>
            <a href="#pricing">Pricing</a>
            <a href="#about">About</a>
          </nav>
          <div className="pub-cta">
            {user ? (
              <Link to={user.isSuperAdmin ? '/admin' : '/app'} className="primary-btn">
                Open Workspace <ArrowRight size={15} />
              </Link>
            ) : (
              <>
                <Link to="/login" className="select-btn">Sign in</Link>
                <Link to="/register" className="primary-btn">Start Free</Link>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="hero">
        <div className="pub-container hero-grid">
          <div className="hero-copy">
            <span className="hero-pill"><BellRing size={14} /> Built for Indian SMBs & Multi-Branch Retail</span>
            <h1>Smart Inventory. <span>Better Business.</span></h1>
            <p>
              Replace manual stock registers with an atomic, multi-tenant SaaS platform. Manage products,
              warehouses, purchase orders, POS sales, GST invoices, expiry alerts, and team permissions in one place.
            </p>
            <div className="hero-actions">
              <Link to="/register" className="primary-btn lg">Create Business Workspace <ArrowRight size={16} /></Link>
              <Link to="/login" className="select-btn lg">Try Live Demo Accounts</Link>
            </div>
            <div className="hero-proof">
              <span><CheckCircle2 size={15} /> Multi-Tenant Isolation</span>
              <span><CheckCircle2 size={15} /> Zero Negative Stock</span>
              <span><CheckCircle2 size={15} /> Real-Time Reorder Alerts</span>
            </div>
          </div>

          <div className="hero-preview">
            <div className="preview-card">
              <div className="preview-head">
                <div>
                  <small>Live Workspace Preview</small>
                  <strong>Nexora Retail & Mart</strong>
                </div>
                <span className="status active">Pro Plan</span>
              </div>
              <div className="preview-metrics">
                <div><small>Today’s Sales</small><strong>₹42,680</strong></div>
                <div><small>Inventory Value</small><strong>₹12.84L</strong></div>
                <div><small>Low Stock Alerts</small><strong className="stock-amber">4 items</strong></div>
              </div>
              <div className="preview-workflow">
                <div className="wf-step"><span>1</span> Purchase Order Received → +50 units</div>
                <div className="wf-step"><span>2</span> POS Checkout Completed → -20 units</div>
                <div className="wf-step"><span>3</span> Smart Reorder Triggered → (10×3)+10 = 40</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="pub-section white">
        <div className="pub-container">
          <div className="section-head">
            <small>CORE PLATFORM MODULES</small>
            <h2>Everything a modern retail business needs</h2>
            <p>Engineered as a secure modular monolith with MySQL transactions, RBAC, and real-time analytics.</p>
          </div>
          <div className="feature-grid">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div className="feature-card" key={title}>
                <div className="report-icon"><Icon size={20} /></div>
                <h3>{title}</h3>
                <p>{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="industries" className="pub-section">
        <div className="pub-container">
          <div className="section-head">
            <small>TARGET CUSTOMERS</small>
            <h2>Tailored for diverse retail & wholesale operations</h2>
          </div>
          <div className="segment-grid">
            {SEGMENTS.map((seg) => (
              <div className="segment-card" key={seg.name}>
                <Store size={18} />
                <div>
                  <strong>{seg.name}</strong>
                  <p>{seg.need}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="pub-section white">
        <div className="pub-container">
          <div className="section-head">
            <small>TRANSPARENT PRICING</small>
            <h2>Start free, scale as you add branches</h2>
          </div>
          <div className="pricing-grid">
            {PLANS.map((plan) => (
              <div className={plan.popular ? 'pricing-card popular' : 'pricing-card'} key={plan.name}>
                {plan.popular && <span className="popular-tag">Most Popular</span>}
                <h3>{plan.name}</h3>
                <div className="price-row"><strong>{plan.price}</strong><span>{plan.period}</span></div>
                <p>{plan.desc}</p>
                <ul>
                  {plan.features.map((f) => (
                    <li key={f}><CheckCircle2 size={15} /> {f}</li>
                  ))}
                </ul>
                <Link to="/register" className={plan.popular ? 'primary-btn full' : 'select-btn full'}>
                  Get Started
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="about" className="pub-section">
        <div className="pub-container about-box">
          <div>
            <small>ABOUT STOCKPILOT</small>
            <h2>Built to solve real-world inventory leakage</h2>
            <p>
              Small businesses lose significant revenue every month to unnoticed stockouts, expired shelves,
              and untracked supplier credit. StockPilot unifies POS, procurement, warehouse transfers, and
              financial visibility into one fast, accessible web app.
            </p>
          </div>
          <div className="contact-box">
            <strong>Need help onboarding?</strong>
            <p>Email: support@stockpilot.in</p>
            <p>Bengaluru, India · Mon–Sat 9 AM – 7 PM IST</p>
          </div>
        </div>
      </section>

      <footer className="pub-footer">
        <div className="pub-container pub-footer-inner">
          <span>© {new Date().getFullYear()} StockPilot. Smart Inventory. Better Business.</span>
          <div className="footer-links">
            <Link to="/legal/privacy">Privacy Policy</Link>
            <Link to="/legal/terms">Terms of Service</Link>
            <Link to="/login">Sign In</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

