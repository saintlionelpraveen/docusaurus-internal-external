/**
 * Swizzled DocSidebar/Desktop/Content to add a contextual version
 * dropdown at the top of the sidebar. This only shows when there are
 * multiple versions available for the active docs plugin.
 */
import React, {useState, type ReactNode} from 'react';
import clsx from 'clsx';
import {ThemeClassNames} from '@docusaurus/theme-common';
import {
  useAnnouncementBar,
  useScrollPosition,
} from '@docusaurus/theme-common/internal';
import {translate} from '@docusaurus/Translate';
import DocSidebarItems from '@theme/DocSidebarItems';
import type {Props} from '@theme/DocSidebar/Desktop/Content';
import {
  useActivePlugin,
  useVersions,
  useActiveDocContext,
  useDocsPreferredVersion,
} from '@docusaurus/plugin-content-docs/client';
import {useHistory} from '@docusaurus/router';
import styles from './styles.module.css';

function useShowAnnouncementBar() {
  const {isActive} = useAnnouncementBar();
  const [showAnnouncementBar, setShowAnnouncementBar] = useState(isActive);
  useScrollPosition(
    ({scrollY}) => {
      if (isActive) {
        setShowAnnouncementBar(scrollY === 0);
      }
    },
    [isActive],
  );
  return isActive && showAnnouncementBar;
}

/** Map plugin IDs to display names */
const PLUGIN_LABELS: Record<string, string> = {
  'docusaurus-docs': 'Docusaurus',
  whatomate: 'Whatomate',
  ghost: 'Ghost',
  frappe: 'Frappe',
};

function SidebarVersionDropdown(): ReactNode {
  const activePlugin = useActivePlugin();
  if (!activePlugin) return null;

  const pluginId = activePlugin.pluginId;
  const versions = useVersions(pluginId);
  const activeDocContext = useActiveDocContext(pluginId);
  const {savePreferredVersionName} = useDocsPreferredVersion(pluginId);
  const history = useHistory();

  // Ensure dropdown renders
  // if (versions.length <= 1) return null;

  const activeVersion = activeDocContext.activeVersion;
  const productLabel = PLUGIN_LABELS[pluginId] || pluginId;

  const handleVersionChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedVersionName = e.target.value;
    const selectedVersion = versions.find((v) => v.name === selectedVersionName);
    if (!selectedVersion) return;

    savePreferredVersionName(selectedVersion.name);

    // Try to navigate to the same doc in the new version, fallback to main doc
    const targetDoc =
      activeDocContext.alternateDocVersions[selectedVersion.name] ??
      selectedVersion.docs.find((doc) => doc.id === selectedVersion.mainDocId);

    if (targetDoc) {
      history.push(targetDoc.path);
    }
  };

  return (
    <div className="sidebar-version-dropdown">
      <label className="sidebar-version-dropdown__label">
        {productLabel} Version
      </label>
      <select
        className="sidebar-version-dropdown__select"
        value={activeVersion?.name ?? ''}
        onChange={handleVersionChange}>
        {versions.map((version) => (
          <option key={version.name} value={version.name}>
            {version.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function DocSidebarDesktopContent({
  path,
  sidebar,
  className,
}: Props): ReactNode {
  const showAnnouncementBar = useShowAnnouncementBar();
  return (
    <nav
      aria-label={translate({
        id: 'theme.docs.sidebar.navAriaLabel',
        message: 'Docs sidebar',
        description: 'The ARIA label for the sidebar navigation',
      })}
      className={clsx(
        'menu thin-scrollbar',
        styles.menu,
        showAnnouncementBar && styles.menuWithAnnouncementBar,
        className,
      )}>
      <SidebarVersionDropdown />
      <ul className={clsx(ThemeClassNames.docs.docSidebarMenu, 'menu__list')}>
        <DocSidebarItems items={sidebar} activePath={path} level={1} />
      </ul>
    </nav>
  );
}
