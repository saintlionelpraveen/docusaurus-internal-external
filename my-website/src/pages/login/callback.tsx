import React, {useEffect, type ReactNode} from 'react';
import Layout from '@theme/Layout';
import {useHistory, useLocation} from '@docusaurus/router';
import {useAuth} from '@site/src/contexts/AuthContext';

/**
 * OAuth callback handler page.
 * Receives tokens from URL params after OAuth redirect and stores them.
 */
export default function LoginCallbackPage(): ReactNode {
  const {handleOAuthCallback} = useAuth();
  const history = useHistory();
  const location = useLocation();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const accessToken = params.get('accessToken');
    const refreshToken = params.get('refreshToken');

    if (accessToken && refreshToken) {
      handleOAuthCallback(accessToken, refreshToken).then((success) => {
        if (success) {
          history.replace('/internal');
        } else {
          history.replace('/login?error=callback_failed');
        }
      });
    } else {
      history.replace('/login?error=missing_tokens');
    }
  }, [location.search, handleOAuthCallback, history]);

  return (
    <Layout title="Authenticating..." noFooter>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '60vh',
        flexDirection: 'column',
        gap: '1rem',
      }}>
        <div style={{
          width: 40,
          height: 40,
          border: '3px solid rgba(99, 102, 241, 0.2)',
          borderTopColor: '#6366f1',
          borderRadius: '50%',
          animation: 'spin 0.7s linear infinite',
        }} />
        <p style={{ color: 'var(--ifm-color-emphasis-600)' }}>
          Completing authentication...
        </p>
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      </div>
    </Layout>
  );
}
