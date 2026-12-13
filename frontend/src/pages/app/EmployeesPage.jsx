import { useEffect, useState } from 'react';
import { Plus, Shield, Users, Activity } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { businessService, employeeService, extractErrorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/format';
import PageHeader from '../../components/common/PageHeader';
import StatusBadge from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import { useToast } from '../../components/common/ToastProvider';

export default function EmployeesPage() {
  const { activeBusiness } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState('team');
  const [employees, setEmployees] = useState([]);
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [branches, setBranches] = useState([]);
  const [logs, setLogs] = useState([]);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({ name: '', email: '', phone: '', password: '', role_id: '', branch_id: '' });

  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [newRole, setNewRole] = useState({ role_name: '', description: '' });

  const loadAll = async () => {
    try {
      const [empRes, roleRes, permRes, brRes, logRes] = await Promise.all([
        employeeService.list(),
        employeeService.listRoles(),
        employeeService.listPermissions(),
        businessService.listBranches(),
        employeeService.listActivityLogs(),
      ]);
      setEmployees(empRes.items || []);
      setRoles(roleRes.items || []);
      setPermissions(permRes.items || []);
      setBranches(brRes.items || []);
      setLogs(logRes.items || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    if (activeBusiness?.id) loadAll();
  }, [activeBusiness?.id]);

  const handleInvite = async (e) => {
    e.preventDefault();
    try {
      await employeeService.invite({
        ...inviteForm,
        role_id: Number(inviteForm.role_id),
        branch_id: inviteForm.branch_id ? Number(inviteForm.branch_id) : null,
        password: inviteForm.password || undefined,
      });
      toast.success('Employee added to business workspace');
      setInviteOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleUpdateMember = async (memberId, patch) => {
    try {
      await employeeService.update(memberId, patch);
      toast.success('Employee updated');
      await loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleTogglePermission = async (role, permKey) => {
    const current = new Set(role.permissions || []);
    if (current.has(permKey)) current.delete(permKey);
    else current.add(permKey);
    try {
      await employeeService.updateRolePermissions(role.id, Array.from(current));
      toast.success(`Updated permissions for ${role.role_name}`);
      await loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleCreateRole = async (e) => {
    e.preventDefault();
    try {
      await employeeService.createRole({ ...newRole, permission_keys: ['dashboard.view'] });
      toast.success('Custom role created');
      setNewRole({ role_name: '', description: '' });
      setRoleModalOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <>
      <PageHeader
        title="Employees & Access Control (RBAC)"
        subtitle="Invite staff, assign branches, configure role permissions, and inspect activity logs."
        actions={
          <button
            type="button"
            className="primary-btn"
            onClick={() => {
              setInviteForm({
                name: '', email: '', phone: '', password: '',
                role_id: roles[roles.length - 1]?.id || '',
                branch_id: branches[0]?.id || '',
              });
              setInviteOpen(true);
            }}
          >
            <Plus size={16} /> Invite Employee
          </button>
        }
      />

      <div className="tabs-bar">
        <button type="button" className={tab === 'team' ? 'tab active' : 'tab'} onClick={() => setTab('team')}>
          <Users size={15} /> Team Members ({employees.length})
        </button>
        <button type="button" className={tab === 'rbac' ? 'tab active' : 'tab'} onClick={() => setTab('rbac')}>
          <Shield size={15} /> Configurable Roles & Permissions
        </button>
        <button type="button" className={tab === 'logs' ? 'tab active' : 'tab'} onClick={() => setTab('logs')}>
          <Activity size={15} /> Activity Logs
        </button>
      </div>

      {tab === 'team' && (
        <section className="panel">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Employee</th><th>Role</th><th>Branch</th><th>Last Login</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {employees.map((emp) => (
                  <tr key={emp.id}>
                    <td><strong>{emp.name}</strong><br /><small className="muted">{emp.email}</small></td>
                    <td>
                      <select
                        className="select-btn"
                        value={emp.role_id}
                        onChange={(e) => handleUpdateMember(emp.id, { role_id: Number(e.target.value) })}
                      >
                        {roles.map((r) => <option key={r.id} value={r.id}>{r.role_name}</option>)}
                      </select>
                    </td>
                    <td>
                      <select
                        className="select-btn"
                        value={emp.branch_id || ''}
                        onChange={(e) => handleUpdateMember(emp.id, { branch_id: e.target.value ? Number(e.target.value) : null })}
                      >
                        <option value="">All Branches</option>
                        {branches.map((b) => <option key={b.id} value={b.id}>{b.branch_name}</option>)}
                      </select>
                    </td>
                    <td>{formatDateTime(emp.last_login_at)}</td>
                    <td><StatusBadge status={emp.status} /></td>
                    <td>
                      <button
                        type="button"
                        className="select-btn"
                        onClick={() => handleUpdateMember(emp.id, { status: emp.status === 'active' ? 'inactive' : 'active' })}
                      >
                        {emp.status === 'active' ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'rbac' && (
        <section className="panel">
          <div className="panel-head">
            <div><h3>Role Permission Matrix</h3><p>Permissions are configurable per business workspace rather than hardcoded</p></div>
            <button type="button" className="select-btn" onClick={() => setRoleModalOpen(true)}>
              <Plus size={14} /> Custom Role
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Permission</th>
                  {roles.map((r) => <th key={r.id}>{r.role_name}</th>)}
                </tr>
              </thead>
              <tbody>
                {permissions.map((perm) => (
                  <tr key={perm.id}>
                    <td>
                      <strong>{perm.permission_key}</strong>
                      <br /><small className="muted">{perm.description}</small>
                    </td>
                    {roles.map((role) => {
                      const checked = (role.permissions || []).includes(perm.permission_key);
                      return (
                        <td key={role.id}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleTogglePermission(role, perm.permission_key)}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'logs' && (
        <section className="panel">
          <div className="panel-head"><div><h3>Audit Trail</h3><p>Recent user actions inside this business</p></div></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Timestamp</th><th>User</th><th>Action</th><th>Entity</th><th>IP</th></tr></thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td>{formatDateTime(l.created_at)}</td>
                    <td><strong>{l.user_name || 'System'}</strong><br /><small className="muted">{l.user_email}</small></td>
                    <td><code>{l.action}</code></td>
                    <td>{l.entity_type} #{l.entity_id || '—'}</td>
                    <td>{l.ip_address || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite Employee">
        <form onSubmit={handleInvite} className="form-grid">
          <label className="field"><span>Full Name *</span><input required value={inviteForm.name} onChange={(e) => setInviteForm({ ...inviteForm, name: e.target.value })} /></label>
          <label className="field"><span>Email *</span><input type="email" required value={inviteForm.email} onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })} /></label>
          <label className="field"><span>Phone</span><input value={inviteForm.phone} onChange={(e) => setInviteForm({ ...inviteForm, phone: e.target.value })} /></label>
          <label className="field"><span>Temporary Password</span><input type="password" minLength={6} value={inviteForm.password} onChange={(e) => setInviteForm({ ...inviteForm, password: e.target.value })} placeholder="Default: Staff@1234" /></label>
          <label className="field">
            <span>Role *</span>
            <select required value={inviteForm.role_id} onChange={(e) => setInviteForm({ ...inviteForm, role_id: e.target.value })}>
              {roles.map((r) => <option key={r.id} value={r.id}>{r.role_name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Assigned Branch</span>
            <select value={inviteForm.branch_id} onChange={(e) => setInviteForm({ ...inviteForm, branch_id: e.target.value })}>
              <option value="">All Branches</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.branch_name}</option>)}
            </select>
          </label>
          <div className="form-actions full-span">
            <button type="button" className="select-btn" onClick={() => setInviteOpen(false)}>Cancel</button>
            <button type="submit" className="primary-btn">Add Team Member</button>
          </div>
        </form>
      </Modal>

      <Modal open={roleModalOpen} onClose={() => setRoleModalOpen(false)} title="Create Custom Role" size="sm">
        <form onSubmit={handleCreateRole} className="auth-form">
          <label className="field"><span>Role Name *</span><input required value={newRole.role_name} onChange={(e) => setNewRole({ ...newRole, role_name: e.target.value })} placeholder="e.g. Floor Supervisor" /></label>
          <label className="field"><span>Description</span><input value={newRole.description} onChange={(e) => setNewRole({ ...newRole, description: e.target.value })} /></label>
          <button type="submit" className="primary-btn full">Create Role</button>
        </form>
      </Modal>
    </>
  );
}

