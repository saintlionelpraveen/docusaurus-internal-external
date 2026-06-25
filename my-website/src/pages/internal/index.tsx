import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Layout from '@theme/Layout';
import Heading from '@theme/Heading';
import ProtectedRoute from '@site/src/components/ProtectedRoute';
import {useAuth} from '@site/src/contexts/AuthContext';

import styles from './internal.module.css';

type InternalDocCategory = {
  title: string;
  description: string;
  link: string;
  color: string;
  icon: ReactNode;
};

function UserProfileBar() {
  const {user, logout} = useAuth();
  if (!user) return null;

  const initials = (user.displayName || user.username)
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className={styles.profileBar}>
      <div className={styles.profileInfo}>
        {user.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={user.username}
            className={styles.avatar}
          />
        ) : (
          <div className={styles.avatarPlaceholder}>{initials}</div>
        )}
        <div className={styles.profileText}>
          <span className={styles.profileName}>
            {user.displayName || user.username}
          </span>
          <span className={styles.profileRole}>
            {user.role.charAt(0).toUpperCase() + user.role.slice(1)} ·{' '}
            {user.provider === 'local' ? '🔑' : user.provider === 'google' ? '🟢' : '⚫'}{' '}
            {user.provider}
          </span>
        </div>
      </div>
      <button onClick={logout} className={styles.logoutButton}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
          <polyline points="16 17 21 12 16 7"></polyline>
          <line x1="21" y1="12" x2="9" y2="12"></line>
        </svg>
        Sign Out
      </button>
    </div>
  );
}

function CategoryCard({title, description, link, color, icon}: InternalDocCategory) {
  return (
    <div className={clsx('col col--4', styles.cardWrapper)}>
      <div
        className={styles.card}
        style={{'--card-accent': color} as React.CSSProperties}
      >
        <div className={styles.cardGlow} />
        <div className={styles.cardContent}>
          <div className={styles.cardIcon} style={{backgroundColor: `${color}12`, color}}>
            {icon}
          </div>
          <Heading as="h3" className={styles.cardTitle}>{title}</Heading>
          <p className={styles.cardDescription}>{description}</p>
          <Link className={styles.cardLink} to={link} style={{'--btn-color': color} as React.CSSProperties}>
            Open Docs
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="5" y1="12" x2="19" y2="12"></line>
              <polyline points="12 5 19 12 12 19"></polyline>
            </svg>
          </Link>
        </div>
      </div>
    </div>
  );
}

function InternalHubContent() {
  const {siteConfig} = useDocusaurusContext();
  const {user} = useAuth();

  // Get internal doc categories from config
  const internalProducts =
    (siteConfig.customFields?.internalProducts as InternalDocCategory[]) || [];

  // Fallback icons for categories
  const defaultIcons: ReactNode[] = [
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>,
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>,
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>,
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>,
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path></svg>,
  ];

  const categories = internalProducts.map((cat, index) => ({
    ...cat,
    icon: cat.icon || defaultIcons[index % defaultIcons.length],
  }));

  return (
    <>
      <header className={styles.heroSection}>
        <div className={styles.heroGlow}>
          <div className={styles.heroOrb1} />
          <div className={styles.heroOrb2} />
        </div>
        <div className="container" style={{position: 'relative', zIndex: 1}}>
          <div className={styles.heroBadge}>
            🔒 Internal Documentation
          </div>
          <Heading as="h1" className={styles.heroTitle}>
            Developer Portal
          </Heading>
          <p className={styles.heroSubtitle}>
            Welcome back, <strong>{user?.displayName || user?.username}</strong>.
            Access internal documentation, API specs, and development guides.
          </p>
          <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem' }}>
            <Link to="/internal/workspace" className="button button--primary button--lg" style={{ borderRadius: 'var(--ifm-global-radius)' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ verticalAlign: 'text-bottom', marginRight: '8px' }}>
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
              </svg>
              My Workspace
            </Link>
            {user?.role === 'admin' && (
              <Link to="/internal/admin" className="button button--secondary button--lg" style={{ borderRadius: 'var(--ifm-global-radius)' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ verticalAlign: 'text-bottom', marginRight: '8px' }}>
                  <circle cx="12" cy="12" r="3"></circle>
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
                </svg>
                Admin Panel
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className={styles.mainContent}>
        <div className="container">
          <UserProfileBar />

          {categories.length > 0 ? (
            <>
              <div className={styles.sectionHeader}>
                <Heading as="h2">Internal Documentation</Heading>
                <p>Explore internal guides, API references, and development resources.</p>
              </div>
              <div className="row">
                {categories.map((cat) => (
                  <CategoryCard key={cat.title} {...cat} />
                ))}
              </div>
            </>
          ) : (
            <div className={styles.emptyState}>
              <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{color: 'var(--ifm-color-emphasis-400)'}}>
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
              </svg>
              <Heading as="h3">No Internal Docs Yet</Heading>
              <p>Create your first internal documentation by adding folders to the <code>internal-docs/</code> directory.</p>
              <div className={styles.codeBlock}>
                <code>
                  mkdir -p internal-docs/my-category<br/>
                  echo "# My Internal Doc" {'>'} internal-docs/my-category/intro.md
                </code>
              </div>
            </div>
          )}
        </div>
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
