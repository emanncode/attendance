import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  adminLogin,
  adminLogout,
  getAdminSession,
  setAdminUnauthorizedHandler,
  setCsrfToken,
  type AdminCredentials,
} from "@/services/api";
import {
  AuthContext,
  type AuthContextValue,
  type AuthStatus,
} from "./auth";

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("checking");
  const [username, setUsername] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  const clearAuth = useCallback((expired: boolean) => {
    setCsrfToken(null);
    setUsername(null);
    setExpiresAt(null);
    setStatus("unauthenticated");
    setSessionExpired(expired);
  }, []);

  useEffect(() => {
    setAdminUnauthorizedHandler(() => {
      clearAuth(true);
    });
    return () => {
      setAdminUnauthorizedHandler(null);
    };
  }, [clearAuth]);

  useEffect(() => {
    let cancelled = false;

    const verifySession = async () => {
      try {
        const response = await getAdminSession();
        if (cancelled) return;
        if (response.success && response.data) {
          setCsrfToken(response.data.csrf_token);
          setUsername(response.data.username);
          setExpiresAt(response.data.expires_at);
          setStatus("authenticated");
          setSessionExpired(false);
        } else {
          setCsrfToken(null);
          setStatus("unauthenticated");
        }
      } catch {
        if (cancelled) return;
        setCsrfToken(null);
        setUsername(null);
        setExpiresAt(null);
        setStatus("unauthenticated");
      }
    };

    void verifySession();

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (credentials: AdminCredentials) => {
    const response = await adminLogin(credentials);
    if (!response.success || !response.data) {
      throw new Error(response.message || "Login failed. Please try again.");
    }
    setCsrfToken(response.data.csrf_token);
    setUsername(response.data.username);
    setExpiresAt(response.data.expires_at);
    setSessionExpired(false);
    setStatus("authenticated");
  }, []);

  const logout = useCallback(async () => {
    try {
      await adminLogout();
    } catch {
      // Local session state is still cleared even if the network call fails.
    } finally {
      clearAuth(false);
    }
  }, [clearAuth]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      username,
      expiresAt,
      sessionExpired,
      login,
      logout,
    }),
    [status, username, expiresAt, sessionExpired, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
