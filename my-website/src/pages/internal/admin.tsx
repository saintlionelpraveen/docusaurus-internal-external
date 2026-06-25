import React, { useEffect, useState } from 'react';
import Layout from '@theme/Layout';
import ProtectedRoute from '@site/src/components/ProtectedRoute';
import { useAuth, getAccessToken } from '@site/src/contexts/AuthContext';
import styles from './styles.module.css';

const AUTH_API_URL = 'http://localhost:3001';

export default function AdminDashboard() {
  return (
    <ProtectedRoute requiredRole="admin">
      <Layout title="Admin Dashboard" description="Manage users and document publishing">
        <main className={styles.adminMain}>
          <div className="container margin-vert--lg">
            <h1>Admin Dashboard</h1>
            <p>Manage pending user registrations and review document publish requests.</p>
            
            <div className="row">
              <div className="col col--12 margin-bottom--lg">
                <UserManagement />
              </div>
              <div className="col col--12 margin-bottom--lg" id="create-member-form">
                <CreateTeamMember />
              </div>
              <div className="col col--12">
                <PublishRequests />
              </div>
            </div>
          </div>
        </main>
      </Layout>
    </ProtectedRoute>
  );
}

function UserManagement() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchUsers = async () => {
    try {
      const res = await fetch(`${AUTH_API_URL}/api/admin/users`, {
        headers: { Authorization: `Bearer ${getAccessToken()}` }
      });
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users.filter((u: any) => u.role !== 'admin'));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleUpdateUser = async (id: number, status: string, role: string) => {
    try {
      await fetch(`${AUTH_API_URL}/api/admin/users/${id}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAccessToken()}`
        },
        body: JSON.stringify({ status, role })
      });
      fetchUsers();
    } catch (e) {
      console.error('Update failed');
    }
  };

  if (loading) return <div>Loading users...</div>;

  return (
    <div className="card">
      <div className="card__header" style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
        <h3>User Management</h3>
        <button 
          className="button button--primary" 
          onClick={() => {
            const el = document.getElementById('create-member-form');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
        >
          + Add Member
        </button>
      </div>
      <div className="card__body">
        <table className="table" style={{ width: '100%' }}>
          <thead>
            <tr>
              <th>User</th>
              <th>Email</th>
              <th>Status</th>
              <th>Role</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id}>
                <td>{u.username} ({u.display_name})</td>
                <td>{u.email}</td>
                <td>
                  <span className={`badge badge--${u.status === 'approved' ? 'success' : u.status === 'rejected' ? 'danger' : 'warning'}`}>
                    {u.status}
                  </span>
                </td>
                <td>{u.role}</td>
                <td>
                  {u.status === 'pending' && (
                    <>
                      <button className="button button--sm button--success margin-right--sm" onClick={() => handleUpdateUser(u.id, 'approved', 'developer')}>
                        Approve
                      </button>
                      <button className="button button--sm button--danger" onClick={() => handleUpdateUser(u.id, 'rejected', 'viewer')}>
                        Reject
                      </button>
                    </>
                  )}
                  {u.status === 'approved' && (
                    <button className="button button--sm button--outline button--danger" onClick={() => handleUpdateUser(u.id, 'rejected', 'viewer')}>
                      Revoke
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PublishRequests() {
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchRequests = async () => {
    try {
      const res = await fetch(`${AUTH_API_URL}/api/admin/publish-requests`, {
        headers: { Authorization: `Bearer ${getAccessToken()}` }
      });
      if (res.ok) {
        const data = await res.json();
        setRequests(data.requests);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const handleApprove = async (id: number, action: 'approve' | 'reject') => {
    try {
      await fetch(`${AUTH_API_URL}/api/admin/publish-requests/${id}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAccessToken()}`
        },
        body: JSON.stringify({ action })
      });
      fetchRequests();
      if (action === 'approve') {
        alert('Published successfully! The system may restart to serve the new files.');
      }
    } catch (e) {
      alert('Failed to process request');
    }
  };

  if (loading) return <div>Loading requests...</div>;

  return (
    <div className="card">
      <div className="card__header">
        <h3>Publish Requests</h3>
      </div>
      <div className="card__body">
        {requests.length === 0 ? <p>No pending publish requests.</p> : (
          <table className="table" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Requester</th>
                <th>Source Folder</th>
                <th>Target Name</th>
                <th>Target Type</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {requests.map(r => (
                <tr key={r.id}>
                  <td>{r.username}</td>
                  <td><code>{r.source_folder}</code></td>
                  <td><code>{r.target_name}</code></td>
                  <td><span className={`badge badge--${r.target_type === 'public' ? 'primary' : 'secondary'}`}>{r.target_type}</span></td>
                  <td>
                    <span className={`badge badge--${r.status === 'approved' ? 'success' : r.status === 'rejected' ? 'danger' : 'warning'}`}>
                      {r.status}
                    </span>
                  </td>
                  <td>
                    {r.status === 'pending' && (
                      <>
                        <button className="button button--sm button--success margin-right--sm" onClick={() => handleApprove(r.id, 'approve')}>
                          Approve & Publish
                        </button>
                        <button className="button button--sm button--danger" onClick={() => handleApprove(r.id, 'reject')}>
                          Reject
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function CreateTeamMember() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('viewer');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setIsSubmitting(true);
    try {
      const res = await fetch(`${AUTH_API_URL}/api/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAccessToken()}`
        },
        body: JSON.stringify({ username, email, password, role, displayName: username })
      });
      const data = await res.json();
      if (res.ok) {
        setSuccess(`User ${username} created successfully!`);
        setUsername('');
        setEmail('');
        setPassword('');
        setTimeout(() => window.location.reload(), 1500);
      } else {
        setError(data.message || 'Failed to create user');
      }
    } catch (e) {
      setError('An error occurred while creating the user');
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputStyle = {
    width: '100%',
    padding: '0.6rem',
    borderRadius: 'var(--ifm-global-radius)',
    border: '1px solid var(--ifm-color-emphasis-300)',
    backgroundColor: 'var(--ifm-background-surface-color)',
    color: 'var(--ifm-font-color-base)'
  };

  return (
    <div className="card">
      <div className="card__header">
        <h3>Create New Team Member</h3>
      </div>
      <div className="card__body">
        <form onSubmit={handleSubmit} style={{maxWidth: '400px'}}>
          {error && <div className="alert alert--danger margin-bottom--md" style={{padding: '0.5rem'}}>{error}</div>}
          {success && <div className="alert alert--success margin-bottom--md" style={{padding: '0.5rem'}}>{success}</div>}
          
          <div className="margin-bottom--md">
            <label style={{display: 'block', fontWeight: 'bold', marginBottom: '0.2rem'}}>Username</label>
            <input type="text" style={inputStyle} value={username} onChange={e => setUsername(e.target.value)} required placeholder="e.g. jdoe" />
          </div>
          <div className="margin-bottom--md">
            <label style={{display: 'block', fontWeight: 'bold', marginBottom: '0.2rem'}}>Email</label>
            <input type="email" style={inputStyle} value={email} onChange={e => setEmail(e.target.value)} required placeholder="e.g. jdoe@company.com" />
          </div>
          <div className="margin-bottom--md">
            <label style={{display: 'block', fontWeight: 'bold', marginBottom: '0.2rem'}}>Password</label>
            <input type="password" style={inputStyle} value={password} onChange={e => setPassword(e.target.value)} required minLength={8} placeholder="Min. 8 characters" />
          </div>
          <div className="margin-bottom--md">
            <label style={{display: 'block', fontWeight: 'bold', marginBottom: '0.2rem'}}>Role</label>
            <select style={inputStyle} value={role} onChange={e => setRole(e.target.value)}>
              <option value="viewer">Viewer (Read-only)</option>
              <option value="developer">Developer (Workspace Access)</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <button type="submit" className="button button--primary" disabled={isSubmitting}>
            {isSubmitting ? 'Creating...' : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
