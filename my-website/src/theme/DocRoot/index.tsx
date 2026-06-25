/**
 * Swizzled DocRoot to add authentication for internal documentation pages.
 * Internal docs (routes starting with /internal/) require login.
 * Public docs pass through without any auth check.
 */
import React, {type ReactNode} from 'react';
import DocRoot from '@theme-original/DocRoot';
import type DocRootType from '@theme/DocRoot';
import {useLocation} from '@docusaurus/router';
import ProtectedRoute from '@site/src/components/ProtectedRoute';

type Props = React.ComponentProps<typeof DocRootType>;

export default function DocRootWrapper(props: Props): ReactNode {
  const location = useLocation();

  // If the current route is an internal doc, wrap with auth protection
  if (location.pathname.startsWith('/internal/')) {
    return (
      <ProtectedRoute>
        <DocRoot {...props} />
      </ProtectedRoute>
    );
  }

  // Public docs — no auth required
  return <DocRoot {...props} />;
}
