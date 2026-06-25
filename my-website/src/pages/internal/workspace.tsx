import React, { useEffect, useState, useMemo } from 'react';
import Layout from '@theme/Layout';
import ProtectedRoute from '@site/src/components/ProtectedRoute';
import { useAuth, getAccessToken } from '@site/src/contexts/AuthContext';
import styles from './styles.module.css';

import Editor from '@monaco-editor/react';

// Lazy load BrowserOnly to avoid SSR issues with Docusaurus
import BrowserOnly from '@docusaurus/BrowserOnly';

const AUTH_API_URL = 'http://localhost:3001';

export default function WorkspaceDashboard() {
  const { user } = useAuth();
  
  return (
    <ProtectedRoute>
      <Layout title="My Workspace" description="Git-backed isolated documentation workspace">
        <main className={styles.workspaceMain}>
          <div className="container margin-vert--lg">
            <div className="row">
              <div className="col col--12">
                <h1>My Workspace: {user?.username}</h1>
                <p>Welcome to your isolated authoring space. Edit your markdown files here, and they will be automatically committed and pushed to your linked GitHub repository.</p>
              </div>
            </div>
            
            <div className="row margin-top--lg">
              {/* Left Sidebar: File Tree & GitHub Linking */}
              <div className="col col--3">
                {!user?.github_pat ? (
                  <GitHubLinker />
                ) : (
                  <WorkspaceSidebar />
                )}
              </div>
              
              {/* Right Content: Editor or Welcome */}
              <div className="col col--9">
                 <WorkspaceEditor />
              </div>
            </div>
          </div>
        </main>
      </Layout>
    </ProtectedRoute>
  );
}

