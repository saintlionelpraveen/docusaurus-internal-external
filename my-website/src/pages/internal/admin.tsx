import React, { useEffect, useState } from 'react';
import Layout from '@theme/Layout';
import ProtectedRoute from '@site/src/components/ProtectedRoute';
import { useAuth, getAccessToken } from '@site/src/contexts/AuthContext';
import styles from './styles.module.css';
import { UsersIcon, PublishIcon, AddUserIcon } from '@site/src/components/Icons';

const AUTH_API_URL = 'http://localhost:3001';

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<'users' | 'requests' | 'add' | 'settings'>('requests');

  return (
    <ProtectedRoute requiredRole="admin">
      <Layout title="Admin Dashboard" description="Manage users and document publishing">
        <main className={styles.adminMain}>
          <div className="container margin-vert--lg">
            <h1 className={styles.professionalHeader}>Admin Dashboard</h1>
            <p className={styles.subtitleText}>Manage pending user registrations and review document publish requests.</p>
            
            <div className={styles.tabsContainer} style={{ marginTop: '1.5rem' }}>
              <button 
                className={`${styles.tabButton} ${activeTab === 'users' ? styles.tabButtonActive : ''}`}
                onClick={() => setActiveTab('users')}
              >
                <UsersIcon /> User Management
              </button>
              <button 
                className={`${styles.tabButton} ${activeTab === 'requests' ? styles.tabButtonActive : ''}`}
                onClick={() => setActiveTab('requests')}
              >
                <PublishIcon /> Publish Requests
              </button>
              <button 
                className={`${styles.tabButton} ${activeTab === 'add' ? styles.tabButtonActive : ''}`}
                onClick={() => setActiveTab('add')}
              >
                <AddUserIcon /> Add Member
              </button>
              <button 
                className={`${styles.tabButton} ${activeTab === 'settings' ? styles.tabButtonActive : ''}`}
                onClick={() => setActiveTab('settings')}
              >
                <SettingsIcon /> Settings
              </button>
            </div>

            {activeTab === 'users' && (
              <UserManagement onAddMemberClick={() => setActiveTab('add')} />
            )}
            {activeTab === 'requests' && (
              <PublishRequests />
            )}
            {activeTab === 'add' && (
              <div id="create-member-form">
                <CreateTeamMember />
              </div>
            )}
            {activeTab === 'settings' && (
              <ProfileSettings />
            )}
          </div>
        </main>
      </Layout>
    </ProtectedRoute>
  );
}

