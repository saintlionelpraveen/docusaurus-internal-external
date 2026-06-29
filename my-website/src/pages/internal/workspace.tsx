import React, { useEffect, useState, useMemo } from 'react';
import Layout from '@theme/Layout';
import ProtectedRoute from '@site/src/components/ProtectedRoute';
import { useAuth, getAccessToken } from '@site/src/contexts/AuthContext';
import styles from './styles.module.css';
import { RepoIcon, SyncIcon, RefreshIcon, FolderIcon, FileIcon } from '@site/src/components/Icons';

import Editor from '@monaco-editor/react';

// Lazy load BrowserOnly to avoid SSR issues with Docusaurus
import BrowserOnly from '@docusaurus/BrowserOnly';

const AUTH_API_URL = 'http://localhost:3001';

export function WorkspaceContent() {
  const { user } = useAuth();
  const [globalTab, setGlobalTab] = useState<'internal' | 'external' | 'playground'>('internal');
  const [activeTab, setActiveTab] = useState<'files' | 'history'>('files');
  const [activeRepo, setActiveRepo] = useState<string>('');

  useEffect(() => {
    const handleNav = (e: any) => {
      setActiveTab(e.detail.tab);
      setActiveRepo(e.detail.repo);
    };
    const handleOpenPlayground = (e: any) => {
      setGlobalTab('playground');
      if (e.detail.path) {
        setTimeout(() => {
          eventTarget.dispatchEvent(new CustomEvent('openFile', { detail: { path: e.detail.path } }));
        }, 500);
      }
    };
    eventTarget.addEventListener('workspaceNav', handleNav);
    eventTarget.addEventListener('openPlayground', handleOpenPlayground);
    return () => {
      eventTarget.removeEventListener('workspaceNav', handleNav);
      eventTarget.removeEventListener('openPlayground', handleOpenPlayground);
    };
  }, []);
  
  return (
    <div className="container margin-vert--lg">
      <div className="row">
        <div className="col col--12">
          <div className={styles.tabsContainer} style={{ marginBottom: '2rem' }}>
            <button className={`${styles.tabButton} ${globalTab === 'internal' ? styles.tabButtonActive : ''}`} onClick={() => setGlobalTab('internal')}>Internal</button>
            <button className={`${styles.tabButton} ${globalTab === 'external' ? styles.tabButtonActive : ''}`} onClick={() => setGlobalTab('external')}>External</button>
            <button className={`${styles.tabButton} ${globalTab === 'playground' ? styles.tabButtonActive : ''}`} onClick={() => setGlobalTab('playground')}>Playground</button>
          </div>
        </div>
      </div>
      
      <div className="row">
        {globalTab === 'playground' ? (
          <>
            {/* Left Sidebar: File Tree & GitHub Linking */}
            <div className="col col--3">
              <WorkspaceSidebarLoader />
            </div>
            
            {/* Right Content: Editor or History Viewer */}
            <div className="col col--9">
               {activeTab === 'files' ? (
                 <WorkspaceEditor />
               ) : (
                 <GitLogsViewer repoFolder={activeRepo} />
               )}
            </div>
          </>
        ) : (
          <div className="col col--12">
            <ProductsGrid type={globalTab} />
          </div>
        )}
      </div>
    </div>
  );
}

export default function WorkspaceDashboard() {
  return (
    <ProtectedRoute>
      <Layout title="My Workspace" description="Git-backed isolated documentation workspace">
        <main className={styles.workspaceMain}>
          <WorkspaceContent />
        </main>
      </Layout>
    </ProtectedRoute>
  );
}