function GitHubLinker() {
  const [pat, setPat] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(`${AUTH_API_URL}/api/workspace/github/link`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAccessToken()}`
        },
        body: JSON.stringify({ pat, repoUrl })
      });
      const data = await res.json();
      if (data.success) {
        alert('Repository linked and cloned successfully! Please refresh the page.');
        window.location.reload();
      } else {
        alert(data.message || 'Failed to link repository');
      }
    } catch (e) {
      alert('Network error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card shadow--lw">
      <div className="card__header">
        <h3>Link GitHub Repository</h3>
      </div>
      <div className="card__body">
        <p className="text--sm">To enable the Git-backed CMS, please provide a Personal Access Token (PAT) with repo access, and the URL of the repository you want to clone into your workspace.</p>
        <form onSubmit={handleLink}>
          <div className="margin-bottom--md">
            <label><strong>GitHub PAT</strong></label>
            <input type="password" required className="button--block" style={{padding: '0.5rem'}} value={pat} onChange={e => setPat(e.target.value)} />
          </div>
          <div className="margin-bottom--md">
            <label><strong>Repository Clone URL</strong></label>
            <input type="url" required placeholder="https://github.com/user/repo.git" className="button--block" style={{padding: '0.5rem'}} value={repoUrl} onChange={e => setRepoUrl(e.target.value)} />
          </div>
          <button type="submit" disabled={loading} className="button button--primary button--block">
            {loading ? 'Cloning...' : 'Link & Clone Repo'}
          </button>
        </form>
      </div>
    </div>
  );
}

// Simple global event emitter for cross-component communication
const eventTarget = new EventTarget();

function WorkspaceSidebar() {
  const [files, setFiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchFiles();
  }, []);

  const fetchFiles = async () => {
    try {
      const res = await fetch(`${AUTH_API_URL}/api/workspace/files?t=${Date.now()}`, {
        headers: { Authorization: `Bearer ${getAccessToken()}` }
      });
      if (res.ok) {
        const data = await res.json();
        setFiles(data.items);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const openFile = (path: string) => {
    const event = new CustomEvent('openFile', { detail: { path } });
    eventTarget.dispatchEvent(event);
  };

  const renderTree = (nodes: any[]) => {
    return (
      <ul style={{ listStyleType: 'none', paddingLeft: '1rem' }}>
        {nodes.map((node, idx) => (
          <li key={idx} style={{ marginBottom: '0.2rem' }}>
            {node.type === 'folder' ? (
              <>
                <strong>📁 {node.name}</strong>
                {renderTree(node.children)}
              </>
            ) : (
              <a href="#" onClick={(e) => { e.preventDefault(); openFile(node.path); }}>
                📄 {node.name}
              </a>
            )}
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div className="card shadow--lw">
      <div className="card__header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3>Workspace Files</h3>
        <button 
          className="button button--sm button--secondary" 
          onClick={() => { setLoading(true); fetchFiles(); }}
          title="Refresh file list"
        >
          ↻
        </button>
      </div>
      <div className="card__body" style={{ maxHeight: '600px', overflowY: 'auto' }}>
        {loading ? <p>Loading...</p> : files.length === 0 ? <p>No files found.</p> : renderTree(files)}
      </div>
      <div className="card__footer">
        <button className="button button--outline button--primary button--block margin-bottom--sm" onClick={() => {
            const event = new CustomEvent('openPublishModal');
            eventTarget.dispatchEvent(event);
        }}>
          Request Publish
        </button>
      </div>
      <PublishModal />
    </div>
  );
}

function WorkspaceEditor() {
  const [filePath, setFilePath] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const handleOpenFile = async (e: any) => {
      const path = e.detail.path;
      setFilePath(path);
      setLoading(true);
      try {
        const res = await fetch(`${AUTH_API_URL}/api/workspace/file?path=${encodeURIComponent(path)}`, {
          headers: { Authorization: `Bearer ${getAccessToken()}` }
        });
        const data = await res.json();
        if (data.success) {
          setContent(data.content);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    eventTarget.addEventListener('openFile', handleOpenFile);
    return () => eventTarget.removeEventListener('openFile', handleOpenFile);
  }, []);

  const handleSave = async () => {
    if (!filePath) return;
    setSaving(true);
    const commitMessage = prompt("Enter Git commit message:", `Update ${filePath} via CMS`);
    if (commitMessage === null) {
        setSaving(false);
        return; // Cancelled
    }

    try {
      const res = await fetch(`${AUTH_API_URL}/api/workspace/file`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAccessToken()}`
        },
        body: JSON.stringify({ path: filePath, content, commitMessage })
      });
      const data = await res.json();
      if (data.success) {
        alert('Saved and pushed to GitHub!');
      } else {
        alert('Error: ' + data.message);
      }
    } catch (e) {
      alert('Network error saving file');
    } finally {
      setSaving(false);
    }
  };

  if (!filePath) {
    return (
      <div className="card shadow--lw" style={{ height: '100%', minHeight: '400px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="text--center">
          <h3>Select a file to edit</h3>
          <p className="text--muted">Click a file in the sidebar to open the Markdown editor.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="card shadow--lw" style={{ height: '100%' }}>
      <div className="card__header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3>Editing: <code>{filePath}</code></h3>
        <button className="button button--primary" onClick={handleSave} disabled={saving || loading}>
          {saving ? 'Committing & Pushing...' : 'Save & Push to GitHub'}
        </button>
      </div>
      <div className="card__body">
        {loading ? <p>Loading file...</p> : (
          <div style={{ border: '1px solid var(--ifm-color-emphasis-300)', borderRadius: '4px', overflow: 'hidden' }}>
            <Editor
              height="600px"
              language="markdown"
              theme="vs-dark"
              value={content}
              onChange={(val) => setContent(val || '')}
              options={{
                wordWrap: 'on',
                minimap: { enabled: false },
                fontSize: 14,
                fontFamily: "'Fira Code', 'Menlo', 'Monaco', 'Courier New', monospace",
                lineNumbers: 'on',
                scrollBeyondLastLine: false,
                padding: { top: 16, bottom: 16 },
                renderWhitespace: 'selection'
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function PublishModal() {
    const [isOpen, setIsOpen] = useState(false);
    const [sourceFolder, setSourceFolder] = useState('');
    const [targetName, setTargetName] = useState('');
    const [targetType, setTargetType] = useState('internal');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        const handleOpen = () => setIsOpen(true);
        eventTarget.addEventListener('openPublishModal', handleOpen);
        return () => eventTarget.removeEventListener('openPublishModal', handleOpen);
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const res = await fetch(`${AUTH_API_URL}/api/workspace/publish-request`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${getAccessToken()}`
                },
                body: JSON.stringify({ sourceFolder, targetName, targetType })
            });
            const data = await res.json();
            if (data.success) {
                alert('Publish request sent to administrators!');
                setIsOpen(false);
            } else {
                alert('Error: ' + data.message);
            }
        } catch (err) {
            alert('Network error');
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div className="card" style={{ width: '500px', maxWidth: '90%' }}>
                <div className="card__header">
                    <h3>Request Publishing</h3>
                </div>
                <div className="card__body">
                    <form onSubmit={handleSubmit}>
                        <div className="margin-bottom--md">
                            <label><strong>Source Folder (in your workspace)</strong></label>
                            <input type="text" required placeholder="e.g. repo-name/docs/my-plugin" className="button--block" style={{padding: '0.5rem'}} value={sourceFolder} onChange={e => setSourceFolder(e.target.value)} />
                        </div>
                        <div className="margin-bottom--md">
                            <label><strong>Target Product Name (URL slug)</strong></label>
                            <input type="text" required placeholder="e.g. my-plugin" className="button--block" style={{padding: '0.5rem'}} value={targetName} onChange={e => setTargetName(e.target.value)} />
                        </div>
                        <div className="margin-bottom--md">
                            <label><strong>Publish Destination</strong></label>
                            <select className="button--block" style={{padding: '0.5rem'}} value={targetType} onChange={e => setTargetType(e.target.value)}>
                                <option value="internal">Internal Hub</option>
                                <option value="public">Public Site</option>
                            </select>
                        </div>
                        <div style={{display: 'flex', justifyContent: 'flex-end', gap: '1rem'}}>
                            <button type="button" className="button button--secondary" onClick={() => setIsOpen(false)}>Cancel</button>
                            <button type="submit" className="button button--primary" disabled={loading}>{loading ? 'Submitting...' : 'Submit Request'}</button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
