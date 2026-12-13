import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Boxes, ArrowRight, KeyRound, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { authService, extractErrorMessage } from '../../services/api';
import { useToast } from '../../components/common/ToastProvider';

const DEMO_ACCOUNTS = [
  { label: 'Business Owner', email: 'owner@nexoraretail.in', role: 'Full access' },
  { label: 'Manager', email: 'manager@nexoraretail.in', role: 'Daily ops' },
  { label: 'Cashier', email: 'cashier@nexoraretail.in', role: 'POS & Sales' },
  { label: 'Super Admin', email: 'admin@stockpilot.in', role: 'Platform Admin' },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [email, setEmail] = useState('owner@nexoraretail.in');
  const [password, setPassword] = useState('Demo@1234');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = await login({ email, password });
      toast.success(`Welcome back, ${data.user.name}`);
      if (data.user.isSuperAdmin && !data.activeBusiness) {
        navigate('/admin');
      } else {
        navigate('/app');
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to sign in'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-layout">
      <div className="auth-card">
        <Link to="/" className="pub-brand auth-brand">
          <div className="brand-mark dark"><Boxes size={20} /></div>
          <span>StockPilot</span>
        </Link>
        <h1>Sign in to your workspace</h1>
        <p className="auth-sub">Enter your credentials or select a seeded demo persona below.</p>

        <form onSubmit={handleSubmit} className="auth-form">
          <label className="field">
            <span>Email Address</span>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            <span>Password</span>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <div className="auth-row">
            <Link to="/forgot-password" className="text-btn">Forgot password?</Link>
          </div>
          <button type="submit" className="primary-btn full lg" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign In'} <ArrowRight size={16} />
          </button>
        </form>

        <div className="demo-box">
          <div className="demo-head"><Sparkles size={14} /> Quick Demo Fill (Password: <code>Demo@1234</code>)</div>
          <div className="demo-grid">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                className="demo-btn"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword('Demo@1234');
                }}
              >
                <strong>{acc.label}</strong>
                <small>{acc.role}</small>
              </button>
            ))}
          </div>
        </div>

        <p className="auth-footer">
          New business owner? <Link to="/register" className="text-btn">Create a free workspace</Link>
        </p>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    businessName: '',
    businessType: 'Grocery & General Retail',
    gstin: '',
    currency: 'INR',
  });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await register(form);
      toast.success('Account and business workspace created!');
      navigate('/app');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-layout">
      <div className="auth-card wide">
        <Link to="/" className="pub-brand auth-brand">
          <div className="brand-mark dark"><Boxes size={20} /></div>
          <span>StockPilot</span>
        </Link>
        <h1>Launch your business on StockPilot</h1>
        <p className="auth-sub">Creates your owner account, main branch, default warehouse, and Starter Free plan.</p>

        <form onSubmit={handleSubmit} className="form-grid">
          <label className="field">
            <span>Your Full Name *</span>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Arjun Singh" />
          </label>
          <label className="field">
            <span>Work Email *</span>
            <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="owner@yourshop.in" />
          </label>
          <label className="field">
            <span>Phone Number</span>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91-9876543210" />
          </label>
          <label className="field">
            <span>Password * (min 6 chars)</span>
            <input type="password" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </label>

          <label className="field">
            <span>Business Name *</span>
            <input required value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} placeholder="e.g. Sharma Super Mart" />
          </label>
          <label className="field">
            <span>Business Category</span>
            <select value={form.businessType} onChange={(e) => setForm({ ...form, businessType: e.target.value })}>
              <option>Grocery & General Retail</option>
              <option>Medical Store / Pharmacy</option>
              <option>Electronics & Gadgets</option>
              <option>Clothing & Apparel</option>
              <option>Stationery & Books</option>
              <option>Wholesale Distribution</option>
            </select>
          </label>
          <label className="field">
            <span>GSTIN (Optional)</span>
            <input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} placeholder="27AABCN1234F1Z5" />
          </label>
          <label className="field">
            <span>Default Currency</span>
            <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
            </select>
          </label>

          <div className="full-span">
            <button type="submit" className="primary-btn full lg" disabled={submitting}>
              {submitting ? 'Setting up workspace...' : 'Create Workspace & Continue'} <ArrowRight size={16} />
            </button>
          </div>
        </form>

        <p className="auth-footer">
          Already registered? <Link to="/login" className="text-btn">Sign in here</Link>
        </p>
      </div>
    </div>
  );
}

export function ForgotResetPasswordPage() {
  const toast = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState('request');

  const handleRequest = async (e) => {
    e.preventDefault();
    try {
      const res = await authService.forgotPassword(email);
      toast.success(res.message);
      if (res.resetToken) {
        setToken(res.resetToken);
      }
      setStep('reset');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    try {
      const res = await authService.resetPassword({ token, newPassword });
      toast.success(res.message);
      navigate('/login');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="auth-layout">
      <div className="auth-card">
        <div className="pub-brand auth-brand">
          <div className="brand-mark dark"><KeyRound size={20} /></div>
          <span>Password Recovery</span>
        </div>
        <h1>{step === 'request' ? 'Forgot your password?' : 'Set a new password'}</h1>
        {step === 'request' ? (
          <form onSubmit={handleRequest} className="auth-form">
            <label className="field">
              <span>Account Email</span>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <button type="submit" className="primary-btn full lg">Generate Reset Token</button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="auth-form">
            <label className="field">
              <span>Reset Token</span>
              <input required value={token} onChange={(e) => setToken(e.target.value)} />
            </label>
            <label className="field">
              <span>New Password</span>
              <input type="password" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </label>
            <button type="submit" className="primary-btn full lg">Reset Password</button>
          </form>
        )}
        <p className="auth-footer"><Link to="/login" className="text-btn">Back to Sign In</Link></p>
      </div>
    </div>
  );
}

