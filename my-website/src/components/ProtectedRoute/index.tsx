import React, {type ReactNode} from 'react';
import {useAuth} from '@site/src/contexts/AuthContext';
import {Redirect} from '@docusaurus/router';
import styles from './styles.module.css';

interface ProtectedRouteProps {
  children: ReactNode;
  requiredRole?: 'admin' | 'developer' | 'viewer';
  fallbackPath?: string;
}

/**
 * Wraps content that requires authentication.
 * Redirects to login if not authenticated.
 * Optionally enforces role-based access.
 */
export default function ProtectedRoute({
  children,
  requiredRole,
  fallbackPath = '/login',
}: ProtectedRouteProps): ReactNode {
  const {isAuthenticated, isLoading, user, logout} = useAuth();

  if (isLoading) {
    return (
      <div className={styles.loadingContainer}>
        <div className={styles.loadingSpinner}>
          <div className={styles.spinnerRing} />
          <div className={styles.spinnerRing} />
          <div className={styles.spinnerRing} />
        </div>
        <p className={styles.loadingText}>Verifying authentication...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Redirect to={`${fallbackPath}?redirect=${encodeURIComponent(typeof window !== 'undefined' ? window.location.pathname : '/')}`} />;
  }

  // Handle pending or rejected users (admin bypasses this check)
  if (user && user.role !== 'admin' && user.status !== 'approved') {
    return (
      <div className={styles.accessDenied}>
        <div className={styles.accessDeniedCard}>
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--ifm-color-warning)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
          <h2>Account Pending Approval</h2>
          <p>Your account has been created but requires administrator approval before you can access the Developer Portal.</p>
          <p className={styles.roleInfo}>
            Status: <strong style={{color: 'var(--ifm-color-warning)'}}>Pending Review</strong>
          </p>
          <div style={{marginTop: '2rem'}}>
            <button onClick={logout} className="button button--secondary">
              Sign Out / Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (requiredRole && user) {
    const roleHierarchy = {admin: 3, developer: 2, viewer: 1};
    const userLevel = roleHierarchy[user.role] || 0;
    const requiredLevel = roleHierarchy[requiredRole] || 0;

    if (userLevel < requiredLevel) {
      return (
        <div className={styles.accessDenied}>
          <div className={styles.accessDeniedCard}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
            </svg>
            <h2>Access Denied</h2>
            <p>You don't have the required permissions to view this content.</p>
            <p className={styles.roleInfo}>
              Your role: <strong>{user.role}</strong> · Required: <strong>{requiredRole}</strong>
            </p>
          </div>
        </div>
      );
    }
  }

  return <>{children}</>;
}
