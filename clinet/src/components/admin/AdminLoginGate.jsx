import { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { adminService } from '../../services/adminService';
import Button from '../common/Button';
import '../../styles/admin.css';

// Dedicated login screen required before unlocking the Admin Panel
const AdminLoginGate = ({ onAuthenticated }) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!identifier.trim() || !password) {
      setError('Please enter your Admin ID (email or username) and password.');
      return;
    }

    try {
      setSubmitting(true);
      const data = await adminService.loginAdmin(identifier.trim(), password);
      if (data?.adminToken) {
        onAuthenticated?.(data.admin);
      } else {
        setError('Admin authentication failed.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid admin credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="synq-admin-gate-wrap">
      <div className="synq-admin-gate-card">
        <div className="synq-admin-gate-badge">
          <ShieldCheck size={18} /> Restricted Admin Access
        </div>
        <h1 className="synq-admin-title">Admin Panel Sign In</h1>
        <p className="synq-admin-subtitle">
          Enter your authorized Admin ID and password to unlock Synq management tools.
        </p>

        <form className="auth-form synq-admin-gate-form" onSubmit={handleSubmit}>
          {error && <div className="synq-admin-error">{error}</div>}

          <div className="auth-field">
            <label>Admin ID (Email or Username)</label>
            <input
              type="text"
              className="auth-input"
              placeholder="admin@synq.app"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoComplete="username"
            />
          </div>

          <div className="auth-field">
            <label>Admin Password</label>
            <input
              type="password"
              className="auth-input"
              placeholder="Enter admin password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>

          <Button type="submit" variant="primary" disabled={submitting}>
            <Lock size={15} /> {submitting ? 'Verifying...' : 'Unlock Admin Panel'}
          </Button>
        </form>
      </div>
    </div>
  );
};

export default AdminLoginGate;