function ProductsGrid({ type }: { type: 'internal' | 'external' }) {
  const [folders, setFolders] = useState<any[]>([]);
  const [metadata, setMetadata] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  
  // Modal state
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editLogo, setEditLogo] = useState<File | null>(null);

  useEffect(() => {
    fetchData();
  }, [type]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // 1. Fetch metadata
      const metaRes = await fetch(`${AUTH_API_URL}/api/workspace/metadata`, {
        headers: { Authorization: `Bearer ${getAccessToken()}` }
      });
      const metaData = await metaRes.json();
      if (metaData.success) {
        setMetadata(metaData.metadata || {});
      }

      // 2. Fetch all products
      const prodRes = await fetch(`${AUTH_API_URL}/api/workspace/products`, {
        headers: { Authorization: `Bearer ${getAccessToken()}` }
      });
      const prodData = await prodRes.json();
      const productNames = type === 'external' ? (prodData.products?.public || []) : (prodData.products?.internal || []);

      // 3. Fetch files to map local paths
      const filesRes = await fetch(`${AUTH_API_URL}/api/workspace/files?t=${Date.now()}`, {
        headers: { Authorization: `Bearer ${getAccessToken()}` }
      });
      const filesData = await filesRes.json();
      
      const localPaths: Record<string, string> = {};
      if (filesData.success && filesData.items) {
        const topFolders = filesData.items.filter((f: any) => f.type === 'folder');
        
        for (const folder of topFolders) {
          try {
            const statRes = await fetch(`${AUTH_API_URL}/api/workspace/publish-status?folder=${encodeURIComponent(folder.path)}`, {
              headers: { Authorization: `Bearer ${getAccessToken()}` }
            });
            const statData = await statRes.json();
            
            if (statData.success && statData.lastPublish) {
              const targetType = statData.lastPublish.targetType === 'public' ? 'external' : 'internal';
              if (targetType === type) {
                localPaths[statData.lastPublish.targetName] = folder.path;
              }
            }
          } catch(e) {}
        }
      }

      const validFolders = productNames.map((item: any) => ({
        targetName: item.targetName,
        docId: item.docId,
        productId: `${type === 'external' ? 'public' : 'internal'}-${item.targetName}`,
        path: localPaths[item.targetName] || null
      }));

      setFolders(validFolders);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleEditClick = (folder: any) => {
    setEditingProduct(folder);
    const meta = metadata[folder.productId] || {};
    setEditTitle(meta.title || folder.targetName);
    setEditDesc(meta.description || '');
    setEditLogo(null);
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    
    const formData = new FormData();
    formData.append('productId', editingProduct.productId);
    formData.append('title', editTitle);
    formData.append('description', editDesc);
    if (editLogo) {
      formData.append('logo', editLogo);
    }
    
    try {
      const res = await fetch(`${AUTH_API_URL}/api/workspace/metadata`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${getAccessToken()}`
        },
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        alert('Metadata updated!');
        setEditingProduct(null);
        fetchData();
      } else {
        alert('Error: ' + data.message);
      }
    } catch(err) {
      alert('Network error');
    }
  };

  if (loading) {
    return <div className={styles.loadingState}>Loading products...</div>;
  }

  if (folders.length === 0) {
    return (
      <div className={styles.premiumSquareCard}>
        <div className={styles.cardBody} style={{ textAlign: 'center', padding: '3rem 1rem' }}>
          <FolderIcon />
          <p style={{ marginTop: '1rem', color: 'var(--text-secondary)' }}>
            No {type} products found in your workspace.<br/>
            Clone a repository and publish it to the {type === 'internal' ? 'Internal Hub' : 'Public Site'} first.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '2rem' }}>
        {folders.map(folder => {
          const meta = metadata[folder.productId] || {};
          const logoUrl = meta.logo || null;
          
          return (
            <div key={folder.targetName} className={styles.premiumSquareCard} style={{ display: 'flex', flexDirection: 'column' }}>
              <div className={styles.cardHeader} style={{ alignItems: 'flex-start' }}>
                {logoUrl ? (
                  <img src={logoUrl} alt="Logo" style={{ width: 48, height: 48, borderRadius: 12, objectFit: 'contain', background: 'var(--surface-tertiary)', padding: '4px' }} />
                ) : (
                  <div style={{ width: 48, height: 48, borderRadius: 12, background: 'var(--surface-tertiary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <FolderIcon />
                  </div>
                )}
                <div style={{ marginLeft: '1rem', flex: 1 }}>
                  <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 600 }}>{meta.title || folder.targetName}</h3>
                  {folder.path && <code style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>{folder.path}</code>}
                </div>
              </div>
              <div className={styles.cardBody} style={{ flex: 1, padding: '1.5rem 1.25rem' }}>
                <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: 1.5 }}>
                  {meta.description || 'No description provided. Click configure to add one.'}
                </p>
              </div>
              <div className={styles.cardFooter} style={{ display: 'flex', gap: '0.5rem', borderTop: '1px solid var(--border-primary)', padding: '1rem' }}>
                <button 
                  className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
                  style={{ flex: 1 }}
                  onClick={() => handleEditClick(folder)}
                >
                  Configure
                </button>
                <button 
                  className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
                  style={{ flex: 1 }}
                  onClick={() => {
                    const baseUrl = type === 'internal' ? '/internal' : '';
                    window.open(`${baseUrl}/${folder.targetName}/${folder.docId || 'intro'}`, '_blank');
                  }}
                >
                  View Docs
                </button>
                <button 
                  className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                  style={{ flex: 1, opacity: folder.path ? 1 : 0.5 }}
                  onClick={() => {
                    if (folder.path) {
                      eventTarget.dispatchEvent(new CustomEvent('openPlayground', { detail: { path: `${folder.path}/index.md` } }));
                    } else {
                      alert('This product is not cloned in your workspace. Link the repository to edit its files.');
                    }
                  }}
                >
                  Edit Doc
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {editingProduct && (
        <div className={styles.glassModalOverlay}>
          <div className={`${styles.minimalCard} ${styles.minimalModalContent}`}>
            <div className={styles.cardHeader}>
              <h3>Configure {editingProduct.targetName}</h3>
            </div>
            <div className={styles.cardBody}>
              <form onSubmit={handleSaveMeta}>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Title</label>
                  <input type="text" className={styles.premiumInput} value={editTitle} onChange={e => setEditTitle(e.target.value)} required />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Description</label>
                  <textarea className={styles.premiumInput} value={editDesc} onChange={e => setEditDesc(e.target.value)} rows={3} />
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Upload Logo/Icon</label>
                  <input type="file" accept="image/*" className={styles.premiumInput} style={{ padding: '0.5rem' }} onChange={e => setEditLogo(e.target.files ? e.target.files[0] : null)} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                  <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => setEditingProduct(null)}>Cancel</button>
                  <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>Save Changes</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Loader that checks workspace state to decide between GitHubLinker and WorkspaceSidebar.
 * Uses API response instead of stale JWT claims.
 */
function WorkspaceSidebarLoader() {
  const [files, setFiles] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(true);
  const { refreshProfile } = useAuth();

  useEffect(() => {
    checkWorkspace();
  }, []);

  const checkWorkspace = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${AUTH_API_URL}/api/workspace/files?t=${Date.now()}`, {
        headers: { Authorization: `Bearer ${getAccessToken()}` }
      });
      if (res.ok) {
        const data = await res.json();
        setFiles(data.items);
      } else {
        setFiles([]);
      }
    } catch {
      setFiles([]);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className={styles.minimalCard}>
        <div className={styles.loadingState}>
          Loading workspace...
        </div>
      </div>
    );
  }

  // If no files at all, show the GitHub linker
  if (!files || files.length === 0) {
    return <GitHubLinker onLinked={async () => { await refreshProfile(); checkWorkspace(); }} />;
  }

  return <WorkspaceSidebar initialFiles={files} />;
}

