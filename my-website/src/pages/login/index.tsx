import React, {useState, useEffect, type ReactNode, type FormEvent} from 'react';
import Layout from '@theme/Layout';
import {useHistory, useLocation} from '@docusaurus/router';
import {useAuth} from '@site/src/contexts/AuthContext';
import styles from './login.module.css';

const AUTH_API_URL = 'http://localhost:3001';

export default function LoginPage(): ReactNode {
  const {login, logout, isAuthenticated, isLoading, error, clearError, availableProviders} = useAuth();
  const history = useHistory();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Get redirect URL from query params
  const params = new URLSearchParams(location.search);
  const redirectUrl = params.get('redirect') || '/internal';
  const oauthError = params.get('error');

  // Removed aggressive redirect to allow users to switch accounts/logout from this page

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    const success = await login(username, password);
    setIsSubmitting(false);

    if (success) {
      history.push(redirectUrl);
    }
  };

  const handleOAuthLogin = (provider: string) => {
    // Redirect to the auth server OAuth endpoint
    window.location.href = `${AUTH_API_URL}/api/auth/${provider}`;
  };

  if (isLoading) {
    return (
      <Layout title="Login" description="Sign in to access internal documentation" noFooter>
        <div className={styles.pageContainer}>
          <div className={styles.loadingPulse}>Authenticating...</div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Login" description="Sign in to access internal documentation" noFooter>
      <div className={styles.pageContainer}>
        {/* Animated background */}
        <div className={styles.backgroundGlow}>
          <div className={styles.glowOrb1} />
          <div className={styles.glowOrb2} />
          <div className={styles.glowOrb3} />
        </div>

        <div className={styles.loginCard}>
          <div className={styles.cardHeader}>
            <div className={styles.lockIcon}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
              </svg>
            </div>
            <h1 className={styles.cardTitle}>Developer Portal</h1>
            <p className={styles.cardSubtitle}>
              Sign in to access internal documentation
            </p>
          </div>

          {/* Error messages */}
          {(error || oauthError) && (
            <div className={styles.errorBanner} role="alert">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="15" y1="9" x2="9" y2="15"></line>
                <line x1="9" y1="9" x2="15" y2="15"></line>
              </svg>
              <span>{error || 'OAuth authentication failed. Please try again.'}</span>
              <button onClick={clearError} className={styles.errorDismiss} aria-label="Dismiss">×</button>
            </div>
          )}

          {isAuthenticated ? (
            <div className={styles.loginForm} style={{textAlign: 'center', padding: '2rem 1rem'}}>
              <div style={{marginBottom: '1.5rem'}}>
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--ifm-color-success)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                  <polyline points="22 4 12 14.01 9 11.01"></polyline>
                </svg>
              </div>
              <h3 style={{marginBottom: '0.5rem'}}>You are already signed in</h3>
              <p style={{color: 'var(--ifm-color-emphasis-600)', marginBottom: '2rem'}}>
                You are currently authenticated. What would you like to do?
              </p>
              <button
                className="button button--primary button--block button--lg margin-bottom--sm"
                onClick={() => history.push(redirectUrl)}
              >
                Go to Developer Portal
              </button>
              <button
                className="button button--secondary button--block button--lg"
                onClick={logout}
              >
                Sign Out / Switch Account
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className={styles.loginForm}>
              <div className={styles.formGroup}>
                <label htmlFor="login-username" className={styles.formLabel}>
                  Username or Email
                </label>
                <div className={styles.inputWrapper}>
                  <svg className={styles.inputIcon} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                    <circle cx="12" cy="7" r="4"></circle>
                  </svg>
                  <input
                    id="login-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter your username"
                    required
                    autoComplete="username"
                    className={styles.formInput}
                  />
                </div>
              </div>

              <div className={styles.formGroup}>
                <label htmlFor="login-password" className={styles.formLabel}>
                  Password
                </label>
                <div className={styles.inputWrapper}>
                  <svg className={styles.inputIcon} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                  </svg>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                    autoComplete="current-password"
                    className={styles.formInput}
                  />
                  <button
                    type="button"
                    className={styles.passwordToggle}
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path>
                        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path>
                        <line x1="1" y1="1" x2="23" y2="23"></line>
                      </svg>
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                        <circle cx="12" cy="12" r="3"></circle>
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className={styles.submitButton}
                disabled={isSubmitting || !username || !password}
              >
                {isSubmitting ? (
                  <span className={styles.buttonSpinner} />
                ) : (
                  <>
                    Sign In
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="5" y1="12" x2="19" y2="12"></line>
                      <polyline points="12 5 19 12 12 19"></polyline>
                    </svg>
                  </>
                )}
              </button>
            </form>
          )}

          {/* OAuth providers - hide if authenticated */}
          {!isAuthenticated && (availableProviders.includes('google') ||
            availableProviders.includes('github')) && (
            <>
              <div className={styles.divider}>
                <span>or continue with</span>
              </div>

              <div className={styles.oauthButtons}>
                {availableProviders.includes('google') && (
                  <button
                    className={styles.oauthButton}
                    onClick={() => handleOAuthLogin('google')}
                    type="button"
                  >
                    <svg viewBox="0 0 24 24" width="20" height="20">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                    </svg>
                    Google
                  </button>
                )}

                {availableProviders.includes('github') && (
                  <button
                    className={styles.oauthButton}
                    onClick={() => handleOAuthLogin('github')}
                    type="button"
                  >
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                      <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
                    </svg>
                    GitHub
                  </button>
                )}
              </div>
            </>
          )}

          <div className={styles.cardFooter}>
            <p>
              Contact your administrator for access credentials.
            </p>
          </div>
        </div>
      </div>
    </Layout>
  );
}
