import type {ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Layout from '@theme/Layout';
import Heading from '@theme/Heading';

import styles from './index.module.css';

type DocProduct = {
  title: string;
  description: string;
  link: string;
  color: string;
  logo?: string | null;
};

function ProductCard({title, description, link, color, logo}: DocProduct) {
  return (
      <div 
        className={styles.productCard} 
        style={{'--card-accent': color} as React.CSSProperties}
      >
        <div className={styles.productCardGlow} />
        <div className={styles.productCardContent}>
          <div className={styles.productCardHeader}>
            <div 
              className={styles.productIconWrapper}
              style={logo ? { background: 'transparent', padding: 0 } : {backgroundColor: `${color}15`, color: color}}
            >
              {logo ? (
                <img src={logo} alt={title} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
              ) : (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
                  <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
                </svg>
              )}
            </div>
            <Heading as="h3" className={styles.productTitle}>{title}</Heading>
          </div>
          <p className={styles.productDescription}>{description}</p>
          <div className={styles.productCardFooter}>
            <Link
              className={styles.productButton}
              to={link}
              style={{'--btn-color': color} as React.CSSProperties}>
              View Docs
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={styles.arrowIcon}>
                <line x1="5" y1="12" x2="19" y2="12"></line>
                <polyline points="12 5 19 12 12 19"></polyline>
              </svg>
            </Link>
          </div>
        </div>
      </div>
  );
}

function HomepageHeader({ firstProductLink }: { firstProductLink: string }) {
  const {siteConfig} = useDocusaurusContext();
  return (
    <header className={clsx('hero', styles.heroBanner)}>
      <div className={styles.heroBackground}>
        <div className={styles.gradientOrb1} />
        <div className={styles.gradientOrb2} />
      </div>
      <div className="container" style={{position: 'relative', zIndex: 1}}>
        <div className={styles.heroBadge}>v3.10 Platform</div>
        <Heading as="h1" className={styles.heroTitle}>
          {siteConfig.title}
        </Heading>
        <p className={styles.heroSubtitle}>{siteConfig.tagline}</p>
        <div className={styles.heroActions}>
          <Link
            className="button button--primary button--lg"
            to={firstProductLink || '/docs'}>
            Get Started
          </Link>
        </div>
      </div>
    </header>
  );
}

export default function Home(): ReactNode {
  const {siteConfig} = useDocusaurusContext();
  
  // Dynamically load the products passed from docusaurus.config.ts!
  const products = (siteConfig.customFields?.dynamicProducts as DocProduct[]) || [];
  const firstProductLink = products.length > 0 ? products[0].link : '/';

  return (
    <Layout
      title={siteConfig.title}
      description="Centralized documentation hub for all your products">
      <HomepageHeader firstProductLink={firstProductLink} />
      <main className={styles.mainContent}>
        <div className="container">
          <div className={styles.productsSectionHeader}>
            <Heading as="h2">Explore Documentation</Heading>
            <p>Find everything you need to build and deploy your applications.</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '2rem' }}>
            {products.map((product) => (
              <ProductCard key={product.title} {...product} />
            ))}
          </div>
        </div>
      </main>
    </Layout>
  );
}