function UserManagement({ onAddMemberClick }: { onAddMemberClick: () => void }) {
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

  if (loading) return <div className={styles.loadingState}>Loading users...</div>;

  return (
    <div className={styles.minimalCard}>
      <div className={styles.cardHeader}>
        <h3>User Management</h3>
        <button className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`} onClick={onAddMemberClick}>
          <AddUserIcon /> Add Member
        </button>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className={styles.premiumTable}>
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
            {users.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-tertiary)' }}>
                  No users found.
                </td>
              </tr>
            ) : (
              users.map(u => (
                <tr key={u.id}>
                  <td>
                    <span style={{ fontWeight: 500 }}>{u.username}</span>
                    {u.display_name && (
                      <span style={{ color: 'var(--text-tertiary)', marginLeft: '0.35rem' }}>
                        ({u.display_name})
                      </span>
                    )}
                  </td>
                  <td style={{ color: 'var(--text-secondary)' }}>{u.email}</td>
                  <td>
                    <span className={`${styles.statusBadge} ${
                      u.status === 'approved' ? styles.statusApproved :
                      u.status === 'rejected' ? styles.statusRejected :
                      styles.statusPending
                    }`}>
                      {u.status}
                    </span>
                  </td>
                  <td>
                    <span style={{ color: 'var(--text-secondary)', textTransform: 'capitalize' }}>{u.role}</span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.375rem' }}>
                      {u.status === 'pending' && (
                        <>
                          <button className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`} onClick={() => handleUpdateUser(u.id, 'approved', 'developer')}>
                            Approve
                          </button>
                          <button className={`${styles.btn} ${styles.btnDangerFilled} ${styles.btnSm}`} onClick={() => handleUpdateUser(u.id, 'rejected', 'viewer')}>
                            Reject
                          </button>
                        </>
                      )}
                      {u.status === 'approved' && (
                        <button className={`${styles.btn} ${styles.btnDanger} ${styles.btnSm}`} onClick={() => handleUpdateUser(u.id, 'rejected', 'viewer')}>
                          Revoke
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PublishRequests() {
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<number | null>(null);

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

  const handleAction = async (id: number, action: 'approve' | 'reject', targetName: string) => {
    const actionLabel = action === 'approve' ? 'approve and publish' : 'reject';
    const confirmed = window.confirm(
      `Are you sure you want to ${actionLabel} the publish request for "${targetName}"?`
    );
    if (!confirmed) return;

    setProcessing(id);
    try {
      const res = await fetch(`${AUTH_API_URL}/api/admin/publish-requests/${id}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAccessToken()}`
        },
        body: JSON.stringify({ action })
      });
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.message || 'Failed to process request');
      }
      
      fetchRequests();
      
      if (action === 'approve') {
        alert(data.message || 'Published successfully.');
      } else {
        alert('Request rejected successfully.');
      }
    } catch (e: any) {
      alert(`Error: ${e.message || 'Failed to process request'}`);
    } finally {
      setProcessing(null);
    }
  };

  if (loading) return <div className={styles.loadingState}>Loading requests...</div>;

  return (
    <div className={styles.minimalCard}>
      <div className={styles.cardHeader}>
        <h3>Publish Requests</h3>
        <button className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`} onClick={() => { setLoading(true); fetchRequests(); }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
          </svg>
          Refresh
        </button>
      </div>
      <div style={{ overflowX: 'auto' }}>
        {requests.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
            No publish requests.
          </div>
        ) : (
          <table className={styles.premiumTable}>
            <thead>
              <tr>
                <th>Requester</th>
                <th>Source</th>
                <th>Target</th>
                <th>Type</th>
                <th>Version</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {requests.map(r => (
                <tr key={r.id} style={{ opacity: r.status !== 'pending' ? 0.6 : 1 }}>
                  <td style={{ fontWeight: 500 }}>{r.username}</td>
                  <td><code className={styles.cellMono}>{r.source_folder}</code></td>
                  <td>
                    <code className={styles.cellMono}>{r.target_name}</code>
                    {r.isUpdate && (
                      <span className={`${styles.statusBadge} ${styles.statusInfo}`} style={{ marginLeft: '0.35rem' }}>
                        UPDATE
                      </span>
                    )}
                  </td>
                  <td>
                    <span className={`${styles.statusBadge} ${r.target_type === 'public' ? styles.statusApproved : styles.statusInfo}`}>
                      {r.target_type}
                    </span>
                  </td>
                  <td>
                    {r.version_tag ? (
                      <code className={styles.cellMono}>{r.version_tag}</code>
                    ) : (
                      <span style={{ color: 'var(--text-tertiary)', fontSize: '0.8125rem' }}>auto</span>
                    )}
                    {r.previousVersion && (
                      <div className={styles.cellMeta}>prev: {r.previousVersion}</div>
                    )}
                  </td>
                  <td>
                    <span className={`${styles.statusBadge} ${
                      r.status === 'approved' ? styles.statusApproved :
                      r.status === 'rejected' ? styles.statusRejected :
                      styles.statusPending
                    }`}>
                      {r.status}
                    </span>
                  </td>
                  <td>
                    {r.status === 'pending' ? (
                      <div style={{ display: 'flex', gap: '0.375rem' }}>
                        <button
                          className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
                          onClick={() => handleAction(r.id, 'approve', r.target_name)}
                          disabled={processing === r.id}
                        >
                          {processing === r.id ? '...' : 'Approve'}
                        </button>
                        <button
                          className={`${styles.btn} ${styles.btnDangerFilled} ${styles.btnSm}`}
                          onClick={() => handleAction(r.id, 'reject', r.target_name)}
                          disabled={processing === r.id}
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className={styles.cellMeta}>
                        {new Date(r.updated_at).toLocaleDateString()}
                      </span>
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

  return (
    <div className={styles.minimalCard}>
      <div className={styles.cardHeader}>
        <h3>Create New Team Member</h3>
      </div>
      <div className={styles.cardBody}>
        <form onSubmit={handleSubmit} style={{ maxWidth: '420px' }}>
          {error && <div className={`${styles.alertInline} ${styles.alertDanger}`}>{error}</div>}
          {success && <div className={`${styles.alertInline} ${styles.alertSuccess}`}>{success}</div>}
          
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>Username</label>
            <input type="text" className={styles.premiumInput} value={username} onChange={e => setUsername(e.target.value)} required placeholder="e.g. jdoe" />
          </div>
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>Email</label>
            <input type="email" className={styles.premiumInput} value={email} onChange={e => setEmail(e.target.value)} required placeholder="e.g. jdoe@company.com" />
          </div>
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>Password</label>
            <input type="password" className={styles.premiumInput} value={password} onChange={e => setPassword(e.target.value)} required minLength={8} placeholder="Min. 8 characters" />
          </div>
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>Role</label>
            <select className={styles.premiumInput} value={role} onChange={e => setRole(e.target.value)}>
              <option value="viewer">Viewer (Read-only)</option>
              <option value="developer">Developer (Workspace Access)</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={isSubmitting}>
            {isSubmitting ? 'Creating...' : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}

function SettingsIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '0.5rem' }}>
      <circle cx="12" cy="12" r="3"></circle>
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
    </svg>
  );
}

function ProfileSettings() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [siteTitle, setSiteTitle] = useState('');
  const [siteLogo, setSiteLogo] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    fetch(`${AUTH_API_URL}/api/admin/profile`, {
      headers: { Authorization: `Bearer ${getAccessToken()}` }
    })
    .then(res => res.json())
    .then(data => {
      if (data.success) {
        setUsername(data.profile.username);
        setSiteTitle(data.profile.siteTitle);
        setSiteLogo(data.profile.siteLogo);
      }
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setIsSubmitting(true);
    try {
      const formData = new FormData();
      if (username) formData.append('username', username);
      if (password) formData.append('password', password);
      if (siteTitle) formData.append('siteTitle', siteTitle);
      if (logoFile) {
        formData.append('logoFile', logoFile);
      } else if (siteLogo) {
        formData.append('siteLogo', siteLogo);
      }

      const res = await fetch(`${AUTH_API_URL}/api/admin/profile`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${getAccessToken()}`
        },
        body: formData
      });
      const data = await res.json();
      if (res.ok) {
        setSuccess(data.message);
        setPassword(''); // Clear password field
        // Reload after 2 seconds to apply env changes to Docusaurus
        setTimeout(() => window.location.reload(), 2000);
      } else {
        setError(data.message || 'Failed to update profile');
      }
    } catch (e) {
      setError('An error occurred while updating the profile');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.minimalCard}>
      <div className={styles.cardHeader}>
        <h3>Global Settings & Profile</h3>
      </div>
      <div className={styles.cardBody}>
        <form onSubmit={handleSubmit} style={{ maxWidth: '420px' }}>
          {error && <div className={`${styles.alertInline} ${styles.alertDanger}`}>{error}</div>}
          {success && <div className={`${styles.alertInline} ${styles.alertSuccess}`}>{success}</div>}
          
          <h4 style={{ margin: '1.5rem 0 0.5rem', color: 'var(--text-primary)' }}>Site Settings</h4>
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>Site Title</label>
            <input type="text" className={styles.premiumInput} value={siteTitle} onChange={e => setSiteTitle(e.target.value)} placeholder="e.g. Documentation Hub" />
          </div>
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>Upload New Site Logo</label>
            <input 
              type="file" 
              accept="image/*"
              className={styles.premiumInput} 
              style={{ padding: '0.45rem' }}
              onChange={e => {
                if (e.target.files && e.target.files[0]) {
                  setLogoFile(e.target.files[0]);
                }
              }} 
            />
            <span className={styles.formHelper}>Current: {siteLogo || 'None'}</span>
          </div>

          <h4 style={{ margin: '2rem 0 0.5rem', color: 'var(--text-primary)' }}>Admin Profile</h4>
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>Admin Username</label>
            <input type="text" className={styles.premiumInput} value={username} onChange={e => setUsername(e.target.value)} required />
          </div>
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>Change Password</label>
            <input type="password" className={styles.premiumInput} value={password} onChange={e => setPassword(e.target.value)} placeholder="Leave blank to keep current" />
            <span className={styles.formHelper}>Must be at least 8 characters if changing.</span>
          </div>
          
          <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={isSubmitting || (password.length > 0 && password.length < 8)}>
            {isSubmitting ? 'Saving...' : 'Save Settings'}
          </button>
        </form>
      </div>
    </div>
  );
}
