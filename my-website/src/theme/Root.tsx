import React, {useEffect} from 'react';
import {AuthProvider} from '@site/src/contexts/AuthContext';
import {useLocation} from '@docusaurus/router';
import type {ReactNode} from 'react';

/**
 * Injects a `data-route-type` attribute on <html> so CSS can
 * conditionally show/hide navbar items per view (public vs internal).
 */
function RouteTypeInjector({children}: {children: ReactNode}): ReactNode {
  const location = useLocation();
  const isInternal =
    location.pathname.startsWith('/internal') ||
    location.pathname.startsWith('/login');

  useEffect(() => {
    if (isInternal) {
      document.documentElement.setAttribute('data-route-type', 'internal');
    } else {
      document.documentElement.removeAttribute('data-route-type');
    }
    return () => {
      document.documentElement.removeAttribute('data-route-type');
    };
  }, [isInternal]);

  return <>{children}</>;
}

/**
 * Root theme component — wraps the entire Docusaurus app.
 * This is the Docusaurus-recommended way to add global providers.
 * See: https://docusaurus.io/docs/swizzling#wrapper
 */
export default function Root({children}: {children: ReactNode}): ReactNode {
  return (
    <AuthProvider>
      <RouteTypeInjector>{children}</RouteTypeInjector>
    </AuthProvider>
  );
}