function GitHubLinker({ onLinked }: { onLinked: () => void }) {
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
        alert('Repository linked and cloned successfully!');
        onLinked();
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
    <div className={styles.minimalCard}>
      <div className={styles.cardHeader}>
        <h3>Link GitHub Repository</h3>
      </div>
      <div className={styles.cardBody}>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginBottom: '1.25rem' }}>To enable the Git-backed CMS, please provide a Personal Access Token (PAT) with repo access, and the URL of the repository you want to clone into your workspace.</p>
        <form onSubmit={handleLink}>
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>GitHub PAT</label>
            <input type="password" required className={styles.premiumInput} value={pat} onChange={e => setPat(e.target.value)} />
          </div>
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>Repository Clone URL</label>
            <input type="url" required placeholder="https://github.com/user/repo.git" className={styles.premiumInput} value={repoUrl} onChange={e => setRepoUrl(e.target.value)} />
          </div>
          <button type="submit" disabled={loading} className={`${styles.btn} ${styles.btnPrimary} ${styles.btnBlock}`}>
            {loading ? 'Cloning...' : 'Link & Clone Repo'}
          </button>
        </form>
      </div>
    </div>
  );
}

// Simple global event emitter for cross-component communication
const eventTarget = new EventTarget();

function WorkspaceSidebar({ initialFiles }: { initialFiles: any[] }) {
  const [files, setFiles] = useState<any[]>(initialFiles);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [publishStatuses, setPublishStatuses] = useState<Record<string, any>>({});
  const [activeTab, setActiveTab] = useState<'files' | 'history'>('files');
  const [selectedRepo, setSelectedRepo] = useState<string>('all');
  const [showLinker, setShowLinker] = useState(false);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());

  // Auto-expand top-level folders on mount
  useEffect(() => {
    const topFolders = files.filter(f => f.type === 'folder').map(f => f.path);
    setExpandedFolders(new Set(topFolders));
  }, []);

  const toggleFolder = (path: string) => {
    setExpandedFolders(prev => {
      const next = new Set(prev);
      if (next.has(path)) { next.delete(path); } else { next.add(path); }
      return next;
    });
  };

  useEffect(() => {
    eventTarget.dispatchEvent(new CustomEvent('workspaceNav', { detail: { tab: activeTab, repo: selectedRepo === 'all' ? (files.filter(f => f.type === 'folder')[0]?.name || '') : selectedRepo } }));
  }, [activeTab, selectedRepo, files]);

  const fetchFiles = async () => {
    setLoading(true);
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

  // Fetch publish status for top-level folders
  useEffect(() => {
    const fetchStatuses = async () => {
      const topFolders = files.filter(f => f.type === 'folder');
      const statuses: Record<string, any> = {};
      
      for (const folder of topFolders) {
        try {
          const res = await fetch(
            `${AUTH_API_URL}/api/workspace/publish-status?folder=${encodeURIComponent(folder.path)}`,
            { headers: { Authorization: `Bearer ${getAccessToken()}` } }
          );
          if (res.ok) {
            const data = await res.json();
            statuses[folder.path] = data;
          }
        } catch {
          // ignore
        }
      }
      setPublishStatuses(statuses);
    };

    if (files.length > 0) fetchStatuses();
  }, [files]);

  const handleSync = async (repoFolder: string) => {
    setSyncing(true);
    try {
      const res = await fetch(`${AUTH_API_URL}/api/workspace/github/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAccessToken()}`
        },
        body: JSON.stringify({ repoFolder })
      });
      const data = await res.json();
      if (data.success) {
        alert('Repository synced successfully!');
        fetchFiles();
      } else {
        alert('Sync failed: ' + (data.message || 'Unknown error'));
      }
    } catch (e) {
      alert('Network error during sync');
    } finally {
      setSyncing(false);
    }
  };

  const openFile = (path: string) => {
    const event = new CustomEvent('openFile', { detail: { path } });
    eventTarget.dispatchEvent(event);
  };

  const getStatusBadge = (folderPath: string) => {
    const status = publishStatuses[folderPath];
    if (!status) return null;

    if (status.status === 'unpushed') {
        return (
          <span className={`${styles.workspaceBadge} ${styles.workspaceBadgeUnpushed}`}
            title="Local changes have not been saved & pushed to GitHub.">
            Unpushed
          </span>
        );
    }
    if (status.status === 'ready-to-publish' || status.status === 'modified') {
        return (
          <span className={`${styles.workspaceBadge} ${styles.workspaceBadgeReady}`}
            title="Code pushed to GitHub. Ready for CMS publication.">
            Ready to Publish
          </span>
        );
    }
    return null;
  };

  const renderTree = (nodes: any[], isTopLevel = false) => {
    return (
      <ul className={styles.fileTree} style={{ paddingLeft: isTopLevel ? '0' : '1rem' }}>
        {nodes.map((node, idx) => (
          <li key={idx} className={styles.fileTreeItem}>
            {node.type === 'folder' ? (
              <>
                <button
                  className={styles.folderToggle}
                  onClick={() => toggleFolder(node.path)}
                  title={expandedFolders.has(node.path) ? 'Collapse' : 'Expand'}
                >
                  <svg
                    width="12" height="12" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                    className={`${styles.chevronIcon} ${expandedFolders.has(node.path) ? styles.chevronExpanded : ''}`}
                  >
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                  <FolderIcon />
                  <span className={styles.folderName}>{node.name}</span>
                  {isTopLevel && getStatusBadge(node.path)}
                </button>
                {expandedFolders.has(node.path) && (
                  <div className={styles.folderChildren}>
                    {renderTree(node.children)}
                  </div>
                )}
              </>
            ) : (
              <a href="#" className={styles.sidebarItem} onClick={(e) => { e.preventDefault(); openFile(node.path); }}>
                <FileIcon /> {node.name}
              </a>
            )}
          </li>
        ))}
      </ul>
    );
  };


  const repoFolders = files.filter(f => f.type === 'folder').map(f => f.name);
  const activeRepo = selectedRepo === 'all' || !repoFolders.includes(selectedRepo) ? repoFolders[0] : selectedRepo;

  const handleSyncSelected = async () => {
    if (selectedRepo === 'all') {
      for (const repo of repoFolders) {
        await handleSync(repo);
      }
    } else {
      await handleSync(selectedRepo);
    }
  };

  return (
    <div className={styles.minimalCard}>
      <div className={styles.cardHeader} style={{ flexDirection: 'column', gap: '0.5rem', alignItems: 'stretch' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3>Workspace</h3>
          <div className={styles.sidebarHeaderActions}>
            {repoFolders.length > 1 && (
              <select 
                className={styles.premiumInput} 
                style={{ padding: '0.25rem 0.5rem', height: '30px', width: 'auto' }}
                value={selectedRepo}
                onChange={e => setSelectedRepo(e.target.value)}
              >
                <option value="all">All Repos</option>
                {repoFolders.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            )}
            <button 
              className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
              onClick={() => setShowLinker(true)}
              title="Link another GitHub repository"
            >
              <RepoIcon /> Repo
            </button>
            {repoFolders.length > 0 && (
              <button 
                className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
                onClick={handleSyncSelected}
                disabled={syncing}
                title="Pull latest changes from GitHub"
              >
                <SyncIcon />
                {syncing ? '...' : 'Sync'}
              </button>
            )}
            <button 
              className={`${styles.btn} ${styles.btnSecondary} ${styles.btnSm}`}
              onClick={() => { setLoading(true); fetchFiles(); }}
              title="Refresh file list"
            >
              <RefreshIcon />
            </button>
          </div>
        </div>
        <div className={styles.tabsContainer} style={{ marginBottom: 0, borderBottom: 'none' }}>
          <button 
            className={`${styles.tabButton} ${activeTab === 'files' ? styles.tabButtonActive : ''}`}
            onClick={() => setActiveTab('files')}
          >
            Files
          </button>
          {repoFolders.length > 0 && (
            <button 
              className={`${styles.tabButton} ${activeTab === 'history' ? styles.tabButtonActive : ''}`}
              onClick={() => setActiveTab('history')}
            >
              History
            </button>
          )}
        </div>
      </div>
      
      {activeTab === 'files' && (
        <div className={styles.cardBody} style={{ maxHeight: '600px', overflowY: 'auto' }}>
          {loading ? <div className={styles.loadingState}>Loading...</div> : files.length === 0 ? <p style={{ color: 'var(--text-tertiary)' }}>No files found.</p> : renderTree(files, true)}
        </div>
      )}

      <div className={styles.cardFooter}>
        <button className={`${styles.btn} ${styles.btnPrimary} ${styles.btnBlock}`} onClick={() => {
            const event = new CustomEvent('openPublishModal');
            eventTarget.dispatchEvent(event);
        }}>
          Publish Docs
        </button>
      </div>
      <PublishModal folders={files.filter(f => f.type === 'folder')} publishStatuses={publishStatuses} />
      
      {showLinker && (
        <div className={styles.glassModalOverlay}>
          <div className={`${styles.minimalCard} ${styles.minimalModalContent}`}>
             <GitHubLinker onLinked={() => { setShowLinker(false); fetchFiles(); }} />
             <div style={{ padding: '0 1.5rem 1.5rem', display: 'flex', justifyContent: 'flex-end' }}>
               <button className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => setShowLinker(false)}>Cancel</button>
             </div>
          </div>
        </div>
      )}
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
      <div className={styles.emptyEditor}>
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--text-tertiary)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </svg>
        <h3 style={{ marginTop: '1rem' }}>Select a file to edit</h3>
        <p>Click a file in the sidebar to open the Markdown editor.</p>
      </div>
    );
  }

  return (
    <div className={styles.editorCard}>
      <div className={styles.editorHeader}>
        <div className={styles.editorFilePath}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
          </svg>
          <code>{filePath}</code>
        </div>
        <button className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`} onClick={handleSave} disabled={saving || loading}>
          {saving ? 'Pushing...' : 'Save & Push'}
        </button>
      </div>
      <div>
        {loading ? <div className={styles.loadingState}>Loading file...</div> : (
          <div className={styles.editorContainer}>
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

function GitLogsViewer({ repoFolder }: { repoFolder: string }) {
  const [logs, setLogs] = useState<any[]>([]);
  const [tags, setTags] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchLogs();
  }, [repoFolder]);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${AUTH_API_URL}/api/workspace/logs?repo=${encodeURIComponent(repoFolder)}`, {
        headers: { Authorization: `Bearer ${getAccessToken()}` }
      });
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
        setTags(data.tags || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.historyContainer}>
      <h4 className={styles.historyTitle}>Repository History</h4>
      {loading ? <div className={styles.loadingState}>Loading logs...</div> : (
        <ul className={styles.historyList}>
          {tags.length > 0 && (
            <li className={styles.historyItem}>
              <div className={styles.historyDot} style={{ background: 'var(--accent)' }} />
              <div className={styles.historyContent}>
                <p className={styles.historyMessage}>Tags: {tags.join(', ')}</p>
              </div>
            </li>
          )}
          {logs.map((log, idx) => (
            <li key={idx} className={styles.historyItem}>
              <div className={styles.historyDot} />
              <div className={styles.historyContent}>
                <p className={styles.historyMessage}>{log.message}</p>
                <p className={styles.historyMeta}>
                  {log.author_name} &middot; {new Date(log.date).toLocaleString()}
                </p>
              </div>
            </li>
          ))}
          {logs.length === 0 && <li style={{ color: 'var(--text-tertiary)', padding: '0.5rem 0' }}>No commit history yet.</li>}
        </ul>
      )}
    </div>
  );
}

