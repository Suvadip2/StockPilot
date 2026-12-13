import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Boxes } from 'lucide-react';

export default function LegalPage() {
  const { doc } = useParams();
  const isTerms = doc === 'terms';

  return (
    <div className="public-page">
      <header className="pub-nav">
        <div className="pub-container pub-nav-inner">
          <Link to="/" className="pub-brand">
            <div className="brand-mark dark"><Boxes size={20} /></div>
            <span>StockPilot</span>
          </Link>
          <Link to="/" className="select-btn"><ArrowLeft size={15} /> Back to Home</Link>
        </div>
      </header>
      <div className="pub-container legal-doc">
        <h1>{isTerms ? 'Terms of Service' : 'Privacy Policy'}</h1>
        <p className="muted">Last updated: December 2026</p>
        {isTerms ? (
          <>
            <h3>1. Multi-Tenant Workspace Usage</h3>
            <p>Each registered business maintains logical tenant isolation for products, inventory, suppliers, customers, and sales records. Users may only access workspaces where they hold an active membership.</p>
            <h3>2. Subscription & Plan Limits</h3>
            <p>Plan quotas apply to active branches, team members, and catalog items. Upgrades take effect immediately upon confirmation.</p>
            <h3>3. Immutable Stock Audit</h3>
            <p>Inventory movements are recorded permanently for auditability. Corrections must be posted via stock adjustments or return workflows.</p>
          </>
        ) : (
          <>
            <h3>1. Business Data Confidentiality</h3>
            <p>StockPilot enforces strict business-scoped access control. Platform administrators manage billing plans, account status, and support tickets without accessing private inventory or sales ledgers through tenant APIs.</p>
            <h3>2. Security Controls</h3>
            <p>Passwords are hashed with bcrypt, sessions use short-lived JWTs with rotating refresh tokens, and all mutations run over parameterized queries.</p>
          </>
        )}
      </div>
    </div>
  );
}

