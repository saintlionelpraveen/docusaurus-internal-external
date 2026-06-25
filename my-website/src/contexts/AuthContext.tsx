import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';

// ------------------------------------------------------------------
// Types
// ------------------------------------------------------------------
export interface AuthUser {
  id: number;
  username: string;
  email: string;
  role: 'admin' | 'developer' | 'viewer';
  status: 'pending' | 'approved' | 'rejected';
  github_pat?: boolean;
  displayName?: string;
  avatarUrl?: string;
  provider: 'local' | 'google' | 'github';
}

interface AuthContextType {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  clearError: () => void;
  handleOAuthCallback: (
    accessToken: string,
    refreshToken: string
  ) => Promise<boolean>;
  availableProviders: string[];
}

const AUTH_API_URL =
  (typeof window !== 'undefined' &&
    (window as any).__DOCUSAURUS_AUTH_API_URL__) ||
  'http://localhost:3001';

// ------------------------------------------------------------------
// Token Storage (in-memory + localStorage for persistence)
// ------------------------------------------------------------------
let accessTokenInMemory: string | null = null;
let refreshPromise: Promise<boolean> | null = null;

function getStoredRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem('doc_refresh_token');
  } catch {
    return null;
  }
}

function storeRefreshToken(token: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('doc_refresh_token', token);
  } catch {
    // localStorage may be unavailable
  }
}

function clearStoredTokens(): void {
  accessTokenInMemory = null;
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('doc_refresh_token');
    localStorage.removeItem('doc_user');
  } catch {
    // ignore
  }
}

function getStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = localStorage.getItem('doc_user');
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
}

function storeUser(user: AuthUser): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('doc_user', JSON.stringify(user));
  } catch {
    // ignore
  }
}

// ------------------------------------------------------------------
// Context
// ------------------------------------------------------------------
const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(getStoredUser);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [availableProviders, setAvailableProviders] = useState<string[]>([
    'local',
  ]);

  // Fetch available providers
  useEffect(() => {
    fetch(`${AUTH_API_URL}/api/auth/providers`)
      .then((r) => r.json())
      .then((data) => {
        if (data.providers) setAvailableProviders(data.providers);
      })
      .catch(() => {
        // Server might not be running, default to local only
      });
  }, []);

  // Refresh access token on mount
  useEffect(() => {
    const refreshOnMount = async () => {
      const refreshToken = getStoredRefreshToken();
      if (!refreshToken) {
        setIsLoading(false);
        return;
      }

      if (refreshPromise) {
        await refreshPromise;
        setIsLoading(false);
        return;
      }

      refreshPromise = (async () => {
        try {
          const res = await fetch(`${AUTH_API_URL}/api/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken }),
          });

          if (res.ok) {
            const data = await res.json();
            accessTokenInMemory = data.accessToken;
            storeRefreshToken(data.refreshToken);

            // Fetch user profile
            const profileRes = await fetch(`${AUTH_API_URL}/api/auth/me`, {
              headers: { Authorization: `Bearer ${data.accessToken}` },
            });

            if (profileRes.ok) {
              const profileData = await profileRes.json();
              setUser(profileData.user);
              storeUser(profileData.user);
              return true;
            } else {
              clearStoredTokens();
              setUser(null);
              return false;
            }
          } else {
            clearStoredTokens();
            setUser(null);
            return false;
          }
        } catch {
          clearStoredTokens();
          setUser(null);
          return false;
        }
      })();

      await refreshPromise;
      setIsLoading(false);
    };

    refreshOnMount();
  }, []);

  // Auto-refresh access token every 13 minutes
  useEffect(() => {
    if (!user) return;

    const interval = setInterval(async () => {
      const refreshToken = getStoredRefreshToken();
      if (!refreshToken) return;

      try {
        const res = await fetch(`${AUTH_API_URL}/api/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });

        if (res.ok) {
          const data = await res.json();
          accessTokenInMemory = data.accessToken;
          storeRefreshToken(data.refreshToken);
        } else {
          clearStoredTokens();
          setUser(null);
        }
      } catch {
        // Silent failure for background refresh
      }
    }, 13 * 60 * 1000); // 13 minutes

    return () => clearInterval(interval);
  }, [user]);

  const login = useCallback(
    async (username: string, password: string): Promise<boolean> => {
      setError(null);
      setIsLoading(true);

      try {
        const res = await fetch(`${AUTH_API_URL}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });

        const data = await res.json();

        if (res.ok && data.success) {
          accessTokenInMemory = data.accessToken;
          storeRefreshToken(data.refreshToken);
          storeUser(data.user);
          setUser(data.user);
          setIsLoading(false);
          return true;
        } else {
          setError(data.message || 'Login failed');
          setIsLoading(false);
          return false;
        }
      } catch (err) {
        setError(
          'Unable to connect to authentication server. Please ensure the server is running.'
        );
        setIsLoading(false);
        return false;
      }
    },
    []
  );

  const handleOAuthCallback = useCallback(
    async (
      accessToken: string,
      refreshToken: string
    ): Promise<boolean> => {
      setError(null);
      setIsLoading(true);

      try {
        accessTokenInMemory = accessToken;
        storeRefreshToken(refreshToken);

        // Fetch user profile
        const res = await fetch(`${AUTH_API_URL}/api/auth/me`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });

        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
          storeUser(data.user);
          setIsLoading(false);
          return true;
        } else {
          clearStoredTokens();
          setError('Failed to fetch user profile');
          setIsLoading(false);
          return false;
        }
      } catch {
        clearStoredTokens();
        setError('Authentication callback failed');
        setIsLoading(false);
        return false;
      }
    },
    []
  );

  const logout = useCallback(async () => {
    const refreshToken = getStoredRefreshToken();

    try {
      await fetch(`${AUTH_API_URL}/api/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // Logout even if server call fails
    }

    clearStoredTokens();
    setUser(null);
    setError(null);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        error,
        login,
        logout,
        clearError,
        handleOAuthCallback,
        availableProviders,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

/**
 * Get the current access token for API calls.
 */
export function getAccessToken(): string | null {
  return accessTokenInMemory;
}
