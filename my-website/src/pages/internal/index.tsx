import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Layout from '@theme/Layout';
import Heading from '@theme/Heading';
import ProtectedRoute from '@site/src/components/ProtectedRoute';
import {useAuth} from '@site/src/contexts/AuthContext';

import styles from './internal.module.css';

import { WorkspaceContent } from './workspace';

function InternalHubContent() {
  const {user} = useAuth();

  return (
    <>
      <header className={styles.heroSection}>
        <div className={styles.heroGlow}>
          <div className={styles.heroOrb1} />
          <div className={styles.heroOrb2} />
        </div>
        <div className="container" style={{position: 'relative', zIndex: 1}}>
          <div className={styles.heroBadge}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            Internal Documentation
          </div>
          <Heading as="h1" className={styles.heroTitle}>
            Developer Portal
          </Heading>
          <p className={styles.heroSubtitle}>
            Welcome back, <strong>{user?.displayName || user?.username}</strong>.
            Access internal documentation, API specs, and development guides.
          </p>
          <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem', justifyContent: 'center' }}>
            {user?.role === 'admin' && (
              <Link to="/internal/admin" className="button button--secondary button--lg" style={{ borderRadius: '6px', background: 'transparent', borderColor: 'var(--border-secondary)', color: 'var(--text-primary)' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ verticalAlign: 'text-bottom', marginRight: '6px' }}>
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
                Admin Panel
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className={styles.mainContent}>
        <WorkspaceContent />
      </main>
    </>
  );
}

export default function InternalHubPage(): ReactNode {
  return (
    <Layout
      title="Developer Portal — Internal Documentation"
      description="Access internal documentation, API specs, and development guides."
    >
      <ProtectedRoute>
        <InternalHubContent />
      </ProtectedRoute>
    </Layout>
  );
}
