import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import * as fs from 'fs';
import * as path from 'path';

// Parse .env explicitly using fs to avoid external dotenv dependency
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf8').split(/\r?\n/).forEach(line => {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2];
    }
  });
}

let productsMeta: Record<string, any> = {};
try {
  productsMeta = JSON.parse(fs.readFileSync(path.join(__dirname, 'products-meta.json'), 'utf8'));
} catch (e) {}

const siteTitle = process.env.SITE_TITLE || 'Documentation Hub';
const siteLogo = process.env.SITE_LOGO || 'img/logo.svg';

// --- Dynamic Product Detection (Public Docs) ---
const productsDir = path.join(__dirname, 'products');
let productPlugins: any[] = [];
let productNavbarItems: any[] = [];
let productFooterLinks: any[] = [];

const getFirstDocId = (dirPath: string) => {
  try {
    const files = fs.readdirSync(dirPath);
    const mdFiles = files.filter(f => f.endsWith('.md') || f.endsWith('.mdx'));
    if (mdFiles.includes('intro.md')) return 'intro';
    if (mdFiles.length > 0) return mdFiles[0].replace(/\.mdx?$/, '');
  } catch (e) {
    // ignore
  }
  return 'intro'; // fallback
};

let products: string[] = [];
if (fs.existsSync(productsDir)) {
  products = fs.readdirSync(productsDir).filter(file => {
    return fs.statSync(path.join(productsDir, file)).isDirectory();
  });

  products.forEach(product => {
    const productLabel = product.charAt(0).toUpperCase() + product.slice(1);
    const productPath = path.join(productsDir, product);
    const docId = getFirstDocId(productPath);

    productPlugins.push([
      '@docusaurus/plugin-content-docs',
      {
        id: product,
        path: `products/${product}`,
        routeBasePath: product,
        sidebarPath: './sidebars.ts',
        versions: {
          current: {
            label: 'Next 🚧',
          },
        },
      },
    ]);

    productNavbarItems.push({
      type: 'doc',
      docId: docId,
      docsPluginId: product,
      label: productLabel,
    });

    productFooterLinks.push({
      label: productLabel,
      to: `/${product}/${docId}`,
    });
  });
}

// --- Dynamic Internal Docs Detection (Authenticated) ---
const internalDocsDir = path.join(__dirname, 'internal-docs');
let internalPlugins: any[] = [];
let internalNavbarItems: any[] = [];

const internalBrandColors = ['#6366f1', '#8b5cf6', '#a855f7', '#7c3aed', '#4f46e5'];

let internalProducts: string[] = [];
if (fs.existsSync(internalDocsDir)) {
  internalProducts = fs.readdirSync(internalDocsDir).filter(file => {
    return fs.statSync(path.join(internalDocsDir, file)).isDirectory();
  });

  internalProducts.forEach(product => {
    const productLabel = product
      .split('-')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
    const productPath = path.join(internalDocsDir, product);
    const docId = getFirstDocId(productPath);
    const pluginId = `internal-${product}`;

    internalPlugins.push([
      '@docusaurus/plugin-content-docs',
      {
        id: pluginId,
        path: `internal-docs/${product}`,
        routeBasePath: `internal/${product}`,
        sidebarPath: './sidebars.ts',
        versions: {
          current: {
            label: 'Next 🚧',
          },
        },
      },
    ]);
  });
}

// --- Build Navbar ---
// Public items: visible only on public pages (hidden on /internal/* and /login)
// Internal items: visible only on internal pages (hidden on public pages)
const navbarItems: any[] = [];

// Products dropdown — PUBLIC only
if (productNavbarItems.length > 0) {
  navbarItems.push({
    type: 'dropdown',
    label: 'Product Doc',
    position: 'left',
    className: 'navbar-item--public-only',
    items: productNavbarItems,
  });
}