function PublishModal({ folders, publishStatuses }: { folders: any[]; publishStatuses: Record<string, any> }) {
    const [isOpen, setIsOpen] = useState(false);
    const [sourceFolder, setSourceFolder] = useState('');
    const [targetName, setTargetName] = useState('');
    const [targetType, setTargetType] = useState('internal');
    const [versionTag, setVersionTag] = useState('');
    const [loading, setLoading] = useState(false);
    const [isUpdate, setIsUpdate] = useState(false);

    useEffect(() => {
        const handleOpen = () => setIsOpen(true);
        eventTarget.addEventListener('openPublishModal', handleOpen);
        return () => eventTarget.removeEventListener('openPublishModal', handleOpen);
    }, []);

    // Automatically select the first available folder as the source
    useEffect(() => {
        if (folders.length > 0 && !sourceFolder) {
            setSourceFolder(folders[0].path);
        }
    }, [folders]);

    // When source folder or target type changes, check if it's a re-publish and auto-fill
    useEffect(() => {
        if (!sourceFolder) {
          setIsUpdate(false);
          return;
        }

        const status = publishStatuses[sourceFolder];
        if (status) {
          const anyPublish = status.lastPublish;
          const relevantPublish = targetType === 'public' ? status.lastPublic : status.lastInternal;

          if (anyPublish) {
            setTargetName(anyPublish.targetName);
          } else {
            setTargetName('');
          }

          if (relevantPublish) {
            setIsUpdate(true);
            const lastVer = relevantPublish.versionTag;
            if (lastVer) {
              const match = lastVer.match(/^v?(\d+)\.(\d+)\.(\d+)/);
              if (match) {
                setVersionTag(`v${match[1]}.${match[2]}.${parseInt(match[3], 10) + 1}`);
              } else {
                setVersionTag('');
              }
            } else {
              setVersionTag('v1.0.0');
            }
          } else {
            setIsUpdate(false);
            setVersionTag('v1.0.0');
          }
        } else {
          setIsUpdate(false);
          setTargetName('');
          setVersionTag('v1.0.0');
        }
    }, [sourceFolder, targetType, publishStatuses]);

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
                body: JSON.stringify({ sourceFolder, targetName, targetType, versionTag })
            });
            const data = await res.json();
            if (data.success) {
                if (targetType === 'public') {
                  alert(isUpdate ? 'Update request sent to administrators!' : 'Publish request sent to administrators!');
                } else {
                  alert('Published successfully to internal hub! The server is restarting to apply changes, page will reload shortly.');
                  setTimeout(() => window.location.reload(), 3000);
                }
                setIsOpen(false);
                setSourceFolder('');
                setTargetName('');
                setVersionTag('');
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

    const statusObj = publishStatuses[sourceFolder];
    const isUnpushed = statusObj?.status === 'unpushed';

    return (
        <div className={styles.glassModalOverlay}>
            <div className={`${styles.minimalCard} ${styles.minimalModalContent}`}>
                <div className={styles.cardHeader} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.25rem' }}>
                    <h3>{isUpdate ? 'Update Documentation' : 'Publish Documentation'}</h3>
                    {isUpdate && (
                      <p style={{ color: 'var(--warning)', fontSize: '0.8125rem', margin: 0 }}>
                        Prior publish detected. Product Name and Version settings are pre-filled and locked to maintain consistency.
                      </p>
                    )}
                </div>
                <div className={styles.cardBody}>
                    <form onSubmit={handleSubmit}>
                        <div className={styles.formGroup}>
                            <label className={styles.formLabel}>Source Folder</label>
                            <select 
                                className={styles.premiumInput} 
                                value={sourceFolder}
                                onChange={(e) => setSourceFolder(e.target.value)}
                                required
                            >
                                <option value="" disabled>Select a folder to publish...</option>
                                {folders.map(f => (
                                    <option key={f.path} value={f.path}>{f.name}</option>
                                ))}
                            </select>
                            <span className={styles.formHelper}>The markdown folder in your workspace.</span>
                        </div>
                        {isUnpushed && (
                          <div className={`${styles.alertInline} ${styles.alertWarning}`} style={{ marginBottom: '1.25rem' }}>
                            <strong>Action Required:</strong> Push your changes to GitHub before publishing.
                          </div>
                        )}
                        <div className={styles.formGroup}>
                            <label className={styles.formLabel}>Target Product Name (URL slug)</label>
                            <input
                              type="text"
                              required
                              placeholder="e.g. my-plugin"
                              className={styles.premiumInput}
                              value={targetName}
                              onChange={e => setTargetName(e.target.value.replace(/\s+/g, '-'))}
                              disabled={!!publishStatuses[sourceFolder]?.lastPublish}
                            />
                            {!!publishStatuses[sourceFolder]?.lastPublish && <span className={styles.formHelper}>Cannot change target name after initial publish.</span>}
                        </div>
                        <div className={styles.formGroup}>
                            <label className={styles.formLabel}>Version Tag</label>
                            <div className={styles.premiumInput} style={{ background: 'var(--surface-tertiary)', color: 'var(--text-secondary)', cursor: 'not-allowed' }}>
                              {versionTag || 'Auto-generated'}
                            </div>
                            <span className={styles.formHelper}>
                              {isUpdate ? 'Auto-incremented from previous version.' : 'Version tag will be automatically generated.'}
                            </span>
                        </div>
                        <div className={styles.formGroup}>
                            <label className={styles.formLabel}>Publish Destination</label>
                            <select
                              className={styles.premiumInput}
                              value={targetType}
                              onChange={e => setTargetType(e.target.value)}
                            >
                                <option value="internal">Internal Hub</option>
                                <option value="public">Public Site</option>
                            </select>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                            <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => setIsOpen(false)}>Cancel</button>
                            <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={loading || !sourceFolder || isUnpushed}>
                              {loading ? 'Submitting...' : 
                               (targetType === 'internal' ? (isUpdate ? 'Update Internal' : 'Publish to Internal') :
                                (isUpdate ? 'Request Update' : 'Request Publish'))}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