// Blog — PUBLIC only
navbarItems.push(
  {to: '/blog', label: 'Blog', position: 'left', className: 'navbar-item--public-only'},
);

// Explicit Login Button — PUBLIC only
navbarItems.push(
  {
    to: '/login', 
    html: '<div style="display:flex;align-items:center;gap:6px;"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg><span>Login</span></div>',
    position: 'right', 
    className: 'navbar-item--public-only navbar-login-btn'
  },
);

// Profile Icon - Right beside theme toggle
navbarItems.push(
  {
    type: 'custom-profile',
    position: 'right',
  } as any
);

// Back to Public Docs — INTERNAL only
navbarItems.push(
  {to: '/', label: '← Public Docs', position: 'left', className: 'navbar-item--internal-only'},
);

// --- Custom Fields for Dynamic Components ---
const brandColors = ['#1877f2', '#8b5cf6', '#e67e22', '#25c2a0', '#e91e63'];

const customFieldsProducts = products.map((product, index) => {
  const meta = productsMeta[`public-${product}`] || {};
  const label = meta.title || (product.charAt(0).toUpperCase() + product.slice(1));
  const productPath = path.join(productsDir, product);
  return {
    id: `public-${product}`,
    title: label,
    description: meta.description || `Complete documentation and guides for ${label}.`,
    link: `/${product}/${getFirstDocId(productPath)}`,
    color: brandColors[index % brandColors.length],
    logo: meta.logo || null,
  };
});

const customFieldsInternalProducts = internalProducts.map((product, index) => {
  const meta = productsMeta[`internal-${product}`] || {};
  const label = meta.title || product
    .split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
  const productPath = path.join(internalDocsDir, product);
  return {
    id: `internal-${product}`,
    title: label,
    description: meta.description || `Internal documentation for ${label}.`,
    link: `/internal/${product}/${getFirstDocId(productPath)}`,
    color: internalBrandColors[index % internalBrandColors.length],
    logo: meta.logo || null,
  };
});

// --- Docusaurus Configuration ---
const config: Config = {
  title: siteTitle,
  tagline: 'All your product documentation in one place',
  favicon: 'img/favicon.ico',

  customFields: {
    dynamicProducts: customFieldsProducts,
    internalProducts: customFieldsInternalProducts,
    authApiUrl: 'http://localhost:3001',
  },

  future: {
    v4: true,
  },

  url: 'https://your-docusaurus-site.example.com',
  baseUrl: '/',

  organizationName: 'facebook',
  projectName: 'docusaurus',

  onBrokenLinks: 'throw',

  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  presets: [
    [
      'classic',
      {
        // The core Docusaurus docs
        docs: {
          id: 'docusaurus-docs',
          path: 'docs',
          routeBasePath: 'docusaurus',
          sidebarPath: './sidebars.ts',
          versions: {
            current: {
              label: 'Next 🚧',
            },
          },
        },
        blog: {
          showReadingTime: true,
          feedOptions: {
            type: ['rss', 'atom'],
            xslt: true,
          },
          onInlineTags: 'warn',
          onInlineAuthors: 'warn',
          onUntruncatedBlogPosts: 'warn',
        },
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  plugins: [...productPlugins, ...internalPlugins],

  themeConfig: {
    image: 'img/docusaurus-social-card.jpg',
    colorMode: {
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: siteTitle,
      logo: {
        alt: `${siteTitle} Logo`,
        src: siteLogo,
      },
      items: navbarItems,
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Community',
          items: [
            {
              label: 'Stack Overflow',
              href: 'https://stackoverflow.com/questions/tagged/docusaurus',
            },
            {
              label: 'Discord',
              href: 'https://discordapp.com/invite/docusaurus',
            },
            {
              label: 'X',
              href: 'https://x.com/docusaurus',
            },
          ],
        },
        {
          title: 'More',
          items: [
            {
              label: 'Blog',
              to: '/blog',
            },
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} My Project, Inc. Built with Docusaurus.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
